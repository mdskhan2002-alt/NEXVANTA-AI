const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requirePermission } = require('../middleware/auth');

router.use(authenticateAdmin);

router.get('/', requirePermission('view_audit_logs'), (req, res) => {
  const { q, action, resource, page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
  const logs = db.getAuditLogs({ q, action, resource, limit: parseInt(limit, 10), offset });
  const total = db.get('SELECT COUNT(*) as cnt FROM audit_logs')?.cnt || 0;

  res.json({
    success: true,
    total,
    page: parseInt(page, 10),
    limit: parseInt(limit, 10),
    count: logs.length,
    logs
  });
});

router.get('/export/csv', requirePermission('view_audit_logs'), (req, res) => {
  const logs = db.getAuditLogs({ limit: 10000 });
  const headers = ['Log ID', 'Admin Name', 'Admin ID', 'Action', 'Resource', 'Resource ID', 'Old Value', 'New Value', 'IP Address', 'Timestamp'];

  const rows = logs.map(l => [
    `"${l.id || ''}"`,
    `"${(l.admin_name || '').replace(/"/g, '""')}"`,
    `"${l.admin_id || ''}"`,
    `"${l.action || ''}"`,
    `"${l.resource || ''}"`,
    `"${l.resource_id || ''}"`,
    `"${(l.old_value || '').replace(/"/g, '""')}"`,
    `"${(l.new_value || '').replace(/"/g, '""')}"`,
    `"${l.ip_address || ''}"`,
    `"${l.created_at || ''}"`
  ]);

  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename=AuditLogs_${new Date().toISOString().slice(0, 10)}.csv`);
  res.send(csv);
});

module.exports = router;
