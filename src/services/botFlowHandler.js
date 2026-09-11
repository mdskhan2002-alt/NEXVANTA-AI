const db = require('../database/db');
const { detectLanguage } = require('./languageDetector');
const aiEngine = require('./aiEngine');
const socketManager = require('./socketManager');

class BotFlowHandler {
  /**
   * Process an incoming message from a WhatsApp customer
   * @param {string} phone - Customer's phone number
   * @param {string} text - Message text
   * @param {string} customerName - Sender profile name from WhatsApp
   * @returns {Promise<{ replyText: string, buttons?: Array, list?: Object, actionTaken?: string }>}
   */
  async handleIncomingMessage(phone, text, customerName = '') {
    const rawText = String(text || '').trim();
    let conversation = db.getConversation(phone);

    // If customer name is provided and not set in conversation, save it
    if (customerName && !conversation.name) {
      conversation.name = customerName;
      db.updateConversation(phone, { name: customerName });
    }

    // Detect / update language
    const currentLang = conversation.language || 'en';
    const detectedLang = detectLanguage(rawText, currentLang);
    if (detectedLang !== currentLang) {
      conversation.language = detectedLang;
      db.updateConversation(phone, { language: detectedLang });
    }
    const lang = conversation.language || 'en';

    // Check if Human Agent Takeover is active
    if (conversation.humanAgentTakeover) {
      // Check if user explicitly wants to return to bot
      if (/^(menu|bot|restart|start|exit|shuru|reset)$/i.test(rawText)) {
        db.updateConversation(phone, { humanAgentTakeover: false, flowState: 'IDLE', flowData: {} });
        return this.sendMainMenu(phone, lang);
      }

      // Customer is currently speaking to live human agent
      // We don't auto-reply, but notify the agent in dashboard
      socketManager.emitEvent('customer_message_to_agent', {
        phone,
        text: rawText,
        timestamp: new Date().toISOString()
      });
      return { replyText: null, actionTaken: 'routed_to_human_agent' };
    }

    // Check if user explicitly typed "menu", "start", "0", or "reset"
    if (/^(menu|start|shuru|restart|home|0|reset)$/i.test(rawText)) {
      db.resetConversationFlow(phone);
      return this.sendMainMenu(phone, lang);
    }

    // Process Active Multi-Step Slot-Filling Flows
    const state = conversation.flowState || 'IDLE';

    if (state.startsWith('SW_')) {
      return this.handleSoftwareFlow(phone, rawText, state, lang);
    }
    if (state.startsWith('SMS_')) {
      return this.handleSmsFlow(phone, rawText, state, lang);
    }
    if (state.startsWith('QUOTE_')) {
      return this.handleQuoteFlow(phone, rawText, state, lang);
    }
    if (state.startsWith('SUPPORT_')) {
      return this.handleSupportFlow(phone, rawText, state, lang);
    }
    if (state.startsWith('BOOKING_')) {
      return this.handleBookingFlow(phone, rawText, state, lang);
    }

    // Direct booking keyword shortcut
    if (/^(book|booking|appointment|mulaqat|schedule)$/i.test(rawText)) {
      return this.startBookingFlow(phone, lang);
    }

    // Check dynamic auto replies from Admin Panel (Section 5)
    const autoReply = db.findMatchingReply(rawText);
    if (autoReply) {
      const replyContent = (lang === 'hi' && autoReply.response_content_hi)
        ? autoReply.response_content_hi
        : ((lang === 'hinglish' && autoReply.response_content_hinglish)
        ? autoReply.response_content_hinglish
        : autoReply.response_content);
      return { replyText: replyContent, mediaUrl: autoReply.media_url, actionTaken: `auto_reply_${autoReply.id}` };
    }

    // Check dynamic menu items from Bot Builder (Section 4)
    const dynamicMenu = db.getBotMenuByKey('main_menu');
    if (dynamicMenu && dynamicMenu.items && /^\d+$/.test(rawText)) {
      const itemIndex = parseInt(rawText, 10) - 1;
      const selectedItem = dynamicMenu.items[itemIndex];
      if (selectedItem) {
        if (selectedItem.action_type === 'services') return this.sendServicesOverview(phone, lang);
        if (selectedItem.action_type === 'slot_flow') {
          if (selectedItem.action_payload === 'software') return this.startSoftwareFlow(phone, lang);
          if (selectedItem.action_payload === 'sms') return this.startSmsFlow(phone, lang);
        }
        if (selectedItem.action_type === 'booking') return this.startBookingFlow(phone, lang);
        if (selectedItem.action_type === 'quote') return this.startQuoteFlow(phone, lang);
        if (selectedItem.action_type === 'support') return this.startSupportFlow(phone, lang);
        if (selectedItem.action_type === 'human_agent') return this.handleHumanHandover(phone, lang);
        if (selectedItem.action_type === 'reply') {
          if (selectedItem.action_payload === 'pricing_overview') return this.sendPricingOverview(phone, lang);
          if (selectedItem.action_payload === 'contact_info') return this.sendContactInfo(phone, lang);
          const replyText = (lang === 'hi' && selectedItem.label_hi) ? selectedItem.label_hi : (selectedItem.action_payload || selectedItem.label);
          return { replyText, actionTaken: `menu_item_${selectedItem.id}` };
        }
      }
    }

    // Classify user intent if in IDLE state
    const { intent, data } = aiEngine.classifyIntent(rawText, state);

    switch (intent) {
      case 'GREETING':
      case 'SHOW_MENU':
        return this.sendMainMenu(phone, lang);

      case 'MENU_SERVICES':
        return this.sendServicesOverview(phone, lang);

      case 'MENU_SOFTWARE_SOLUTIONS':
        return this.startSoftwareFlow(phone, lang);

      case 'MENU_SMS_SERVICES':
        return this.startSmsFlow(phone, lang);

      case 'MENU_PRICING':
        return this.sendPricingOverview(phone, lang);

      case 'MENU_GET_QUOTE':
        return this.startQuoteFlow(phone, lang);

      case 'MENU_SUPPORT':
        return this.startSupportFlow(phone, lang);

      case 'MENU_CONTACT':
        return this.sendContactInfo(phone, lang);

      case 'MENU_HUMAN':
        return this.handleHumanHandover(phone, lang);

      case 'FAQ_MATCH':
        return this.sendFaqAnswer(phone, data, lang);

      default:
        // Try LLM if configured, otherwise polite fallback
        const llmReply = await aiEngine.generateLlmResponse({
          userMessage: rawText,
          language: lang
        });

        if (llmReply) {
          return { replyText: llmReply, actionTaken: 'llm_response' };
        }

        return this.sendFallback(phone, lang);
    }
  }

