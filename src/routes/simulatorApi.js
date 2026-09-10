const express = require('express');
const router = express.Router();
const db = require('../database/db');
const botFlowHandler = require('../services/botFlowHandler');
const socketManager = require('../services/socketManager');

/**
 * POST /api/simulator/send
 * Simulates a customer sending a WhatsApp message to the chatbot
 */
router.post('/send', async (req, res) => {
  try {
    const { phone = '919876543210', text = '', customerName = 'Simulated Customer' } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, error: 'Text message is required' });
    }

    const cleanText = text.trim();

    // 1. Record customer message in DB
    const customerMsg = db.addMessage({
      conversationPhone: phone,
      direction: 'inbound',
      senderType: 'customer',
      text: cleanText,
      messageType: 'text'
    });

    // Notify sockets
    socketManager.emitToConversation(phone, 'new_message', customerMsg);
    socketManager.emitEvent('conversation_updated', db.getConversation(phone));
    socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

    // 2. Process via BotFlowHandler
    const botResult = await botFlowHandler.handleIncomingMessage(phone, cleanText, customerName);

    let botMsg = null;
    if (botResult && botResult.replyText) {
      // 3. Record bot reply in DB
      botMsg = db.addMessage({
        conversationPhone: phone,
        direction: 'outbound',
        senderType: 'bot',
        text: botResult.replyText,
        messageType: 'text'
      });

      socketManager.emitToConversation(phone, 'new_message', botMsg);
      socketManager.emitEvent('conversation_updated', db.getConversation(phone));
    }

    res.json({
      success: true,
      customerMessage: customerMsg,
      botReply: botMsg,
      actionTaken: botResult?.actionTaken,
      conversation: db.getConversation(phone)
    });
  } catch (err) {
    console.error('[Simulator Error]:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/simulator/reset
 * Resets a simulator conversation
 */
router.post('/reset', (req, res) => {
  const { phone = '919876543210' } = req.body;
  const conv = db.resetConversationFlow(phone);
  conv.humanAgentTakeover = false;
  db.save();

  socketManager.emitEvent('conversation_updated', conv);
  res.json({ success: true, conversation: conv });
});

module.exports = router;
