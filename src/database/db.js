const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const defaultData = require('../config/defaultData');

const os = require('os');
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NOW_REGION);

const LOCAL_DATA_DIR = path.join(__dirname, '../../data');
const SERVERLESS_DATA_DIR = path.join(os.tmpdir(), 'infotech-whatsapp-bot');

const DATA_DIR = isServerless ? SERVERLESS_DATA_DIR : LOCAL_DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_FILE = path.join(__dirname, '../../data/db.json');

// Safely ensure data directory exists
try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (e) {
  // Read-only filesystem in cloud serverless
}

class Database {
  constructor() {
    this.data = {
      company: defaultData.company,
      botConfig: defaultData.botConfig,
      services: defaultData.services,
      pricing: defaultData.pricing,
      faqs: defaultData.faqs,
      leads: [],
      tickets: [],
      conversations: {},
      messages: [],
      leadCounter: 1000,
      ticketCounter: 1000
    };
    this.load();
  }

  load() {
    try {
      let raw = null;
      if (fs.existsSync(DB_FILE)) {
        raw = fs.readFileSync(DB_FILE, 'utf8');
      } else if (fs.existsSync(SEED_FILE)) {
        raw = fs.readFileSync(SEED_FILE, 'utf8');
      }

      if (raw) {
        const parsed = JSON.parse(raw);
        this.data = {
          ...this.data,
          ...parsed,
          company: parsed.company || defaultData.company,
          botConfig: { ...defaultData.botConfig, ...(parsed.botConfig || {}) },
          services: parsed.services?.length ? parsed.services : defaultData.services,
          pricing: parsed.pricing?.length ? parsed.pricing : defaultData.pricing,
          faqs: parsed.faqs?.length ? parsed.faqs : defaultData.faqs,
          leads: parsed.leads?.length ? parsed.leads : (defaultData.initialLeads || []),
          tickets: parsed.tickets?.length ? parsed.tickets : (defaultData.initialTickets || []),
          conversations: parsed.conversations || {},
          messages: parsed.messages || [],
          leadCounter: parsed.leadCounter || 1004,
          ticketCounter: parsed.ticketCounter || 1002
        };
      } else {
        this.data.leads = [...(defaultData.initialLeads || [])];
        this.data.tickets = [...(defaultData.initialTickets || [])];
        this.data.leadCounter = 1004;
        this.data.ticketCounter = 1002;
        this.save();
      }

      // Seed starter conversations if empty
      if (Object.keys(this.data.conversations).length === 0 && this.data.leads.length > 0) {
        for (const lead of this.data.leads) {
          const phone = lead.mobile.replace(/[^\d]/g, '');
          if (!phone) continue;
          this.data.conversations[phone] = {
            phone: phone,
            name: lead.name,
            language: 'en',
            flowState: 'IDLE',
            flowData: {},
            humanAgentTakeover: lead.id === 'LEAD-1004', // Sample active handover
            unreadCount: lead.id === 'LEAD-1004' ? 1 : 0,
            lastMessage: `Customer enquiry regarding ${lead.serviceRequired}`,
            lastMessageAt: lead.createdAt,
            createdAt: lead.createdAt
          };
          this.data.messages.push({
            id: `msg_seed_${lead.id}_1`,
            conversationPhone: phone,
            direction: 'inbound',
            senderType: 'customer',
            text: `Hi, I am interested in ${lead.serviceRequired}. Can you share details?`,
            messageType: 'text',
            timestamp: lead.createdAt
          });
          this.data.messages.push({
            id: `msg_seed_${lead.id}_2`,
            conversationPhone: phone,
            direction: 'outbound',
            senderType: 'bot',
            text: `Welcome to *Infotech Software SMS*! We received your enquiry for ${lead.serviceRequired}. Reference: ${lead.id}`,
            messageType: 'text',
            timestamp: lead.createdAt
          });
        }
        this.save();
      }
    } catch (err) {
      console.error('Error loading database file, initializing with defaults:', err);
      this.save();
    }
  }