  // ==========================================
  // 1. WELCOME & MAIN MENU
  // ==========================================
  sendMainMenu(phone, lang) {
    const config = db.getBotConfig();
    const dynamicMenu = db.getBotMenuByKey ? db.getBotMenuByKey('main_menu') : null;

    let isReturning = false;
    try {
      const customer = db.getCustomerByPhone ? db.getCustomerByPhone(phone) : null;
      if (customer && (customer.total_conversations > 1 || customer.total_bookings > 0)) {
        isReturning = true;
      }
    } catch (e) {}

    let text = config.welcomeMessage[lang] || config.welcomeMessage.en;

    // If dynamic menu items exist and differ from standard items, dynamically render options list
    if (dynamicMenu && dynamicMenu.items && dynamicMenu.items.length > 0) {
      const defaultLabels = ['Our Services', 'Software Solutions', 'SMS Services', 'Pricing & Plans', 'Get a Quote', 'Customer Support', 'Contact Us', 'Talk to a Human'];
      const isCustomized = dynamicMenu.items.length !== 8 || dynamicMenu.items.some((item, idx) => item.label !== defaultLabels[idx]);
      
      if (isCustomized) {
        const numberEmojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
        const optionsList = dynamicMenu.items.map((item, idx) => {
          const icon = numberEmojis[idx] || `${idx + 1}️⃣`;
          const label = (lang === 'hi' && item.label_hi) ? item.label_hi : ((lang === 'hinglish' && item.label_hinglish) ? item.label_hinglish : item.label);
          return `${icon} ${label}`;
        }).join('\n');

        const header = (lang === 'hi') ? `🌟 *Infotech Software SMS* में आपका स्वागत है!\n\nकृपया एक विकल्प चुनें:` :
                       (lang === 'hinglish') ? `🌟 *Infotech Software SMS* mein aapka swagat hai!\n\nPlease ek option select karein:` :
                       `🌟 Welcome to *Infotech Software SMS*!\n\nPlease select an option:`;
        
        const footer = (lang === 'hi') ? `\n\n_(1 से ${dynamicMenu.items.length} तक का नंबर भेजें या अपनी जरूरत बताएं!)_` :
                       (lang === 'hinglish') ? `\n\n_(1 se ${dynamicMenu.items.length} tak ka number type karein ya requirement likhein!)_` :
                       `\n\n_(Reply with a number 1-${dynamicMenu.items.length} or describe what you need!)_`;

        text = `${header}\n\n${optionsList}${footer}`;
      }
    }

    return {
      replyText: text,
      actionTaken: 'welcome_menu'
    };
  }

  // ==========================================
  // 2. SERVICES OVERVIEW
  // ==========================================
  sendServicesOverview(phone, lang) {
    const services = db.getActiveServices();
    const swServices = services.filter(s => s.category === 'software');
    const smsServices = services.filter(s => s.category === 'sms');

    let text = '';
    if (lang === 'hi') {
      text = `🏢 *इन्फोटेक सॉफ्टवेयर एसएमएस - हमारी मुख्य सेवाएं:*\n\n` +
        `💻 *सॉफ्टवेयर सॉल्यूशंस:*\n` +
        swServices.map(s => `• *${s.nameHi || s.name}*: ${s.shortDesc}`).join('\n') +
        `\n\n📲 *एसएमएस और मैसेजिंग सेवाएं:*\n` +
        smsServices.map(s => `• *${s.nameHi || s.name}*: ${s.shortDesc}`).join('\n') +
        `\n\n📌 *आगे बढ़ने के लिए चुनें:*\n` +
        `*2* - सॉफ्टवेयर समाधान की जानकारी व पूछताछ\n` +
        `*3* - एसएमएस सेवा की दरें व जानकारी\n` +
        `*5* - कोटेशन (Quote) प्राप्त करें\n` +
        `*0* - मुख्य मेन्यू (Main Menu)`;
    } else if (lang === 'hinglish') {
      text = `🏢 *Infotech Software SMS - Hamari Services:*\n\n` +
        `💻 *Software Solutions:*\n` +
        swServices.map(s => `• *${s.name}*: ${s.shortDesc}`).join('\n') +
        `\n\n📲 *SMS & Messaging Services:*\n` +
        smsServices.map(s => `• *${s.name}*: ${s.shortDesc}`).join('\n') +
        `\n\n📌 *Aage ke options:*\n` +
        `*2* - Software Enquiry & Demo\n` +
        `*3* - SMS Services Requirement\n` +
        `*5* - Get a Quote\n` +
        `*0* - Main Menu`;
    } else {
      text = `🏢 *Infotech Software SMS - Our Services:*\n\n` +
        `💻 *Software Solutions:*\n` +
        swServices.map(s => `• *${s.name}*: ${s.shortDesc}`).join('\n') +
        `\n\n📲 *Enterprise SMS & Messaging:*\n` +
        smsServices.map(s => `• *${s.name}*: ${s.shortDesc}`).join('\n') +
        `\n\n📌 *Next Steps:*\n` +
        `Reply *2* for Software Solutions Enquiry\n` +
        `Reply *3* for SMS Services & Packages\n` +
        `Reply *5* to Get a Custom Quote\n` +
        `Reply *0* for Main Menu`;
    }

    return { replyText: text, actionTaken: 'services_overview' };
  }

  // ==========================================
  // 3. SOFTWARE SOLUTIONS FLOW (Lead Capture)
  // Collects: Name, Business Name, Mobile, Required Software, Number of users, Special requirements
  // One question at a time!
  // ==========================================
  startSoftwareFlow(phone, lang) {
    const conv = db.getConversation(phone);
    conv.flowState = 'SW_NAME';
    conv.flowData = { serviceRequired: 'Software Solutions', mobile: phone };
    db.save();

    let text = '';
    if (lang === 'hi') {
      text = `💻 *सॉफ्टवेयर सॉल्यूशंस पूछताछ (Software Enquiry)*\n\nहम आपकी जरूरत के अनुसार बेहतरीन सॉफ्टवेयर तैयार करते हैं।\n\nकृपया अपना *पूरा नाम* बताएं:`;
    } else if (lang === 'hinglish') {
      text = `💻 *Software Solutions Enquiry*\n\nHum aapke business ke liye best custom software provide karte hain!\n\nPlease apna *Full Name* batayein:`;
    } else {
      text = `💻 *Software Solutions Enquiry*\n\nWe build powerful custom software tailored to your business needs!\n\nPlease tell us your *Full Name*:`;
    }

    return { replyText: text, actionTaken: 'software_flow_started' };
  }

