const express = require('express');
const router = express.Router();
const db = require('../database/db');
const broadcastWorker = require('../services/broadcastWorker');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

router.get('/', requirePermission('manage_broadcasts'), (req, res) => {
  const campaigns = db.getBroadcasts();
  res.json({ success: true, count: campaigns.length, broadcasts: campaigns });
});

router.post('/', requirePermission('manage_broadcasts'), (req, res) => {
  const { campaignName, messageText, mediaUrl, targetAudience, scheduleTime } = req.body;
  if (!campaignName || !messageText) {
    return res.status(400).json({ success: false, error: 'campaignName and messageText are required' });
  }

  const campaign = db.createBroadcast({ campaignName, messageText, mediaUrl, targetAudience, scheduleTime });
  auditLog(req, 'BROADCAST_CAMPAIGN_CREATED', 'broadcasts', campaign.id, null, { campaignName, targetAudience });

  res.status(201).json({ success: true, broadcast: campaign });
});

router.get('/:id', requirePermission('manage_broadcasts'), (req, res) => {
  const campaign = db.getBroadcastById(req.params.id);
  if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });
  res.json({ success: true, broadcast: campaign });
});

router.post('/:id/start', requirePermission('manage_broadcasts'), (req, res) => {
  const campaign = db.getBroadcastById(req.params.id);
  if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });

  // Start in background
  broadcastWorker.runCampaign(req.params.id);
  auditLog(req, 'BROADCAST_CAMPAIGN_STARTED', 'broadcasts', req.params.id);

  res.json({ success: true, message: 'Broadcast campaign started', broadcast: db.getBroadcastById(req.params.id) });
});

router.post('/:id/pause', requirePermission('manage_broadcasts'), (req, res) => {
  const updated = db.updateBroadcast(req.params.id, { status: 'paused' });
  auditLog(req, 'BROADCAST_CAMPAIGN_PAUSED', 'broadcasts', req.params.id);
  res.json({ success: true, message: 'Broadcast campaign paused', broadcast: updated });
});

router.post('/:id/cancel', requirePermission('manage_broadcasts'), (req, res) => {
  const updated = db.updateBroadcast(req.params.id, { status: 'cancelled' });
  auditLog(req, 'BROADCAST_CAMPAIGN_CANCELLED', 'broadcasts', req.params.id);
  res.json({ success: true, message: 'Broadcast campaign cancelled', broadcast: updated });
});
router.put('/:id', requirePermission('manage_broadcasts'), (req, res) => {
  const existing = db.getBroadcastById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, error: 'Campaign not found' });

  const updated = db.updateBroadcast(req.params.id, req.body);
  auditLog(req, 'BROADCAST_CAMPAIGN_UPDATED', 'broadcasts', req.params.id, existing, req.body);
  res.json({ success: true, broadcast: updated, message: 'Broadcast campaign updated' });
});

router.delete('/:id', requirePermission('manage_broadcasts'), (req, res) => {
  const existing = db.getBroadcastById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, error: 'Campaign not found' });

  db.deleteBroadcast(req.params.id);
  auditLog(req, 'BROADCAST_CAMPAIGN_DELETED', 'broadcasts', req.params.id, existing, null);
  res.json({ success: true, message: 'Broadcast campaign deleted' });
});

module.exports = router;
