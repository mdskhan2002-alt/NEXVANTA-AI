const express = require('express');
const router = express.Router();
const db = require('../database/db');
const whatsappCloudApi = require('../services/whatsappCloudApi');
const socketManager = require('../services/socketManager');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

/**
 * GET /api/conversations
 */
router.get('/', requirePermission('manage_conversations'), (req, res) => {
  const { status, q } = req.query;
  let conversations = db.getAllConversations();

  if (status && status !== 'all') {
    conversations = conversations.filter(c => c.status.toLowerCase() === status.toLowerCase());
  }

  if (q) {
    const term = q.toLowerCase();
    conversations = conversations.filter(c =>
      c.phone.includes(term) ||
      (c.name && c.name.toLowerCase().includes(term)) ||
      (c.lastMessage && c.lastMessage.toLowerCase().includes(term))
    );
  }

  res.json({ success: true, count: conversations.length, conversations });
});

/**
 * GET /api/conversations/:phone
 */
router.get('/:phone', requirePermission('manage_conversations'), (req, res) => {
  const { phone } = req.params;
  const conversation = db.getConversation(phone);
  const messages = db.getMessagesByConversation(phone);
  db.markConversationRead(phone);

  res.json({ success: true, conversation, messages });
});

/**
 * POST /api/conversations/:phone/takeover
 */
router.post('/:phone/takeover', requirePermission('manage_conversations'), (req, res) => {
  const { phone } = req.params;
  const { takeover } = req.body;

  const conv = db.updateConversation(phone, {
    humanAgentTakeover: Boolean(takeover),
    flowState: 'IDLE',
    status: takeover ? 'assigned' : 'open'
  });

  socketManager.emitEvent('conversation_updated', conv);
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());
  auditLog(req, takeover ? 'AGENT_TAKEOVER_ACTIVE' : 'BOT_CONTROL_RESTORED', 'conversations', phone);

  res.json({
    success: true,
    humanAgentTakeover: conv.humanAgentTakeover,
    status: conv.status,
    message: conv.humanAgentTakeover ? 'Human agent takeover activated' : 'Bot control restored'
  });
});

/**
 * POST /api/conversations/:phone/assign
 */
router.post('/:phone/assign', requirePermission('manage_conversations'), (req, res) => {
  const { phone } = req.params;
  const { agentId } = req.body;

  const conv = db.updateConversation(phone, {
    assignedAgentId: agentId,
    humanAgentTakeover: true,
    status: 'assigned'
  });

  const agent = db.getAgentById(agentId);
  if (agent) {
    db.createNotification({
      title: 'Conversation Assigned',
      message: `Conversation ${phone} has been assigned to you.`,
      type: 'agent_assignment',
      link: '/#livechat'
    });
  }

  socketManager.emitEvent('conversation_updated', conv);
  auditLog(req, 'CONVERSATION_ASSIGNED_TO_AGENT', 'conversations', phone, null, { agentId });

  res.json({ success: true, conversation: conv });
});

/**
 * POST /api/conversations/:phone/status
 */
router.post('/:phone/status', requirePermission('manage_conversations'), (req, res) => {
  const { phone } = req.params;
  const { status } = req.body; // 'open', 'pending', 'assigned', 'closed'

  const updates = { status };
  // If agent closes conversation, automatically resume bot!
  if (status === 'closed') {
    updates.humanAgentTakeover = false;
    updates.flowState = 'IDLE';
  }

  const conv = db.updateConversation(phone, updates);
  socketManager.emitEvent('conversation_updated', conv);
  auditLog(req, 'CONVERSATION_STATUS_CHANGED', 'conversations', phone, null, { status });

  res.json({
    success: true,
    conversation: conv,
    message: status === 'closed' ? 'Conversation closed. Automated chatbot has resumed.' : `Status updated to ${status}`
  });
});

/**
 * POST /api/conversations/:phone/send-message
 */
router.post('/:phone/send-message', requirePermission('manage_conversations'), async (req, res) => {
  const { phone } = req.params;
  const { text, mediaUrl } = req.body;

  if (!text && !mediaUrl) {
    return res.status(400).json({ success: false, error: 'Message text or mediaUrl is required' });
  }

  // Send to WhatsApp Cloud API
  const sendResult = await whatsappCloudApi.sendTextMessage(phone, text || '');

  // Record agent message in DB
  const msg = db.addMessage({
    conversationPhone: phone,
    direction: 'outbound',
    senderType: 'agent',
    text: text || '',
    mediaUrl: mediaUrl || null
  });

  socketManager.emitToConversation(phone, 'new_message', msg);
  socketManager.emitEvent('conversation_updated', db.getConversation(phone));

  res.json({ success: true, message: msg, sendResult });
});

module.exports = router;