  handleSoftwareFlow(phone, input, state, lang) {
    const conv = db.getConversation(phone);
    const data = conv.flowData || {};

    if (state === 'SW_NAME') {
      data.name = input;
      conv.flowData = data;
      conv.flowState = 'SW_BIZ';
      db.save();

      let text = lang === 'hi'
        ? `धन्यवाद ${data.name}! आपकी *कंपनी या व्यवसाय (Business Name)* का क्या नाम है?`
        : lang === 'hinglish'
        ? `Thanks ${data.name}! Aapke *Business / Company* ka kya naam hai?`
        : `Thank you, ${data.name}! What is your *Business or Company Name*?`;
      return { replyText: text };
    }

    if (state === 'SW_BIZ') {
      data.businessName = input;
      conv.flowData = data;
      conv.flowState = 'SW_MOBILE';
      db.save();

      let text = lang === 'hi'
        ? `कृपया अपना संपर्क *मोबाइल नंबर* दर्ज करें (या 'सेम' टाइप करें यदि यह व्हाट्सऐप नंबर ही है):`
        : lang === 'hinglish'
        ? `Please apna contact *Mobile Number* share karein (ya 'same' likhein agar yahi WhatsApp number hai):`
        : `Please provide your contact *Mobile Number* (or reply 'same' if this WhatsApp number is preferred):`;
      return { replyText: text };
    }

    if (state === 'SW_MOBILE') {
      const lower = input.toLowerCase();
      if (lower === 'same' || lower === 'yahi' || lower === 'ha' || lower === 'yes') {
        data.mobile = phone;
      } else {
        const cleaned = input.replace(/[^\d+]/g, '');
        data.mobile = cleaned.length >= 7 ? cleaned : phone;
      }
      conv.flowData = data;
      conv.flowState = 'SW_TYPE';
      db.save();

      let text = lang === 'hi'
        ? `आपको किस प्रकार का सॉफ्टवेयर चाहिए?\n(उदा: ERP, CRM, बिलिंग/इनवॉइसिंग, स्कूल ERP, अस्पताल प्रबंधन, या कस्टम वेब/ऐप):`
        : lang === 'hinglish'
        ? `Aapko kis type ka software chahiye?\n(e.g., ERP, CRM, Billing & Invoicing, School/Hospital ERP, Mobile App, etc.):`
        : `What type of software do you need?\n(e.g., ERP, CRM, Billing & Invoicing, School/Hospital ERP, Mobile App, or Custom Web Application):`;
      return { replyText: text };
    }

    if (state === 'SW_TYPE') {
      data.softwareType = input;
      conv.flowData = data;
      conv.flowState = 'SW_USERS';
      db.save();

      let text = lang === 'hi'
        ? `अनुमानित रूप से कितने *यूज़र्स (Users) या शाखाएं (Branches)* इस सॉफ्टवेयर का उपयोग करेंगे? (उदा: 1-5, 10-20, या अनलिमिटेड):`
        : lang === 'hinglish'
        ? `Approx kitne *Users ya Branches* is software ko use karenge? (e.g. 1-5, 10-20, ya Unlimited):`
        : `Approximately how many *users or branches* will use the software? (e.g., 1-5, 10-20, or Unlimited):`;
      return { replyText: text };
    }

    if (state === 'SW_USERS') {
      data.usersCount = input;
      conv.flowData = data;
      conv.flowState = 'SW_REQ';
      db.save();

      let text = lang === 'hi'
        ? `क्या कोई विशेष फीचर्स या आवश्यकताएं हैं जिन्हें आप शामिल करना चाहते हैं? (या 'नहीं' टाइप करें):`
        : lang === 'hinglish'
        ? `Koi specific requirement ya special features jo aapko chahiye? (ya 'nahi' type karein):`
        : `Any special requirements, integrations, or specific features? (or reply 'None'):`;
      return { replyText: text };
    }

    if (state === 'SW_REQ') {
      data.requirements = input;
      conv.flowData = data;
      conv.flowState = 'SW_CONFIRM';
      db.save();

      let summary = '';
      if (lang === 'hi') {
        summary = `📋 *कृपया अपने विवरण की पुष्टि करें:*\n\n` +
          `• *नाम:* ${data.name}\n` +
          `• *व्यवसाय:* ${data.businessName}\n` +
          `• *मोबाइल:* ${data.mobile}\n` +
          `• *सॉफ्टवेयर:* ${data.softwareType}\n` +
          `• *यूज़र्स:* ${data.usersCount}\n` +
          `• *विशेष आवश्यकता:* ${data.requirements}\n\n` +
          `पुष्टि करने और जमा करने के लिए *1* भेजें\n` +
          `रद्द करने या फिर से शुरू करने के लिए *2* भेजें`;
      } else if (lang === 'hinglish') {
        summary = `📋 *Please apni details verify karein:*\n\n` +
          `• *Name:* ${data.name}\n` +
          `• *Business:* ${data.businessName}\n` +
          `• *Mobile:* ${data.mobile}\n` +
          `• *Software:* ${data.softwareType}\n` +
          `• *Users:* ${data.usersCount}\n` +
          `• *Requirements:* ${data.requirements}\n\n` +
          `Confirm & Submit karne ke liye *1* reply karein\n` +
          `Cancel / Restart karne ke liye *2* reply karein`;
      } else {
        summary = `📋 *Please verify your details:*\n\n` +
          `• *Name:* ${data.name}\n` +
          `• *Business:* ${data.businessName}\n` +
          `• *Mobile:* ${data.mobile}\n` +
          `• *Software:* ${data.softwareType}\n` +
          `• *Users:* ${data.usersCount}\n` +
          `• *Requirements:* ${data.requirements}\n\n` +
          `Reply *1* to Confirm & Submit\n` +
          `Reply *2* to Cancel / Restart`;
      }
      return { replyText: summary };
    }

    if (state === 'SW_CONFIRM') {
      if (input === '1' || /^(yes|haan|confirm|ok|submit|theek)$/i.test(input)) {
        // Save Lead to Database
        const newLead = db.createLead({
          name: data.name,
          mobile: data.mobile || phone,
          businessName: data.businessName,
          serviceRequired: `Software: ${data.softwareType || 'Custom'}`,
          requirements: `Users: ${data.usersCount || 'N/A'} | Notes: ${data.requirements || 'N/A'}`,
          usersCount: data.usersCount,
          source: 'whatsapp'
        });

        // Reset conversation state
        db.resetConversationFlow(phone);

        // Notify real-time dashboard
        socketManager.emitEvent('new_lead', newLead);
        socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

        let text = lang === 'hi'
          ? `✅ *धन्यवाद, ${data.name}!* आपकी सॉफ्टवेयर पूछताछ (Ref: *${newLead.id}*) सफलतापूर्वक दर्ज कर ली गई है।\n\nहमारे वरिष्ठ सॉफ्टवेयर कंसल्टेंट जल्द ही आपसे संपर्क करेंगे।\n\nमुख्य मेन्यू के लिए *0* या *Menu* टाइप करें।`
          : lang === 'hinglish'
          ? `✅ *Thank you, ${data.name}!* Aapki software enquiry (Ref: *${newLead.id}*) register ho chuki hai.\n\nHamare senior software consultant jaldi hi aapse contact karenge.\n\nMain Menu ke liye *0* ya *Menu* type karein.`
          : `✅ *Thank you, ${data.name}!* Your software enquiry (Ref: *${newLead.id}*) has been successfully received.\n\nOur senior software consultant will connect with you shortly.\n\nType *0* or *Menu* to return to the main menu.`;
        return { replyText: text, actionTaken: 'lead_captured' };
      } else {
        db.resetConversationFlow(phone);
        let text = lang === 'hi'
          ? `पूछताछ रद्द कर दी गई है। मुख्य मेन्यू के लिए *0* या *Menu* टाइप करें।`
          : `Enquiry cancelled. Type *0* or *Menu* to return to main menu.`;
        return { replyText: text };
      }
    }

    return this.sendFallback(phone, lang);
  }

