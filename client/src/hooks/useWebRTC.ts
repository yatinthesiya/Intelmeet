import { useEffect, useRef, useCallback, useState } from 'react';
import { Socket } from 'socket.io-client';
import { useMeetingStore } from '../store/meetingStore';
import toast from 'react-hot-toast';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const useWebRTC = (socketRef: React.RefObject<Socket | null>, meetingId: string, userName: string) => {
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const [, forceUpdate] = useState(0);
  const { setLocalStream, addParticipant, removeParticipant, updateParticipantMedia } = useMeetingStore();

  const initLocalStream = useCallback(async (audio = true, video = true) => {
    try {
      // Stop any existing tracks first to release the camera
      const existing = useMeetingStore.getState().localStream;
      existing?.getTracks().forEach(t => t.stop());

      const stream = await navigator.mediaDevices.getUserMedia({ audio, video });
      setLocalStream(stream);
      return stream;
    } catch (err) {
      console.warn('Could not get media:', err);
      const emptyStream = new MediaStream();
      setLocalStream(emptyStream);
      return emptyStream;
    }
  }, [setLocalStream]);

  const createPeerConnection = useCallback((targetId: string, stream: MediaStream) => {
    // Close existing peer connection if any
    const existing = peersRef.current.get(targetId);
    if (existing) {
      existing.close();
      peersRef.current.delete(targetId);
    }

    const pc = new RTCPeerConnection(ICE_SERVERS);

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.onicecandidate = (e) => {
      if (e.candidate && socketRef.current) {
        socketRef.current.emit('ice-candidate', { targetId, candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const remoteStream = e.streams[0];
      if (remoteStream) {
        remoteStreamsRef.current.set(targetId, remoteStream);
        updateParticipantMedia(targetId, true, true);
        forceUpdate(n => n + 1);
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        remoteStreamsRef.current.delete(targetId);
        forceUpdate(n => n + 1);
      }
    };

    peersRef.current.set(targetId, pc);
    return pc;
  }, [socketRef, updateParticipantMedia]);

  const initiateCall = useCallback(async (targetId: string, stream: MediaStream) => {
    const pc = createPeerConnection(targetId, stream);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socketRef.current?.emit('offer', { targetId, offer, fromName: userName });
  }, [createPeerConnection, socketRef, userName]);

  const closePeer = useCallback((socketId: string) => {
    const pc = peersRef.current.get(socketId);
    if (pc) {
      pc.close();
      peersRef.current.delete(socketId);
    }
    remoteStreamsRef.current.delete(socketId);
    removeParticipant(socketId);
    forceUpdate(n => n + 1);
  }, [removeParticipant]);

  const stopLocalStream = useCallback(() => {
    const stream = useMeetingStore.getState().localStream;
    stream?.getTracks().forEach((t) => t.stop());
    setLocalStream(null);
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
  }, [setLocalStream]);

  const switchCamera = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');

      if (videoDevices.length < 2) {
        toast.error('No second camera found');
        return;
      }

      const currentStream = useMeetingStore.getState().localStream;
      const currentTrack = currentStream?.getVideoTracks()[0];
      const currentDeviceId = currentTrack?.getSettings().deviceId;
      const nextDevice = videoDevices.find(d => d.deviceId !== currentDeviceId) || videoDevices[0];

      currentTrack?.stop();

      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: nextDevice.deviceId } },
        audio: false,
      });

      const newVideoTrack = newStream.getVideoTracks()[0];

      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find(s => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(newVideoTrack);
      }

      if (currentStream) {
        currentStream.getVideoTracks().forEach(t => currentStream.removeTrack(t));
        currentStream.addTrack(newVideoTrack);
        setLocalStream(currentStream);
      }

      toast.success('Camera switched');
    } catch (err) {
      console.error('Camera switch failed:', err);
      toast.error('Could not switch camera');
    }
  }, [setLocalStream]);

  // Attach socket listeners when socket becomes available
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const handleOffer = async ({ fromId, offer, fromName }: any) => {
      const stream = useMeetingStore.getState().localStream || new MediaStream();
      const pc = createPeerConnection(fromId, stream);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { targetId: fromId, answer });
      addParticipant({ socketId: fromId, userId: fromId, name: fromName, audio: true, video: true });
    };

    const handleAnswer = async ({ fromId, answer }: any) => {
      const pc = peersRef.current.get(fromId);
      if (pc && pc.signalingState !== 'stable') {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      }
    };

    const handleIceCandidate = async ({ fromId, candidate }: any) => {
      const pc = peersRef.current.get(fromId);
      if (pc) {
        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (e) {}
      }
    };

    const handleMediaState = ({ socketId, audio, video }: any) => {
      updateParticipantMedia(socketId, audio, video);
    };

    socket.on('offer', handleOffer);
    socket.on('answer', handleAnswer);
    socket.on('ice-candidate', handleIceCandidate);
    socket.on('participant-media-state', handleMediaState);

    return () => {
      socket.off('offer', handleOffer);
      socket.off('answer', handleAnswer);
      socket.off('ice-candidate', handleIceCandidate);
      socket.off('participant-media-state', handleMediaState);
    };
  }, [socketRef.current, createPeerConnection, addParticipant, updateParticipantMedia]);

  return {
    initLocalStream,
    initiateCall,
    closePeer,
    stopLocalStream,
    remoteStreams: remoteStreamsRef.current,
    switchCamera,
  };
};