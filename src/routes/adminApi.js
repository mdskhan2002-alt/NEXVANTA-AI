const express = require('express');
const router = express.Router();
const db = require('../database/db');
const whatsappCloudApi = require('../services/whatsappCloudApi');
const socketManager = require('../services/socketManager');

// ----------------------------------------
// 1. DASHBOARD METRICS
// ----------------------------------------
router.get('/metrics', (req, res) => {
  const metrics = db.getDashboardMetrics();
  res.json({ success: true, metrics });
});

// ----------------------------------------
// 2. LEAD MANAGEMENT
// ----------------------------------------
router.get('/leads', (req, res) => {
  let leads = db.getLeads();
  const { status, q } = req.query;

  if (status && status !== 'all') {
    leads = leads.filter(l => l.status.toLowerCase() === status.toLowerCase());
  }

  if (q) {
    const term = q.toLowerCase();
    leads = leads.filter(l =>
      (l.name && l.name.toLowerCase().includes(term)) ||
      (l.businessName && l.businessName.toLowerCase().includes(term)) ||
      (l.mobile && l.mobile.includes(term)) ||
      (l.serviceRequired && l.serviceRequired.toLowerCase().includes(term))
    );
  }

  res.json({ success: true, count: leads.length, leads });
});

router.post('/leads', (req, res) => {
  const lead = db.createLead(req.body);
  socketManager.emitEvent('new_lead', lead);
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());
  res.status(201).json({ success: true, lead });
});

router.put('/leads/:id', (req, res) => {
  const updated = db.updateLead(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'Lead not found' });
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());
  res.json({ success: true, lead: updated });
});

router.delete('/leads/:id', (req, res) => {
  const deleted = db.deleteLead(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Lead not found' });
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());
  res.json({ success: true, message: 'Lead deleted successfully' });
});