  // ==========================================
  // 4. SMS SERVICES FLOW (Explain & Lead Capture)
  // Explains: Promotional, Transactional, OTP, Bulk SMS, API integration
  // ==========================================
  startSmsFlow(phone, lang) {
    const conv = db.getConversation(phone);
    conv.flowState = 'SMS_TYPE';
    conv.flowData = { serviceRequired: 'SMS Services', mobile: phone };
    db.save();

    let text = '';
    if (lang === 'hi') {
      text = `📲 *इन्फोटेक एसएमएस सेवाएं (SMS Services)*\n\nहम भारत की प्रमुख एंटरप्राइज एसएमएस प्रदाता कंपनी हैं:\n\n` +
        `1️⃣ *प्रमोशनल एसएमएस (Promotional)* - मार्केटिंग, ऑफर और डिस्काउंट (10 AM से 9 PM)\n` +
        `2️⃣ *ट्रांजेक्शनल एसएमएस (Transactional)* - 24x7 अलर्ट, बिलिंग व बुकिंग नोटिफिकेशन (DND पर भी)\n` +
        `3️⃣ *ओटीपी एसएमएस (OTP Service)* - 2-4 सेकंड अल्ट्रा-फास्ट ऑपरेटर डायरेक्ट रूट\n` +
        `4️⃣ *बल्क एसएमएस पोर्टल (Bulk SMS)* - एक्सेल अपलोड व वेब डैशबोर्ड\n` +
        `5️⃣ *एसएमएस एपीआई (API Integration)* - PHP, Node, Python, CRM के लिए आसान API\n\n` +
        `आप किस प्रकार की एसएमएस सेवा में रुचि रखते हैं? (1 से 5 नंबर या नाम भेजें):`;
    } else if (lang === 'hinglish') {
      text = `📲 *Infotech Enterprise SMS Services*\n\n` +
        `1️⃣ *Promotional SMS* - Marketing, offers & festival sales (10am-9pm)\n` +
        `2️⃣ *Transactional SMS* - 24x7 alerts, booking & order updates (DND allowed)\n` +
        `3️⃣ *OTP SMS Service* - 2-4 seconds ultra-fast delivery SLA\n` +
        `4️⃣ *Bulk SMS Portal* - Excel upload web portal for high volume blasts\n` +
        `5️⃣ *SMS & WhatsApp API* - REST API for instant CRM/software integration\n\n` +
        `Aapko kaunsi SMS service chahiye? (1-5 number ya naam reply karein):`;
    } else {
      text = `📲 *Infotech Enterprise SMS Services*\n\n` +
        `1️⃣ *Promotional SMS* - Marketing, offers & festive announcements (10am-9pm)\n` +
        `2️⃣ *Transactional SMS* - 24x7 alerts, booking & order updates (all numbers)\n` +
        `3️⃣ *OTP SMS Service* - 2-4 second ultra-fast direct operator routes\n` +
        `4️⃣ *Bulk SMS Portal* - Web portal with Excel/CSV upload\n` +
        `5️⃣ *SMS & WhatsApp API* - Easy REST API integration for websites & CRMs\n\n` +
        `Which SMS service are you interested in? (Reply with 1-5 or describe):`;
    }

    return { replyText: text, actionTaken: 'sms_flow_started' };
  }

  handleSmsFlow(phone, input, state, lang) {
    const conv = db.getConversation(phone);
    const data = conv.flowData || {};

    if (state === 'SMS_TYPE') {
      let selectedType = input;
      if (input === '1') selectedType = 'Promotional SMS';
      else if (input === '2') selectedType = 'Transactional SMS';
      else if (input === '3') selectedType = 'OTP SMS Service';
      else if (input === '4') selectedType = 'Bulk SMS Portal';
      else if (input === '5') selectedType = 'SMS API Integration';

      data.smsType = selectedType;
      conv.flowData = data;
      conv.flowState = 'SMS_VOLUME';
      db.save();

      let text = lang === 'hi'
        ? `उत्कृष्ट! आपकी मासिक एसएमएस आवश्यकता (Monthly Volume) लगभग कितनी होगी?\n(उदा: 10,000 / 50,000 / 1 लाख या अधिक):`
        : lang === 'hinglish'
        ? `Great! Aapki monthly expected SMS volume kitni hogi?\n(e.g., 10,000 / 50,000 / 1 Lakh+):`
        : `Great! What is your estimated monthly SMS volume?\n(e.g., 10,000 / 50,000 / 100,000+):`;
      return { replyText: text };
    }

    if (state === 'SMS_VOLUME') {
      data.smsVolume = input;
      conv.flowData = data;
      conv.flowState = 'SMS_NAME';
      db.save();

      let text = lang === 'hi'
        ? `कृपया अपना *नाम और कंपनी/व्यवसाय का नाम* दर्ज करें:`
        : lang === 'hinglish'
        ? `Please apna *Name aur Company/Business ka naam* share karein:`
        : `Please share your *Name and Company/Business Name*:`;
      return { replyText: text };
    }

    if (state === 'SMS_NAME') {
      data.name = input;
      conv.flowData = data;
      conv.flowState = 'SMS_CONFIRM';
      db.save();

      let summary = lang === 'hi'
        ? `📋 *कृपया पुष्टि करें:*\n\n` +
          `• *एसएमएस सेवा:* ${data.smsType}\n` +
          `• *मासिक वॉल्यूम:* ${data.smsVolume}\n` +
          `• *ग्राहक / कंपनी:* ${data.name}\n` +
          `• *मोबाइल नंबर:* ${phone}\n\n` +
          `सब्मिट करने के लिए *1* भेजें\nरद्द करने के लिए *2* भेजें`
        : `📋 *Please confirm your details:*\n\n` +
          `• *SMS Service:* ${data.smsType}\n` +
          `• *Monthly Volume:* ${data.smsVolume}\n` +
          `• *Customer/Company:* ${data.name}\n` +
          `• *Mobile:* ${phone}\n\n` +
          `Reply *1* to Submit Enquiry\nReply *2* to Cancel`;
      return { replyText: summary };
    }

    if (state === 'SMS_CONFIRM') {
      if (input === '1' || /^(yes|haan|confirm|ok|submit)$/i.test(input)) {
        const newLead = db.createLead({
          name: data.name,
          mobile: phone,
          businessName: data.name,
          serviceRequired: `SMS: ${data.smsType || 'Bulk SMS'}`,
          requirements: `Expected Volume: ${data.smsVolume || 'N/A'}`,
          source: 'whatsapp'
        });

        db.resetConversationFlow(phone);
        socketManager.emitEvent('new_lead', newLead);
        socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

        let text = lang === 'hi'
          ? `✅ *धन्यवाद!* आपकी एसएमएस पूछताछ (Ref: *${newLead.id}*) दर्ज कर ली गई है। हमारे एसएमएस स्पेशलिस्ट सर्वोत्तम डिस्काउंटेड दरों के साथ जल्द ही आपसे संपर्क करेंगे।\n\nमेन्यू के लिए *0* टाइप करें।`
          : `✅ *Thank you!* Your SMS enquiry (Ref: *${newLead.id}*) has been received. Our SMS specialist will contact you shortly with the best discounted rates!\n\nType *0* or *Menu* to return.`;
        return { replyText: text, actionTaken: 'sms_lead_captured' };
      } else {
        db.resetConversationFlow(phone);
        return { replyText: `Cancelled. Type *0* for main menu.` };
      }
    }

    return this.sendFallback(phone, lang);
  }

