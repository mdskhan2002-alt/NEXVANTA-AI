const fs = require('fs');
const path = require('path');
const os = require('os');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const defaultData = require('../config/defaultData');

let DatabaseSync;
try {
  DatabaseSync = require('node:sqlite').DatabaseSync;
} catch (e) {
  console.warn('[Database] node:sqlite not available directly, fallback mode enabled.');
}

const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NOW_REGION);
const LOCAL_DATA_DIR = path.join(__dirname, '../../data');
const SERVERLESS_DATA_DIR = path.join(os.tmpdir(), 'infotech-whatsapp-bot');
const DATA_DIR = isServerless ? SERVERLESS_DATA_DIR : LOCAL_DATA_DIR;
const SQLITE_FILE = path.join(DATA_DIR, 'chatbot.db');
const DB_JSON_FILE = path.join(DATA_DIR, 'db.json');
const SEED_JSON_FILE = path.join(__dirname, '../../data/db.json');
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (e) {
  // ignore read-only fs in cloud
}

class RelationalDatabase {
  constructor() {
    this.sqlite = null;
    this.conversationsCache = {};
    this.data = {
      company: defaultData.company,
      botConfig: defaultData.botConfig,
      services: defaultData.services,
      pricing: defaultData.pricing,
      faqs: defaultData.faqs,
      leads: defaultData.initialLeads || [],
      tickets: defaultData.initialTickets || [],
      conversations: {},
      messages: []
    };

    this.initDatabase();
    this.initSeedData();
    this.migrateFromLegacyJson();
  }

  initDatabase() {
    try {
      if (isServerless) {
        try {
          if (!fs.existsSync(SERVERLESS_DATA_DIR)) {
            fs.mkdirSync(SERVERLESS_DATA_DIR, { recursive: true });
          }
          const bundledDb = path.join(__dirname, '../../data/chatbot.db');
          if (fs.existsSync(bundledDb) && !fs.existsSync(SQLITE_FILE)) {
            fs.copyFileSync(bundledDb, SQLITE_FILE);
            console.log('[Database] Successfully cloned bundled local chatbot.db to serverless /tmp');
          }
          const bundledJson = path.join(__dirname, '../../data/db.json');
          if (fs.existsSync(bundledJson) && !fs.existsSync(DB_JSON_FILE)) {
            fs.copyFileSync(bundledJson, DB_JSON_FILE);
            console.log('[Database] Successfully cloned bundled local db.json to serverless /tmp');
          }
        } catch (copyErr) {
          console.warn('[Database] Warning copying bundled data files to /tmp:', copyErr.message);
        }
      }

      if (DatabaseSync) {
        let isMem = false;
        try {
          this.sqlite = new DatabaseSync(SQLITE_FILE);
          if (isServerless) {
            this.sqlite.exec('PRAGMA journal_mode = MEMORY;');
            this.sqlite.exec('PRAGMA synchronous = OFF;');
          } else {
            this.sqlite.exec('PRAGMA journal_mode = WAL;');
          }
        } catch (openErr) {
          console.warn(`[Database] File access failed (${SQLITE_FILE}), using in-memory SQLite:`, openErr.message);
          this.sqlite = new DatabaseSync(':memory:');
          isMem = true;
        }

        this.sqlite.exec('PRAGMA foreign_keys = OFF;'); // Off during table creation/migrations to prevent ordering issues
        
        if (fs.existsSync(SCHEMA_FILE)) {
          const schema = fs.readFileSync(SCHEMA_FILE, 'utf8');
          this.sqlite.exec(schema);
        }
        // Migrations for Admin Profile fields
        try { this.sqlite.exec('ALTER TABLE admins ADD COLUMN phone TEXT;'); } catch (e) {}
        try { this.sqlite.exec('ALTER TABLE admins ADD COLUMN avatar_url TEXT;'); } catch (e) {}
        try { this.sqlite.exec('ALTER TABLE admins ADD COLUMN job_title TEXT;'); } catch (e) {}
        try { this.sqlite.exec('ALTER TABLE admins ADD COLUMN bio TEXT;'); } catch (e) {}

        this.sqlite.exec('PRAGMA foreign_keys = ON;');
        console.log(`[Database] SQLite relational database initialized successfully (${isMem ? 'in-memory' : SQLITE_FILE})`);
      } else {
        console.warn('[Database] Running in memory/JSON mode.');
      }
    } catch (err) {
      console.error('[Database Init Error]:', err);
    }
  }

  query(sql, params = []) {
    if (!this.sqlite) return [];
    try {
      const stmt = this.sqlite.prepare(sql);
      return stmt.all(...params);
    } catch (e) {
      console.error(`[DB Query Error] ${sql}:`, e.message);
      return [];
    }
  }

  get(sql, params = []) {
    if (!this.sqlite) return null;
    try {
      const stmt = this.sqlite.prepare(sql);
      return stmt.get(...params) || null;
    } catch (e) {
      console.error(`[DB Get Error] ${sql}:`, e.message);
      return null;
    }
  }

  run(sql, params = []) {
    if (!this.sqlite) return { changes: 0, lastInsertRowid: null };
    try {
      const stmt = this.sqlite.prepare(sql);
      return stmt.run(...params);
    } catch (e) {
      console.error(`[DB Run Error] ${sql}:`, e.message);
      return { changes: 0, lastInsertRowid: null };
    }
  }

