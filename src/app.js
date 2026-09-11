require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const fs = require('fs');

// Existing Routes
const webhookRoutes = require('./routes/webhook');
const adminApiRoutes = require('./routes/adminApi');
const simulatorApiRoutes = require('./routes/simulatorApi');

// New Production Routes (Section 25)
const authRoutes = require('./routes/authRoutes');
const adminManagementRoutes = require('./routes/adminManagementRoutes');
const roleRoutes = require('./routes/roleRoutes');
const permissionRoutes = require('./routes/permissionRoutes');
const botRoutes = require('./routes/botRoutes');
const customerRoutes = require('./routes/customerRoutes');
const conversationRoutes = require('./routes/conversationRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const agentRoutes = require('./routes/agentRoutes');
const mediaRoutes = require('./routes/mediaRoutes');
const broadcastRoutes = require('./routes/broadcastRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const auditLogRoutes = require('./routes/auditLogRoutes');
const whatsappRoutes = require('./routes/whatsappRoutes');

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Handle Vercel rewrite headers if request path was forwarded
app.use((req, res, next) => {
  const matchedPath = req.headers['x-matched-path'] || req.headers['x-now-route-matches'];
  if (matchedPath && (req.url === '/api/index.js' || req.url === '/api/index' || req.url.startsWith('/api/index.js') || req.url.startsWith('/api/index?'))) {
    const queryIndex = req.url.indexOf('?');
    const queryString = queryIndex !== -1 ? req.url.slice(queryIndex) : '';
    req.url = (matchedPath.includes('?') || !queryString) ? matchedPath : `${matchedPath}${queryString}`;
  }
  next();
});

// Serve static frontend files from 'public' (including uploads)
app.use(express.static(path.join(__dirname, '../public')));

// Mount Webhook Routes (/webhook & /api/webhook)
app.use('/webhook', webhookRoutes);
app.use('/api/webhook', webhookRoutes);

// Mount All REST APIs (Section 25)
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminApiRoutes);
app.use('/api/admins', adminManagementRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/permissions', permissionRoutes);
app.use('/api/bot', botRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/messages', conversationRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/broadcasts', broadcastRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/simulator', simulatorApiRoutes);

// Health check endpoint for cloud platforms & uptime monitoring
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'production'
  });
});

// Quick access redirects
app.get('/chat', (req, res) => {
  res.redirect('/#simulator');
});
app.get('/admin', (req, res) => {
  res.redirect('/#dashboard');
});

// Catch-all route to serve SPA frontend safely
app.use((req, res) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/webhook')) {
    return res.status(404).json({ error: 'Endpoint not found' });
  }
  const indexPath = path.join(__dirname, '../public/index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(200).send('Infotech Software SMS API Server');
  }
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[Application Error]:', err);
  if (!res.headersSent) {
    res.status(err.status || 500).json({
      error: 'Internal Server Error',
      message: process.env.NODE_ENV === 'production' ? 'An unexpected server error occurred' : err.message
    });
  }
});

process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception]:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection]:', reason);
});

module.exports = app;
