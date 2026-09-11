const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requireRole, auditLog } = require('../middleware/auth');

// Protect all admin management endpoints with authentication and super_admin guard
router.use(authenticateAdmin);

// -------------------------------------------------------------
// 1. ADMIN USERS MANAGEMENT (/api/admins)
// -------------------------------------------------------------
router.get('/', requireRole('super_admin'), (req, res) => {
  const admins = db.listAdmins();
  res.json({ success: true, count: admins.length, admins });
});

router.post('/', requireRole('super_admin'), (req, res) => {
  const { username, email, password, fullName, roleId, status } = req.body;

  if (!username || !email || !password || !fullName || !roleId) {
    return res.status(400).json({
      success: false,
      error: 'Missing Fields',
      message: 'username, email, password, fullName, and roleId are required.'
    });
  }

  const existingEmail = db.getAdminByEmail(email);
  if (existingEmail) {
    return res.status(409).json({ success: false, error: 'Conflict', message: 'Email is already registered.' });
  }

  const newAdmin = db.createAdmin({ username, email, password, fullName, roleId, status: status || 'active' });
  auditLog(req, 'ADMIN_CREATED', 'admins', newAdmin.id, null, { username, email, roleId });

  res.status(201).json({ success: true, admin: newAdmin });
});

router.get('/:id', requireRole('super_admin'), (req, res) => {
  const admin = db.getAdminById(req.params.id);
  if (!admin) return res.status(404).json({ success: false, error: 'Admin not found' });
  res.json({ success: true, admin });
});

router.put('/:id', requireRole('super_admin'), (req, res) => {
  const admin = db.getAdminById(req.params.id);
  if (!admin) return res.status(404).json({ success: false, error: 'Admin not found' });

  // Prevent super admin from disabling themselves
  if (req.admin.id === req.params.id && req.body.status === 'inactive') {
    return res.status(400).json({ success: false, error: 'Cannot deactivate your own super admin account.' });
  }

  const updated = db.updateAdmin(req.params.id, req.body);
  auditLog(req, 'ADMIN_UPDATED', 'admins', req.params.id, admin, req.body);

  res.json({ success: true, admin: updated });
});

router.delete('/:id', requireRole('super_admin'), (req, res) => {
  if (req.admin.id === req.params.id) {
    return res.status(400).json({ success: false, error: 'Cannot delete your own account.' });
  }

  const admin = db.getAdminById(req.params.id);
  if (!admin) return res.status(404).json({ success: false, error: 'Admin not found' });

  db.run('UPDATE admins SET deleted_at = CURRENT_TIMESTAMP, status = "inactive" WHERE id = ?', [req.params.id]);
  auditLog(req, 'ADMIN_DELETED', 'admins', req.params.id, admin, null);

  res.json({ success: true, message: 'Admin account removed successfully.' });
});

module.exports = router;