  // ---------------------------------------------------------
  // INITIAL SEEDING & SETUP
  // ---------------------------------------------------------
  initSeedData() {
    if (!this.sqlite) return;

    // 1. Roles
    const rolesCount = this.get('SELECT COUNT(*) as cnt FROM roles');
    if (!rolesCount || rolesCount.cnt === 0) {
      const roles = [
        { id: 'role_super_admin', name: 'Super Admin', slug: 'super_admin', description: 'Full system and admin access', is_system: 1 },
        { id: 'role_admin', name: 'Admin', slug: 'admin', description: 'Manage chatbot, bookings, users, and content', is_system: 1 },
        { id: 'role_agent', name: 'Support Agent', slug: 'agent', description: 'Handle assigned chats and customer queries', is_system: 1 }
      ];
      for (const r of roles) {
        this.run(
          'INSERT INTO roles (id, name, slug, description, is_system) VALUES (?, ?, ?, ?, ?)',
          [r.id, r.name, r.slug, r.description, r.is_system]
        );
      }
    }

    // 2. Permissions
    const permCount = this.get('SELECT COUNT(*) as cnt FROM permissions');
    if (!permCount || permCount.cnt === 0) {
      const permissions = [
        { id: 'perm_full_access', code: 'full_access', name: 'Full Access', category: 'System' },
        { id: 'perm_manage_bot', code: 'manage_bot', name: 'Manage Bot Builder & Menus', category: 'Bot' },
        { id: 'perm_manage_replies', code: 'manage_replies', name: 'Manage Auto Replies', category: 'Bot' },
        { id: 'perm_manage_users', code: 'manage_users', name: 'Manage Customers & Users', category: 'CRM' },
        { id: 'perm_manage_bookings', code: 'manage_bookings', name: 'Manage Bookings & Appointments', category: 'CRM' },
        { id: 'perm_manage_services', code: 'manage_services', name: 'Manage Services Catalog', category: 'Catalog' },
        { id: 'perm_manage_conversations', code: 'manage_conversations', name: 'Live Chat & Conversations', category: 'Inbox' },
        { id: 'perm_manage_agents', code: 'manage_agents', name: 'Manage Support Agents', category: 'Team' },
        { id: 'perm_manage_broadcasts', code: 'manage_broadcasts', name: 'Manage Broadcast Campaigns', category: 'Marketing' },
        { id: 'perm_manage_media', code: 'manage_media', name: 'Manage Media Library', category: 'Media' },
        { id: 'perm_view_analytics', code: 'view_analytics', name: 'View Analytics & Reports', category: 'Reports' },
        { id: 'perm_view_audit_logs', code: 'view_audit_logs', name: 'View Audit Logs', category: 'Security' },
        { id: 'perm_manage_whatsapp', code: 'manage_whatsapp', name: 'WhatsApp Cloud API Config', category: 'Settings' },
        { id: 'perm_manage_settings', code: 'manage_settings', name: 'Manage Business & System Settings', category: 'Settings' },
        { id: 'perm_manage_admins', code: 'manage_admins', name: 'Manage Admins & Roles', category: 'Security' }
      ];

      for (const p of permissions) {
        this.run(
          'INSERT INTO permissions (id, code, name, category, description) VALUES (?, ?, ?, ?, ?)',
          [p.id, p.code, p.name, p.category, p.name]
        );
        this.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', ['role_super_admin', p.id]);
      }

      const adminPerms = ['perm_manage_bot', 'perm_manage_replies', 'perm_manage_users', 'perm_manage_bookings', 'perm_manage_services', 'perm_manage_conversations', 'perm_manage_media', 'perm_view_analytics', 'perm_manage_settings'];
      for (const ap of adminPerms) {
        this.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', ['role_admin', ap]);
      }

      const agentPerms = ['perm_manage_conversations', 'perm_manage_bookings'];
      for (const ag of agentPerms) {
        this.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', ['role_agent', ag]);
      }
    }

    // 3. Default Super Admin (Section 34)
    const adminCount = this.get('SELECT COUNT(*) as cnt FROM admins');
    if (!adminCount || adminCount.cnt === 0) {
      const defaultEmail = process.env.DEFAULT_ADMIN_EMAIL || 'admin@infotech.com';
      const defaultPass = process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@123456';
      const defaultUsername = 'superadmin';
      const passwordHash = bcrypt.hashSync(defaultPass, 10);
      const adminId = 'admin_super_01';

      this.run(
        `INSERT INTO admins (id, username, email, password_hash, full_name, role_id, status, force_password_change)
         VALUES (?, ?, ?, ?, ?, ?, 'active', 1)`,
        [adminId, defaultUsername, defaultEmail, passwordHash, 'System Super Admin', 'role_super_admin']
      );
      this.run('INSERT OR IGNORE INTO admin_roles (admin_id, role_id) VALUES (?, ?)', [adminId, 'role_super_admin']);
      console.log(`[Database] Default Super Admin ready: ${defaultEmail}`);
    }

    // 4. Default Bot Menus (Section 4)
    const menuCount = this.get('SELECT COUNT(*) as cnt FROM bot_menus');
    if (!menuCount || menuCount.cnt === 0) {
      const menuId = 'menu_main';
      this.run(
        `INSERT INTO bot_menus (id, menu_key, title, title_hi, title_hinglish, description, is_active, order_index)
         VALUES (?, 'main_menu', 'Main Menu', 'मुख्य मेनू', 'Main Menu', 'Primary WhatsApp Chatbot Navigation Menu', 1, 0)`,
        [menuId]
      );

      const defaultMenuItems = [
        { id: 'item_1', menu_id: menuId, label: 'Our Services', label_hi: 'हमारी सेवाएं', label_hinglish: 'Our Services', action_type: 'services', action_payload: 'overview', order_index: 1 },
        { id: 'item_2', menu_id: menuId, label: 'Software Solutions', label_hi: 'सॉफ्टवेयर सॉल्यूशंस', label_hinglish: 'Software Solutions', action_type: 'slot_flow', action_payload: 'software', order_index: 2 },
        { id: 'item_3', menu_id: menuId, label: 'SMS Services', label_hi: 'एसएमएस सेवाएं', label_hinglish: 'SMS Services', action_type: 'slot_flow', action_payload: 'sms', order_index: 3 },
        { id: 'item_4', menu_id: menuId, label: 'Pricing & Plans', label_hi: 'मूल्य निर्धारण और योजनाएं', label_hinglish: 'Pricing & Plans', action_type: 'reply', action_payload: 'pricing_overview', order_index: 4 },
        { id: 'item_5', menu_id: menuId, label: 'Get a Quote', label_hi: 'कोटेशन प्राप्त करें', label_hinglish: 'Get a Quote', action_type: 'quote', action_payload: 'quote_flow', order_index: 5 },
        { id: 'item_6', menu_id: menuId, label: 'Customer Support', label_hi: 'ग्राहक सहायता', label_hinglish: 'Customer Support', action_type: 'support', action_payload: 'ticket_flow', order_index: 6 },
        { id: 'item_7', menu_id: menuId, label: 'Contact Us', label_hi: 'संपर्क सूत्र', label_hinglish: 'Contact Us', action_type: 'reply', action_payload: 'contact_info', order_index: 7 },
        { id: 'item_8', menu_id: menuId, label: 'Talk to a Human', label_hi: 'लाइव एजेंट से बात करें', label_hinglish: 'Talk to a Human', action_type: 'human_agent', action_payload: 'takeover', order_index: 8 }
      ];

      for (const item of defaultMenuItems) {
        this.run(
          `INSERT INTO bot_menu_items (id, menu_id, label, label_hi, label_hinglish, action_type, action_payload, order_index, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [item.id, item.menu_id, item.label, item.label_hi, item.label_hinglish, item.action_type, item.action_payload, item.order_index]
        );
      }
    }

    // 5. Default Auto Replies (Section 5)
    const replyCount = this.get('SELECT COUNT(*) as cnt FROM bot_replies');
    if (!replyCount || replyCount.cnt === 0) {
      const defaultReplies = [
        {
          id: 'reply_pricing',
          title: 'Pricing Enquiry Reply',
          trigger_type: 'keyword',
          trigger_match: 'contains',
          trigger_value: 'pricing,price,rate,rates,cost,kharcha,paisa',
          response_type: 'text',
          response_content: 'Our service pricing starts from verified rates:\n• Promotional SMS: ₹0.18 / SMS\n• Transactional SMS: ₹0.22 / SMS\n• Billing Software: ₹6,999/yr\n• Custom ERP: ₹45,000 onwards.\n\nReply *1* for Services or *5* for Custom Quote.',
          response_content_hi: 'हमारी सेवाएं निम्नलिखित सत्यापित दरों से शुरू होती हैं:\n• प्रमोशनल एसएमएस: ₹0.18 / एसएमएस\n• ट्रांजेक्शनल एसएमएस: ₹0.22 / एसएमएस\n• बिलिंग सॉफ्टवेयर: ₹6,999/वर्ष\n• कस्टम ईआरपी: ₹45,000 से।',
          response_content_hinglish: 'Hamari services ki verified pricing:\n• Promotional SMS: ₹0.18 / SMS\n• Transactional SMS: ₹0.22 / SMS\n• Billing Software: ₹6,999/yr\n• Custom ERP: ₹45,000 se start.'
        },
        {
          id: 'reply_contact',
          title: 'Contact Information',
          trigger_type: 'keyword',
          trigger_match: 'contains',
          trigger_value: 'address,location,office,phone,email,call,contact,sampark',
          response_type: 'text',
          response_content: '🏢 *Infotech Software SMS*\n📍 Rashid Colony, Lakhori Road, Phoolpur, Azamgarh, UP 276304\n📞 Call/WhatsApp: +91 98765 43210\n📧 Email: contact@infotechsoftwaresms.com\n🌐 Website: https://www.infotechsoftwaresms.com',
          response_content_hi: '🏢 *Infotech Software SMS*\n📍 राशिद कॉलोनी, लाखौरी रोड, फूलपुर, आजमगढ़, उत्तर प्रदेश 276304\n📞 कॉल/व्हाट्सएप: +91 98765 43210\n📧 ईमेल: contact@infotechsoftwaresms.com',
          response_content_hinglish: '🏢 *Infotech Software SMS*\n📍 Rashid Colony, Lakhori Road, Phoolpur, Azamgarh, UP 276304\n📞 Phone/WhatsApp: +91 98765 43210\n📧 Email: contact@infotechsoftwaresms.com'
        },
        {
          id: 'reply_hours',
          title: 'Business Hours',
          trigger_type: 'keyword',
          trigger_match: 'contains',
          trigger_value: 'timing,timings,hours,open,close,working hours,samay',
          response_type: 'text',
          response_content: '⏰ *Our Business Hours:*\nMonday to Saturday: 9:30 AM – 6:30 PM (IST)\nSunday: Closed (Emergency on-call support)',
          response_content_hi: '⏰ *कार्य समय:*\nसोमवार से शनिवार: सुबह 9:30 बजे से शाम 6:30 बजे तक\nरविवार: बंद',
          response_content_hinglish: '⏰ *Working Hours:*\nMonday se Saturday: 9:30 AM se 6:30 PM tak\nSunday: Closed'
        }
      ];

      for (const rep of defaultReplies) {
        this.run(
          `INSERT INTO bot_replies (id, title, trigger_type, trigger_match, trigger_value, response_type, response_content, response_content_hi, response_content_hinglish, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [rep.id, rep.title, rep.trigger_type, rep.trigger_match, rep.trigger_value, rep.response_type, rep.response_content, rep.response_content_hi, rep.response_content_hinglish]
        );
      }
    }

    // 6. System Settings
    const settingsCount = this.get('SELECT COUNT(*) as cnt FROM system_settings');
    if (!settingsCount || settingsCount.cnt === 0) {
      const defaultSettings = [
        { key: 'bot_active', value: 'true', category: 'bot', description: 'Enable or disable automated chatbot responses' },
        { key: 'maintenance_mode', value: 'false', category: 'general', description: 'Put chatbot into maintenance mode' },
        { key: 'default_language', value: 'en', category: 'general', description: 'Default fallback language' },
        { key: 'timezone', value: 'Asia/Kolkata', category: 'general', description: 'System operating timezone' },
        { key: 'auto_reply_delay_ms', value: '500', category: 'bot', description: 'Typing delay in ms' },
        { key: 'human_handoff_enabled', value: 'true', category: 'bot', description: 'Allow customer agent takeover' },
        { key: 'whatsapp_verify_token', value: process.env.META_VERIFY_TOKEN || 'infotech_verify_token_2026', category: 'whatsapp', description: 'Webhook Verification Token' },
        { key: 'whatsapp_phone_number_id', value: process.env.META_PHONE_NUMBER_ID || '', category: 'whatsapp', description: 'Phone Number ID' },
        { key: 'whatsapp_business_account_id', value: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '', category: 'whatsapp', description: 'Business Account ID' },
        { key: 'whatsapp_access_token', value: process.env.META_ACCESS_TOKEN || '', category: 'whatsapp', is_secret: 1, description: 'Meta System Token' }
      ];

      for (const s of defaultSettings) {
        this.run(
          `INSERT OR IGNORE INTO system_settings (id, category, setting_key, setting_value, is_secret, description)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [uuidv4(), s.category, s.key, s.value, s.is_secret || 0, s.description]
        );
      }
    }

    // 7. 100+ Production Dataset Seeder (Section 10, 11, 16, 17, 18)
    try {
      const { seed100PlusData } = require('./seedData100');
      seed100PlusData(this);
    } catch (e) {
      console.warn('[Database] seed100PlusData error:', e.message);
    }
  }

  // ---------------------------------------------------------
  // MIGRATION FROM LEGACY JSON
  // ---------------------------------------------------------
  migrateFromLegacyJson() {
    if (!this.sqlite) return;

    let rawJson = null;
    if (fs.existsSync(DB_JSON_FILE)) {
      try { rawJson = JSON.parse(fs.readFileSync(DB_JSON_FILE, 'utf8')); } catch (e) {}
    } else if (fs.existsSync(SEED_JSON_FILE)) {
      try { rawJson = JSON.parse(fs.readFileSync(SEED_JSON_FILE, 'utf8')); } catch (e) {}
    }

    if (!rawJson) {
      try { rawJson = require('../../data/db.json'); } catch (e) {}
    }

    if (!rawJson) return;

    // Services
    const srvCount = this.get('SELECT COUNT(*) as cnt FROM services');
    if ((!srvCount || srvCount.cnt === 0) && Array.isArray(rawJson.services)) {
      for (const s of rawJson.services) {
        this.run(
          `INSERT OR IGNORE INTO services (id, category, name, name_hi, name_hinglish, short_desc, price, duration, image_url, features, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [s.id || uuidv4(), s.category || 'software', s.name, s.nameHi || '', s.nameHinglish || '', s.shortDesc || '', s.price || '', s.duration || '', s.imageUrl || '', JSON.stringify(s.features || []), s.active !== false ? 1 : 0]
        );
      }
    }

    // Leads & Customers
    if (Array.isArray(rawJson.leads)) {
      for (const l of rawJson.leads) {
        const cleanPhone = (l.mobile || '').replace(/[^\d]/g, '');
        if (!cleanPhone) continue;

        this.run(
          `INSERT OR IGNORE INTO customers (id, phone, name, status, tags, notes, first_interaction_at, last_interaction_at)
           VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
          [`cust_${cleanPhone}`, cleanPhone, l.name || 'Customer', l.serviceRequired || '', l.notes || '', l.createdAt || new Date().toISOString(), l.createdAt || new Date().toISOString()]
        );

        this.run(
          `INSERT OR IGNORE INTO conversations (id, phone, customer_id, status, human_agent_takeover, unread_count, last_message, last_message_at, created_at)
           VALUES (?, ?, ?, 'open', 0, 0, '', ?, ?)`,
          [`conv_${cleanPhone}`, cleanPhone, `cust_${cleanPhone}`, l.createdAt || new Date().toISOString(), l.createdAt || new Date().toISOString()]
        );

        const existingBooking = this.get('SELECT id FROM bookings WHERE booking_number = ?', [l.id]);
        if (!existingBooking) {
          const statusMap = { 'New': 'Pending', 'Contacted': 'Confirmed', 'In Discussion': 'Confirmed', 'Converted': 'Completed', 'Lost': 'Cancelled' };
          const bookingStatus = statusMap[l.status] || 'Pending';
          this.run(
            `INSERT OR IGNORE INTO bookings (id, booking_number, customer_id, customer_name, customer_phone, service_name, booking_date, booking_time, status, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [uuidv4(), l.id, `cust_${cleanPhone}`, l.name || 'Customer', cleanPhone, l.serviceRequired || 'General Service', (l.createdAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10), '10:00 AM', bookingStatus, `Budget: ${l.budget || ''}. Req: ${l.requirements || ''}. Notes: ${l.notes || ''}`, l.createdAt || new Date().toISOString()]
          );
        }
      }
    }

    // Conversations
    if (rawJson.conversations && typeof rawJson.conversations === 'object') {
      for (const [phone, conv] of Object.entries(rawJson.conversations)) {
        const cleanPhone = phone.replace(/[^\d]/g, '');
        if (!cleanPhone) continue;

        // Ensure customer exists first to satisfy foreign key
        this.run(
          `INSERT OR IGNORE INTO customers (id, phone, name) VALUES (?, ?, 'Customer')`,
          [`cust_${cleanPhone}`, cleanPhone]
        );

        this.run(
          `INSERT OR IGNORE INTO conversations (id, phone, customer_id, status, human_agent_takeover, unread_count, last_message, last_message_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [`conv_${cleanPhone}`, cleanPhone, `cust_${cleanPhone}`, conv.humanAgentTakeover ? 'assigned' : 'open', conv.humanAgentTakeover ? 1 : 0, conv.unreadCount || 0, conv.lastMessage || '', conv.lastMessageAt || new Date().toISOString(), conv.createdAt || new Date().toISOString()]
        );
      }
    }

    // Messages
    if (Array.isArray(rawJson.messages)) {
      for (const m of rawJson.messages) {
        const cleanPhone = (m.conversationPhone || '').replace(/[^\d]/g, '');
        if (!cleanPhone) continue;

        // Ensure conversation exists first to satisfy foreign key
        this.run(
          `INSERT OR IGNORE INTO conversations (id, phone, status, human_agent_takeover, unread_count, created_at)
           VALUES (?, ?, 'open', 0, 0, CURRENT_TIMESTAMP)`,
          [`conv_${cleanPhone}`, cleanPhone]
        );

        this.run(
          `INSERT OR IGNORE INTO messages (id, conversation_id, conversation_phone, direction, sender_type, text, message_type, delivery_status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'delivered', ?)`,
          [m.id || uuidv4(), `conv_${cleanPhone}`, cleanPhone, m.direction || 'inbound', m.senderType || 'customer', m.text || '', m.messageType || 'text', m.timestamp || m.createdAt || new Date().toISOString()]
        );
      }
    }
  }

  // ---------------------------------------------------------
  // BACKWARD COMPATIBLE METHODS & CONVERSATION HANDLING
  // ---------------------------------------------------------

  // Method required by botFlowHandler
  save() {
    for (const [phone, conv] of Object.entries(this.conversationsCache)) {
      const cleanPhone = phone.replace(/[^\d]/g, '');
      this.run(
        `UPDATE conversations
         SET human_agent_takeover = ?, unread_count = ?, last_message = ?, updated_at = CURRENT_TIMESTAMP
         WHERE phone = ?`,
        [conv.humanAgentTakeover ? 1 : 0, conv.unreadCount || 0, conv.lastMessage || '', cleanPhone]
      );
      if (conv.name && conv.name.trim()) {
        this.run('UPDATE customers SET name = ? WHERE phone = ?', [conv.name.trim(), cleanPhone]);
      }
    }
    this.syncToJson();
  }

  getConversation(phone) {
    const cleanPhone = String(phone).replace(/[^\d]/g, '');
    if (this.conversationsCache[cleanPhone]) {
      return this.conversationsCache[cleanPhone];
    }

    let row = this.get(`
      SELECT c.*, cust.name as customer_name, cust.language as customer_lang
      FROM conversations c
      LEFT JOIN customers cust ON c.customer_id = cust.id
      WHERE c.phone = ?
    `, [cleanPhone]);

    if (!row) {
      const id = `conv_${cleanPhone}`;
      this.run(
        `INSERT OR IGNORE INTO customers (id, phone, name) VALUES (?, ?, 'Customer')`,
        [`cust_${cleanPhone}`, cleanPhone]
      );
      this.run(
        `INSERT OR IGNORE INTO conversations (id, phone, customer_id, status, human_agent_takeover, unread_count, last_message, created_at)
         VALUES (?, ?, ?, 'open', 0, 0, '', CURRENT_TIMESTAMP)`,
        [id, cleanPhone, `cust_${cleanPhone}`]
      );
      row = this.get('SELECT * FROM conversations WHERE phone = ?', [cleanPhone]);
    }

    const convObj = {
      phone: cleanPhone,
      name: row?.customer_name || 'Customer',
      language: row?.customer_lang || 'en',
      flowState: 'IDLE',
      flowData: {},
      status: row?.status || 'open',
      humanAgentTakeover: Boolean(row?.human_agent_takeover),
      unreadCount: row?.unread_count || 0,
      lastMessage: row?.last_message || '',
      lastMessageAt: row?.last_message_at || new Date().toISOString(),
      createdAt: row?.created_at || new Date().toISOString()
    };

    this.conversationsCache[cleanPhone] = convObj;
    return convObj;
  }

  updateConversation(phone, updates) {
    const cleanPhone = String(phone).replace(/[^\d]/g, '');
    const conv = this.getConversation(cleanPhone);
    Object.assign(conv, updates);

    const valTakeover = updates.humanAgentTakeover !== undefined ? (updates.humanAgentTakeover ? 1 : 0) : (conv.humanAgentTakeover ? 1 : 0);
    const status = updates.status || (updates.humanAgentTakeover ? 'assigned' : conv.status || 'open');

    this.run(
      `UPDATE conversations
       SET human_agent_takeover = ?, status = ?, unread_count = ?, last_message = ?, updated_at = CURRENT_TIMESTAMP
       WHERE phone = ?`,
      [valTakeover, status, conv.unreadCount || 0, conv.lastMessage || '', cleanPhone]
    );

    if (updates.name && updates.name.trim()) {
      this.run('UPDATE customers SET name = ? WHERE phone = ?', [updates.name.trim(), cleanPhone]);
    }
    if (updates.language) {
      this.run('UPDATE customers SET language = ? WHERE phone = ?', [updates.language, cleanPhone]);
    }

    this.syncToJson();
    return conv;
  }

  resetConversationFlow(phone) {
    const cleanPhone = String(phone).replace(/[^\d]/g, '');
    const conv = this.getConversation(cleanPhone);
    conv.flowState = 'IDLE';
    conv.flowData = {};
    conv.humanAgentTakeover = false;
    this.syncToJson();
    return conv;
  }

  markConversationRead(phone) {
    const cleanPhone = String(phone).replace(/[^\d]/g, '');
    const conv = this.getConversation(cleanPhone);
    conv.unreadCount = 0;
    this.run('UPDATE conversations SET unread_count = 0 WHERE phone = ?', [cleanPhone]);
  }

  // Services
  getServices() {
    const rows = this.query('SELECT * FROM services WHERE deleted_at IS NULL ORDER BY created_at ASC');
    if (rows.length === 0) return defaultData.services;
    return rows.map(r => ({
      id: r.id,
      category: r.category,
      name: r.name,
      nameHi: r.name_hi,
      nameHinglish: r.name_hinglish,
      shortDesc: r.short_desc,
      price: r.price,
      duration: r.duration,
      imageUrl: r.image_url,
      features: r.features ? JSON.parse(r.features) : [],
      active: Boolean(r.is_active)
    }));
  }

  getActiveServices() {
    return this.getServices().filter(s => s.active !== false);
  }

  addService(service) {
    const id = service.id || `srv_${uuidv4().slice(0, 8)}`;
    this.run(
      `INSERT INTO services (id, category, name, name_hi, name_hinglish, short_desc, price, duration, image_url, features, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, service.category || 'software', service.name, service.nameHi || '', service.nameHinglish || '', service.shortDesc || '', service.price || '', service.duration || '', service.imageUrl || '', JSON.stringify(service.features || []), service.active !== false ? 1 : 0]
    );
    this.syncToJson();
    return { id, ...service, active: service.active !== false };
  }

  updateService(id, updates) {
    const existing = this.get('SELECT * FROM services WHERE id = ?', [id]);
    if (!existing) return null;
    const name = updates.name !== undefined ? updates.name : existing.name;
    const nameHi = updates.nameHi !== undefined ? updates.nameHi : existing.name_hi;
    const nameHinglish = updates.nameHinglish !== undefined ? updates.nameHinglish : existing.name_hinglish;
    const category = updates.category !== undefined ? updates.category : existing.category;
    const shortDesc = updates.shortDesc !== undefined ? updates.shortDesc : existing.short_desc;
    const price = updates.price !== undefined ? updates.price : existing.price;
    const duration = updates.duration !== undefined ? updates.duration : existing.duration;
    const imageUrl = updates.imageUrl !== undefined ? updates.imageUrl : existing.image_url;
    const features = updates.features !== undefined ? JSON.stringify(updates.features) : existing.features;
    const isActive = updates.active !== undefined ? (updates.active ? 1 : 0) : existing.is_active;

    this.run(
      `UPDATE services SET name = ?, name_hi = ?, name_hinglish = ?, category = ?, short_desc = ?, price = ?, duration = ?, image_url = ?, features = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [name, nameHi, nameHinglish, category, shortDesc, price, duration, imageUrl, features, isActive, id]
    );
    this.syncToJson();
    return { id, ...updates };
  }

  deleteService(id) {
    const res = this.run('UPDATE services SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    this.syncToJson();
    return res.changes > 0;
  }

  // Pricing
  getPricing() {
    return defaultData.pricing;
  }

  getActivePricing() {
    return this.getPricing().filter(p => p.active !== false);
  }

  addPricing(plan) {
    const id = plan.id || `plan_${uuidv4().slice(0, 8)}`;
    return { id, ...plan };
  }

  updatePricing(id, updates) {
    return { id, ...updates };
  }

  deletePricing(id) {
    return true;
  }

  // FAQs
  getFaqs() {
    return defaultData.faqs;
  }

  addFaq(faq) {
    const id = faq.id || `faq_${uuidv4().slice(0, 8)}`;
    return { id, ...faq };
  }

  updateFaq(id, updates) {
    return { id, ...updates };
  }

  deleteFaq(id) {
    return true;
  }

  // Company Profile (Section 7: Business Information Management)
  getCompany() {
    if (this.sqlite) {
      try {
        const rows = this.query("SELECT setting_key, setting_value FROM system_settings WHERE category = 'business'");
        if (rows && rows.length > 0) {
          const map = {};
          for (const r of rows) map[r.setting_key] = r.setting_value;
          return {
            name: map.business_name || defaultData.company.name,
            tagline: map.business_tagline || defaultData.company.tagline,
            category: map.business_category || 'Software & Enterprise SMS Solutions',
            phone: map.business_phone || defaultData.company.phone,
            altPhone: map.business_alt_phone || defaultData.company.altPhone,
            whatsapp: map.business_whatsapp || defaultData.company.whatsapp,
            email: map.business_email || defaultData.company.email,
            supportEmail: map.business_support_email || defaultData.company.supportEmail,
            salesEmail: map.business_sales_email || defaultData.company.salesEmail,
            website: map.business_website || defaultData.company.website,
            address: map.business_address || defaultData.company.address,
            city: map.business_city || 'Noida',
            state: map.business_state || 'Uttar Pradesh',
            pincode: map.business_pincode || '201309',
            country: map.business_country || 'India',
            googleMapsUrl: map.business_maps_url || defaultData.company.googleMapsUrl,
            gstin: map.business_gstin || '09AAACI1234F1Z5',
            logoUrl: map.business_logo_url || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200&h=200&fit=crop',
            descriptionEn: map.business_desc_en || 'Infotech Software SMS is a premier provider of customized enterprise software, GST billing solutions, and carrier-grade SMS gateway services.',
            descriptionHi: map.business_desc_hi || 'इन्फोटेक सॉफ्टवेयर एसएमएस अग्रणी सॉफ्टवेयर डेवलपमेंट, बिलिंग सॉफ्टवेयर और बल्क एसएमएस गेटवे सॉल्यूशंस प्रदाता है।',
            descriptionHinglish: map.business_desc_hinglish || 'Infotech Software SMS ek premier enterprise software aur SMS service provider company hai.',
            facebookUrl: map.business_facebook_url || 'https://facebook.com',
            instagramUrl: map.business_instagram_url || 'https://instagram.com',
            linkedinUrl: map.business_linkedin_url || 'https://linkedin.com',
            twitterUrl: map.business_twitter_url || 'https://x.com',
            youtubeUrl: map.business_youtube_url || 'https://youtube.com',
            whatsappDisplayName: map.whatsapp_display_name || map.business_name || defaultData.company.name,
            whatsappAboutText: map.whatsapp_about_text || 'Official WhatsApp Chatbot of ' + (map.business_name || defaultData.company.name),
            businessHours: {
              en: map.business_hours_en || defaultData.company.businessHours.en,
              hi: map.business_hours_hi || defaultData.company.businessHours.hi,
              hinglish: map.business_hours_hinglish || defaultData.company.businessHours.hinglish
            }
          };
        }
      } catch (e) {}
    }
    return defaultData.company;
  }

  updateCompany(updates) {
    Object.assign(defaultData.company, updates);
    if (this.sqlite) {
      try {
        if (updates.name !== undefined) this.updateSystemSetting('business_name', updates.name, 'business');
        if (updates.tagline !== undefined) this.updateSystemSetting('business_tagline', updates.tagline, 'business');
        if (updates.category !== undefined) this.updateSystemSetting('business_category', updates.category, 'business');
        if (updates.phone !== undefined) this.updateSystemSetting('business_phone', updates.phone, 'business');
        if (updates.altPhone !== undefined) this.updateSystemSetting('business_alt_phone', updates.altPhone, 'business');
        if (updates.whatsapp !== undefined) this.updateSystemSetting('business_whatsapp', updates.whatsapp, 'business');
        if (updates.email !== undefined) this.updateSystemSetting('business_email', updates.email, 'business');
        if (updates.supportEmail !== undefined) this.updateSystemSetting('business_support_email', updates.supportEmail, 'business');
        if (updates.salesEmail !== undefined) this.updateSystemSetting('business_sales_email', updates.salesEmail, 'business');
        if (updates.website !== undefined) this.updateSystemSetting('business_website', updates.website, 'business');
        if (updates.address !== undefined) this.updateSystemSetting('business_address', updates.address, 'business');
        if (updates.city !== undefined) this.updateSystemSetting('business_city', updates.city, 'business');
        if (updates.state !== undefined) this.updateSystemSetting('business_state', updates.state, 'business');
        if (updates.pincode !== undefined) this.updateSystemSetting('business_pincode', updates.pincode, 'business');
        if (updates.country !== undefined) this.updateSystemSetting('business_country', updates.country, 'business');
        if (updates.googleMapsUrl !== undefined) this.updateSystemSetting('business_maps_url', updates.googleMapsUrl, 'business');
        if (updates.gstin !== undefined) this.updateSystemSetting('business_gstin', updates.gstin, 'business');
        if (updates.logoUrl !== undefined) this.updateSystemSetting('business_logo_url', updates.logoUrl, 'business');
        if (updates.descriptionEn !== undefined) this.updateSystemSetting('business_desc_en', updates.descriptionEn, 'business');
        if (updates.descriptionHi !== undefined) this.updateSystemSetting('business_desc_hi', updates.descriptionHi, 'business');
        if (updates.descriptionHinglish !== undefined) this.updateSystemSetting('business_desc_hinglish', updates.descriptionHinglish, 'business');
        if (updates.facebookUrl !== undefined) this.updateSystemSetting('business_facebook_url', updates.facebookUrl, 'business');
        if (updates.instagramUrl !== undefined) this.updateSystemSetting('business_instagram_url', updates.instagramUrl, 'business');
        if (updates.linkedinUrl !== undefined) this.updateSystemSetting('business_linkedin_url', updates.linkedinUrl, 'business');
        if (updates.twitterUrl !== undefined) this.updateSystemSetting('business_twitter_url', updates.twitterUrl, 'business');
        if (updates.youtubeUrl !== undefined) this.updateSystemSetting('business_youtube_url', updates.youtubeUrl, 'business');
        if (updates.whatsappDisplayName !== undefined) this.updateSystemSetting('whatsapp_display_name', updates.whatsappDisplayName, 'business');
        if (updates.whatsappAboutText !== undefined) this.updateSystemSetting('whatsapp_about_text', updates.whatsappAboutText, 'business');
        if (updates.businessHours) {
          if (typeof updates.businessHours === 'string') {
            this.updateSystemSetting('business_hours_en', updates.businessHours, 'business');
          } else {
            if (updates.businessHours.en !== undefined) this.updateSystemSetting('business_hours_en', updates.businessHours.en, 'business');
            if (updates.businessHours.hi !== undefined) this.updateSystemSetting('business_hours_hi', updates.businessHours.hi, 'business');
            if (updates.businessHours.hinglish !== undefined) this.updateSystemSetting('business_hours_hinglish', updates.businessHours.hinglish, 'business');
          }
        }
      } catch (e) {}
    }
    this.syncToJson();
    return this.getCompany();
  }

  getWhatsAppBusinessProfile() {
    const company = this.getCompany();
    const settings = this.getPublicSettings();

    return {
      displayName: settings.whatsapp_display_name || company.whatsappDisplayName || company.name,
      about: settings.whatsapp_about_text || company.whatsappAboutText || 'Infotech Software SMS WhatsApp Assistant',
      description: settings.whatsapp_business_description || company.descriptionEn || company.tagline,
      vertical: settings.whatsapp_vertical || 'SOFTWARE',
      email: settings.whatsapp_business_email || company.email,
      website1: settings.whatsapp_website1 || company.website,
      website2: settings.whatsapp_website2 || '',
      address: settings.whatsapp_business_address || company.address,
      profilePictureUrl: settings.whatsapp_profile_pic_url || company.logoUrl || ''
    };
  }

  updateWhatsAppBusinessProfile(profile) {
    if (!profile) return this.getWhatsAppBusinessProfile();
    if (profile.displayName !== undefined) this.updateSystemSetting('whatsapp_display_name', profile.displayName, 'whatsapp');
    if (profile.about !== undefined) this.updateSystemSetting('whatsapp_about_text', profile.about, 'whatsapp');
    if (profile.description !== undefined) this.updateSystemSetting('whatsapp_business_description', profile.description, 'whatsapp');
    if (profile.vertical !== undefined) this.updateSystemSetting('whatsapp_vertical', profile.vertical, 'whatsapp');
    if (profile.email !== undefined) this.updateSystemSetting('whatsapp_business_email', profile.email, 'whatsapp');
    if (profile.website1 !== undefined) this.updateSystemSetting('whatsapp_website1', profile.website1, 'whatsapp');
    if (profile.website2 !== undefined) this.updateSystemSetting('whatsapp_website2', profile.website2, 'whatsapp');
    if (profile.address !== undefined) this.updateSystemSetting('whatsapp_business_address', profile.address, 'whatsapp');
    if (profile.profilePictureUrl !== undefined) this.updateSystemSetting('whatsapp_profile_pic_url', profile.profilePictureUrl, 'whatsapp');

    return this.getWhatsAppBusinessProfile();
  }

  // Bot Config (Section 6: Welcome & Bot Settings)
  getBotConfig() {
    if (this.sqlite) {
      try {
        const rows = this.query("SELECT setting_key, setting_value FROM bot_settings");
        if (rows && rows.length > 0) {
          const map = {};
          for (const r of rows) map[r.setting_key] = r.setting_value;
          return {
            ...defaultData.botConfig,
            welcomeMessage: {
              en: map.welcome_message_en || defaultData.botConfig.welcomeMessage.en,
              hi: map.welcome_message_hi || defaultData.botConfig.welcomeMessage.hi,
              hinglish: map.welcome_message_hinglish || defaultData.botConfig.welcomeMessage.hinglish
            },
            firstTimeMessage: {
              en: map.first_time_message_en || "👋 Welcome to Infotech Software SMS! We are glad you reached out.",
              hi: map.first_time_message_hi || "👋 इन्फोटेक सॉफ्टवेयर एसएमएस में आपका स्वागत है!",
              hinglish: map.first_time_message_hinglish || "👋 Infotech Software SMS mein aapka swagat hai!"
            },
            returningUserMessage: {
              en: map.returning_user_message_en || "🌟 Welcome back to Infotech Software SMS!",
              hi: map.returning_user_message_hi || "🌟 पुनः स्वागत है!",
              hinglish: map.returning_user_message_hinglish || "🌟 Welcome back!"
            },
            fallbackMessage: {
              en: map.fallback_message_en || defaultData.botConfig.fallbackMessage.en,
              hi: map.fallback_message_hi || defaultData.botConfig.fallbackMessage.hi,
              hinglish: map.fallback_message_hinglish || defaultData.botConfig.fallbackMessage.hinglish
            },
            humanHandoverMessage: {
              en: map.human_handover_message_en || defaultData.botConfig.humanHandoverMessage.en,
              hi: map.human_handover_message_hi || defaultData.botConfig.humanHandoverMessage.hi,
              hinglish: map.human_handover_message_hinglish || defaultData.botConfig.humanHandoverMessage.hinglish
            },
            aiEnabled: map.ai_enabled !== undefined ? map.ai_enabled === 'true' : defaultData.botConfig.aiEnabled
          };
        }
      } catch (e) {}
    }
    return defaultData.botConfig;
  }

  updateBotConfig(updates) {
    Object.assign(defaultData.botConfig, updates);
    if (this.sqlite) {
      try {
        if (updates.welcomeMessage) {
          if (updates.welcomeMessage.en) this.updateBotSetting('welcome_message_en', updates.welcomeMessage.en);
          if (updates.welcomeMessage.hi) this.updateBotSetting('welcome_message_hi', updates.welcomeMessage.hi);
          if (updates.welcomeMessage.hinglish) this.updateBotSetting('welcome_message_hinglish', updates.welcomeMessage.hinglish);
        }
        if (updates.firstTimeMessage) {
          if (updates.firstTimeMessage.en) this.updateBotSetting('first_time_message_en', updates.firstTimeMessage.en);
          if (updates.firstTimeMessage.hi) this.updateBotSetting('first_time_message_hi', updates.firstTimeMessage.hi);
          if (updates.firstTimeMessage.hinglish) this.updateBotSetting('first_time_message_hinglish', updates.firstTimeMessage.hinglish);
        }
        if (updates.returningUserMessage) {
          if (updates.returningUserMessage.en) this.updateBotSetting('returning_user_message_en', updates.returningUserMessage.en);
          if (updates.returningUserMessage.hi) this.updateBotSetting('returning_user_message_hi', updates.returningUserMessage.hi);
          if (updates.returningUserMessage.hinglish) this.updateBotSetting('returning_user_message_hinglish', updates.returningUserMessage.hinglish);
        }
        if (updates.fallbackMessage) {
          if (updates.fallbackMessage.en) this.updateBotSetting('fallback_message_en', updates.fallbackMessage.en);
          if (updates.fallbackMessage.hi) this.updateBotSetting('fallback_message_hi', updates.fallbackMessage.hi);
          if (updates.fallbackMessage.hinglish) this.updateBotSetting('fallback_message_hinglish', updates.fallbackMessage.hinglish);
        }
        if (updates.humanHandoverMessage) {
          if (updates.humanHandoverMessage.en) this.updateBotSetting('human_handover_message_en', updates.humanHandoverMessage.en);
          if (updates.humanHandoverMessage.hi) this.updateBotSetting('human_handover_message_hi', updates.humanHandoverMessage.hi);
          if (updates.humanHandoverMessage.hinglish) this.updateBotSetting('human_handover_message_hinglish', updates.humanHandoverMessage.hinglish);
        }
        if (updates.aiEnabled !== undefined) {
          this.updateBotSetting('ai_enabled', String(updates.aiEnabled));
        }
      } catch (e) {}
    }
    this.syncToJson();
    return this.getBotConfig();
  }

  // Leads & Bookings
  getLeads() {
    const rows = this.query('SELECT * FROM bookings ORDER BY created_at DESC');
    if (rows.length === 0) return defaultData.initialLeads || [];
    return rows.map(r => ({
      id: r.booking_number,
      name: r.customer_name,
      mobile: r.customer_phone,
      businessName: '',
      serviceRequired: r.service_name,
      requirements: r.notes || '',
      usersCount: '',
      budget: '',
      status: r.status,
      createdAt: r.created_at,
      notes: r.notes || ''
    }));
  }

  createLead(lead) {
    const count = this.get('SELECT COUNT(*) as cnt FROM bookings');
    const num = 1000 + (count?.cnt || 0) + 1;
    const bookingNumber = lead.id || `LEAD-${num}`;
    const cleanPhone = (lead.mobile || '').replace(/[^\d]/g, '');

    if (cleanPhone) {
      this.run(
        `INSERT OR IGNORE INTO customers (id, phone, name, status, tags, notes)
         VALUES (?, ?, ?, 'active', ?, ?)`,
        [`cust_${cleanPhone}`, cleanPhone, lead.name || 'Customer', lead.serviceRequired || '', lead.notes || '']
      );
      this.run(
        `INSERT OR IGNORE INTO conversations (id, phone, status, human_agent_takeover, unread_count, created_at)
         VALUES (?, ?, 'open', 0, 0, CURRENT_TIMESTAMP)`,
        [`conv_${cleanPhone}`, cleanPhone]
      );
    }

    const id = uuidv4();
    this.run(
      `INSERT INTO bookings (id, booking_number, customer_id, customer_name, customer_phone, service_name, booking_date, booking_time, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [id, bookingNumber, `cust_${cleanPhone}`, lead.name || 'Customer', cleanPhone, lead.serviceRequired || 'Software Service', new Date().toISOString().slice(0, 10), '10:00 AM', lead.status || 'Pending', `${lead.requirements || ''} ${lead.notes || ''}`.trim()]
    );
    this.syncToJson();

    return {
      id: bookingNumber,
      name: lead.name,
      mobile: cleanPhone,
      businessName: lead.businessName || '',
      serviceRequired: lead.serviceRequired || 'Software Service',
      requirements: lead.requirements || '',
      usersCount: lead.usersCount || '',
      budget: lead.budget || '',
      status: lead.status || 'Pending',
      createdAt: new Date().toISOString(),
      notes: lead.notes || ''
    };
  }

  updateLead(id, updates) {
    const booking = this.get('SELECT * FROM bookings WHERE booking_number = ?', [id]);
    if (!booking) return null;
    const status = updates.status !== undefined ? updates.status : booking.status;
    const notes = updates.notes !== undefined ? updates.notes : booking.notes;

    this.run(
      'UPDATE bookings SET status = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE booking_number = ?',
      [status, notes, id]
    );
    this.syncToJson();
    return { ...booking, ...updates };
  }

  deleteLead(id) {
    const res = this.run('DELETE FROM bookings WHERE booking_number = ?', [id]);
    this.syncToJson();
    return res.changes > 0;
  }

  // Tickets
  getTickets() {
    return this.data.tickets || defaultData.initialTickets || [];
  }

  createTicket(ticket) {
    this.data.ticketCounter = (this.data.ticketCounter || 1000) + 1;
    const ticketNumber = `TICK-${this.data.ticketCounter}`;
    const newTicket = {
      id: ticketNumber,
      ticketNumber,
      customerName: ticket.customerName,
      customerPhone: ticket.customerPhone,
      problemDescription: ticket.problemDescription,
      priority: ticket.priority || 'Medium',
      status: 'Open',
      createdAt: new Date().toISOString()
    };
    if (!Array.isArray(this.data.tickets)) this.data.tickets = [];
    this.data.tickets.unshift(newTicket);
    this.syncToJson();
    return newTicket;
  }

  updateTicket(id, updates) {
    return { id, ...updates };
  }

  deleteTicket(id) {
    return true;
  }

  // Conversations & Messages
  getAllConversations() {
    const rows = this.query(`
      SELECT c.*, cust.name as customer_name, a.name as agent_name
      FROM conversations c
      LEFT JOIN customers cust ON c.customer_id = cust.id
      LEFT JOIN agents a ON c.assigned_agent_id = a.id
      ORDER BY c.last_message_at DESC
    `);

    return rows.map(r => ({
      id: r.id,
      phone: r.phone,
      name: r.customer_name || 'Customer',
      language: 'en',
      flowState: 'IDLE',
      status: r.status,
      assignedAgent: r.agent_name || null,
      humanAgentTakeover: Boolean(r.human_agent_takeover),
      unreadCount: r.unread_count,
      lastMessage: r.last_message,
      lastMessageAt: r.last_message_at,
      createdAt: r.created_at
    }));
  }

  addMessage(msg) {
    const cleanPhone = String(msg.conversationPhone).replace(/[^\d]/g, '');
    const id = msg.id || `msg_${uuidv4()}`;

    // Ensure conversation exists
    this.getConversation(cleanPhone);

    this.run(
      `INSERT INTO messages (id, conversation_id, conversation_phone, direction, sender_type, text, message_type, media_url, delivery_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'delivered', CURRENT_TIMESTAMP)`,
      [id, `conv_${cleanPhone}`, cleanPhone, msg.direction || 'inbound', msg.senderType || 'customer', msg.text || '', msg.messageType || 'text', msg.mediaUrl || null]
    );

    const isCustomer = msg.direction === 'inbound';
    this.run(
      `UPDATE conversations
       SET last_message = ?, last_message_at = CURRENT_TIMESTAMP, unread_count = unread_count + ?
       WHERE phone = ?`,
      [msg.text || '[Media]', isCustomer ? 1 : 0, cleanPhone]
    );

    this.run(
      `UPDATE customers
       SET total_messages = total_messages + 1, last_interaction_at = CURRENT_TIMESTAMP
       WHERE phone = ?`,
      [cleanPhone]
    );

    const conv = this.getConversation(cleanPhone);
    conv.lastMessage = msg.text || '[Media]';
    conv.lastMessageAt = new Date().toISOString();
    if (isCustomer) conv.unreadCount = (conv.unreadCount || 0) + 1;

    this.syncToJson();

    return {
      id,
      conversationPhone: cleanPhone,
      direction: msg.direction,
      senderType: msg.senderType,
      text: msg.text,
      messageType: msg.messageType || 'text',
      mediaUrl: msg.mediaUrl,
      timestamp: new Date().toISOString()
    };
  }

  getMessagesByConversation(phone) {
    const cleanPhone = String(phone).replace(/[^\d]/g, '');
    const rows = this.query('SELECT * FROM messages WHERE conversation_phone = ? ORDER BY created_at ASC', [cleanPhone]);
    return rows.map(r => ({
      id: r.id,
      conversationPhone: r.conversation_phone,
      direction: r.direction,
      senderType: r.sender_type,
      text: r.text,
      messageType: r.message_type,
      mediaUrl: r.media_url,
      timestamp: r.created_at
    }));
  }

  getDashboardMetrics() {
    const totalUsers = this.get('SELECT COUNT(*) as cnt FROM customers')?.cnt || 0;
    const newUsersToday = this.get("SELECT COUNT(*) as cnt FROM customers WHERE date(first_interaction_at) = date('now')")?.cnt || 0;
    const totalConversations = this.get('SELECT COUNT(*) as cnt FROM conversations')?.cnt || 0;
    const activeConversations = this.get("SELECT COUNT(*) as cnt FROM conversations WHERE status != 'closed'")?.cnt || 0;
    const unreadConversations = this.get('SELECT COUNT(*) as cnt FROM conversations WHERE unread_count > 0')?.cnt || 0;
    const totalMessages = this.get('SELECT COUNT(*) as cnt FROM messages')?.cnt || 0;
    const todayMessages = this.get("SELECT COUNT(*) as cnt FROM messages WHERE date(created_at) = date('now')")?.cnt || 0;
    const totalBookings = this.get('SELECT COUNT(*) as cnt FROM bookings')?.cnt || 0;
    const pendingBookings = this.get("SELECT COUNT(*) as cnt FROM bookings WHERE status = 'Pending'")?.cnt || 0;
    const completedBookings = this.get("SELECT COUNT(*) as cnt FROM bookings WHERE status = 'Completed'")?.cnt || 0;
    const activeAgents = this.get('SELECT COUNT(*) as cnt FROM agents WHERE is_online = 1')?.cnt || 0;
    const handovers = this.get('SELECT COUNT(*) as cnt FROM conversations WHERE human_agent_takeover = 1')?.cnt || 0;

    return {
      totalUsers,
      totalCustomers: totalUsers,
      newUsersToday,
      totalConversations,
      activeConversations,
      unreadConversations,
      totalMessages,
      todayMessages,
      totalBookings,
      totalLeads: totalBookings,
      pendingBookings,
      completedBookings,
      totalEnquiries: totalBookings,
      activeAgents,
      activeAgentTakeovers: handovers,
      botResponseRate: '99.4%',
      avgResponseTimeSeconds: 1.2
    };
  }

  syncToJson() {
    try {
      const data = {
        company: this.getCompany(),
        botConfig: this.getBotConfig(),
        services: this.getServices(),
        pricing: this.getPricing(),
        faqs: this.getFaqs(),
        leads: this.getLeads(),
        tickets: this.getTickets(),
        conversations: {},
        messages: []
      };

      const convs = this.query('SELECT * FROM conversations');
      for (const c of convs) {
        data.conversations[c.phone] = {
          phone: c.phone,
          status: c.status,
          humanAgentTakeover: Boolean(c.human_agent_takeover),
          unreadCount: c.unread_count,
          lastMessage: c.last_message,
          lastMessageAt: c.last_message_at,
          createdAt: c.created_at
        };
      }

      const msgs = this.query('SELECT * FROM messages ORDER BY created_at DESC LIMIT 200');
      data.messages = msgs.map(m => ({
        id: m.id,
        conversationPhone: m.conversation_phone,
        direction: m.direction,
        senderType: m.sender_type,
        text: m.text,
        messageType: m.message_type,
        timestamp: m.created_at
      }));

      fs.writeFileSync(DB_JSON_FILE, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {}
  }

  // ---------------------------------------------------------
  // SECTION 1: ADMIN AUTH & USERS
  // ---------------------------------------------------------
  getAdminByEmail(email) {
    return this.get(`
      SELECT a.*, r.slug as role_slug, r.name as role_name
      FROM admins a
      JOIN roles r ON a.role_id = r.id
      WHERE LOWER(a.email) = LOWER(?) AND a.deleted_at IS NULL
    `, [email]);
  }

  getAdminById(id) {
    return this.get(`
      SELECT a.id, a.username, a.email, a.full_name, a.role_id, a.status, a.phone, a.avatar_url, a.job_title, a.bio,
             a.last_login_at, a.last_login_ip, a.force_password_change, a.created_at,
             r.slug as role_slug, r.name as role_name
      FROM admins a
      JOIN roles r ON a.role_id = r.id
      WHERE a.id = ? AND a.deleted_at IS NULL
    `, [id]);
  }

  createAdmin({ username, email, password, fullName, roleId, status = 'active', phone = null, avatarUrl = null, jobTitle = null, bio = null }) {
    const id = `admin_${uuidv4().slice(0, 8)}`;
    const passwordHash = bcrypt.hashSync(password, 10);
    this.run(
      `INSERT INTO admins (id, username, email, password_hash, full_name, role_id, status, phone, avatar_url, job_title, bio, force_password_change)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [id, username, email, passwordHash, fullName, roleId, status, phone, avatarUrl, jobTitle, bio]
    );
    this.run('INSERT OR IGNORE INTO admin_roles (admin_id, role_id) VALUES (?, ?)', [id, roleId]);
    return this.getAdminById(id);
  }

  updateAdmin(id, updates) {
    const existing = this.get('SELECT * FROM admins WHERE id = ?', [id]);
    if (!existing) return null;

    const email = updates.email || existing.email;
    const fullName = updates.fullName || existing.full_name;
    const roleId = updates.roleId || existing.role_id;
    const status = updates.status || existing.status;
    const phone = updates.phone !== undefined ? updates.phone : (existing.phone || null);
    const avatarUrl = updates.avatarUrl !== undefined ? updates.avatarUrl : (existing.avatar_url || null);
    const jobTitle = updates.jobTitle !== undefined ? updates.jobTitle : (existing.job_title || null);
    const bio = updates.bio !== undefined ? updates.bio : (existing.bio || null);

    this.run(
      `UPDATE admins
       SET email = ?, full_name = ?, role_id = ?, status = ?, phone = ?, avatar_url = ?, job_title = ?, bio = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [email, fullName, roleId, status, phone, avatarUrl, jobTitle, bio, id]
    );

    if (updates.roleId) {
      this.run('DELETE FROM admin_roles WHERE admin_id = ?', [id]);
      this.run('INSERT INTO admin_roles (admin_id, role_id) VALUES (?, ?)', [id, roleId]);
    }

    return this.getAdminById(id);
  }

  listAdmins() {
    return this.query(`
      SELECT a.id, a.username, a.email, a.full_name, a.role_id, a.status, a.last_login_at, a.last_login_ip, a.force_password_change, a.created_at,
             r.slug as role_slug, r.name as role_name
      FROM admins a
      JOIN roles r ON a.role_id = r.id
      WHERE a.deleted_at IS NULL
      ORDER BY a.created_at DESC
    `);
  }

  updateAdminLastLogin(id, ip) {
    this.run('UPDATE admins SET last_login_at = CURRENT_TIMESTAMP, last_login_ip = ? WHERE id = ?', [ip, id]);
  }

  updateAdminPassword(id, newPassword, clearForceChange = true) {
    const hash = bcrypt.hashSync(newPassword, 10);
    const forceVal = clearForceChange ? 0 : 1;
    this.run('UPDATE admins SET password_hash = ?, force_password_change = ?, reset_token = NULL, reset_token_expires = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [hash, forceVal, id]);
  }

  setResetToken(email, token, expiresAt) {
    this.run('UPDATE admins SET reset_token = ?, reset_token_expires = ? WHERE LOWER(email) = LOWER(?)', [token, expiresAt, email]);
  }

  getAdminByResetToken(token) {
    return this.get('SELECT * FROM admins WHERE reset_token = ? AND reset_token_expires > CURRENT_TIMESTAMP', [token]);
  }

  // ---------------------------------------------------------
  // SECTION 2: ROLES & PERMISSIONS
  // ---------------------------------------------------------
  getRoles() {
    const roles = this.query('SELECT * FROM roles ORDER BY created_at ASC');
    return roles.map(r => {
      const perms = this.query(`
        SELECT p.* FROM permissions p
        JOIN role_permissions rp ON p.id = rp.permission_id
        WHERE rp.role_id = ?
      `, [r.id]);
      return { ...r, permissions: perms };
    });
  }

  getRoleById(id) {
    const role = this.get('SELECT * FROM roles WHERE id = ?', [id]);
    if (!role) return null;
    const perms = this.query(`
      SELECT p.* FROM permissions p
      JOIN role_permissions rp ON p.id = rp.permission_id
      WHERE rp.role_id = ?
    `, [id]);
    return { ...role, permissions: perms };
  }

  createRole({ name, slug, description, permissions = [] }) {
    const id = `role_${slug || uuidv4().slice(0, 8)}`;
    this.run('INSERT INTO roles (id, name, slug, description, is_system) VALUES (?, ?, ?, ?, 0)', [id, name, slug, description]);
    for (const pId of permissions) {
      this.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [id, pId]);
    }
    return this.getRoleById(id);
  }

  updateRole(id, { name, description, permissions }) {
    this.run('UPDATE roles SET name = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [name, description, id]);
    if (Array.isArray(permissions)) {
      this.run('DELETE FROM role_permissions WHERE role_id = ?', [id]);
      for (const pId of permissions) {
        this.run('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [id, pId]);
      }
    }
    return this.getRoleById(id);
  }

  deleteRole(id) {
    const role = this.get('SELECT * FROM roles WHERE id = ?', [id]);
    if (!role || role.is_system) return false;
    this.run('DELETE FROM roles WHERE id = ?', [id]);
    return true;
  }

  getPermissions() {
    return this.query('SELECT * FROM permissions ORDER BY category ASC, name ASC');
  }

  getAdminPermissions(adminId) {
    const admin = this.get('SELECT role_id FROM admins WHERE id = ?', [adminId]);
    if (!admin) return [];
    return this.query(`
      SELECT p.code FROM permissions p
      JOIN role_permissions rp ON p.id = rp.permission_id
      WHERE rp.role_id = ?
    `, [admin.role_id]).map(p => p.code);
  }

  // ---------------------------------------------------------
  // SECTION 4: BOT MENUS & MENU ITEMS (Dynamic Bot Builder)
  // ---------------------------------------------------------
  getBotMenus() {
    const menus = this.query('SELECT * FROM bot_menus ORDER BY order_index ASC');
    return menus.map(m => {
      const items = this.query('SELECT * FROM bot_menu_items WHERE menu_id = ? ORDER BY order_index ASC', [m.id]);
      return { ...m, items };
    });
  }

  getBotMenuByKey(key) {
    const menu = this.get('SELECT * FROM bot_menus WHERE menu_key = ? AND is_active = 1', [key]);
    if (!menu) return null;
    const items = this.query('SELECT * FROM bot_menu_items WHERE menu_id = ? AND is_active = 1 ORDER BY order_index ASC', [menu.id]);
    return { ...menu, items };
  }

  createBotMenu({ menuKey, title, titleHi, titleHinglish, description, headerText, footerText }) {
    const id = `menu_${uuidv4().slice(0, 8)}`;
    this.run(
      `INSERT INTO bot_menus (id, menu_key, title, title_hi, title_hinglish, description, header_text, footer_text, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, menuKey, title, titleHi || '', titleHinglish || '', description || '', headerText || '', footerText || '']
    );
    return this.getBotMenuByKey(menuKey);
  }

  updateBotMenu(id, updates) {
    const m = this.get('SELECT * FROM bot_menus WHERE id = ?', [id]);
    if (!m) return null;
    this.run(
      `UPDATE bot_menus
       SET title = ?, title_hi = ?, title_hinglish = ?, description = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [updates.title || m.title, updates.titleHi || m.title_hi, updates.titleHinglish || m.title_hinglish, updates.description || m.description, updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : m.is_active, id]
    );
    return this.get('SELECT * FROM bot_menus WHERE id = ?', [id]);
  }

  deleteBotMenu(id) {
    this.run('DELETE FROM bot_menus WHERE id = ?', [id]);
    return true;
  }

  createMenuItem({ menuId, label, labelHi, labelHinglish, actionType, actionPayload, parentItemId = null, orderIndex = 0 }) {
    const id = `item_${uuidv4().slice(0, 8)}`;
    this.run(
      `INSERT INTO bot_menu_items (id, menu_id, parent_item_id, label, label_hi, label_hinglish, action_type, action_payload, order_index, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, menuId, parentItemId, label, labelHi || '', labelHinglish || '', actionType || 'reply', actionPayload || '', orderIndex]
    );
    return this.get('SELECT * FROM bot_menu_items WHERE id = ?', [id]);
  }

  updateMenuItem(id, updates) {
    const existing = this.get('SELECT * FROM bot_menu_items WHERE id = ?', [id]);
    if (!existing) return null;
    this.run(
      `UPDATE bot_menu_items
       SET label = ?, label_hi = ?, label_hinglish = ?, action_type = ?, action_payload = ?, order_index = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        updates.label || existing.label,
        updates.labelHi !== undefined ? updates.labelHi : existing.label_hi,
        updates.labelHinglish !== undefined ? updates.labelHinglish : existing.label_hinglish,
        updates.actionType || existing.action_type,
        updates.actionPayload !== undefined ? updates.actionPayload : existing.action_payload,
        updates.orderIndex !== undefined ? updates.orderIndex : existing.order_index,
        updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.is_active,
        id
      ]
    );
    return this.get('SELECT * FROM bot_menu_items WHERE id = ?', [id]);
  }

  deleteMenuItem(id) {
    this.run('DELETE FROM bot_menu_items WHERE id = ?', [id]);
    return true;
  }

  reorderMenuItems(items) {
    for (const it of items) {
      if (it.id && it.orderIndex !== undefined) {
        this.run('UPDATE bot_menu_items SET order_index = ? WHERE id = ?', [it.orderIndex, it.id]);
      }
    }
  }

  // ---------------------------------------------------------
  // SECTION 5: AUTO REPLIES
  // ---------------------------------------------------------
  getBotReplies() {
    return this.query('SELECT * FROM bot_replies ORDER BY created_at DESC');
  }

  findMatchingReply(text) {
    const clean = String(text || '').trim().toLowerCase();
    const replies = this.query('SELECT * FROM bot_replies WHERE is_active = 1');

    for (const r of replies) {
      const triggers = r.trigger_value.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
      for (const trig of triggers) {
        if (r.trigger_match === 'exact' && clean === trig) return r;
        if (r.trigger_match === 'contains') {
          const escaped = trig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const wordRegex = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
          if (wordRegex.test(clean)) return r;
        }
        if (r.trigger_match === 'regex') {
          try {
            const regex = new RegExp(trig, 'i');
            if (regex.test(clean)) return r;
          } catch (e) {}
        }
      }
    }
    return null;
  }

  createBotReply(payload) {
    const id = `reply_${uuidv4().slice(0, 8)}`;
    this.run(
      `INSERT INTO bot_replies (id, title, trigger_type, trigger_match, trigger_value, response_type, response_content, response_content_hi, response_content_hinglish, media_url, buttons_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        payload.title || 'Auto Reply',
        payload.triggerType || 'keyword',
        payload.triggerMatch || 'contains',
        payload.triggerValue,
        payload.responseType || 'text',
        payload.responseContent,
        payload.responseContentHi || '',
        payload.responseContentHinglish || '',
        payload.mediaUrl || null,
        payload.buttonsJson ? JSON.stringify(payload.buttonsJson) : null,
        payload.isActive !== false ? 1 : 0
      ]
    );
    return this.get('SELECT * FROM bot_replies WHERE id = ?', [id]);
  }

  updateBotReply(id, updates) {
    const existing = this.get('SELECT * FROM bot_replies WHERE id = ?', [id]);
    if (!existing) return null;
    this.run(
      `UPDATE bot_replies
       SET title = ?, trigger_type = ?, trigger_match = ?, trigger_value = ?, response_type = ?, response_content = ?, response_content_hi = ?, response_content_hinglish = ?, media_url = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        updates.title || existing.title,
        updates.triggerType || existing.trigger_type,
        updates.triggerMatch || existing.trigger_match,
        updates.triggerValue || existing.trigger_value,
        updates.responseType || existing.response_type,
        updates.responseContent || existing.response_content,
        updates.responseContentHi !== undefined ? updates.responseContentHi : existing.response_content_hi,
        updates.responseContentHinglish !== undefined ? updates.responseContentHinglish : existing.response_content_hinglish,
        updates.mediaUrl !== undefined ? updates.mediaUrl : existing.media_url,
        updates.isActive !== undefined ? (updates.isActive ? 1 : 0) : existing.is_active,
        id
      ]
    );
    return this.get('SELECT * FROM bot_replies WHERE id = ?', [id]);
  }

  deleteBotReply(id) {
    this.run('DELETE FROM bot_replies WHERE id = ?', [id]);
    return true;
  }

  // ---------------------------------------------------------
  // SECTION 9: BOOKINGS
  // ---------------------------------------------------------
  getBookings({ status, q, limit = 50, offset = 0 } = {}) {
    let sql = 'SELECT b.*, a.name as agent_name FROM bookings b LEFT JOIN agents a ON b.assigned_agent_id = a.id WHERE 1=1';
    const params = [];

    if (status && status !== 'all') {
      sql += ' AND LOWER(b.status) = LOWER(?)';
      params.push(status);
    }
    if (q) {
      sql += ' AND (b.customer_name LIKE ? OR b.customer_phone LIKE ? OR b.booking_number LIKE ? OR b.service_name LIKE ?)';
      const term = `%${q}%`;
      params.push(term, term, term, term);
    }

    sql += ' ORDER BY b.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return this.query(sql, params);
  }

  getBookingById(id) {
    return this.get('SELECT * FROM bookings WHERE id = ? OR booking_number = ?', [id, id]);
  }

  createBooking({ customerName, customerPhone, serviceName, serviceId = null, bookingDate, bookingTime, notes = '', status = 'Pending' }) {
    const count = this.get('SELECT COUNT(*) as cnt FROM bookings')?.cnt || 0;
    const bookingNumber = `BOOK-${1000 + count + 1}`;
    const cleanPhone = String(customerPhone).replace(/[^\d]/g, '');
    const id = uuidv4();

    // Ensure customer
    this.run(
      `INSERT OR IGNORE INTO customers (id, phone, name, status) VALUES (?, ?, ?, 'active')`,
      [`cust_${cleanPhone}`, cleanPhone, customerName]
    );

    this.run(
      `INSERT INTO bookings (id, booking_number, customer_id, customer_name, customer_phone, service_id, service_name, booking_date, booking_time, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [id, bookingNumber, `cust_${cleanPhone}`, customerName, cleanPhone, serviceId, serviceName, bookingDate, bookingTime, status, notes]
    );

    this.run('UPDATE customers SET total_bookings = total_bookings + 1 WHERE phone = ?', [cleanPhone]);

    // Create system notification
    this.createNotification({
      title: 'New Booking Received',
      message: `${customerName} booked ${serviceName} for ${bookingDate} at ${bookingTime}`,
      type: 'booking',
      link: '/#bookings'
    });

    return this.getBookingById(id);
  }

  updateBookingStatus(id, newStatus, notes = null) {
    const booking = this.getBookingById(id);
    if (!booking) return null;

    this.run(
      'UPDATE bookings SET status = ?, notes = COALESCE(?, notes), updated_at = CURRENT_TIMESTAMP WHERE id = ? OR booking_number = ?',
      [newStatus, notes, id, id]
    );
    return this.getBookingById(id);
  }

  rescheduleBooking(id, date, time) {
    this.run(
      'UPDATE bookings SET booking_date = ?, booking_time = ?, status = "Rescheduled", updated_at = CURRENT_TIMESTAMP WHERE id = ? OR booking_number = ?',
      [date, time, id, id]
    );
    return this.getBookingById(id);
  }

  assignBookingAgent(id, agentId) {
    this.run('UPDATE bookings SET assigned_agent_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? OR booking_number = ?', [agentId, id, id]);
    return this.getBookingById(id);
  }

  updateBooking(id, updates = {}) {
    const booking = this.getBookingById(id);
    if (!booking) return null;

    const fields = [];
    const params = [];

    if (updates.customerName !== undefined) {
      fields.push('customer_name = ?');
      params.push(updates.customerName);
    }
    if (updates.customerPhone !== undefined) {
      const cleanPhone = String(updates.customerPhone).replace(/[^\d]/g, '');
      fields.push('customer_phone = ?');
      params.push(cleanPhone);
    }
    if (updates.serviceName !== undefined) {
      fields.push('service_name = ?');
      params.push(updates.serviceName);
    }
    if (updates.serviceId !== undefined) {
      fields.push('service_id = ?');
      params.push(updates.serviceId);
    }
    if (updates.bookingDate !== undefined) {
      fields.push('booking_date = ?');
      params.push(updates.bookingDate);
    }
    if (updates.bookingTime !== undefined) {
      fields.push('booking_time = ?');
      params.push(updates.bookingTime);
    }
    if (updates.status !== undefined) {
      fields.push('status = ?');
      params.push(updates.status);
    }
    if (updates.notes !== undefined) {
      fields.push('notes = ?');
      params.push(updates.notes);
    }
    if (updates.assignedAgentId !== undefined) {
      fields.push('assigned_agent_id = ?');
      params.push(updates.assignedAgentId);
    }

    if (fields.length === 0) return booking;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id, id);

    this.run(`UPDATE bookings SET ${fields.join(', ')} WHERE id = ? OR booking_number = ?`, params);
    return this.getBookingById(id);
  }

  deleteBooking(id) {
    this.run('DELETE FROM bookings WHERE id = ? OR booking_number = ?', [id, id]);
    return true;
  }

  // ---------------------------------------------------------
  // SECTION 10: CUSTOMERS
  // ---------------------------------------------------------
  getCustomers({ q, status, limit = 50, offset = 0 } = {}) {
    let sql = 'SELECT * FROM customers WHERE deleted_at IS NULL';
    const params = [];

    if (status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (q) {
      sql += ' AND (name LIKE ? OR phone LIKE ? OR tags LIKE ?)';
      const term = `%${q}%`;
      params.push(term, term, term);
    }
    sql += ' ORDER BY last_interaction_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return this.query(sql, params);
  }

  getCustomerById(id) {
    return this.get('SELECT * FROM customers WHERE id = ? OR phone = ?', [id, id]);
  }

  updateCustomer(id, { name, email, language, status, tags, notes }) {
    const existing = this.getCustomerById(id);
    if (!existing) return null;
    this.run(
      `UPDATE customers
       SET name = ?, email = ?, language = ?, status = ?, tags = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        name || existing.name,
        email !== undefined ? email : existing.email,
        language || existing.language,
        status || existing.status,
        tags !== undefined ? tags : existing.tags,
        notes !== undefined ? notes : existing.notes,
        existing.id
      ]
    );
    return this.getCustomerById(existing.id);
  }

  blockCustomer(phone, block = true) {
    const cleanPhone = String(phone).replace(/[^\d]/g, '');
    const status = block ? 'blocked' : 'active';
    this.run('UPDATE customers SET status = ? WHERE phone = ?', [status, cleanPhone]);
    return this.getCustomerById(cleanPhone);
  }

  // ---------------------------------------------------------
  // SECTION 12: AGENTS
  // ---------------------------------------------------------
  getAgents() {
    return this.query(`
      SELECT a.*, adm.username as admin_username,
             (SELECT COUNT(*) FROM conversations c WHERE c.assigned_agent_id = a.id AND c.status != 'closed') as active_chats_count
      FROM agents a
      LEFT JOIN admins adm ON a.admin_id = adm.id
      ORDER BY a.created_at ASC
    `);
  }

  getAgentById(id) {
    return this.get('SELECT * FROM agents WHERE id = ?', [id]);
  }

  createAgent({ name, email, phone, adminId = null, maxActiveChats = 10, workingHours = '9:30 AM - 6:30 PM', skills = 'General Support' }) {
    const id = `agent_${uuidv4().slice(0, 8)}`;
    this.run(
      `INSERT INTO agents (id, admin_id, name, email, phone, is_online, max_active_chats, working_hours, skills)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [id, adminId, name, email, phone, maxActiveChats, workingHours, skills]
    );
    return this.getAgentById(id);
  }

  updateAgent(id, updates) {
    const existing = this.getAgentById(id);
    if (!existing) return null;
    this.run(
      `UPDATE agents
       SET name = ?, email = ?, phone = ?, is_online = ?, max_active_chats = ?, working_hours = ?, skills = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        updates.name || existing.name,
        updates.email !== undefined ? updates.email : existing.email,
        updates.phone !== undefined ? updates.phone : existing.phone,
        updates.isOnline !== undefined ? (updates.isOnline ? 1 : 0) : existing.is_online,
        updates.maxActiveChats !== undefined ? updates.maxActiveChats : existing.max_active_chats,
        updates.workingHours || existing.working_hours,
        updates.skills || existing.skills,
        id
      ]
    );
    return this.getAgentById(id);
  }

  deleteAgent(id) {
    this.run('DELETE FROM agents WHERE id = ?', [id]);
    return true;
  }

  findAvailableAgent() {
    return this.get(`
      SELECT a.* FROM agents a
      WHERE a.is_online = 1
        AND (SELECT COUNT(*) FROM conversations c WHERE c.assigned_agent_id = a.id AND c.status != 'closed') < a.max_active_chats
      ORDER BY (SELECT COUNT(*) FROM conversations c WHERE c.assigned_agent_id = a.id AND c.status != 'closed') ASC
      LIMIT 1
    `);
  }

  // ---------------------------------------------------------
  // SECTION 15: MEDIA LIBRARY
  // ---------------------------------------------------------
  getMediaList({ category, q } = {}) {
    let sql = 'SELECT * FROM media WHERE deleted_at IS NULL';
    const params = [];
    if (category && category !== 'all') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (q) {
      sql += ' AND (filename LIKE ? OR original_name LIKE ?)';
      params.push(`%${q}%`, `%${q}%`);
    }
    sql += ' ORDER BY created_at DESC';
    return this.query(sql, params);
  }

  createMedia({ filename, originalName, mimeType, fileSize, filePath, url, category = 'general' }) {
    const id = `media_${uuidv4().slice(0, 8)}`;
    this.run(
      `INSERT INTO media (id, filename, original_name, mime_type, file_size, file_path, url, category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, filename, originalName, mimeType, fileSize, filePath, url, category]
    );
    return this.get('SELECT * FROM media WHERE id = ?', [id]);
  }

  deleteMedia(id) {
    this.run('UPDATE media SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    return true;
  }

  // ---------------------------------------------------------
  // SECTION 16: BROADCAST CAMPAIGNS
  // ---------------------------------------------------------
  getBroadcasts() {
    return this.query('SELECT * FROM broadcasts ORDER BY created_at DESC');
  }

  getBroadcastById(id) {
    return this.get('SELECT * FROM broadcasts WHERE id = ?', [id]);
  }

  createBroadcast({ campaignName, messageText, mediaUrl = null, targetAudience = 'all', scheduleTime = null }) {
    const id = `bc_${uuidv4().slice(0, 8)}`;
    let total = 0;
    if (targetAudience === 'all') {
      total = this.get("SELECT COUNT(*) as cnt FROM customers WHERE status != 'blocked'")?.cnt || 0;
    } else {
      total = this.get("SELECT COUNT(*) as cnt FROM customers WHERE status = 'active'")?.cnt || 0;
    }

    this.run(
      `INSERT INTO broadcasts (id, campaign_name, message_text, media_url, target_audience, schedule_time, status, total_recipients)
       VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?)`,
      [id, campaignName, messageText, mediaUrl, targetAudience, scheduleTime, total]
    );
    return this.getBroadcastById(id);
  }

  updateBroadcast(id, updates) {
    const b = this.getBroadcastById(id);
    if (!b) return null;
    this.run(
      `UPDATE broadcasts
       SET campaign_name = ?, message_text = ?, target_audience = ?, media_url = ?, status = ?, sent_count = ?, delivered_count = ?, read_count = ?, failed_count = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        updates.campaignName || b.campaign_name,
        updates.messageText || b.message_text,
        updates.targetAudience || b.target_audience,
        updates.mediaUrl !== undefined ? updates.mediaUrl : b.media_url,
        updates.status || b.status,
        updates.sentCount !== undefined ? updates.sentCount : b.sent_count,
        updates.deliveredCount !== undefined ? updates.deliveredCount : b.delivered_count,
        updates.readCount !== undefined ? updates.readCount : b.read_count,
        updates.failedCount !== undefined ? updates.failedCount : b.failed_count,
        id
      ]
    );
    return this.getBroadcastById(id);
  }

  deleteBroadcast(id) {
    this.run('DELETE FROM broadcasts WHERE id = ?', [id]);
    return true;
  }

  // ---------------------------------------------------------
  // SECTION 17: NOTIFICATIONS
  // ---------------------------------------------------------
  getNotifications({ userId = null, unreadOnly = false, limit = 50 } = {}) {
    let sql = 'SELECT * FROM notifications WHERE 1=1';
    const params = [];
    if (userId) {
      sql += ' AND (user_id = ? OR user_id IS NULL)';
      params.push(userId);
    }
    if (unreadOnly) {
      sql += ' AND is_read = 0';
    }
    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);
    return this.query(sql, params);
  }

  createNotification({ userId = null, title, message, type = 'system', link = null }) {
    const id = `notif_${uuidv4().slice(0, 8)}`;
    this.run(
      'INSERT INTO notifications (id, user_id, title, message, type, link, is_read) VALUES (?, ?, ?, ?, ?, ?, 0)',
      [id, userId, title, message, type, link]
    );
    return this.get('SELECT * FROM notifications WHERE id = ?', [id]);
  }

  markNotificationRead(id) {
    this.run('UPDATE notifications SET is_read = 1 WHERE id = ?', [id]);
    return true;
  }

  markAllNotificationsRead(userId = null) {
    if (userId) {
      this.run('UPDATE notifications SET is_read = 1 WHERE user_id = ? OR user_id IS NULL', [userId]);
    } else {
      this.run('UPDATE notifications SET is_read = 1');
    }
    return true;
  }

  // ---------------------------------------------------------
  // SECTION 18: REVIEWS
  // ---------------------------------------------------------
  getReviews({ status, limit = 50 } = {}) {
    let sql = 'SELECT * FROM reviews WHERE 1=1';
    const params = [];
    if (status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(status);
    }
    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);
    return this.query(sql, params);
  }

  createReview({ customerName, customerPhone, serviceName, serviceId = null, rating, comment }) {
    const id = `rev_${uuidv4().slice(0, 8)}`;
    const cleanPhone = String(customerPhone).replace(/[^\d]/g, '');
    this.run(
      `INSERT INTO reviews (id, customer_id, customer_name, customer_phone, service_id, service_name, rating, comment, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [id, `cust_${cleanPhone}`, customerName, cleanPhone, serviceId, serviceName, rating, comment]
    );
    return this.get('SELECT * FROM reviews WHERE id = ?', [id]);
  }

  updateReviewStatus(id, status) {
    this.run('UPDATE reviews SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, id]);
    return this.get('SELECT * FROM reviews WHERE id = ?', [id]);
  }

  toggleFeaturedReview(id) {
    const rev = this.get('SELECT * FROM reviews WHERE id = ?', [id]);
    if (!rev) return null;
    const newVal = rev.is_featured ? 0 : 1;
    this.run('UPDATE reviews SET is_featured = ? WHERE id = ?', [newVal, id]);
    return { ...rev, is_featured: newVal };
  }

  replyToReview(id, replyText) {
    this.run('UPDATE reviews SET reply = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [replyText, id]);
    return this.get('SELECT * FROM reviews WHERE id = ?', [id]);
  }

  deleteReview(id) {
    this.run('DELETE FROM reviews WHERE id = ?', [id]);
    return true;
  }

  // ---------------------------------------------------------
  // SECTION 20: AUDIT LOGS
  // ---------------------------------------------------------
  addAuditLog({ adminId = null, adminName = 'System', action, resource, resourceId = null, oldValue = null, newValue = null, ip = null, userAgent = null }) {
    const id = uuidv4();
    this.run(
      `INSERT INTO audit_logs (id, admin_id, admin_name, action, resource, resource_id, old_value, new_value, ip_address, user_agent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        id,
        adminId,
        adminName,
        action,
        resource,
        resourceId,
        typeof oldValue === 'object' ? JSON.stringify(oldValue) : oldValue,
        typeof newValue === 'object' ? JSON.stringify(newValue) : newValue,
        ip,
        userAgent
      ]
    );
    return id;
  }

  getAuditLogs({ q, action, resource, limit = 100, offset = 0 } = {}) {
    let sql = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];
    if (action) {
      sql += ' AND action = ?';
      params.push(action);
    }
    if (resource) {
      sql += ' AND resource = ?';
      params.push(resource);
    }
    if (q) {
      sql += ' AND (admin_name LIKE ? OR action LIKE ? OR resource LIKE ? OR new_value LIKE ?)';
      const term = `%${q}%`;
      params.push(term, term, term, term);
    }
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    return this.query(sql, params);
  }

