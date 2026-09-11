const express = require('express');
const router = express.Router();
const axios = require('axios');
const db = require('../database/db');
const whatsappCloudApi = require('../services/whatsappCloudApi');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

/**
 * GET /api/whatsapp/config
 * Sensitive access token is masked for security
 */
router.get('/config', requirePermission('manage_whatsapp'), (req, res) => {
  const config = db.getBotConfig();
  const phoneId = config.metaPhoneNumberId || process.env.META_PHONE_NUMBER_ID || '';
  const token = config.metaAccessToken || process.env.META_ACCESS_TOKEN || '';
  const verifyToken = config.metaVerifyToken || process.env.META_VERIFY_TOKEN || 'infotech_verify_token_2026';
  const businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';

  // Mask token: EAAB...****
  let maskedToken = '';
  if (token && token.length > 8) {
    maskedToken = `${token.slice(0, 6)}...${token.slice(-4)}`;
  } else if (token) {
    maskedToken = '********';
  }

  const isConfigured = Boolean(phoneId && token && !token.startsWith('your_'));

  res.json({
    success: true,
    config: {
      phoneNumberId: phoneId,
      businessAccountId,
      verifyToken,
      hasAccessToken: Boolean(token),
      maskedAccessToken: maskedToken,
      isConfigured,
      webhookUrl: `${req.protocol}://${req.get('host')}/webhook`
    }
  });
});

/**
 * PUT /api/whatsapp/config
 */
router.put('/config', requirePermission('manage_whatsapp'), (req, res) => {
  const { phoneNumberId, accessToken, verifyToken, businessAccountId } = req.body;

  const updates = {};
  if (phoneNumberId !== undefined) updates.metaPhoneNumberId = phoneNumberId.trim();
  if (accessToken && !accessToken.includes('...')) updates.metaAccessToken = accessToken.trim();
  if (verifyToken !== undefined) updates.metaVerifyToken = verifyToken.trim();

  db.updateBotConfig(updates);

  if (businessAccountId !== undefined) {
    db.updateSystemSetting('whatsapp_business_account_id', businessAccountId.trim());
  }

  auditLog(req, 'WHATSAPP_CONFIG_UPDATED', 'whatsapp_settings', null, null, { phoneNumberId, verifyToken });

  res.json({
    success: true,
    message: 'WhatsApp Cloud API settings saved successfully.'
  });
});

/**
 * POST /api/whatsapp/test-connection
 * Check live connection against Meta Graph API
 */
router.post('/test-connection', requirePermission('manage_whatsapp'), async (req, res) => {
  const { phoneNumberId, accessToken } = whatsappCloudApi.getCredentials();

  if (!phoneNumberId || !accessToken || accessToken.startsWith('your_')) {
    return res.status(400).json({
      success: false,
      connected: false,
      message: 'WhatsApp Phone Number ID and Access Token are not configured.'
    });
  }

  try {
    const url = `https://graph.facebook.com/v19.0/${phoneNumberId}`;
    const response = await axios.get(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 8000
    });

    res.json({
      success: true,
      connected: true,
      message: 'Connection to Meta WhatsApp Cloud API verified successfully!',
      details: {
        verifiedName: response.data.verified_name || response.data.display_phone_number || 'Verified Business',
        id: response.data.id,
        codeVerificationStatus: response.data.code_verification_status || 'VERIFIED'
      }
    });
  } catch (err) {
    const errData = err.response?.data?.error || {};
    res.json({
      success: false,
      connected: false,
      message: errData.message || err.message || 'Failed to connect to Meta Graph API.',
      errorCode: errData.code
    });
  }
});

/**
 * POST /api/whatsapp/test-send
 */
router.post('/test-send', requirePermission('manage_whatsapp'), async (req, res) => {
  const { to, message } = req.body;
  if (!to || !message) {
    return res.status(400).json({ success: false, error: 'Recipient phone number and message are required' });
  }

  const result = await whatsappCloudApi.sendTextMessage(to, message);
  auditLog(req, 'WHATSAPP_TEST_MESSAGE_SENT', 'whatsapp', null, null, { to });

  res.json({ success: result.success, result });
});

/**
 * GET /api/whatsapp/business-profile
 * Retrieve Meta WhatsApp Business Profile details
 */
router.get('/business-profile', requirePermission('manage_whatsapp'), (req, res) => {
  const profile = db.getWhatsAppBusinessProfile();
  res.json({ success: true, profile });
});

/**
 * PUT /api/whatsapp/business-profile
 * Update WhatsApp Business Profile (locally and sync with Meta Graph API if active)
 */
router.put('/business-profile', requirePermission('manage_whatsapp'), async (req, res) => {
  const updated = db.updateWhatsAppBusinessProfile(req.body);
  auditLog(req, 'WHATSAPP_BUSINESS_PROFILE_UPDATED', 'whatsapp_settings', null, null, req.body);

  let metaSynced = false;
  let metaMessage = '';

  const { phoneNumberId, accessToken } = whatsappCloudApi.getCredentials();
  if (phoneNumberId && accessToken && !accessToken.startsWith('your_')) {
    try {
      const payload = {
        messaging_product: 'whatsapp',
        about: updated.about,
        address: updated.address,
        description: updated.description,
        email: updated.email,
        vertical: updated.vertical || 'SOFTWARE',
        websites: [updated.website1, updated.website2].filter(Boolean)
      };

      await axios.post(
        `https://graph.facebook.com/v19.0/${phoneNumberId}/whatsapp_business_profile`,
        payload,
        { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 8000 }
      );
      metaSynced = true;
      metaMessage = 'Profile synced with Meta WhatsApp Cloud API in real-time!';
    } catch (err) {
      const errData = err.response?.data?.error || {};
      metaMessage = `Saved in database. Meta API sync info: ${errData.message || err.message}`;
    }
  } else {
    metaMessage = 'Saved in database. (To sync with live WhatsApp, configure Meta API credentials above).';
  }

  res.json({
    success: true,
    profile: updated,
    metaSynced,
    message: metaMessage
  });
});

module.exports = router;
