let ioInstance = null;

function initSocket(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    // console.log(`[Socket] Client connected: ${socket.id}`);

    socket.on('join_conversation', (phone) => {
      socket.join(`conv_${phone}`);
    });

    socket.on('leave_conversation', (phone) => {
      socket.leave(`conv_${phone}`);
    });

    socket.on('disconnect', () => {
      // console.log(`[Socket] Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

function getIO() {
  return ioInstance;
}

function emitEvent(eventName, payload) {
  if (ioInstance) {
    ioInstance.emit(eventName, payload);
  }
}

function emitToConversation(phone, eventName, payload) {
  if (ioInstance) {
    ioInstance.to(`conv_${phone}`).emit(eventName, payload);
    // Also emit general event
    ioInstance.emit(eventName, payload);
  }
}

module.exports = {
  initSocket,
  getIO,
  emitEvent,
  emitToConversation
};
