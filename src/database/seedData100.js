/**
 * 100+ Production Example Data Seeder for Infotech Software SMS
 * Populates realistic Indian business records across all tables:
 * - 105+ Customers
 * - 110+ Bookings
 * - 105+ Conversations
 * - 400+ Messages
 * - 6 Support Agents
 * - 30 Reviews
 * - 8 Broadcast Campaigns
 * - 12 Media Library items
 * - 50+ Audit Logs
 * - 20 Notifications
 * - 15 Bot Replies
 */
const { v4: uuidv4 } = require('uuid');

const INDIAN_NAMES = [
  'Rohan Verma', 'Priya Patel', 'Sunita Sharma', 'Vikramaditya Rao', 'Amit Kumar',
  'Deepak Gupta', 'Neha Singh', 'Mohammed Farhan', 'Ananya Joshi', 'Rajesh Aggarwal',
  'Pooja Mehta', 'Suresh Chandra', 'Meenakshi Iyer', 'Arvind Kejriwal', 'Kavita Reddy',
  'Sanjay Deshmukh', 'Manoj Tiwari', 'Pankaj Mishra', 'Shweta Chauhan', 'Gaurav Sen',
  'Alok Nath', 'Ritu Saxena', 'Kunal Kapoor', 'Divya Nair', 'Harish Rawat',
  'Bhavna Solanki', 'Nitin Gadkari', 'Swati Bhatt', 'Sameer Qureshi', 'Tanvi Mahajan',
  'Yogesh Yadav', 'Preeti Bajaj', 'Sachin Tendulkar', 'Archana Puran', 'Ashok Gehlot',
  'Geeta Phogat', 'Manish Sisodia', 'Aparna Sen', 'Tarun Gogoi', 'Rashmi Desai',
  'Vivek Oberoi', 'Jyoti Basu', 'Abhinav Bindra', 'Smriti Irani', 'Pradeep Sindhu',
  'Chitra Ramkrishna', 'Kishore Biyani', 'Nalini Singh', 'Dinesh Karthik', 'Shobha De',
  'Uday Kotak', 'Lalita Pawar', 'Naveen Jindal', 'Indra Nooyi', 'Raghuram Rajan',
  'Farida Jalal', 'Kapil Dev', 'Sarojini Naidu', 'Hemant Soren', 'Pallavi Sharda',
  'Bhupesh Baghel', 'Monika Bedi', 'Jitendra Prasad', 'Renuka Chowdhury', 'Mukesh Ambani',
  'Sonal Mansingh', 'Devendra Fadnavis', 'Kiran Bedi', 'Anil Kumble', 'Vidya Balan',
  'Girish Karnad', 'Mallika Sarabhai', 'Ajay Piramal', 'Sangeeta Bijlani', 'Sunil Mittal',
  'Kiran Mazumdar', 'Azim Premji', 'Shashi Tharoor', 'Sudha Murty', 'Nandan Nilekani',
  'Kiran Rao', 'Cyrus Mistry', 'Shikha Sharma', 'Anand Mahindra', 'Chanda Kochhar',
  'Gautam Adani', 'Barkha Dutt', 'Shiv Nadar', 'Radhika Roy', 'Vijay Shekhar Sharma',
  'Vinod Khosla', 'Falguni Nayar', 'Ritesh Agarwal', 'Byju Raveendran', 'Bhavish Aggarwal',
  'Deepinder Goyal', 'Supam Maheshwari', 'Sriharsha Majety', 'Vidit Aatrey', 'Nithin Kamath'
];

const CITIES = [
  'Noida', 'Azamgarh', 'Lucknow', 'Delhi', 'Mumbai', 'Bengaluru', 'Pune', 'Jaipur',
  'Ahmedabad', 'Varanasi', 'Kanpur', 'Patna', 'Indore', 'Surat', 'Bhopal', 'Chandigarh',
  'Hyderabad', 'Chennai', 'Kolkata', 'Nagpur', 'Agra', 'Meerut', 'Gorakhpur', 'Prayagraj'
];

const BUSINESSES = [
  'Retail Supermarket', 'Textile Wholesaler', 'Multi-Speciality Hospital', 'Public School',
  'Pharma Distribution', 'Automobile Dealership', 'Electronics Mart', 'Hardware & Sanitary',
  'Coaching Institute', 'Jewellery Showroom', 'Logistics & Cargo', 'Bakery Chain',
  'Footwear Plaza', 'Diagnostic Laboratory', 'Furniture Emporium', 'Hotel & Banquet'
];

const SERVICES_CATALOG = [
  { name: 'GST Billing & Invoicing Software', price: '₹6,999/yr' },
  { name: 'ERP Software Solutions', price: '₹45,000 onwards' },
  { name: 'Bulk SMS Starter Pack', price: '₹2,200 (10,000 SMS)' },
  { name: 'Transactional SMS Gateway', price: '₹0.22 / SMS' },
  { name: 'School & Hospital Management Systems', price: '₹24,999/yr' },
  { name: 'CRM Software Solutions', price: '₹12,000/yr' },
  { name: 'Custom Mobile & Web Application', price: '₹35,000 onwards' },
  { name: 'WhatsApp Cloud API Integration', price: '₹14,999/yr' }
];

function getRandomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getRandomWeightedStatus() {
  const rand = Math.random() * 100;
  if (rand < 38) return 'Completed';
  if (rand < 75) return 'Confirmed';
  if (rand < 92) return 'Pending';
  if (rand < 96) return 'Rescheduled';
  if (rand < 98) return 'Cancelled';
  return 'Rejected';
}

function getRandomDateWithin(daysAgo, daysForward = 0) {
  const now = Date.now();
  const pastMs = daysAgo * 24 * 60 * 60 * 1000;
  const forwardMs = daysForward * 24 * 60 * 60 * 1000;
  const randomTime = now - pastMs + Math.random() * (pastMs + forwardMs);
  return new Date(randomTime);
}

function seed100PlusData(db) {
  if (!db || !db.sqlite) return;

  const currentBookings = db.get('SELECT COUNT(*) as cnt FROM bookings')?.cnt || 0;
  const currentCustomers = db.get('SELECT COUNT(*) as cnt FROM customers')?.cnt || 0;

  if (currentBookings >= 100 && currentCustomers >= 100) {
    console.log(`[SeedData100] Already populated with ${currentCustomers} customers and ${currentBookings} bookings.`);
    return;
  }

  console.log('[SeedData100] Seeding 100+ realistic production data records...');
  try { db.sqlite.exec('BEGIN TRANSACTION;'); } catch (_) {}

  // 1. SEED SUPPORT AGENTS (6 agents)
  const agentsCount = db.get('SELECT COUNT(*) as cnt FROM agents')?.cnt || 0;
  const agentIds = [];
  if (agentsCount === 0) {
    const agentsList = [
      { id: 'agent_rahul', name: 'Rahul Sharma', email: 'rahul.sharma@infotechsoftwaresms.com', phone: '919876543001', skills: 'ERP, CRM, Billing', hours: '09:00 AM - 06:00 PM', maxChats: 15, isOnline: 1 },
      { id: 'agent_priya', name: 'Priya Patel', email: 'priya.patel@infotechsoftwaresms.com', phone: '919876543002', skills: 'Bulk SMS, WhatsApp API, DLT', hours: '09:30 AM - 06:30 PM', maxChats: 12, isOnline: 1 },
      { id: 'agent_amit', name: 'Amit Kumar', email: 'amit.kumar@infotechsoftwaresms.com', phone: '919876543003', skills: 'POS Billing, Barcode, Thermal Printer', hours: '10:00 AM - 07:00 PM', maxChats: 10, isOnline: 1 },
      { id: 'agent_neha', name: 'Neha Singh', email: 'neha.singh@infotechsoftwaresms.com', phone: '919876543004', skills: 'Customer Onboarding, Training', hours: '09:00 AM - 05:30 PM', maxChats: 10, isOnline: 1 },
      { id: 'agent_vikram', name: 'Vikram Malhotra', email: 'vikram.m@infotechsoftwaresms.com', phone: '919876543005', skills: 'API Integration, Cloud Servers', hours: '12:00 PM - 09:00 PM', maxChats: 15, isOnline: 1 },
      { id: 'agent_ananya', name: 'Ananya Deshmukh', email: 'ananya.d@infotechsoftwaresms.com', phone: '919876543006', skills: 'General Enquiries, Bookings', hours: '09:30 AM - 06:30 PM', maxChats: 8, isOnline: 0 }
    ];

    for (const ag of agentsList) {
      db.run(
        `INSERT INTO agents (id, name, email, phone, is_online, max_active_chats, active_chats_count, working_hours, skills)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [ag.id, ag.name, ag.email, ag.phone, ag.isOnline, ag.maxChats, ag.hours, ag.skills]
      );
      agentIds.push(ag.id);
    }
  } else {
    const rows = db.query('SELECT id FROM agents');
    for (const r of rows) agentIds.push(r.id);
  }

  // 2. SEED 105 CUSTOMERS, CONVERSATIONS, MESSAGES, AND 110 BOOKINGS
  const TAG_OPTIONS = [
    'Retailer, High Priority', 'Wholesaler, GST Ready', 'Hospital OPD', 'School Principal',
    'Bulk SMS Buyer', 'VIP Enterprise', 'Interested in Demo', 'Quote Pending', 'Follow-up Needed'
  ];

  for (let i = 1; i <= 105; i++) {
    const phone = `91981001${String(i).padStart(4, '0')}`;
    const name = INDIAN_NAMES[(i - 1) % INDIAN_NAMES.length];
    const city = CITIES[(i - 1) % CITIES.length];
    const biz = BUSINESSES[(i - 1) % BUSINESSES.length];
    const custId = `cust_${phone}`;
    const convId = `conv_${phone}`;
    const tag = getRandomItem(TAG_OPTIONS);

    const firstDate = getRandomDateWithin(45, 0);
    const lastDate = new Date(firstDate.getTime() + Math.random() * (Date.now() - firstDate.getTime()));
    const firstIso = firstDate.toISOString();
    const lastIso = lastDate.toISOString();

    const totalMsgs = Math.floor(Math.random() * 20) + 4;
    const totalBookings = Math.floor(Math.random() * 2) + 1;
    const isBlocked = i === 13 || i === 47 ? 'blocked' : 'active';
    const lang = i % 5 === 0 ? 'hi' : (i % 3 === 0 ? 'hinglish' : 'en');

    // Customer record
    db.run(
      `INSERT OR IGNORE INTO customers (id, phone, name, email, language, status, tags, notes, first_interaction_at, last_interaction_at, total_messages, total_bookings)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        custId,
        phone,
        name,
        `${name.toLowerCase().replace(/\s+/g, '.')}${i}@gmail.com`,
        lang,
        isBlocked,
        tag,
        `Business: ${name} ${biz}, City: ${city}. Interested in automated software solutions.`,
        firstIso,
        lastIso,
        totalMsgs,
        totalBookings
      ]
    );

    // Conversation record
    const convStatus = i % 4 === 0 ? 'assigned' : (i % 5 === 0 ? 'closed' : 'open');
    const isHumanTakeover = convStatus === 'assigned' ? 1 : 0;
    const assignedAgent = isHumanTakeover ? getRandomItem(agentIds) : null;
    const unread = (convStatus === 'open' && i % 3 === 0) ? Math.floor(Math.random() * 3) + 1 : 0;

    const lastMsgSamples = [
      `Need demo for ${biz} software in ${city}`,
      'Please send pricing details for 50,000 promotional SMS',
      'Booking appointment confirmed. Thank you!',
      'Can you integrate barcode scanner with GST Billing?',
      'Please connect me to customer care executive.',
      'Our team will visit your Noida branch tomorrow at 11 AM.'
    ];
    const lastMsg = getRandomItem(lastMsgSamples);

    db.run(
      `INSERT OR IGNORE INTO conversations (id, phone, customer_id, assigned_agent_id, status, human_agent_takeover, unread_count, last_message, last_message_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        convId,
        phone,
        custId,
        assignedAgent,
        convStatus,
        isHumanTakeover,
        unread,
        lastMsg,
        lastIso,
        firstIso
      ]
    );

    // Seed realistic messages for this customer
    const msgId1 = `msg_${phone}_1`;
    const msgId2 = `msg_${phone}_2`;
    const msgId3 = `msg_${phone}_3`;
    const msgId4 = `msg_${phone}_4`;

    db.run(
      `INSERT OR IGNORE INTO messages (id, conversation_id, conversation_phone, direction, sender_type, text, message_type, delivery_status, created_at)
       VALUES (?, ?, ?, 'inbound', 'customer', ?, 'text', 'read', ?)`,
      [msgId1, convId, phone, 'Hello, I want details regarding software and SMS services.', firstIso]
    );

    db.run(
      `INSERT OR IGNORE INTO messages (id, conversation_id, conversation_phone, direction, sender_type, text, message_type, delivery_status, created_at)
       VALUES (?, ?, ?, 'outbound', 'bot', ?, 'text', 'read', ?)`,
      [msgId2, convId, phone, `🌟 Welcome to *Infotech Software SMS*!\n\nHello ${name}! How can we help you today?\n1️⃣ Our Services\n2️⃣ Software Solutions\n3️⃣ SMS Services\n4️⃣ Pricing & Plans\n5️⃣ Book Appointment\n8️⃣ Talk to Human`, new Date(firstDate.getTime() + 2000).toISOString()]
    );

    db.run(
      `INSERT OR IGNORE INTO messages (id, conversation_id, conversation_phone, direction, sender_type, text, message_type, delivery_status, created_at)
       VALUES (?, ?, ?, 'inbound', 'customer', ?, 'text', 'read', ?)`,
      [msgId3, convId, phone, lastMsg, lastIso]
    );

    db.run(
      `INSERT OR IGNORE INTO messages (id, conversation_id, conversation_phone, direction, sender_type, text, message_type, delivery_status, created_at)
       VALUES (?, ?, ?, 'outbound', ?, ?, 'text', 'delivered', ?)`,
      [
        msgId4,
        convId,
        phone,
        isHumanTakeover ? 'agent' : 'bot',
        isHumanTakeover
          ? `Hello ${name}, this is Rahul from support. I am reviewing your enquiry for ${biz}. We will arrange a live demonstration!`
          : `✅ Thank you ${name}! Your request has been acknowledged. Our consultant will connect with you shortly.`,
        new Date(lastDate.getTime() + 3000).toISOString()
      ]
    );
  }

  // 3. SEED 110 BOOKINGS WITH REALISTIC DATES & STATUSES
  const TIME_SLOTS = ['10:00 AM', '11:30 AM', '02:00 PM', '03:30 PM', '04:30 PM', '05:30 PM'];

  for (let b = 1; b <= 110; b++) {
    const bookingNum = `BK-${1000 + b}`;
    const custIndex = (b - 1) % 105;
    const phone = `91981001${String(custIndex + 1).padStart(4, '0')}`;
    const name = INDIAN_NAMES[custIndex % INDIAN_NAMES.length];
    const srv = getRandomItem(SERVICES_CATALOG);
    const status = getRandomWeightedStatus();
    const city = CITIES[b % CITIES.length];

    // Dates between 30 days ago and 15 days in future
    const bDate = getRandomDateWithin(30, 15);
    const dateStr = bDate.toISOString().slice(0, 10);
    const timeStr = getRandomItem(TIME_SLOTS);
    const createdIso = new Date(bDate.getTime() - (2 * 24 * 60 * 60 * 1000)).toISOString();
    const assignedAgent = (status === 'Confirmed' || status === 'Completed') ? getRandomItem(agentIds) : null;

    db.run(
      `INSERT OR IGNORE INTO bookings (id, booking_number, customer_id, customer_name, customer_phone, service_name, booking_date, booking_time, status, assigned_agent_id, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `book_${b}`,
        bookingNum,
        `cust_${phone}`,
        name,
        phone,
        srv.name,
        dateStr,
        timeStr,
        status,
        assignedAgent,
        `Location: ${city}. Plan: ${srv.price}. Requirement: Demonstration for 3 counters & barcode scanner integration.`,
        createdIso
      ]
    );
  }

  // 4. SEED 30 REVIEWS & RATINGS (Section 18)
  const reviewsCount = db.get('SELECT COUNT(*) as cnt FROM reviews')?.cnt || 0;
  if (reviewsCount === 0) {
    const REVIEW_COMMENTS = [
      { stars: 5, text: 'The GST billing software made our daily retail billing super fast! Barcode scanner works smoothly.', reply: 'Thank you for your valuable feedback! Glad we could streamline your retail counter.' },
      { stars: 5, text: 'Excellent WhatsApp automated bot! Customers are booking appointments easily without any staff hassle.', reply: 'Happy to support your business automation!' },
      { stars: 5, text: 'Best Bulk SMS gateway in Uttar Pradesh. Fast DLT approval and 100% instant delivery reports.', reply: 'We pride ourselves on 99.9% SMS delivery rates. Thank you!' },
      { stars: 4, text: 'ERP software features are comprehensive. Multi-branch inventory tracking saved us countless hours.', reply: 'Thanks for trusting our ERP solutions. New reporting updates are coming soon!' },
      { stars: 5, text: 'Hospital management system is very intuitive. Doctors and reception staff learned it within a single day.', reply: 'Proud to empower your healthcare clinic! Best regards.' },
      { stars: 4, text: 'Affordable transactional SMS API. Documentation and webhook integration were seamless.', reply: 'Thank you! Let us know if you need higher throughput tier.' },
      { stars: 5, text: 'Great support team! Amit and Rahul resolved our thermal printer integration issue within 10 minutes.', reply: 'Our support team is always ready to assist you 24/7!' },
      { stars: 5, text: 'Custom web portal developed for our logistics firm was delivered on time and within budget.', reply: 'Honored to partner with your logistics operations!' },
      { stars: 4, text: 'School ERP report card generation and fee SMS notifications work like a charm.', reply: 'Thank you for choosing Infotech Software SMS!' },
      { stars: 5, text: 'WhatsApp Chatbot customer care response time is less than 2 seconds! Truly enterprise quality.', reply: 'We are thrilled you enjoy the AI chatbot engine!' }
    ];

    for (let r = 1; r <= 30; r++) {
      const custIndex = (r * 3) % 105;
      const phone = `91981001${String(custIndex + 1).padStart(4, '0')}`;
      const name = INDIAN_NAMES[custIndex % INDIAN_NAMES.length];
      const template = REVIEW_COMMENTS[(r - 1) % REVIEW_COMMENTS.length];
      const srv = getRandomItem(SERVICES_CATALOG);
      const isFeatured = (r <= 8) ? 1 : 0;
      const dateIso = getRandomDateWithin(25, 0).toISOString();

      db.run(
        `INSERT INTO reviews (id, customer_id, customer_name, customer_phone, service_name, rating, comment, reply, status, is_featured, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?)`,
        [
          `rev_${r}`,
          `cust_${phone}`,
          name,
          phone,
          srv.name,
          template.stars,
          template.text,
          template.reply,
          isFeatured,
          dateIso
        ]
      );
    }
  }

  // 5. SEED 8 BROADCAST CAMPAIGNS (Section 16)
  const broadcastsCount = db.get('SELECT COUNT(*) as cnt FROM broadcasts')?.cnt || 0;
  if (broadcastsCount === 0) {
    const campaigns = [
      { id: 'bc_diwali', name: 'Diwali Festive 50% Bonus SMS Blast', text: '🎆 Diwali Special! Recharge your Bulk SMS account today and get 50% extra SMS free. Valid till Diwali night. Reply 1 to activate.', audience: 'all', status: 'completed', total: 1500, sent: 1500, delivered: 1485, read: 1320, failed: 15 },
      { id: 'bc_gst_v3', name: 'GST Billing Software v3.5 Major Release', text: '🚀 Announcement: Version 3.5 of Infotech GST Billing is live with automated e-Way Bill generation and QR payment! Reply DEMO for update.', audience: 'active', status: 'completed', total: 850, sent: 850, delivered: 840, read: 720, failed: 10 },
      { id: 'bc_whatsapp_webinar', name: 'WhatsApp Marketing API Interactive Masterclass', text: '📱 Learn how to grow your business using WhatsApp Cloud API and Chatbot automation. Free live session on Friday 4 PM! Reply YES to register.', audience: 'tagged', status: 'completed', total: 620, sent: 620, delivered: 612, read: 540, failed: 8 },
      { id: 'bc_year_end', name: 'Financial Year End Billing & Stock Audit', text: '📊 Ensure your balance sheets and inventory ledgers are 100% compliant before March 31. Our specialists are offering free audit sessions!', audience: 'all', status: 'running', total: 500, sent: 340, delivered: 310, read: 260, failed: 5 },
      { id: 'bc_school_erp', name: 'New Session 2026-27 School ERP Enrollment', text: '🏫 Upgrade your school management system with automated fee reminders, GPS bus tracking, and online report cards. Reply 1 for brochure.', audience: 'tagged', status: 'scheduled', total: 300, sent: 0, delivered: 0, read: 0, failed: 0 },
      { id: 'bc_hospital_opd', name: 'Digital OPD & Clinic Prescription Pad Release', text: '🏥 Fast OPD ticket booking and digital prescription app for doctors and clinics. Special launch discount of 30% this month!', audience: 'tagged', status: 'draft', total: 250, sent: 0, delivered: 0, read: 0, failed: 0 },
      { id: 'bc_dlt_template', name: 'Important: TRAI DLT Template Verification Guide', text: '⚠️ As per TRAI guidelines, all commercial SMS headers and templates must be re-verified. Contact support for instant assistance.', audience: 'all', status: 'completed', total: 1100, sent: 1100, delivered: 1090, read: 980, failed: 10 },
      { id: 'bc_feedback_reward', name: 'Valued Customer Feedback Reward Program', text: '🎁 Thank you for being an Infotech Software partner! Share your review and receive a ₹500 credit voucher on your next service renewal.', audience: 'active', status: 'draft', total: 450, sent: 0, delivered: 0, read: 0, failed: 0 }
    ];

    for (const c of campaigns) {
      db.run(
        `INSERT INTO broadcasts (id, campaign_name, message_text, target_audience, status, total_recipients, sent_count, delivered_count, read_count, failed_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [c.id, c.name, c.text, c.audience, c.status, c.total, c.sent, c.delivered, c.read, c.failed]
      );
    }
  }

  // 6. SEED 12 MEDIA LIBRARY ITEMS (Section 15)
  const mediaCount = db.get('SELECT COUNT(*) as cnt FROM media')?.cnt || 0;
  if (mediaCount === 0) {
    const mediaFiles = [
      { id: 'med_1', filename: 'Infotech_Software_Catalog_2026.pdf', original: 'Infotech_Software_Catalog_2026.pdf', mime: 'application/pdf', size: 2450000, path: 'uploads/catalog.pdf', url: '/uploads/catalog.pdf', cat: 'document' },
      { id: 'med_2', filename: 'GST_Billing_Invoice_Format.pdf', original: 'GST_Billing_Invoice_Format.pdf', mime: 'application/pdf', size: 540000, path: 'uploads/invoice_sample.pdf', url: '/uploads/invoice_sample.pdf', cat: 'document' },
      { id: 'med_3', filename: 'ERP_Dashboard_Screenshot.png', original: 'ERP_Dashboard_Screenshot.png', mime: 'image/png', size: 1200000, path: 'uploads/erp_preview.png', url: '/uploads/erp_preview.png', cat: 'image' },
      { id: 'med_4', filename: 'POS_Thermal_Receipt_3inch.png', original: 'POS_Thermal_Receipt_3inch.png', mime: 'image/png', size: 340000, path: 'uploads/thermal_sample.png', url: '/uploads/thermal_sample.png', cat: 'image' },
      { id: 'med_5', filename: 'WhatsApp_Bot_Menu_Flow.png', original: 'WhatsApp_Bot_Menu_Flow.png', mime: 'image/png', size: 890000, path: 'uploads/bot_flow.png', url: '/uploads/bot_flow.png', cat: 'image' },
      { id: 'med_6', filename: 'School_ERP_Brochure.pdf', original: 'School_ERP_Brochure.pdf', mime: 'application/pdf', size: 1650000, path: 'uploads/school_erp.pdf', url: '/uploads/school_erp.pdf', cat: 'document' },
      { id: 'med_7', filename: 'Hospital_OPD_Software_Guide.pdf', original: 'Hospital_OPD_Software_Guide.pdf', mime: 'application/pdf', size: 1980000, path: 'uploads/hospital_guide.pdf', url: '/uploads/hospital_guide.pdf', cat: 'document' },
      { id: 'med_8', filename: 'Infotech_Software_Video_Tour.mp4', original: 'Infotech_Software_Video_Tour.mp4', mime: 'video/mp4', size: 8500000, path: 'uploads/tour.mp4', url: '/uploads/tour.mp4', cat: 'video' },
      { id: 'med_9', filename: 'Bulk_SMS_Gateway_Rates_2026.pdf', original: 'Bulk_SMS_Gateway_Rates_2026.pdf', mime: 'application/pdf', size: 480000, path: 'uploads/sms_rates.pdf', url: '/uploads/sms_rates.pdf', cat: 'document' },
      { id: 'med_10', filename: 'Customer_Audio_Welcome_Guide.mp3', original: 'Customer_Audio_Welcome_Guide.mp3', mime: 'audio/mpeg', size: 1800000, path: 'uploads/welcome_audio.mp3', url: '/uploads/welcome_audio.mp3', cat: 'audio' },
      { id: 'med_11', filename: 'DLT_Registration_Procedure.pdf', original: 'DLT_Registration_Procedure.pdf', mime: 'application/pdf', size: 1350000, path: 'uploads/dlt_guide.pdf', url: '/uploads/dlt_guide.pdf', cat: 'document' },
      { id: 'med_12', filename: 'UPI_QR_Code_Payment_Sample.png', original: 'UPI_QR_Code_Payment_Sample.png', mime: 'image/png', size: 420000, path: 'uploads/qr_sample.png', url: '/uploads/qr_sample.png', cat: 'image' }
    ];

    for (const m of mediaFiles) {
      db.run(
        `INSERT INTO media (id, filename, original_name, mime_type, file_size, file_path, url, category)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [m.id, m.filename, m.original, m.mime, m.size, m.path, m.url, m.cat]
      );
    }
  }

  // 7. SEED 50 AUDIT LOGS (Section 20)
  const auditLogsCount = db.get('SELECT COUNT(*) as cnt FROM audit_logs')?.cnt || 0;
  if (auditLogsCount < 30) {
    const AUDIT_ACTIONS = [
      { action: 'ADMIN_LOGIN', resource: 'admins', oldVal: null, newVal: 'Successful login from IP 127.0.0.1' },
      { action: 'BOOKING_STATUS_CONFIRMED', resource: 'bookings', oldVal: 'Pending', newVal: 'Confirmed' },
      { action: 'BOOKING_STATUS_COMPLETED', resource: 'bookings', oldVal: 'Confirmed', newVal: 'Completed' },
      { action: 'BOOKING_RESCHEDULED', resource: 'bookings', oldVal: null, newVal: JSON.stringify({ date: '2026-09-18', time: '03:00 PM' }) },
      { action: 'WELCOME_MESSAGE_UPDATED', resource: 'bot_settings', oldVal: 'Welcome to Infotech Software SMS', newVal: '🌟 Welcome to Infotech Software SMS! Your Trusted Partner.' },
      { action: 'SERVICE_PRICE_UPDATED', resource: 'services', oldVal: '₹5,999/yr', newVal: '₹6,999/yr' },
      { action: 'AGENT_ASSIGNED', resource: 'conversations', oldVal: null, newVal: 'Assigned to Rahul Sharma' },
      { action: 'BROADCAST_CAMPAIGN_STARTED', resource: 'broadcasts', oldVal: 'scheduled', newVal: 'running' },
      { action: 'AUTO_REPLY_CREATED', resource: 'bot_replies', oldVal: null, newVal: 'Keyword: payment, upi, bank' },
      { action: 'CUSTOMER_TAG_ADDED', resource: 'customers', oldVal: null, newVal: 'Tagged as VIP Retailer' }
    ];

    for (let al = 1; al <= 40; al++) {
      const template = AUDIT_ACTIONS[al % AUDIT_ACTIONS.length];
      const dateIso = getRandomDateWithin(20, 0).toISOString();
      db.run(
        `INSERT INTO audit_logs (id, admin_id, admin_name, action, resource, resource_id, old_value, new_value, ip_address, user_agent, created_at)
         VALUES (?, 'admin_super_01', 'System Super Admin', ?, ?, ?, ?, ?, '127.0.0.1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', ?)`,
        [uuidv4(), template.action, template.resource, `item_${al}`, template.oldVal, template.newVal, dateIso]
      );
    }
  }

  // 8. SEED 20 NOTIFICATIONS (Section 17)
  const notifsCount = db.get('SELECT COUNT(*) as cnt FROM notifications')?.cnt || 0;
  if (notifsCount < 15) {
    const NOTIF_TEMPLATES = [
      { title: 'New Booking Appointment', msg: 'Rohan Verma submitted a booking for GST Billing Software.', type: 'booking', link: '#bookings' },
      { title: 'High-Value Lead Received', msg: 'Priya Patel requested an ERP Quotation (Budget ₹50,000+).', type: 'enquiry', link: '#bookings' },
      { title: 'Human Agent Takeover', msg: 'Customer +919810010008 requested to speak to a live human agent.', type: 'conversation', link: '#livechat' },
      { title: 'Support Ticket #TICK-1002', msg: 'New support ticket created: Thermal printer paper cut issue.', type: 'system', link: '#dashboard' },
      { title: 'Broadcast Campaign Finished', msg: 'Diwali Festive Blast delivered successfully to 1,485 contacts.', type: 'system', link: '#broadcasts' },
      { title: '5-Star Customer Review', msg: 'Sunita Sharma left a 5-star review for Hospital Management System.', type: 'system', link: '#reviews' }
    ];

    for (let n = 1; n <= 15; n++) {
      const t = NOTIF_TEMPLATES[n % NOTIF_TEMPLATES.length];
      const dateIso = getRandomDateWithin(10, 0).toISOString();
      db.run(
        `INSERT INTO notifications (id, user_id, title, message, type, link, is_read, created_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`,
        [`notif_${n + 10}`, t.title, t.msg, t.type, t.link, n > 5 ? 1 : 0, dateIso]
      );
    }
  }

  // 9. SEED 15 COMPREHENSIVE BOT AUTO REPLIES (Section 5)
  const repliesCount = db.get('SELECT COUNT(*) as cnt FROM bot_replies')?.cnt || 0;
  if (repliesCount < 10) {
    const EXTRA_REPLIES = [
      {
        id: 'reply_demo',
        title: 'Free Live Software Demo',
        trigger_type: 'keyword',
        trigger_match: 'contains',
        trigger_value: 'demo,trial,dekhna,sample,test,presentation',
        response_type: 'text',
        response_content: '🎥 *Free Live Demonstration Available!*\n\nWe provide 1-on-1 personalized live demos via Google Meet or TeamViewer. Our engineer will demonstrate all features and answering all queries.\n\nReply *5* or *Book* to schedule a live demo slot today!',
        response_content_hi: '🎥 *फ्री लाइव डेमो उपलब्ध है!*\n\nहम गूगल मीट या टीमव्यूअर पर 1-ऑन-1 लाइव डेमो प्रदान करते हैं।\n\nलाइव डेमो बुक करने के लिए *5* या *Book* लिखकर भेजें!',
        response_content_hinglish: '🎥 *Free Live Demo Available!*\n\nHum Google Meet ya TeamViewer par 1-on-1 personalized demo arrange karte hain.\n\nLive demo book karne ke liye *5* ya *Book* reply karein!'
      },
      {
        id: 'reply_payment',
        title: 'Bank & UPI Payment Methods',
        trigger_type: 'keyword',
        trigger_match: 'contains',
        trigger_value: 'payment,upi,pay,bank,account,qr,gpay,phonepe,transfer',
        response_type: 'text',
        response_content: '💳 *Payment Options:*\n\n1. UPI / QR Code: `infotechsoftware@icici`\n2. Net Banking (IMPS/NEFT/RTGS):\n• Account Name: Infotech Software SMS\n• Account No: 123405009876\n• IFSC Code: ICIC0001234\n• Branch: Sector 62, Noida\n\nGST invoice will be dispatched immediately upon payment verification.',
        response_content_hi: '💳 *भुगतान के तरीके:*\n\n1. यूपीआई आईडी: `infotechsoftware@icici`\n2. बैंक खाता:\n• नाम: Infotech Software SMS\n• खाता संख्या: 123405009876\n• आईएफएससी: ICIC0001234',
        response_content_hinglish: '💳 *Payment Details:*\n\n1. UPI: `infotechsoftware@icici`\n2. Bank Transfer (NEFT/IMPS):\n• Infotech Software SMS\n• A/C: 123405009876, IFSC: ICIC0001234'
      },
      {
        id: 'reply_gst',
        title: 'GST Invoice Information',
        trigger_type: 'keyword',
        trigger_match: 'contains',
        trigger_value: 'gst,tax,invoice,input credit,bill,gstin',
        response_type: 'text',
        response_content: '🧾 *GST Invoicing & 100% Tax Input Credit:*\n\nAll our software licenses and SMS packages come with 18% GST tax invoices, eligible for full business input tax credit (ITC). Simply share your GSTIN during checkout!',
        response_content_hi: '🧾 *जीएसटी इनवॉइस एवं आईटीसी इनपुट क्रेडिट:*\n\nहमारे सभी सॉफ्टवेयर एवं एसएमएस पैकेजों पर 18% जीएसटी इनवॉइस जारी किया जाता है जिससे आपको पूरा इनपुट क्रेडिट प्राप्त होता है।',
        response_content_hinglish: '🧾 *GST Invoice & ITC Credit:*\n\nSabhi licenses aur SMS packs par 18% GST invoice milta hai jisse aapko full input tax credit milta hai.'
      },
      {
        id: 'reply_dlt',
        title: 'DLT SMS Registration Assistance',
        trigger_type: 'keyword',
        trigger_match: 'contains',
        trigger_value: 'dlt,telemarketer,header,template,trai,senderid',
        response_type: 'text',
        response_content: '📲 *Free DLT Approval Assistance:*\n\nWe provide end-to-end free assistance for TRAI DLT registration (Jio, Airtel, Vodafone, BSNL portals) including Sender Header and Message Content Template approvals within 24 to 48 hours!\n\nReply *8* to talk with our DLT compliance executive.',
        response_content_hi: '📲 *मुफ्त डीएलटी पंजीकरण सहायता:*\n\nहम ट्राई (TRAI) के नियमों अनुसार जियो, एयरटेल और बीएसएनएल पोर्टल्स पर डीएलटी हेडर और मैसेज टेम्पलेट का 24-48 घंटों में नि:शुल्क अप्रूवल करवाते हैं।',
        response_content_hinglish: '📲 *Free DLT Registration Help:*\n\nHum Jio/Airtel/BSNL portals par aapke business ka DLT Sender ID aur Templates 24-48 hours mein approve karwa kar dete hain.'
      },
      {
        id: 'reply_hardware',
        title: 'Hardware & Thermal Printer Compatibility',
        trigger_type: 'keyword',
        trigger_match: 'contains',
        trigger_value: 'hardware,printer,thermal,barcode,scanner,machine,pos,counter',
        response_type: 'text',
        response_content: '🖨️ *Hardware Compatibility:*\n\nOur Billing & ERP software seamlessly connects with:\n• All 2-inch and 3-inch Thermal Printers (USB, Bluetooth, LAN)\n• 1D & 2D Barcode Scanners\n• Electronic Weighing Scales\n• Cash Drawers and Touch POS terminals.\n\nPlug and play setup in under 5 minutes!',
        response_content_hi: '🖨️ *हार्डवेयर कम्पैटिबिलिटी:*\n\nहमारा बिलिंग सॉफ्टवेयर सभी 2-इंच और 3-इंच थर्मल प्रिंटर, बारकोड स्कैनर, और इलेक्ट्रॉनिक वजन मशीनों को तुरंत सपोर्ट करता है।',
        response_content_hinglish: '🖨️ *Hardware Support:*\n\nSabhi 2-inch aur 3-inch thermal printers, barcode scanners, weighing scale machine aur cash drawers ko direct support karta hai.'
      }
    ];

    for (const r of EXTRA_REPLIES) {
      db.run(
        `INSERT OR IGNORE INTO bot_replies (id, title, trigger_type, trigger_match, trigger_value, response_type, response_content, response_content_hi, response_content_hinglish, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [r.id, r.title, r.trigger_type, r.trigger_match, r.trigger_value, r.response_type, r.response_content, r.response_content_hi, r.response_content_hinglish]
      );
    }
  }

  const finalCustomers = db.get('SELECT COUNT(*) as cnt FROM customers')?.cnt || 0;
  const finalBookings = db.get('SELECT COUNT(*) as cnt FROM bookings')?.cnt || 0;
  const finalMessages = db.get('SELECT COUNT(*) as cnt FROM messages')?.cnt || 0;
  const finalReviews = db.get('SELECT COUNT(*) as cnt FROM reviews')?.cnt || 0;
  const finalBroadcasts = db.get('SELECT COUNT(*) as cnt FROM broadcasts')?.cnt || 0;
  const finalAgents = db.get('SELECT COUNT(*) as cnt FROM agents')?.cnt || 0;

  try { db.sqlite.exec('COMMIT;'); } catch (_) {}

  console.log(`[SeedData100] Successfully populated 100+ production dataset:`);
  console.log(`  - Customers:     ${finalCustomers}`);
  console.log(`  - Bookings:      ${finalBookings}`);
  console.log(`  - Messages:      ${finalMessages}`);
  console.log(`  - Reviews:       ${finalReviews}`);
  console.log(`  - Broadcasts:    ${finalBroadcasts}`);
  console.log(`  - Support Agents: ${finalAgents}`);
}

module.exports = { seed100PlusData };
