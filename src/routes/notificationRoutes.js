const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin } = require('../middleware/auth');

router.use(authenticateAdmin);

router.get('/', (req, res) => {
  const { unreadOnly } = req.query;
  const notifications = db.getNotifications({
    userId: req.admin.id,
    unreadOnly: unreadOnly === 'true'
  });
  const unreadCount = db.get('SELECT COUNT(*) as cnt FROM notifications WHERE is_read = 0 AND (user_id = ? OR user_id IS NULL)', [req.admin.id])?.cnt || 0;

  res.json({ success: true, count: notifications.length, unreadCount, notifications });
});

router.put('/:id/read', (req, res) => {
  db.markNotificationRead(req.params.id);
  res.json({ success: true, message: 'Notification marked as read' });
});

router.put('/mark-all-read', (req, res) => {
  db.markAllNotificationsRead(req.admin.id);
  res.json({ success: true, message: 'All notifications marked as read' });
});

module.exports = router;