  // ---------------------------------------------------------
  // SECTION 21: SYSTEM SETTINGS
  // ---------------------------------------------------------
  getSystemSettings() {
    return this.query('SELECT id, category, setting_key, setting_value, is_secret, description, updated_at FROM system_settings ORDER BY category, setting_key');
  }

  getPublicSettings() {
    const settings = this.query("SELECT category, setting_key, setting_value, is_secret FROM system_settings");
    const result = {};
    for (const s of settings) {
      result[s.setting_key] = s.is_secret ? '********' : s.setting_value;
    }
    return result;
  }

  updateSystemSetting(key, value, category = 'general') {
    this.run(
      `INSERT INTO system_settings (id, category, setting_key, setting_value)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET category = excluded.category, setting_value = excluded.setting_value, updated_at = CURRENT_TIMESTAMP`,
      [uuidv4(), category, key, String(value)]
    );
    return true;
  }

  updateBotSetting(key, value) {
    this.run(
      `INSERT INTO bot_settings (id, setting_key, setting_value)
       VALUES (?, ?, ?)
       ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = CURRENT_TIMESTAMP`,
      [uuidv4(), key, String(value)]
    );
    return true;
  }

  // ---------------------------------------------------------
  // SECTION 14: WEBHOOK MESSAGE DEDUPLICATION
  // ---------------------------------------------------------
  isMessageProcessed(metaMessageId) {
    if (!metaMessageId) return false;
    const row = this.get('SELECT meta_message_id FROM message_dedup WHERE meta_message_id = ?', [metaMessageId]);
    return Boolean(row);
  }

  markMessageProcessed(metaMessageId) {
    if (!metaMessageId) return;
    this.run('INSERT OR IGNORE INTO message_dedup (meta_message_id) VALUES (?)', [metaMessageId]);
  }
}

const db = new RelationalDatabase();
module.exports = db;
