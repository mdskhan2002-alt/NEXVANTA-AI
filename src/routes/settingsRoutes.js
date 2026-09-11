const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

/**
 * GET /api/settings
 */
router.get('/', (req, res) => {
  res.json({
    success: true,
    company: db.getCompany(),
    botConfig: db.getBotConfig(),
    systemSettings: db.getPublicSettings()
  });
});

/**
 * PUT /api/settings/business
 */
router.put('/business', requirePermission('manage_settings'), (req, res) => {
  const oldVal = db.getCompany();
  const updated = db.updateCompany(req.body);
  auditLog(req, 'BUSINESS_SETTINGS_UPDATED', 'company', null, oldVal, req.body);
  res.json({ success: true, company: updated });
});

/**
 * PUT /api/settings/system
 */
router.put('/system', requirePermission('manage_settings'), (req, res) => {
  for (const [k, v] of Object.entries(req.body)) {
    db.updateSystemSetting(k, v);
  }
  auditLog(req, 'SYSTEM_SETTINGS_UPDATED', 'system_settings', null, null, req.body);
  res.json({ success: true, systemSettings: db.getPublicSettings() });
});

/**
 * PUT /api/settings/bot
 */
router.put('/bot', requirePermission('manage_settings'), (req, res) => {
  const oldVal = db.getBotConfig();
  const updated = db.updateBotConfig(req.body);
  auditLog(req, 'BOT_SETTINGS_UPDATED', 'bot_settings', null, oldVal, req.body);
  res.json({ success: true, botConfig: updated });
});

module.exports = router;