  // ==========================================
  // 5. PRICING & PLANS
  // Shows verified pricing from DB only. Never invents prices!
  // ==========================================
  sendPricingOverview(phone, lang) {
    const pricing = db.getActivePricing();

    if (!pricing || pricing.length === 0) {
      const fallback = lang === 'hi'
        ? `वर्तमान में मूल्य सूची अपडेट की जा रही है। मैं आपको हमारे सेल्स रिप्रेजेंटेटिव से कनेक्ट कर देता हूँ जो आपको सटीक जानकारी देंगे। 📞`
        : `Pricing plans are currently being updated. Let me connect you with our sales representative for a custom quotation! 📞`;
      return { replyText: fallback };
    }

    const smsPlans = pricing.filter(p => p.category === 'sms');
    const swPlans = pricing.filter(p => p.category === 'software');

    let text = '';
    if (lang === 'hi') {
      text = `💰 *इन्फोटेक सॉफ्टवेयर एसएमएस - अधिकृत मूल्य निर्धारण (Pricing & Plans):*\n\n` +
        `📲 *एसएमएस प्लान्स (SMS Plans):*\n` +
        smsPlans.map(p => `• *${p.planName}*: ${p.pricePerUnit} (${p.validity})\n  _${p.features?.slice(0, 2).join(', ')}_`).join('\n') +
        `\n\n💻 *सॉफ्टवेयर प्लान्स (Software Plans):*\n` +
        swPlans.map(p => `• *${p.planName}*: ${p.pricePerUnit} (${p.validity})\n  _${p.features?.slice(0, 2).join(', ')}_`).join('\n') +
        `\n\n⚠️ *नोट:* विशेष आवश्यकता या 5 लाख+ एसएमएस पर कस्टम डिस्काउंट उपलब्ध है।\n\n` +
        `*5* - कस्टम कोटेशन प्राप्त करें (Get a Quote)\n` +
        `*8* - सेल्स टीम से बात करें (Talk to Sales)\n` +
        `*0* - मुख्य मेन्यू (Main Menu)`;
    } else if (lang === 'hinglish') {
      text = `💰 *Infotech Software SMS - Verified Pricing & Plans:*\n\n` +
        `📲 *SMS Packages:*\n` +
        smsPlans.map(p => `• *${p.planName}*: ${p.pricePerUnit} (${p.validity})\n  _${p.features?.slice(0, 2).join(', ')}_`).join('\n') +
        `\n\n💻 *Software Solutions:*\n` +
        swPlans.map(p => `• *${p.planName}*: ${p.pricePerUnit} (${p.validity})\n  _${p.features?.slice(0, 2).join(', ')}_`).join('\n') +
        `\n\n💡 *Note:* Bulk discounts available for large volumes & enterprise projects.\n\n` +
        `Reply *5* to Get a Custom Quote\n` +
        `Reply *8* to Talk to a Sales Executive\n` +
        `Reply *0* for Main Menu`;
    } else {
      text = `💰 *Infotech Software SMS - Verified Pricing & Plans:*\n\n` +
        `📲 *SMS Packages:*\n` +
        smsPlans.map(p => `• *${p.planName}*: ${p.pricePerUnit} (${p.validity})\n  _${p.features?.slice(0, 2).join(', ')}_`).join('\n') +
        `\n\n💻 *Software Solutions:*\n` +
        swPlans.map(p => `• *${p.planName}*: ${p.pricePerUnit} (${p.validity})\n  _${p.features?.slice(0, 2).join(', ')}_`).join('\n') +
        `\n\n💡 *Note:* Custom pricing available for customized modules and high SMS volumes.\n\n` +
        `Reply *5* to Get a Quote\n` +
        `Reply *8* to Talk to Sales\n` +
        `Reply *0* for Main Menu`;
    }

    return { replyText: text, actionTaken: 'pricing_overview' };
  }

  // ==========================================
  // 6. GET A QUOTE FLOW
  // Collects: Customer name, Company/business name, Phone number, Service required, Approximate budget, Requirements
  // Confirms and saves enquiry!
  // ==========================================
  startQuoteFlow(phone, lang) {
    const conv = db.getConversation(phone);
    conv.flowState = 'QUOTE_NAME';
    conv.flowData = { mobile: phone };
    db.save();

    let text = lang === 'hi'
      ? `📝 *कोटेशन प्राप्त करें (Get a Quote)*\n\nहम आपको सर्वश्रेष्ठ मूल्य का प्रस्ताव प्रदान करेंगे।\n\nकृपया अपना *पूरा नाम* बताएं:`
      : lang === 'hinglish'
      ? `📝 *Get a Quote*\n\nHum aapke project ke liye best quotation provide karenge!\n\nPlease apna *Full Name* batayein:`
      : `📝 *Get a Quote*\n\nWe will prepare a customized quotation for your project.\n\nPlease provide your *Full Name*:`;

    return { replyText: text, actionTaken: 'quote_flow_started' };
  }

