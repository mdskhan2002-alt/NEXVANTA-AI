const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

router.get('/', (req, res) => {
  const services = db.getServices();
  res.json({ success: true, count: services.length, services });
});

router.post('/', requirePermission('manage_services'), (req, res) => {
  const { name, category, nameHi, nameHinglish, shortDesc, price, duration, imageUrl, features, active } = req.body;
  if (!name) {
    return res.status(400).json({ success: false, error: 'Service name is required' });
  }

  const srv = db.addService({ name, category, nameHi, nameHinglish, shortDesc, price, duration, imageUrl, features, active });
  auditLog(req, 'SERVICE_CREATED', 'services', srv.id, null, { name, price });
  res.status(201).json({ success: true, service: srv });
});

router.put('/:id', requirePermission('manage_services'), (req, res) => {
  const updated = db.updateService(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'Service not found' });

  auditLog(req, 'SERVICE_UPDATED', 'services', req.params.id, null, req.body);
  res.json({ success: true, service: updated });
});

router.delete('/:id', requirePermission('manage_services'), (req, res) => {
  const deleted = db.deleteService(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Service not found' });

  auditLog(req, 'SERVICE_DELETED', 'services', req.params.id);
  res.json({ success: true, message: 'Service deleted successfully' });
});

module.exports = router;