  save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (_) {}
      }
      const tempPath = `${DB_FILE}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), 'utf8');
      try {
        fs.renameSync(tempPath, DB_FILE);
      } catch (renameErr) {
        // Fallback for Windows file rename lock
        fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf8');
        if (fs.existsSync(tempPath)) {
          try { fs.unlinkSync(tempPath); } catch (_) {}
        }
      }
    } catch (err) {
      console.warn('Notice: Could not persist database file to disk (operating in serverless/in-memory mode):', err.message);
    }
  }

  // ---- Company & Bot Config ----
  getCompany() {
    return this.data.company;
  }

  updateCompany(fields) {
    this.data.company = { ...this.data.company, ...fields };
    this.save();
    return this.data.company;
  }

  getBotConfig() {
    return this.data.botConfig;
  }

  updateBotConfig(fields) {
    this.data.botConfig = { ...this.data.botConfig, ...fields };
    this.save();
    return this.data.botConfig;
  }

  // ---- Services ----
  getServices() {
    return this.data.services;
  }

  getActiveServices() {
    return this.data.services.filter(s => s.active !== false);
  }

  getServiceById(id) {
    return this.data.services.find(s => s.id === id);
  }

  addService(service) {
    const newService = {
      id: service.id || `srv_${Date.now()}`,
      active: true,
      features: [],
      ...service
    };
    this.data.services.push(newService);
    this.save();
    return newService;
  }

  updateService(id, updates) {
    const index = this.data.services.findIndex(s => s.id === id);
    if (index === -1) return null;
    this.data.services[index] = { ...this.data.services[index], ...updates };
    this.save();
    return this.data.services[index];
  }

  deleteService(id) {
    const initialLen = this.data.services.length;
    this.data.services = this.data.services.filter(s => s.id !== id);
    this.save();
    return this.data.services.length < initialLen;
  }

  // ---- Pricing ----
  getPricing() {
    return this.data.pricing;
  }

  getActivePricing() {
    return this.data.pricing.filter(p => p.active !== false);
  }

  getPricingByCategory(category) {
    return this.getActivePricing().filter(p => p.category === category);
  }

  addPricing(plan) {
    const newPlan = {
      id: plan.id || `prc_${Date.now()}`,
      active: true,
      features: [],
      ...plan
    };
    this.data.pricing.push(newPlan);
    this.save();
    return newPlan;
  }

  updatePricing(id, updates) {
    const index = this.data.pricing.findIndex(p => p.id === id);
    if (index === -1) return null;
    this.data.pricing[index] = { ...this.data.pricing[index], ...updates };
    this.save();
    return this.data.pricing[index];
  }

  deletePricing(id) {
    const initialLen = this.data.pricing.length;
    this.data.pricing = this.data.pricing.filter(p => p.id !== id);
    this.save();
    return this.data.pricing.length < initialLen;
  }

  // ---- FAQs ----
  getFaqs() {
    return this.data.faqs;
  }

  addFaq(faq) {
    const newFaq = {
      id: faq.id || `faq_${Date.now()}`,
      ...faq
    };
    this.data.faqs.push(newFaq);
    this.save();
    return newFaq;
  }

  updateFaq(id, updates) {
    const index = this.data.faqs.findIndex(f => f.id === id);
    if (index === -1) return null;
    this.data.faqs[index] = { ...this.data.faqs[index], ...updates };
    this.save();
    return this.data.faqs[index];
  }

  deleteFaq(id) {
    const initialLen = this.data.faqs.length;
    this.data.faqs = this.data.faqs.filter(f => f.id !== id);
    this.save();
    return this.data.faqs.length < initialLen;
  }

  // ---- Leads ----
  getLeads() {
    return [...this.data.leads].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  getLeadById(id) {
    return this.data.leads.find(l => l.id === id);
  }

  createLead(leadData) {
    this.data.leadCounter += 1;
    const lead = {
      id: `LEAD-${this.data.leadCounter}`,
      name: leadData.name || 'Anonymous',
      mobile: leadData.mobile || '',
      businessName: leadData.businessName || '',
      serviceRequired: leadData.serviceRequired || 'General Enquiry',
      requirements: leadData.requirements || '',
      usersCount: leadData.usersCount || '',
      budget: leadData.budget || '',
      status: leadData.status || 'New', // New, Contacted, In Discussion, Converted, Lost
      notes: leadData.notes || '',
      source: leadData.source || 'whatsapp',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.data.leads.push(lead);
    this.save();
    return lead;
  }

  updateLead(id, updates) {
    const index = this.data.leads.findIndex(l => l.id === id);
    if (index === -1) return null;
    this.data.leads[index] = {
      ...this.data.leads[index],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.save();
    return this.data.leads[index];
  }

  deleteLead(id) {
    const initialLen = this.data.leads.length;
    this.data.leads = this.data.leads.filter(l => l.id !== id);
    this.save();
    return this.data.leads.length < initialLen;
  }

  // ---- Support Tickets ----
  getTickets() {
    return [...this.data.tickets].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  getTicketById(id) {
    return this.data.tickets.find(t => t.id === id || t.ticketNumber === id);
  }

  createTicket(ticketData) {
    this.data.ticketCounter += 1;
    const ticketNumber = `TICK-${this.data.ticketCounter}`;
    const ticket = {
      id: ticketNumber,
      ticketNumber: ticketNumber,
      customerName: ticketData.customerName || 'Valued Customer',
      customerPhone: ticketData.customerPhone || '',
      category: ticketData.category || 'General Support',
      problemDescription: ticketData.problemDescription || '',
      priority: ticketData.priority || 'Medium', // Low, Medium, High, Urgent
      status: ticketData.status || 'Open', // Open, In Progress, Resolved, Closed
      adminNotes: ticketData.adminNotes || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.data.tickets.push(ticket);
    this.save();
    return ticket;
  }

  updateTicket(id, updates) {
    const index = this.data.tickets.findIndex(t => t.id === id || t.ticketNumber === id);
    if (index === -1) return null;
    this.data.tickets[index] = {
      ...this.data.tickets[index],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.save();
    return this.data.tickets[index];
  }

  deleteTicket(id) {
    const initialLen = this.data.tickets.length;
    this.data.tickets = this.data.tickets.filter(t => t.id !== id && t.ticketNumber !== id);
    this.save();
    return this.data.tickets.length < initialLen;
  }

  // ---- Conversations & Session Memory ----
  getConversation(phone) {
    if (!this.data.conversations[phone]) {
      this.data.conversations[phone] = {
        phone: phone,
        name: '',
        language: 'en', // 'en', 'hi', 'hinglish'
        flowState: 'IDLE',
        flowData: {},
        humanAgentTakeover: false,
        unreadCount: 0,
        lastMessage: '',
        lastMessageAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };
      this.save();
    }
    return this.data.conversations[phone];
  }

  updateConversation(phone, updates) {
    const conv = this.getConversation(phone);
    this.data.conversations[phone] = {
      ...conv,
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.save();
    return this.data.conversations[phone];
  }

  resetConversationFlow(phone) {
    const conv = this.getConversation(phone);
    conv.flowState = 'IDLE';
    conv.flowData = {};
    this.save();
    return conv;
  }

  getAllConversations() {
    return Object.values(this.data.conversations).sort(
      (a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0)
    );
  }

  // ---- Messages ----
  addMessage({ conversationPhone, direction, senderType, text, messageType = 'text', rawPayload = null }) {
    const msg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      conversationPhone,
      direction, // 'inbound' | 'outbound'
      senderType, // 'customer' | 'bot' | 'agent'
      text,
      messageType,
      rawPayload,
      timestamp: new Date().toISOString()
    };

    this.data.messages.push(msg);

    // Update conversation summary
    const conv = this.getConversation(conversationPhone);
    conv.lastMessage = text;
    conv.lastMessageAt = msg.timestamp;
    if (direction === 'inbound') {
      conv.unreadCount = (conv.unreadCount || 0) + 1;
    }
    this.save();

    return msg;
  }

  getMessagesByConversation(phone, limit = 100) {
    return this.data.messages
      .filter(m => m.conversationPhone === phone)
      .slice(-limit);
  }

  markConversationRead(phone) {
    const conv = this.getConversation(phone);
    conv.unreadCount = 0;
    this.save();
    return conv;
  }

  // ---- Analytics & Metrics ----
  getDashboardMetrics() {
    const today = new Date().toISOString().slice(0, 10);
    const leads = this.data.leads;
    const tickets = this.data.tickets;
    const conversations = Object.values(this.data.conversations);

    const todayLeads = leads.filter(l => l.createdAt.slice(0, 10) === today).length;
    const newEnquiries = leads.filter(l => l.status === 'New').length;
    const pendingTickets = tickets.filter(t => t.status === 'Open' || t.status === 'In Progress').length;
    const totalCustomers = conversations.length;
    const humanHandovers = conversations.filter(c => c.humanAgentTakeover === true).length;

    return {
      totalCustomers,
      newEnquiries,
      todayLeads,
      pendingSupportRequests: pendingTickets,
      totalLeads: leads.length,
      totalTickets: tickets.length,
      humanHandovers,
      totalServices: this.data.services.length,
      totalPricingPlans: this.data.pricing.length
    };
  }
}

// Singleton instance
const db = new Database();
module.exports = db;
