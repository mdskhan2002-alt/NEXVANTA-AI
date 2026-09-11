const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

router.get('/', requirePermission('manage_agents'), (req, res) => {
  const agents = db.getAgents();
  res.json({ success: true, count: agents.length, agents });
});

router.post('/', requirePermission('manage_agents'), (req, res) => {
  const { name, email, phone, adminId, maxActiveChats, workingHours, skills } = req.body;
  if (!name) {
    return res.status(400).json({ success: false, error: 'Agent name is required' });
  }

  const agent = db.createAgent({ name, email, phone, adminId, maxActiveChats, workingHours, skills });
  auditLog(req, 'AGENT_CREATED', 'agents', agent.id, null, { name, email });
  res.status(201).json({ success: true, agent });
});

router.put('/:id', requirePermission('manage_agents'), (req, res) => {
  const updated = db.updateAgent(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'Agent not found' });

  auditLog(req, 'AGENT_UPDATED', 'agents', req.params.id, null, req.body);
  res.json({ success: true, agent: updated });
});

router.delete('/:id', requirePermission('manage_agents'), (req, res) => {
  db.deleteAgent(req.params.id);
  auditLog(req, 'AGENT_DELETED', 'agents', req.params.id);
  res.json({ success: true, message: 'Agent deleted' });
});

module.exports = router;
