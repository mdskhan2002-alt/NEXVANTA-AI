const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const db = require('../database/db');
const whatsappCloudApi = require('../services/whatsappCloudApi');
const botFlowHandler = require('../services/botFlowHandler');
const socketManager = require('../services/socketManager');

/**
 * Helper to verify Meta HMAC-SHA256 signature if APP_SECRET is present
 */
function verifySignature(req) {
  const appSecret = process.env.META_APP_SECRET || process.env.APP_SECRET;
  if (!appSecret) return true; // optional if not configured

  const signature = req.headers['x-hub-signature-256'];
  if (!signature) return false;

  const hmac = crypto.createHmac('sha256', appSecret);
  const rawBody = req.rawBody || JSON.stringify(req.body);
  const digest = `sha256=${hmac.update(rawBody).digest('hex')}`;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest));
}

/**
 * GET /webhook - WhatsApp Cloud API Webhook Verification
 */
router.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const config = db.getBotConfig();
  const expectedToken = config.metaVerifyToken || process.env.META_VERIFY_TOKEN || 'infotech_verify_token_2026';

  if (mode && token) {
    if (mode === 'subscribe' && token === expectedToken) {
      console.log('[Webhook Verified] Meta webhook subscription verified successfully!');
      return res.status(200).send(challenge);
    } else {
      console.warn('[Webhook Error] Verify token mismatch. Received:', token);
      return res.sendStatus(403);
    }
  }

  res.status(400).send('Invalid verification request');
});

/**
 * POST /webhook - WhatsApp Cloud API Ingestion (Messages, Statuses, Receipts)
 */
router.post('/', async (req, res) => {
  try {
    const body = req.body;

    if (!verifySignature(req)) {
      console.warn('[Webhook Warning] Invalid x-hub-signature-256 rejected.');
      return res.status(403).send('INVALID_SIGNATURE');
    }

    if (body.object !== 'whatsapp_business_account') {
      return res.status(200).send('EVENT_RECEIVED');
    }

    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;

    // 1. Handle Message Status Updates (sent, delivered, read, failed)
    const statuses = value?.statuses;
    if (statuses && statuses.length > 0) {
      for (const st of statuses) {
        const messageId = st.id;
        const status = st.status; // 'sent', 'delivered', 'read', 'failed'
        const recipientPhone = st.recipient_id;

        if (messageId && status) {
          db.run('UPDATE messages SET delivery_status = ? WHERE id = ? OR meta_message_id = ?', [status, messageId, messageId]);
          socketManager.emitEvent('message_status_updated', {
            messageId,
            status,
            recipientPhone,
            timestamp: st.timestamp
          });
        }
      }
      return res.status(200).send('EVENT_RECEIVED');
    }

    // 2. Handle Inbound Messages
    const messages = value?.messages;
    if (!messages || messages.length === 0) {
      return res.status(200).send('EVENT_RECEIVED');
    }

    const message = messages[0];
    const fromPhone = message.from;
    const messageId = message.id;
    const contacts = value?.contacts?.[0];
    const customerName = contacts?.profile?.name || '';

    // Idempotency / Deduplication (Section 14)
    if (messageId && db.isMessageProcessed(messageId)) {
      console.log(`[Webhook Duplicate] Message ${messageId} already processed. Skipping.`);
      return res.status(200).send('EVENT_RECEIVED');
    }
    if (messageId) {
      db.markMessageProcessed(messageId);
    }

    // Mark as read on WhatsApp
    await whatsappCloudApi.markAsRead(messageId);

    // Extract message content based on type
    let incomingText = '';
    let messageType = message.type || 'text';
    let mediaUrl = null;

    if (message.type === 'text') {
      incomingText = message.text?.body || '';
    } else if (message.type === 'interactive') {
      messageType = 'interactive';
      if (message.interactive?.type === 'button_reply') {
        incomingText = message.interactive.button_reply?.title || message.interactive.button_reply?.id;
      } else if (message.interactive?.type === 'list_reply') {
        incomingText = message.interactive.list_reply?.title || message.interactive.list_reply?.id;
      }
    } else if (message.type === 'button') {
      incomingText = message.button?.text || '';
    } else if (['image', 'video', 'document', 'audio'].includes(message.type)) {
      incomingText = message[message.type]?.caption || `[Received ${message.type}]`;
      mediaUrl = message[message.type]?.id || null;
    } else if (message.type === 'location') {
      incomingText = `[Location: Lat ${message.location?.latitude}, Lng ${message.location?.longitude}]`;
    } else {
      incomingText = `[Received ${message.type} message]`;
    }

    console.log(`[Inbound WhatsApp] From: ${fromPhone} (${customerName}): "${incomingText}"`);

    // 1. Record customer message in database
    const savedMsg = db.addMessage({
      conversationPhone: fromPhone,
      direction: 'inbound',
      senderType: 'customer',
      text: incomingText,
      messageType,
      mediaUrl,
      rawPayload: message
    });

    // 2. Notify dashboard in real time
    socketManager.emitToConversation(fromPhone, 'new_message', savedMsg);
    socketManager.emitEvent('conversation_updated', db.getConversation(fromPhone));
    socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

    // 3. Process via BotFlowHandler
    const botResult = await botFlowHandler.handleIncomingMessage(fromPhone, incomingText, customerName);

    if (botResult && botResult.replyText) {
      // 4. Send response back to customer via WhatsApp Cloud API
      await whatsappCloudApi.sendTextMessage(fromPhone, botResult.replyText);

      // 5. Record bot response in database
      const botSavedMsg = db.addMessage({
        conversationPhone: fromPhone,
        direction: 'outbound',
        senderType: 'bot',
        text: botResult.replyText,
        messageType: 'text',
        mediaUrl: botResult.mediaUrl || null
      });

      // 6. Real-time broadcast to dashboard
      socketManager.emitToConversation(fromPhone, 'new_message', botSavedMsg);
      socketManager.emitEvent('conversation_updated', db.getConversation(fromPhone));
    }

    return res.status(200).send('EVENT_RECEIVED');
  } catch (err) {
    console.error('[Webhook Error] Exception handling webhook payload:', err);
    return res.status(200).send('EVENT_RECEIVED');
  }
});

module.exports = router;
