const express = require('express');
const router = express.Router();
const db = require('../database/db');
const whatsappCloudApi = require('../services/whatsappCloudApi');
const botFlowHandler = require('../services/botFlowHandler');
const socketManager = require('../services/socketManager');

/**
 * GET /webhook - WhatsApp Cloud API Webhook Verification
 * Meta checks this when setting up the webhook callback URL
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
 * POST /webhook - WhatsApp Cloud API Incoming Messages
 */
router.post('/', async (req, res) => {
  try {
    const body = req.body;

    if (body.object !== 'whatsapp_business_account') {
      return res.status(200).send('EVENT_RECEIVED');
    }

    const entry = body.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messages = value?.messages;

    if (!messages || messages.length === 0) {
      // Status update (sent, delivered, read)
      return res.status(200).send('EVENT_RECEIVED');
    }

    const message = messages[0];
    const fromPhone = message.from; // Customer phone number
    const messageId = message.id;
    const contacts = value?.contacts?.[0];
    const customerName = contacts?.profile?.name || '';

    // Mark message as read on WhatsApp
    await whatsappCloudApi.markAsRead(messageId);

    // Extract text content from text message or interactive reply
    let incomingText = '';
    let messageType = 'text';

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
      rawPayload: message
    });

    // 2. Notify dashboard real-time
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
        messageType: 'text'
      });

      // 6. Notify dashboard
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
