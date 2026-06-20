require('dotenv').config();
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const mongoose   = require('mongoose');
const cors       = require('cors');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || 'http://localhost:5173', methods: ['GET', 'POST'] }
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',       require('./routes/auth'));
app.use('/api/meetings',   require('./routes/meetings'));
app.use('/api/ai',         require('./routes/ai'));       
app.use('/api/recordings', require('./routes/recordings'));
app.use('/api/reactions',  require('./routes/reactions'));
app.use('/api/tasks',      require('./routes/tasks'));    

app.get('/', (req, res) => res.json({ status: 'IntellMeet server running' }));

// ── Sockets ───────────────────────────────────────────────────────────────────
const reactionSocket = require('./sockets/reactionSocket');

io.on('connection', (socket) => {
  console.log('🔌 Connected:', socket.id);


  socket.on('join-room', ({ meetingId, roomId, userId, userName }) => {
    const room = meetingId || roomId;
    socket.join(room);
    socket.userId   = userId;
    socket.userName = userName;
    socket.roomId   = room;

   
    const roomSockets = io.sockets.adapter.rooms.get(room);
    const participants = [];
    if (roomSockets) {
      for (const sid of roomSockets) {
        if (sid !== socket.id) {
          const s = io.sockets.sockets.get(sid);
          if (s) participants.push({ socketId: sid, name: s.userName || 'Guest' });
        }
      }
    }
    socket.emit('room-participants', { participants });


    socket.to(room).emit('user-joined', { socketId: socket.id, name: userName || 'Guest' });
  });

  socket.on('leave-room', ({ meetingId, roomId }) => {
    const room = meetingId || roomId;
    socket.leave(room);
    socket.to(room).emit('user-left', { socketId: socket.id, name: socket.userName });
  });

  // WebRTC signaling 
  socket.on('offer', (data) => {
    const room = data.meetingId || data.roomId;
    socket.to(data.targetId || room).emit('offer', { ...data, from: socket.id });
  });

  socket.on('answer', (data) => {
    socket.to(data.targetId || data.roomId).emit('answer', { ...data, from: socket.id });
  });

  socket.on('ice-candidate', (data) => {
    socket.to(data.targetId || data.roomId).emit('ice-candidate', { ...data, from: socket.id });
  });


  socket.on('send-message', ({ meetingId, roomId, content, message, senderName, sender, messageId }) => {
    const room = meetingId || roomId;
    const msgContent = content || message;
    const msgSender  = senderName || sender || 'Guest';

    const outgoing = {
      id:         messageId || `${Date.now()}-${socket.id}`,
      meetingId:  room,
      content:    msgContent,
      senderId:   socket.id,
      senderName: msgSender,
      timestamp:  new Date().toISOString(),
    };

  
    socket.to(room).emit('receive-message', outgoing);
  });

  // Media state
  socket.on('media-state', ({ meetingId, audio, video }) => {
    socket.to(meetingId).emit('media-state', { socketId: socket.id, audio, video });
  });

  socket.on('mute-status',   (data) => socket.to(data.meetingId || data.roomId).emit('mute-status', data));
  socket.on('camera-status', (data) => socket.to(data.meetingId || data.roomId).emit('camera-status', data));

  reactionSocket(io, socket);

  socket.on('disconnect', () => {
    console.log('❌ Disconnected:', socket.id);
    if (socket.roomId) {
      socket.to(socket.roomId).emit('user-left', {
        socketId: socket.id,
        name: socket.userName || 'Guest',
      });
    }
  });
});

// ── DB + Start ────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/intellmeet')
  .then(() => console.log('✅ MongoDB connected'))
  .catch((err) => console.warn('⚠️  MongoDB not connected:', err.message));

server.listen(PORT, () => console.log(`🚀 Server on http://localhost:${PORT}`));

process.on('uncaughtException',  (err) => console.error('💥 Exception:', err.message));
process.on('unhandledRejection', (err) => console.error('💥 Rejection:', err));