  handleQuoteFlow(phone, input, state, lang) {
    const conv = db.getConversation(phone);
    const data = conv.flowData || {};

    if (state === 'QUOTE_NAME') {
      data.name = input;
      conv.flowData = data;
      conv.flowState = 'QUOTE_BIZ';
      db.save();

      let text = lang === 'hi'
        ? `धन्यवाद ${data.name}! आपकी *कंपनी या व्यवसाय (Business Name)* का क्या नाम है?`
        : `Thank you, ${data.name}! What is your *Company or Business Name*?`;
      return { replyText: text };
    }

    if (state === 'QUOTE_BIZ') {
      data.businessName = input;
      conv.flowData = data;
      conv.flowState = 'QUOTE_PHONE';
      db.save();

      let text = lang === 'hi'
        ? `कृपया अपना संपर्क *फ़ोन नंबर* दर्ज करें (या 'सेम' टाइप करें):`
        : `Please provide your contact *Phone Number* (or type 'same'):`;
      return { replyText: text };
    }

    if (state === 'QUOTE_PHONE') {
      const lower = input.toLowerCase();
      data.mobile = (lower === 'same' || lower === 'yahi' || lower === 'yes') ? phone : input.replace(/[^\d+]/g, '');
      conv.flowData = data;
      conv.flowState = 'QUOTE_SERVICE';
      db.save();

      let text = lang === 'hi'
        ? `आपको किस सेवा के लिए कोटेशन चाहिए?\n(उदा: बल्क एसएमएस, कस्टम ईआरपी, बिलिंग सॉफ्टवेयर, या मोबाइल ऐप):`
        : `Which service do you need a quotation for?\n(e.g., Bulk SMS, Custom ERP, Billing Software, Mobile App, etc.):`;
      return { replyText: text };
    }

    if (state === 'QUOTE_SERVICE') {
      data.serviceRequired = input;
      conv.flowData = data;
      conv.flowState = 'QUOTE_BUDGET';
      db.save();

      let text = lang === 'hi'
        ? `आपका अनुमानित *बजट (Approximate Budget)* क्या है? (उदा: ₹10,000 - ₹25,000, ₹50,000+, या लचीला):`
        : `What is your *Approximate Budget*? (e.g., ₹10,000 - ₹25,000, ₹50,000+, or Flexible):`;
      return { replyText: text };
    }

    if (state === 'QUOTE_BUDGET') {
      data.budget = input;
      conv.flowData = data;
      conv.flowState = 'QUOTE_REQ';
      db.save();

      let text = lang === 'hi'
        ? `कृपया अपने प्रोजेक्ट की कोई विशेष आवश्यकताएं या विवरण संक्षेप में बताएं:`
        : `Please briefly describe your specific project requirements or features:`;
      return { replyText: text };
    }

    if (state === 'QUOTE_REQ') {
      data.requirements = input;
      conv.flowData = data;
      conv.flowState = 'QUOTE_CONFIRM';
      db.save();

      let summary = lang === 'hi'
        ? `📋 *कृपया कोटेशन विवरण की पुष्टि करें:*\n\n` +
          `• *नाम:* ${data.name}\n` +
          `• *कंपनी:* ${data.businessName}\n` +
          `• *फ़ोन:* ${data.mobile}\n` +
          `• *सेवा:* ${data.serviceRequired}\n` +
          `• *बजट:* ${data.budget}\n` +
          `• *विवरण:* ${data.requirements}\n\n` +
          `जमा करने के लिए *1* भेजें\nरद्द करने के लिए *2* भेजें`
        : `📋 *Please verify your quotation details:*\n\n` +
          `• *Name:* ${data.name}\n` +
          `• *Company:* ${data.businessName}\n` +
          `• *Phone:* ${data.mobile}\n` +
          `• *Service:* ${data.serviceRequired}\n` +
          `• *Budget:* ${data.budget}\n` +
          `• *Requirements:* ${data.requirements}\n\n` +
          `Reply *1* to Confirm & Submit\nReply *2* to Cancel`;
      return { replyText: summary };
    }

    if (state === 'QUOTE_CONFIRM') {
      if (input === '1' || /^(yes|haan|confirm|ok|submit)$/i.test(input)) {
        const newLead = db.createLead({
          name: data.name,
          mobile: data.mobile || phone,
          businessName: data.businessName,
          serviceRequired: `Quote: ${data.serviceRequired}`,
          requirements: data.requirements,
          budget: data.budget,
          source: 'whatsapp'
        });

        db.resetConversationFlow(phone);
        socketManager.emitEvent('new_lead', newLead);
        socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

        let text = lang === 'hi'
          ? `✅ *धन्यवाद, ${data.name}!* आपका कोटेशन अनुरोध (Ref: *${newLead.id}*) प्राप्त हो गया है।\n\nहमारी सेल्स टीम विस्तृत प्रपोजल और कोटेशन के साथ जल्द ही आपसे संपर्क करेगी।\n\nमुख्य मेन्यू के लिए *0* टाइप करें।`
          : `✅ *Thank you, ${data.name}!* Your quotation request (Ref: *${newLead.id}*) has been confirmed.\n\nOur sales team will get in touch with you shortly with a detailed proposal.\n\nType *0* or *Menu* to return.`;
        return { replyText: text, actionTaken: 'quote_captured' };
      } else {
        db.resetConversationFlow(phone);
        return { replyText: `Cancelled. Type *0* for main menu.` };
      }
    }

    return this.sendFallback(phone, lang);
  }

  // ==========================================
  // 7. CUSTOMER SUPPORT (Ticket Creation)
  // Collects problem description -> creates support ticket with ticket number!
  // ==========================================
  startSupportFlow(phone, lang) {
    const conv = db.getConversation(phone);
    conv.flowState = 'SUPPORT_NAME';
    conv.flowData = { customerPhone: phone };
    db.save();

    let text = lang === 'hi'
      ? `🛠️ *कस्टमर सपोर्ट डेस्क (Customer Support)*\n\nहमें आपकी सहायता करने में खुशी होगी।\n\nकृपया अपना *नाम* बताएं:`
      : lang === 'hinglish'
      ? `🛠️ *Customer Support Desk*\n\nHum aapki problem solve karne mein help karenge.\n\nPlease apna *Name* batayein:`
      : `🛠️ *Customer Support Desk*\n\nWe are here to assist you with any technical or account queries.\n\nPlease enter your *Name*:`;

    return { replyText: text, actionTaken: 'support_flow_started' };
  }

