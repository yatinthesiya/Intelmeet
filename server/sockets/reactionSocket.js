const raisedHands = {};

module.exports = (io, socket) => {

  socket.on('raise-hand', ({ roomId, userId, userName }) => {
    if (!raisedHands[roomId]) raisedHands[roomId] = new Set();
    raisedHands[roomId].add(userId);
    io.to(roomId).emit('hand-raised', { userId, userName, raisedAt: new Date().toISOString() });
  });

  socket.on('lower-hand', ({ roomId, userId, userName }) => {
    if (raisedHands[roomId]) raisedHands[roomId].delete(userId);
    io.to(roomId).emit('hand-lowered', { userId, userName });
  });

  socket.on('get-raised-hands', ({ roomId }) => {
    const hands = raisedHands[roomId] ? Array.from(raisedHands[roomId]) : [];
    socket.emit('raised-hands-list', hands);
  });

  socket.on('send-reaction', ({ roomId, userId, userName, emoji }) => {
    const allowed = ['👍', '👏', '❤️', '😂', '😮', '✋'];
    if (!allowed.includes(emoji)) return;
    io.to(roomId).emit('reaction-received', { userId, userName, emoji, sentAt: new Date().toISOString() });
  });

  socket.on('recording-started', ({ roomId, hostName }) => {
    socket.to(roomId).emit('recording-alert', { message: `${hostName} started recording`, status: 'started' });
  });

  socket.on('recording-stopped', ({ roomId, hostName }) => {
    socket.to(roomId).emit('recording-alert', { message: `${hostName} stopped recording`, status: 'stopped' });
  });

  socket.on('disconnect', () => {
    for (const roomId in raisedHands) {
      raisedHands[roomId].delete(socket.userId);
    }
  });
};