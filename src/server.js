const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const db = require('./database/db');
const socketManager = require('./services/socketManager');

const server = http.createServer(app);

// Initialize Socket.io for standalone / containerized deployments
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});
socketManager.initSocket(io);

const PORT = process.env.PORT || 3000;

function startServer(port = PORT) {
  return server.listen(port, () => {
    const company = db.getCompany();
    console.log(`
============================================================
🚀 ${company.name} - WhatsApp AI Chatbot & Admin Dashboard
============================================================
📡 Server listening on: http://localhost:${port}
🖥️  Admin Dashboard:    http://localhost:${port}
📱 WhatsApp Simulator:  http://localhost:${port}/#simulator
🔗 Meta Webhook URL:    http://localhost:${port}/webhook
⚙️  Environment:         ${process.env.NODE_ENV || 'development'}
============================================================
    `);
  });
}

// Start server if executed directly
if (require.main === module) {
  startServer();
}

module.exports = { app, server, startServer };