  handleSupportFlow(phone, input, state, lang) {
    const conv = db.getConversation(phone);
    const data = conv.flowData || {};

    if (state === 'SUPPORT_NAME') {
      data.customerName = input;
      conv.flowData = data;
      conv.flowState = 'SUPPORT_PROBLEM';
      db.save();

      let text = lang === 'hi'
        ? `धन्यवाद ${data.customerName}! कृपया अपनी *समस्या या सहायता की आवश्यकता* का विस्तार से विवरण दें:`
        : lang === 'hinglish'
        ? `Thanks ${data.customerName}! Please apni *problem ya issue* detail mein batayein:`
        : `Thank you, ${data.customerName}! Please describe your *problem or issue in detail*:`;
      return { replyText: text };
    }

    if (state === 'SUPPORT_PROBLEM') {
      data.problemDescription = input;

      // Create support ticket in database
      const ticket = db.createTicket({
        customerName: data.customerName,
        customerPhone: phone,
        problemDescription: data.problemDescription,
        priority: 'Medium',
        status: 'Open'
      });

      db.resetConversationFlow(phone);

      // Notify dashboard
      socketManager.emitEvent('new_ticket', ticket);
      socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

      let text = lang === 'hi'
        ? `🎫 *सपोर्ट टिकट दर्ज हो गया है!*\n\n• *टिकट संख्या:* *${ticket.ticketNumber}*\n• *स्थिति:* ओपन (Open)\n\nहमारी तकनीकी सहायता टीम को सूचित कर दिया गया है और वे शीघ्र ही आपके मामले की जांच करेंगे।\n\nमुख्य मेन्यू के लिए *0* टाइप करें।`
        : lang === 'hinglish'
        ? `🎫 *Support Ticket Registered!*\n\n• *Ticket No:* *${ticket.ticketNumber}*\n• *Status:* Open\n\nHamari technical support team ko alert bhej diya gaya hai, wo jaldi aapse connect karenge.\n\nMain Menu ke liye *0* type karein.`
        : `🎫 *Support Ticket Created Successfully!*\n\n• *Ticket Number:* *${ticket.ticketNumber}*\n• *Status:* Open\n\nOur technical support team has been notified and will resolve your issue promptly.\n\nType *0* or *Menu* to return to the main menu.`;

      return { replyText: text, actionTaken: 'ticket_created' };
    }

    return this.sendFallback(phone, lang);
  }

  // ==========================================
  // 7.5. BOOKING & APPOINTMENTS (Section 9)
  // Multi-step appointment slot-filling flow
  // ==========================================
  startBookingFlow(phone, lang) {
    const conv = db.getConversation(phone);
    conv.flowState = 'BOOKING_ASK_NAME';
    conv.flowData = {};
    db.save();

    const text = lang === 'hi'
      ? `📅 *अपॉइंटमेंट / सर्विस बुकिंग*\n\nकृपया अपना *पूरा नाम* दर्ज करें:`
      : lang === 'hinglish'
      ? `📅 *Appointment / Service Booking*\n\nPlease apna *Full Name* enter karein:`
      : `📅 *Book a Service / Appointment*\n\nPlease tell us your *Full Name*:`;

    return { replyText: text, actionTaken: 'booking_start' };
  }

  handleBookingFlow(phone, input, state, lang) {
    const conv = db.getConversation(phone);
    const data = conv.flowData || {};

    if (state === 'BOOKING_ASK_NAME') {
      data.customerName = input;
      conv.flowState = 'BOOKING_ASK_SERVICE';
      conv.flowData = data;
      db.save();

      const services = db.getActiveServices();
      const servicesList = services.slice(0, 6).map((s, idx) => `${idx + 1}. ${s.name}`).join('\n');

      const text = lang === 'hi'
        ? `धन्यवाद ${data.customerName}! आप किस सेवा के लिए बुकिंग करना चाहते हैं?\n\n${servicesList}\n\n(नंबर या सेवा का नाम लिखें)`
        : lang === 'hinglish'
        ? `Thank you ${data.customerName}! Aap kis service ke liye booking karna chahte hain?\n\n${servicesList}\n\n(Number ya service name type karein)`
        : `Thank you, ${data.customerName}! Which service would you like to book?\n\n${servicesList}\n\n(Type the number or service name)`;

      return { replyText: text };
    }

    if (state === 'BOOKING_ASK_SERVICE') {
      const services = db.getActiveServices();
      const idx = parseInt(input, 10) - 1;
      let selected = services[idx]?.name || input;
      data.serviceName = selected;
      conv.flowState = 'BOOKING_ASK_DATE';
      conv.flowData = data;
      db.save();

      const text = lang === 'hi'
        ? `कृपया अपनी पसंदीदा *तारीख* दर्ज करें (उदा. 2026-09-15 या कल):`
        : lang === 'hinglish'
        ? `Please apni preferred *Date* enter karein (e.g. 2026-09-15 ya Tomorrow):`
        : `Please enter your preferred *Date* (e.g. YYYY-MM-DD or Tomorrow):`;

      return { replyText: text };
    }

    if (state === 'BOOKING_ASK_DATE') {
      data.bookingDate = input;
      conv.flowState = 'BOOKING_ASK_TIME';
      conv.flowData = data;
      db.save();

      const text = lang === 'hi'
        ? `पसंदीदा *समय* क्या होगा? (उदा. 11:00 AM या 4:00 PM):`
        : lang === 'hinglish'
        ? `Preferred *Time* kya hoga? (e.g. 11:00 AM ya 4:00 PM):`
        : `What is your preferred *Time*? (e.g. 11:00 AM or 4:00 PM):`;

      return { replyText: text };
    }

    if (state === 'BOOKING_ASK_TIME') {
      data.bookingTime = input;
      conv.flowState = 'BOOKING_ASK_NOTES';
      conv.flowData = data;
      db.save();

      const text = lang === 'hi'
        ? `कोई विशेष टिप्पणी या आवश्यकता? (या 'कोई नहीं' लिखें):`
        : lang === 'hinglish'
        ? `Koi special requirement ya note? (ya 'None' likhein):`
        : `Any special notes or requirements? (or reply 'None'):`;

      return { replyText: text };
    }

    if (state === 'BOOKING_ASK_NOTES') {
      data.notes = input;
      conv.flowState = 'BOOKING_CONFIRM';
      conv.flowData = data;
      db.save();

      const text = lang === 'hi'
        ? `📋 *कृपया बुकिंग विवरण की पुष्टि करें:*\n\n• *नाम:* ${data.customerName}\n• *सेवा:* ${data.serviceName}\n• *तारीख:* ${data.bookingDate}\n• *समय:* ${data.bookingTime}\n• *नोट्स:* ${data.notes}\n\nपुष्टि करने के लिए *1* भेजें\nरद्द करने के लिए *2* भेजें`
        : lang === 'hinglish'
        ? `📋 *Please verify your booking details:*\n\n• *Name:* ${data.customerName}\n• *Service:* ${data.serviceName}\n• *Date:* ${data.bookingDate}\n• *Time:* ${data.bookingTime}\n• *Notes:* ${data.notes}\n\nConfirm karne ke liye *1* bhejein\nCancel karne ke liye *2* bhejein`
        : `📋 *Please verify your booking details:*\n\n• *Name:* ${data.customerName}\n• *Service:* ${data.serviceName}\n• *Date:* ${data.bookingDate}\n• *Time:* ${data.bookingTime}\n• *Notes:* ${data.notes}\n\nReply *1* to Confirm & Submit\nReply *2* to Cancel / Restart`;

      return { replyText: text };
    }

    if (state === 'BOOKING_CONFIRM') {
      if (input === '1') {
        const booking = db.createBooking({
          customerName: data.customerName,
          customerPhone: phone,
          serviceName: data.serviceName,
          bookingDate: data.bookingDate,
          bookingTime: data.bookingTime,
          notes: data.notes
        });

        db.resetConversationFlow(phone);
        socketManager.emitEvent('new_booking', booking);
        socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

        const text = lang === 'hi'
          ? `✅ *आपकी बुकिंग सफलतापूर्वक प्राप्त हो गई है!*\n\n• *बुकिंग नंबर:* *${booking.booking_number}*\n• *सेवा:* ${booking.service_name}\n• *तारीख:* ${booking.booking_date} (${booking.booking_time})\n• *स्थिति:* पेंडिंग (पुष्टि जल्द होगी)\n\nमुख्य मेन्यू के लिए *0* टाइप करें।`
          : lang === 'hinglish'
          ? `✅ *Aapki Booking Receive Ho Gayi Hai!*\n\n• *Booking Ref:* *${booking.booking_number}*\n• *Service:* ${booking.service_name}\n• *Date:* ${booking.booking_date} (${booking.booking_time})\n• *Status:* Pending (Confirmation jald aayega)\n\nMain menu ke liye *0* type karein.`
          : `✅ *Booking Request Received Successfully!*\n\n• *Booking Ref:* *${booking.booking_number}*\n• *Service:* ${booking.service_name}\n• *Date:* ${booking.booking_date} (${booking.booking_time})\n• *Status:* Pending Confirmation\n\nOur team has been notified. Type *0* or *Menu* for the main menu.`;

        return { replyText: text, actionTaken: 'booking_created' };
      } else {
        db.resetConversationFlow(phone);
        return {
          replyText: 'Booking request cancelled. Type *0* or *Menu* to return to the main menu.',
          actionTaken: 'booking_cancelled'
        };
      }
    }

    return this.sendFallback(phone, lang);
  }

