// Default seed data for Infotech Software SMS
module.exports = {
  company: {
    name: "Infotech Software SMS",
    tagline: "Premier Software & Enterprise SMS Solutions Partner",
    phone: "+91 98765 43210",
    altPhone: "+91 80000 12345",
    whatsapp: "+91 98765 43210",
    email: "contact@infotechsoftwaresms.com",
    supportEmail: "support@infotechsoftwaresms.com",
    salesEmail: "sales@infotechsoftwaresms.com",
    website: "https://www.infotechsoftwaresms.com",
    address: "Infotech Tower, 4th Floor, Tech Park Road, Sector 62, Noida, Uttar Pradesh 201309, India",
    businessHours: {
      en: "Monday to Saturday: 9:30 AM – 6:30 PM (IST)\nSunday: Closed (Emergency on-call support)",
      hi: "सोमवार से शनिवार: सुबह 9:30 बजे से शाम 6:30 बजे तक\nरविवार: बंद (आपातकालीन ऑन-कॉल सहायता उपलब्ध)",
      hinglish: "Monday se Saturday: 9:30 AM se 6:30 PM tak\nSunday: Closed (Emergency support available)"
    },
    googleMapsUrl: "https://maps.google.com/?q=Infotech+Software+SMS+Noida"
  },

  botConfig: {
    welcomeMessage: {
      en: `🌟 Welcome to *Infotech Software SMS*!\n\nThank you for contacting us. How can we help you today?\n\nPlease select an option:\n\n1️⃣ Our Services\n2️⃣ Software Solutions\n3️⃣ SMS Services\n4️⃣ Pricing & Plans\n5️⃣ Get a Quote\n6️⃣ Customer Support\n7️⃣ Contact Us\n8️⃣ Talk to a Human\n\n_(Reply with a number 1-8 or describe what you need in English, Hindi, or Hinglish!)_`,
      hi: `🌟 *Infotech Software SMS* में आपका स्वागत है!\n\nहमसे संपर्क करने के लिए धन्यवाद। आज हम आपकी क्या सहायता कर सकते हैं?\n\nकृपया एक विकल्प चुनें:\n\n1️⃣ हमारी सेवाएं (Our Services)\n2️⃣ सॉफ्टवेयर सॉल्यूशंस (Software Solutions)\n3️⃣ एसएमएस सेवाएं (SMS Services)\n4️⃣ मूल्य निर्धारण और योजनाएं (Pricing & Plans)\n5️⃣ कोटेशन प्राप्त करें (Get a Quote)\n6️⃣ ग्राहक सहायता (Customer Support)\n7️⃣ संपर्क सूत्र (Contact Us)\n8️⃣ लाइव एजेंट से बात करें (Talk to a Human)\n\n_(1 से 8 तक का नंबर भेजें या अपनी जरूरत हिंदी/हिंग्लिश में बताएं!)_`,
      hinglish: `🌟 *Infotech Software SMS* mein aapka swagat hai!\n\nHumse contact karne ke liye thank you. Aaj hum aapki kya help kar sakte hain?\n\nPlease ek option select karein:\n\n1️⃣ Our Services\n2️⃣ Software Solutions\n3️⃣ SMS Services\n4️⃣ Pricing & Plans\n5️⃣ Get a Quote\n6️⃣ Customer Support\n7️⃣ Contact Us\n8️⃣ Talk to a Human\n\n_(Aap 1-8 number type kar sakte hain ya apni requirement Hinglish/Hindi/English mein likh sakte hain!)_`
    },
    fallbackMessage: {
      en: "I don't have that information right now. Let me connect you with our team.",
      hi: "मेरे पास अभी यह जानकारी उपलब्ध नहीं है। मैं आपको हमारी टीम से कनेक्ट कर देता हूँ।",
      hinglish: "Mere paas abhi yeh information available nahi hai. Main aapko hamari team se connect kar deta hoon."
    },
    humanHandoverMessage: {
      en: "Connecting you with our support executive now. Our team has been notified and will be with you shortly! 👨‍💼",
      hi: "मैं आपको हमारे कस्टमर केयर एक्जीक्यूटिव से कनेक्ट कर रहा हूँ। हमारी टीम को सूचित कर दिया गया है। 👨‍💼",
      hinglish: "Aapko hamare customer care executive se connect kiya ja raha hai. Team ko notify kar diya gaya hai, jaldi hi aapse connect karenge! 👨‍💼"
    },
    aiEnabled: true,
    aiProvider: "hybrid", // "hybrid", "gemini", "openai"
    geminiApiKey: "",
    openaiApiKey: "",
    metaPhoneNumberId: process.env.META_PHONE_NUMBER_ID || "",
    metaAccessToken: process.env.META_ACCESS_TOKEN || "",
    metaVerifyToken: process.env.META_VERIFY_TOKEN || "infotech_verify_token_2026"
  },

  services: [
    {
      id: "srv_erp",
      category: "software",
      name: "ERP Software Solutions",
      nameHi: "ईआरपी सॉफ्टवेयर समाधान",
      nameHinglish: "ERP Software Solutions",
      shortDesc: "Comprehensive Enterprise Resource Planning for manufacturing, inventory & finance.",
      features: [
        "Inventory & Stock Management",
        "Financial Accounting & GST Filing",
        "Order & Supply Chain Tracking",
        "Multi-branch & Multi-warehouse support",
        "Real-time analytics & reporting"
      ],
      active: true
    },
    {
      id: "srv_crm",
      category: "software",
      name: "CRM Software",
      nameHi: "सीआरएम सॉफ्टवेयर",
      nameHinglish: "CRM Software",
      shortDesc: "Customer Relationship Management with automated lead capturing and sales pipeline.",
      features: [
        "Lead management from WhatsApp, Web, and Calls",
        "Automated follow-ups and reminders",
        "Sales pipeline tracking",
        "Customer history & communication logs",
        "Mobile app for on-field sales team"
      ],
      active: true
    },
    {
      id: "srv_billing",
      category: "software",
      name: "GST Billing & Invoicing Software",
      nameHi: "जीएसटी बिलिंग और इनवॉइसिंग सॉफ्टवेयर",
      nameHinglish: "GST Billing & Invoicing Software",
      shortDesc: "Fast, user-friendly billing software for retail shops, wholesalers, and distributors.",
      features: [
        "Instant thermal & A4 invoice printing",
        "Barcode scanner & POS integration",
        "Automated GST e-Way bills & e-Invoicing",
        "Customer ledger & payment reminders",
        "Works offline and syncs with cloud"
      ],
      active: true
    },
    {
      id: "srv_school_hospital",
      category: "software",
      name: "School & Hospital Management Systems",
      nameHi: "स्कूल और अस्पताल प्रबंधन सॉफ्टवेयर",
      nameHinglish: "School & Hospital Management Systems",
      shortDesc: "Dedicated ERP solutions for educational institutes, clinics, and multi-specialty hospitals.",
      features: [
        "School: Fee collection, attendance, report cards, parent SMS notifications",
        "Hospital: OPD/IPD, doctor appointments, bed management, pharmacy billing",
        "Role-based access for staff & administrators"
      ],
      active: true
    },
    {
      id: "srv_custom_apps",
      category: "software",
      name: "Custom Web & Mobile App Development",
      nameHi: "कस्टम वेब और मोबाइल ऐप डेवलपमेंट",
      nameHinglish: "Custom Web & Mobile App Development",
      shortDesc: "Tailor-made software, responsive web portals, and Android/iOS apps built to your exact specs.",
      features: [
        "Modern tech stack: Node.js, React, React Native, Python",
        "High security & scalable cloud deployment",
        "Clean UX/UI design & full source code ownership"
      ],
      active: true
    },
    {
      id: "srv_sms_promo",
      category: "sms",
      name: "Promotional SMS",
      nameHi: "प्रमोशनल एसएमएस (मार्केटिंग)",
      nameHinglish: "Promotional SMS (Marketing)",
      shortDesc: "High-speed bulk SMS delivery for marketing offers, festive sales, and promotions.",
      features: [
        "High throughput (up to 5,000 SMS/sec)",
        "Scheduled campaigns & contact group uploads",
        "Delivery time: 10:00 AM to 9:00 PM (TRAI compliant)",
        "DLT registration assistance included",
        "Live delivery reports (DLR)"
      ],
      active: true
    },
    {
      id: "srv_sms_trans",
      category: "sms",
      name: "Transactional SMS",
      nameHi: "ट्रांजेक्शनल एसएमएस (24x7)",
      nameHinglish: "Transactional SMS (24x7)",
      shortDesc: "Instant delivery 24 hours a day for order confirmations, booking receipts, and account alerts.",
      features: [
        "24x7x365 delivery to all numbers (including DND)",
        "Approved sender ID (6 characters header)",
        "High priority telecom gateway routing",
        "Instant delivery webhook callbacks"
      ],
      active: true
    },
    {
      id: "srv_sms_otp",
      category: "sms",
      name: "OTP SMS Service",
      nameHi: "ओटीपी एसएमएस सेवा (अल्ट्रा-फास्ट)",
      nameHinglish: "OTP SMS Service (Ultra Fast)",
      shortDesc: "Ultra-fast 2 to 4-second delivery for login authentications, passwords, and verifications.",
      features: [
        "Direct operator telco pipes (Airtel, Jio, Vi, BSNL)",
        "Failover backup routes ensuring 99.99% delivery",
        "Real-time OTP verification API",
        "Strict 2-4 seconds delivery SLA"
      ],
      active: true
    },
    {
      id: "srv_sms_bulk",
      category: "sms",
      name: "Bulk SMS Gateway & Portal",
      nameHi: "बल्क एसएमएस वेब पोर्टल",
      nameHinglish: "Bulk SMS Gateway & Portal",
      shortDesc: "Feature-rich web dashboard and desktop software to upload Excel files and blast SMS effortlessly.",
      features: [
        "Excel, CSV, and Contact Book upload",
        "Dynamic personalized fields (e.g. Dear {Name})",
        "Multi-language regional Unicode SMS support (Hindi, Marathi, etc.)",
        "Detailed analytics with failed number download"
      ],
      active: true
    },
    {
      id: "srv_sms_api",
      category: "sms",
      name: "SMS API & WhatsApp API Integration",
      nameHi: "एसएमएस और व्हाट्सएप एपीआई इंटीग्रेशन",
      nameHinglish: "SMS & WhatsApp API Integration",
      shortDesc: "Developer-friendly REST API for seamless integration with any website, CRM, or billing software.",
      features: [
        "Easy HTTP REST API with JSON response",
        "Ready code samples in PHP, Node.js, Python, Java, C#",
        "Official WhatsApp Business Cloud API integration",
        "Free integration support from our engineers"
      ],
      active: true
    }
  ],

  pricing: [
    {
      id: "prc_sms_1",
      category: "sms",
      planName: "SMS Starter Pack",
      smsCredits: "10,000 SMS",
      priceInr: 2200,
      pricePerUnit: "₹0.22 / SMS",
      validity: "1 Year",
      features: [
        "10,000 SMS Credits",
        "DLT Registration Assistance",
        "Web Portal + REST API Access",
        "Instant DLR Reports",
        "Email & Chat Support"
      ],
      active: true
    },
    {
      id: "prc_sms_2",
      category: "sms",
      planName: "SMS Business Pack",
      smsCredits: "50,000 SMS",
      priceInr: 9000,
      pricePerUnit: "₹0.18 / SMS",
      validity: "1 Year",
      features: [
        "50,000 SMS Credits",
        "High Priority Telco Gateway",
        "Fast 2-4s Delivery Route",
        "Web Portal + Full API Integration",
        "Dedicated Account Support"
      ],
      active: true
    },
    {
      id: "prc_sms_3",
      category: "sms",
      planName: "SMS Enterprise Pack",
      smsCredits: "1,00,000+ SMS",
      priceInr: 15000,
      pricePerUnit: "₹0.15 / SMS",
      validity: "Unlimited / Lifetime",
      features: [
        "1,00,000+ SMS Credits",
        "Premium Operator Direct Route",
        "Custom Sender ID Assistance",
        "Dedicated Account Manager & 24/7 Support",
        "Volume Discount for 5 Lakh+ packs"
      ],
      active: true
    },
    {
      id: "prc_sw_1",
      category: "software",
      planName: "GST Billing Software (Single User)",
      priceInr: 6999,
      pricePerUnit: "₹6,999 / year",
      validity: "1 Year (Renewal: ₹2,499/yr)",
      features: [
        "GST Invoicing & e-Way Bill",
        "Inventory & Barcode",
        "Customer Ledger & WhatsApp Invoices",
        "1 Year Free Support & Updates"
      ],
      active: true
    },
    {
      id: "prc_sw_2",
      category: "software",
      planName: "GST Billing Software (Multi-User Lifetime)",
      priceInr: 14999,
      pricePerUnit: "₹14,999 one-time",
      validity: "Lifetime License",
      features: [
        "Unlimited Billing & Items",
        "Multi-counter LAN / Cloud sync",
        "Staff permission controls",
        "Data backup & lifetime license"
      ],
      active: true
    },
    {
      id: "prc_sw_3",
      category: "software",
      planName: "Custom ERP / CRM / Custom Software",
      priceInr: 25000,
      pricePerUnit: "Starting from ₹25,000",
      validity: "Custom Scope & Milestone",
      features: [
        "Tailored to your exact business workflow",
        "Web, Cloud, and Mobile access",
        "Full database setup & data migration",
        "Dedicated developer & post-launch warranty"
      ],
      active: true
    }
  ],

  faqs: [
    {
      id: "faq_1",
      category: "sms",
      question: "What is DLT registration and is it required for sending SMS?",
      questionHi: "डीएलटी (DLT) रजिस्ट्रेशन क्या है और क्या यह एसएमएस भेजने के लिए जरूरी है?",
      questionHinglish: "DLT registration kya hai aur kya yeh SMS bhejne ke liye jaruri hai?",
      answer: "Yes, as per TRAI guidelines in India, DLT registration is mandatory for sending commercial and transactional SMS. Don't worry! Our team at Infotech Software SMS provides full end-to-end guidance to get your DLT entity, headers, and templates approved quickly.",
      answerHi: "हाँ, ट्राई (TRAI) के नियमों के अनुसार भारत में एसएमएस भेजने के लिए DLT पंजीकरण अनिवार्य है। हमारी इन्फोटेक टीम आपको DLT एंटिटी, हेडर और टेम्पलेट अप्रूवल में पूरी मदद करेगी।",
      answerHinglish: "Haan, TRAI rules ke hisaab se DLT registration mandatory hai. Don't worry, Infotech Software SMS ki team aapko DLT registration aur template approval mein complete help provide karegi."
    },
    {
      id: "faq_2",
      category: "sms",
      question: "What is the difference between Promotional and Transactional SMS?",
      questionHi: "प्रमोशनल और ट्रांजेक्शनल एसएमएस में क्या अंतर है?",
      questionHinglish: "Promotional aur Transactional SMS mein kya difference hai?",
      answer: "Promotional SMS is for marketing, discounts, and sales, delivered between 10 AM and 9 PM to non-DND numbers with random 6-digit numeric headers. Transactional SMS is for OTPs, alerts, and order confirmations, delivered 24x7 to all numbers (including DND) with an approved 6-character sender ID.",
      answerHi: "प्रमोशनल एसएमएस मार्केटिंग और डिस्काउंट के लिए होता है जो सुबह 10 से रात 9 बजे तक जाता है। ट्रांजेक्शनल एसएमएस ओटीपी, अलर्ट और बिलिंग के लिए 24x7 किसी भी नंबर पर जाता है।",
      answerHinglish: "Promotional SMS marketing ke liye hota hai (10am-9pm delivery). Transactional SMS OTPs, notifications aur alerts ke liye hota hai jo 24x7 deliver hota hai DND numbers par bhi."
    },
    {
      id: "faq_3",
      category: "software",
      question: "Can you customize software for my specific business?",
      questionHi: "क्या आप मेरे व्यवसाय के अनुसार सॉफ्टवेयर को कस्टमाइज़ कर सकते हैं?",
      questionHinglish: "Kya aap mere business ke according software customize kar sakte hain?",
      answer: "Absolutely! Infotech Software SMS specializes in custom software development tailored to your exact business requirements, workflows, and branding. We build ERPs, CRMs, billing systems, and mobile apps.",
      answerHi: "बिल्कुल! हम आपकी व्यावसायिक जरूरतों के अनुसार कस्टम सॉफ्टवेयर, ईआरपी और मोबाइल ऐप बनाते हैं।",
      answerHinglish: "Bilkul! Hum aapke specific business requirement ke hisab se customized ERP, CRM aur mobile apps develop karte hain."
    },
    {
      id: "faq_4",
      category: "software",
      question: "Do you provide after-sales training and customer support?",
      questionHi: "क्या आप सॉफ्टवेयर के बाद ट्रेनिंग और तकनीकी सहायता प्रदान करते हैं?",
      questionHinglish: "Kya aap software purchase ke baad training aur support dete hain?",
      answer: "Yes, we provide full software installation, online staff training, user manuals, and dedicated ongoing technical support via phone, WhatsApp, and remote desk (AnyDesk/TeamViewer).",
      answerHi: "हाँ, हम पूरा इंस्टॉलेशन, स्टाफ ट्रेनिंग और निरंतर तकनीकी सहायता प्रदान करते हैं।",
      answerHinglish: "Haan, hum complete setup, online staff training aur continuous phone/AnyDesk support provide karte hain."
    }
  ],

  initialLeads: [
    {
      id: "LEAD-1001",
      name: "Rajesh Sharma",
      mobile: "+91 98234 56789",
      businessName: "Sharma Enterprises & Distributors",
      serviceRequired: "Software: ERP Software Solutions",
      requirements: "Users: 15-20 | Notes: Multi-branch inventory & GST billing integration",
      usersCount: "15-20",
      budget: "₹45,000 - ₹60,000",
      status: "New",
      notes: "Customer contacted via WhatsApp. Wants online demo on Friday 3 PM.",
      source: "whatsapp",
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 2).toISOString()
    },
    {
      id: "LEAD-1002",
      name: "Amit Patel",
      mobile: "+91 97123 45678",
      businessName: "QuickMart Superstores",
      serviceRequired: "Software: GST Billing & Invoicing Software",
      requirements: "Users: 5 counters | Notes: Barcode thermal printer setup needed",
      usersCount: "5",
      budget: "₹14,999",
      status: "In Discussion",
      notes: "Sent proposal for multi-user lifetime license.",
      source: "whatsapp",
      createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 5).toISOString()
    },
    {
      id: "LEAD-1003",
      name: "Dr. Sunita Verma",
      mobile: "+91 99876 54321",
      businessName: "Aarogyam Specialty Clinic",
      serviceRequired: "Software: School & Hospital Management Systems",
      requirements: "Users: 8 | Notes: OPD appointments and patient WhatsApp reminders",
      usersCount: "8",
      budget: "₹35,000",
      status: "Contacted",
      notes: "Shared brochure and demo login details.",
      source: "whatsapp",
      createdAt: new Date(Date.now() - 3600000 * 30).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 12).toISOString()
    },
    {
      id: "LEAD-1004",
      name: "Vikram Malhotra",
      mobile: "+91 98450 11223",
      businessName: "FinPay Solutions Pvt Ltd",
      serviceRequired: "SMS: OTP SMS Service",
      requirements: "Expected Volume: 1,00,000 SMS/month for auth OTPs",
      usersCount: "",
      budget: "₹15,000 / month",
      status: "New",
      notes: "Need 2-sec delivery SLA and DLT template approval help.",
      source: "whatsapp",
      createdAt: new Date(Date.now() - 3600000 * 1).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 1).toISOString()
    }
  ],

  initialTickets: [
    {
      id: "TICK-1001",
      ticketNumber: "TICK-1001",
      customerName: "Vikram Malhotra",
      customerPhone: "+91 98450 11223",
      category: "SMS Gateway Support",
      problemDescription: "DLT header registration status check for transactional template",
      priority: "Medium",
      status: "Open",
      adminNotes: "Assigned to telecom integration desk.",
      createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 4).toISOString()
    },
    {
      id: "TICK-1002",
      ticketNumber: "TICK-1002",
      customerName: "Pooja Gupta",
      customerPhone: "+91 97654 32100",
      category: "Billing Software",
      problemDescription: "Need guidance to configure thermal barcode printer for retail counter 2",
      priority: "Low",
      status: "Resolved",
      adminNotes: "Resolved via AnyDesk remote session.",
      createdAt: new Date(Date.now() - 3600000 * 48).toISOString(),
      updatedAt: new Date(Date.now() - 3600000 * 24).toISOString()
    }
  ]
};
