import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { initSocket, disconnectSocket } from '../services/socket';
import { useAuthStore } from '../store/authStore';
import { useMeetingStore } from '../store/meetingStore';
import { useWebRTC } from '../hooks/useWebRTC';
import { Socket } from 'socket.io-client';
import MeetingControls from '../components/meeting/MeetingControls';
import VideoGrid from '../components/meeting/VideoGrid';
import ChatPanel from '../components/meeting/ChatPanel';
import ParticipantsPanel from '../components/meeting/ParticipantsPanel';
import MeetingTopBar from '../components/meeting/MeetingTopBar';
import { Loader2 } from 'lucide-react';
import { aiAPI, meetingsAPI } from '../services/api';
export default function MeetingPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();
  const { user, token } = useAuthStore();
  const {
    setCurrentMeeting, setParticipants, addParticipant, removeParticipant,
    addMessage, isChatOpen, isParticipantsOpen, isAudioOn, isVideoOn,
    reset,
  } = useMeetingStore();

  const socketRef = useRef<Socket | null>(null);
  const [loading, setLoading] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [socketReady, setSocketReady] = useState(false);

  const { initLocalStream, initiateCall, closePeer, stopLocalStream, remoteStreams, switchCamera } = useWebRTC(
    socketRef, meetingId || '', user?.name || 'Guest'
  );

  const setupMeeting = useCallback(async () => {
    if (!meetingId || !user) return;

    try {
      try {
        const res = await meetingsAPI.getById(meetingId);
        setCurrentMeeting(res.data.meeting);
      } catch {
        setCurrentMeeting({
          meetingId,
          title: `Meeting ${meetingId}`,
          host: user.id,
          hostName: user.name,
          status: 'active',
          startTime: new Date().toISOString(),
          participants: [],
          messages: [],
          createdAt: new Date().toISOString(),
        });
      }

      await initLocalStream(true, true);

      const socket = initSocket(token || undefined);
      socketRef.current = socket;
      setSocketReady(true);

      socket.emit('join-room', { meetingId, userName: user.name });

      socket.on('room-participants', ({ participants }) => {
        setParticipants(participants.filter((p: any) => p.socketId !== socket.id));
      });

      socket.on('user-joined', async ({ socketId, name }) => {
        toast.success(`${name} joined`, { duration: 2000 });
        addParticipant({ socketId, userId: socketId, name, audio: true, video: true });
        const stream = useMeetingStore.getState().localStream || new MediaStream();
        await initiateCall(socketId, stream);
      });

      socket.on('user-left', ({ socketId, name }) => {
        toast(`${name} left`, { icon: '👋', duration: 2000 });
        closePeer(socketId);
        removeParticipant(socketId);
      });

      setLoading(false);
    } catch (err) {
      console.error('Meeting setup error:', err);
      toast.error('Failed to join meeting');
      setLoading(false);
    }
  }, [meetingId, user, token, initLocalStream, setCurrentMeeting, setParticipants, addParticipant, removeParticipant, initiateCall, closePeer]);

  useEffect(() => {
    setupMeeting();
    return () => {};
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !socketReady) return;
    const handler = (message: any) => addMessage(message);
    socket.on('receive-message', handler);
    return () => { socket.off('receive-message', handler); };
  }, [socketReady, addMessage]);

  useEffect(() => {
    const stream = useMeetingStore.getState().localStream;
    if (stream) {
      stream.getAudioTracks().forEach(t => { t.enabled = isAudioOn; });
      stream.getVideoTracks().forEach(t => { t.enabled = isVideoOn; });
      if (socketRef.current) {
        socketRef.current.emit('media-state', { meetingId, audio: isAudioOn, video: isVideoOn });
      }
    }
  }, [isAudioOn, isVideoOn, meetingId]);

  const handleLeaveMeeting = useCallback(async () => {
    setLeaving(true);
    try {
      // 1. Gather chat messages for summary
      const { messages, currentMeeting } = useMeetingStore.getState();
      const chatMessages = messages.map(
        (m: any) => `${m.senderName}: ${m.content}`
      );

      // 2. Generate AI summary before leaving
      let summary = '';
      let actionItems: string[] = [];
      try {
        toast.loading('Generating AI summary...', { id: 'ai-summary' });
        const res = await aiAPI.generateSummary({
          meetingTitle: currentMeeting?.title,
          duration: currentMeeting?.startTime
            ? Math.round((Date.now() - new Date(currentMeeting.startTime).getTime()) / 60000)
            : undefined,
          participantCount: (currentMeeting?.participants?.length || 0) + 1,
          chatMessages,
        });
        summary = res.data?.summary || '';
        actionItems = res.data?.actionItems || [];
        toast.success('Summary generated!', { id: 'ai-summary' });
      } catch (err) {
        toast.error('Could not generate summary', { id: 'ai-summary' });
        console.error('AI summary error:', err);
      }

      // 3. Save summary to DB
      if (summary) {
        await meetingsAPI.saveSummary(meetingId!, { summary, actionItems }).catch(() => {});
      }

      // 4. Leave the meeting
      socketRef.current?.emit('leave-room', { meetingId });
      stopLocalStream();
      disconnectSocket();
      await meetingsAPI.end(meetingId!).catch(() => {});
      reset();
      navigate(`/meeting/${meetingId}/summary`);
    } catch {
      navigate('/dashboard');
    }
  }, [meetingId, stopLocalStream, reset, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 size={32} className="animate-spin text-brand-400 mx-auto mb-3" />
          <p className="text-slate-400">Joining meeting...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-surface-900 flex flex-col overflow-hidden">
      <MeetingTopBar meetingId={meetingId || ''} socket={socketRef.current} />

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden">
          <VideoGrid remoteStreams={remoteStreams} />
          <MeetingControls
            meetingId={meetingId || ''}
            socket={socketRef.current}
            onLeave={handleLeaveMeeting}
            onSwitchCamera={switchCamera}
          />
        </div>

        {(isChatOpen || isParticipantsOpen) && (
          <div className="w-80 border-l border-surface-600 flex flex-col animate-slide-up bg-surface-800">
            {isChatOpen && (
              <ChatPanel meetingId={meetingId || ''} socket={socketRef.current} />
            )}
            {isParticipantsOpen && <ParticipantsPanel />}
          </div>
        )}
      </div>

      {leaving && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="glass-strong rounded-2xl p-8 text-center">
            <Loader2 size={32} className="animate-spin text-brand-400 mx-auto mb-3" />
            <p className="text-white font-medium">Leaving meeting...</p>
          </div>
        </div>
      )}
    </div>
  );
}