  // ==========================================
  // 8. CONTACT US
  // Verified business contact details
  // ==========================================
  sendContactInfo(phone, lang) {
    const company = db.getCompany();
    const hours = company.businessHours?.[lang] || company.businessHours?.en || 'Monday - Saturday: 9:30 AM - 6:30 PM';

    let text = '';
    if (lang === 'hi') {
      text = `📍 *इन्फोटेक सॉफ्टवेयर एसएमएस - संपर्क सूत्र (Contact Us):*\n\n` +
        `🏢 *कार्यालय का पता:*\n${company.address}\n\n` +
        `📞 *फ़ोन नंबर:* ${company.phone} / ${company.altPhone}\n` +
        `💬 *व्हाट्सऐप:* ${company.whatsapp}\n` +
        `✉️ *ईमेल:* ${company.email}\n` +
        `🌐 *वेबसाइट:* ${company.website}\n` +
        `⏰ *कार्य समय:*\n${hours}\n\n` +
        `🗺️ *गूगल मैप्स लोकेशन:*\n${company.googleMapsUrl}\n\n` +
        `मुख्य मेन्यू के लिए *0* या *Menu* भेजें।`;
    } else if (lang === 'hinglish') {
      text = `📍 *Infotech Software SMS - Contact Details:*\n\n` +
        `🏢 *Office Address:*\n${company.address}\n\n` +
        `📞 *Phone:* ${company.phone} / ${company.altPhone}\n` +
        `💬 *WhatsApp:* ${company.whatsapp}\n` +
        `✉️ *Email:* ${company.email}\n` +
        `🌐 *Website:* ${company.website}\n` +
        `⏰ *Office Timings:*\n${hours}\n\n` +
        `🗺️ *Google Maps Link:*\n${company.googleMapsUrl}\n\n` +
        `Type *0* ya *Menu* to return.`;
    } else {
      text = `📍 *Infotech Software SMS - Verified Contact Details:*\n\n` +
        `🏢 *Head Office Address:*\n${company.address}\n\n` +
        `📞 *Phone:* ${company.phone} / ${company.altPhone}\n` +
        `💬 *WhatsApp:* ${company.whatsapp}\n` +
        `✉️ *Email:* ${company.email}\n` +
        `🌐 *Website:* ${company.website}\n` +
        `⏰ *Business Hours:*\n${hours}\n\n` +
        `🗺️ *Google Maps Location:*\n${company.googleMapsUrl}\n\n` +
        `Reply *0* or *Menu* to return to the main menu.`;
    }

    return { replyText: text, actionTaken: 'contact_info' };
  }

  // ==========================================
  // 9. HUMAN HANDOVER
  // Sets conversation flag & alerts dashboard
  // ==========================================
  handleHumanHandover(phone, lang) {
    const availableAgent = db.findAvailableAgent();
    const assignedAgentId = availableAgent ? availableAgent.id : null;

    const conv = db.updateConversation(phone, {
      humanAgentTakeover: true,
      assignedAgentId,
      status: 'assigned',
      flowState: 'IDLE'
    });

    const config = db.getBotConfig();
    const replyText = config.humanHandoverMessage?.[lang] || config.humanHandoverMessage?.en;

    db.createNotification({
      title: 'Human Agent Takeover',
      message: `Customer at ${phone} requested human assistance.${availableAgent ? ` Assigned to ${availableAgent.name}.` : ''}`,
      type: 'agent_assignment',
      link: '/#livechat'
    });

    // Alert dashboard via WebSocket
    socketManager.emitEvent('human_handover_requested', {
      phone,
      agentId: assignedAgentId,
      customerName: conv.name || 'Valued Customer',
      timestamp: new Date().toISOString()
    });
    socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

    return {
      replyText,
      actionTaken: 'human_handover_activated'
    };
  }

  // ==========================================
  // 10. FAQ ANSWER
  // ==========================================
  sendFaqAnswer(phone, faq, lang) {
    let q = faq.question;
    let a = faq.answer;

    if (lang === 'hi' && faq.answerHi) {
      q = faq.questionHi || faq.question;
      a = faq.answerHi;
    } else if (lang === 'hinglish' && faq.answerHinglish) {
      q = faq.questionHinglish || faq.question;
      a = faq.answerHinglish;
    }

    const text = `💡 *Q: ${q}*\n\n${a}\n\n_(Type *Menu* to see all options or *8* to talk to human support)_`;
    return { replyText: text, actionTaken: 'faq_answered' };
  }

  // ==========================================
  // 11. STRICT FALLBACK
  // Never hallucinates or makes up info
  // ==========================================
  sendFallback(phone, lang) {
    const config = db.getBotConfig();
    const fallbackText = config.fallbackMessage?.[lang] || config.fallbackMessage?.en;

    const text = `ℹ️ ${fallbackText}\n\n📞 Reply *8* to Talk to Human Agent\n🏠 Reply *0* or *Menu* for Main Menu`;
    return { replyText: text, actionTaken: 'strict_fallback' };
  }
}

module.exports = new BotFlowHandler();
