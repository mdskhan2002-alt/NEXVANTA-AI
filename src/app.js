require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');

const webhookRoutes = require('./routes/webhook');
const adminApiRoutes = require('./routes/adminApi');
const simulatorApiRoutes = require('./routes/simulatorApi');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Handle Vercel rewrite headers if request path was forwarded
app.use((req, res, next) => {
  const matchedPath = req.headers['x-matched-path'] || req.headers['x-now-route-matches'];
  if (matchedPath && req.url === '/api/index.js') {
    req.url = matchedPath;
  }
  next();
});

// Serve static frontend files from 'public'
app.use(express.static(path.join(__dirname, '../public')));

// Mount API routes
app.use('/webhook', webhookRoutes);
app.use('/api/admin', adminApiRoutes);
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

const fs = require('fs');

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

// Global error handler so Lambda never crashes with FUNCTION_INVOCATION_FAILED
app.use((err, req, res, next) => {
  console.error('[Application Error]:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal Server Error', message: err.message });
  }
});

module.exports = app;

