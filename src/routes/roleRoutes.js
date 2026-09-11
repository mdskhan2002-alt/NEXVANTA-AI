const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requireRole, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

// -------------------------------------------------------------
// ROLES CRUD (/api/roles)
// -------------------------------------------------------------
router.get('/', (req, res) => {
  const roles = db.getRoles();
  res.json({ success: true, count: roles.length, roles });
});

router.get('/:id', (req, res) => {
  const role = db.getRoleById(req.params.id);
  if (!role) return res.status(404).json({ success: false, error: 'Role not found' });
  res.json({ success: true, role });
});

router.post('/', requireRole('super_admin'), (req, res) => {
  const { name, slug, description, permissions } = req.body;
  if (!name || !slug) {
    return res.status(400).json({ success: false, error: 'Name and slug are required' });
  }

  const role = db.createRole({ name, slug, description, permissions });
  auditLog(req, 'ROLE_CREATED', 'roles', role.id, null, { name, slug });
  res.status(201).json({ success: true, role });
});

router.put('/:id', requireRole('super_admin'), (req, res) => {
  const oldRole = db.getRoleById(req.params.id);
  if (!oldRole) return res.status(404).json({ success: false, error: 'Role not found' });

  const updated = db.updateRole(req.params.id, req.body);
  auditLog(req, 'ROLE_UPDATED', 'roles', req.params.id, oldRole, req.body);
  res.json({ success: true, role: updated });
});

router.delete('/:id', requireRole('super_admin'), (req, res) => {
  const success = db.deleteRole(req.params.id);
  if (!success) {
    return res.status(400).json({ success: false, error: 'Cannot delete system roles (super_admin, admin, agent).' });
  }
  auditLog(req, 'ROLE_DELETED', 'roles', req.params.id);
  res.json({ success: true, message: 'Role deleted successfully.' });
});

module.exports = router;
