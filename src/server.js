require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');

const db = require('./database/db');
const socketManager = require('./services/socketManager');
const webhookRoutes = require('./routes/webhook');
const adminApiRoutes = require('./routes/adminApi');
const simulatorApiRoutes = require('./routes/simulatorApi');

const app = express();
const server = http.createServer(app);

// Initialize Socket.io
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});
socketManager.initSocket(io);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files from 'public'
app.use(express.static(path.join(__dirname, '../public')));

// Mount API routes
app.use('/webhook', webhookRoutes);
app.use('/api/admin', adminApiRoutes);
app.use('/api/simulator', simulatorApiRoutes);

// Health check endpoint for cloud platforms & uptime monitoring
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// Quick access redirects
app.get('/chat', (req, res) => {
  res.redirect('/#simulator');
});
app.get('/admin', (req, res) => {
  res.redirect('/#dashboard');
});

// Catch-all route to serve SPA frontend for Express 5
app.use((req, res) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/webhook')) {
    return res.status(404).json({ error: 'Endpoint not found' });
  }
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  const company = db.getCompany();
  console.log(`
============================================================
🚀 ${company.name} - WhatsApp AI Chatbot & Admin Dashboard
============================================================
📡 Server listening on: http://localhost:${PORT}
🖥️  Admin Dashboard:    http://localhost:${PORT}
📱 WhatsApp Simulator:  http://localhost:${PORT}/#simulator
🔗 Meta Webhook URL:    http://localhost:${PORT}/webhook
⚙️  Environment:         ${process.env.NODE_ENV || 'development'}
============================================================
  `);
});