// Export Leads to CSV
router.get('/leads/export/csv', (req, res) => {
  const leads = db.getLeads();

  const headers = ['Lead ID', 'Name', 'Mobile', 'Business Name', 'Service Required', 'Requirements', 'Users Count', 'Budget', 'Status', 'Date & Time', 'Notes'];
  const rows = leads.map(l => [
    `"${l.id || ''}"`,
    `"${(l.name || '').replace(/"/g, '""')}"`,
    `"${l.mobile || ''}"`,
    `"${(l.businessName || '').replace(/"/g, '""')}"`,
    `"${(l.serviceRequired || '').replace(/"/g, '""')}"`,
    `"${(l.requirements || '').replace(/"/g, '""')}"`,
    `"${l.usersCount || ''}"`,
    `"${l.budget || ''}"`,
    `"${l.status || ''}"`,
    `"${l.createdAt || ''}"`,
    `"${(l.notes || '').replace(/"/g, '""')}"`
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename=Infotech_Leads_${new Date().toISOString().slice(0, 10)}.csv`);
  res.send(csvContent);
});

// ----------------------------------------
// 3. SUPPORT TICKETS
// ----------------------------------------
router.get('/tickets', (req, res) => {
  let tickets = db.getTickets();
  const { status, q } = req.query;

  if (status && status !== 'all') {
    tickets = tickets.filter(t => t.status.toLowerCase() === status.toLowerCase());
  }

  if (q) {
    const term = q.toLowerCase();
    tickets = tickets.filter(t =>
      (t.ticketNumber && t.ticketNumber.toLowerCase().includes(term)) ||
      (t.customerName && t.customerName.toLowerCase().includes(term)) ||
      (t.customerPhone && t.customerPhone.includes(term)) ||
      (t.problemDescription && t.problemDescription.toLowerCase().includes(term))
    );
  }

  res.json({ success: true, count: tickets.length, tickets });
});

router.put('/tickets/:id', (req, res) => {
  const updated = db.updateTicket(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'Ticket not found' });
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());
  res.json({ success: true, ticket: updated });
});

router.delete('/tickets/:id', (req, res) => {
  const deleted = db.deleteTicket(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Ticket not found' });
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());
  res.json({ success: true, message: 'Ticket deleted' });
});

// ----------------------------------------
// 4. SERVICES MANAGEMENT
// ----------------------------------------
router.get('/services', (req, res) => {
  res.json({ success: true, services: db.getServices() });
});

router.post('/services', (req, res) => {
  const service = db.addService(req.body);
  res.status(201).json({ success: true, service });
});

router.put('/services/:id', (req, res) => {
  const updated = db.updateService(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'Service not found' });
  res.json({ success: true, service: updated });
});

router.delete('/services/:id', (req, res) => {
  const deleted = db.deleteService(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Service not found' });
  res.json({ success: true, message: 'Service deleted' });
});

// ----------------------------------------
// 5. PRICING MANAGEMENT
// ----------------------------------------
router.get('/pricing', (req, res) => {
  res.json({ success: true, pricing: db.getPricing() });
});

router.post('/pricing', (req, res) => {
  const plan = db.addPricing(req.body);
  res.status(201).json({ success: true, plan });
});

router.put('/pricing/:id', (req, res) => {
  const updated = db.updatePricing(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'Plan not found' });
  res.json({ success: true, plan: updated });
});

router.delete('/pricing/:id', (req, res) => {
  const deleted = db.deletePricing(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Plan not found' });
  res.json({ success: true, message: 'Plan deleted' });
});

// ----------------------------------------
// 6. FAQ MANAGEMENT
// ----------------------------------------
router.get('/faqs', (req, res) => {
  res.json({ success: true, faqs: db.getFaqs() });
});

router.post('/faqs', (req, res) => {
  const faq = db.addFaq(req.body);
  res.status(201).json({ success: true, faq });
});

router.put('/faqs/:id', (req, res) => {
  const updated = db.updateFaq(req.params.id, req.body);
  if (!updated) return res.status(404).json({ success: false, error: 'FAQ not found' });
  res.json({ success: true, faq: updated });
});

router.delete('/faqs/:id', (req, res) => {
  const deleted = db.deleteFaq(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'FAQ not found' });
  res.json({ success: true, message: 'FAQ deleted' });
});

// ----------------------------------------
// 7. CONFIG & CHATBOT SETTINGS
// ----------------------------------------
router.get('/config', (req, res) => {
  res.json({
    success: true,
    company: db.getCompany(),
    botConfig: db.getBotConfig()
  });
});

router.put('/config/company', (req, res) => {
  const company = db.updateCompany(req.body);
  res.json({ success: true, company });
});

router.put('/config/bot', (req, res) => {
  const botConfig = db.updateBotConfig(req.body);
  res.json({ success: true, botConfig });
});

// ----------------------------------------
// 8. CONVERSATIONS & LIVE AGENT TAKEOVER
// ----------------------------------------
router.get('/conversations', (req, res) => {
  const conversations = db.getAllConversations();
  res.json({ success: true, conversations });
});

router.get('/conversations/:phone/messages', (req, res) => {
  const { phone } = req.params;
  const messages = db.getMessagesByConversation(phone);
  db.markConversationRead(phone);
  res.json({ success: true, messages });
});

// Toggle Human Takeover
router.post('/conversations/:phone/takeover', (req, res) => {
  const { phone } = req.params;
  const { takeover } = req.body; // boolean

  const conv = db.updateConversation(phone, {
    humanAgentTakeover: Boolean(takeover),
    flowState: 'IDLE'
  });

  socketManager.emitEvent('conversation_updated', conv);
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

  res.json({
    success: true,
    humanAgentTakeover: conv.humanAgentTakeover,
    message: conv.humanAgentTakeover ? 'Human agent takeover activated' : 'Bot control restored'
  });
});

// Send Message as Human Agent to Customer WhatsApp
router.post('/conversations/:phone/send-message', async (req, res) => {
  const { phone } = req.params;
  const { text } = req.body;

  if (!text || !text.trim()) {
    return res.status(400).json({ success: false, error: 'Message text is required' });
  }

  // 1. Send via WhatsApp Cloud API
  const sendResult = await whatsappCloudApi.sendTextMessage(phone, text.trim());

  // 2. Save in database as agent message
  const msg = db.addMessage({
    conversationPhone: phone,
    direction: 'outbound',
    senderType: 'agent',
    text: text.trim()
  });

  // 3. Notify real-time sockets
  socketManager.emitToConversation(phone, 'new_message', msg);
  socketManager.emitEvent('conversation_updated', db.getConversation(phone));

  res.json({ success: true, message: msg, sendResult });
});

// ----------------------------------------
// 9. TEST WHATSAPP MESSAGE SENDER
// ----------------------------------------
router.post('/whatsapp/test-send', async (req, res) => {
  const { to, message } = req.body;

  if (!to || !message) {
    return res.status(400).json({ success: false, error: 'Recipient phone number and message are required' });
  }

  const result = await whatsappCloudApi.sendTextMessage(to, message);
  res.json({ success: result.success, result });
});

module.exports = router;
