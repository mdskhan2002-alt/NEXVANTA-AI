const axios = require('axios');
const db = require('../database/db');
const { detectLanguage } = require('./languageDetector');

class AiEngine {
  /**
   * Determine user intent from message
   */
  classifyIntent(text, currentFlowState = 'IDLE') {
    if (!text) return { intent: 'UNKNOWN', confidence: 0 };
    const clean = text.trim();
    const lower = clean.toLowerCase();

    // 1. Direct Menu Numbers (1 to 8)
    if (/^1(\.|\s|$)/.test(clean) || lower === 'services' || lower === '1') {
      return { intent: 'MENU_SERVICES', confidence: 1.0 };
    }
    if (/^2(\.|\s|$)/.test(clean) || lower === 'software' || lower === '2') {
      return { intent: 'MENU_SOFTWARE_SOLUTIONS', confidence: 1.0 };
    }
    if (/^3(\.|\s|$)/.test(clean) || lower === 'sms' || lower === '3') {
      return { intent: 'MENU_SMS_SERVICES', confidence: 1.0 };
    }
    if (/^4(\.|\s|$)/.test(clean) || lower === 'pricing' || lower === 'plans' || lower === 'price' || lower === '4') {
      return { intent: 'MENU_PRICING', confidence: 1.0 };
    }
    if (/^5(\.|\s|$)/.test(clean) || lower === 'quote' || lower === 'get quote' || lower === '5') {
      return { intent: 'MENU_GET_QUOTE', confidence: 1.0 };
    }
    if (/^6(\.|\s|$)/.test(clean) || lower === 'support' || lower === 'ticket' || lower === 'help' || lower === '6') {
      return { intent: 'MENU_SUPPORT', confidence: 1.0 };
    }
    if (/^7(\.|\s|$)/.test(clean) || lower === 'contact' || lower === 'address' || lower === '7') {
      return { intent: 'MENU_CONTACT', confidence: 1.0 };
    }
    if (/^8(\.|\s|$)/.test(clean) || lower === 'human' || lower === 'agent' || lower === 'representative' || lower === '8') {
      return { intent: 'MENU_HUMAN', confidence: 1.0 };
    }

    // 2. Greetings
    if (/^(hi|hello|hey|hola|namaste|namaskar|pranam|ram ram|salaam|good morning|good afternoon|good evening)\b/i.test(lower)) {
      return { intent: 'GREETING', confidence: 0.95 };
    }

    // 3. Reset / Menu request
    if (/^(menu|main menu|start|restart|home|options|shuru|reset)$/i.test(lower)) {
      return { intent: 'SHOW_MENU', confidence: 0.99 };
    }

    // 4. Human handover request (Natural language in EN, HI, Hinglish)
    if (
      /\b(human|agent|person|executive|representative|operator|manager|insan|aadmi|banda|talk to human|speak to someone|real person|call me|mujhe baat karni hai|kisi se baat karao|kisi insaan se)\b/i.test(lower)
    ) {
      return { intent: 'MENU_HUMAN', confidence: 0.95 };
    }

    // 5. Pricing requests (EN, HI, Hinglish)
    if (
      /\b(price|prices|pricing|cost|rate|rates|charge|charges|kitna lagega|kitna kharcha|bhav|daam|paise|fees|plan|plans|pack|package)\b/i.test(lower)
    ) {
      return { intent: 'MENU_PRICING', confidence: 0.9 };
    }

    // 6. Quote requests
    if (
      /\b(quote|quotation|estimate|estimate chahiye|cost estimate|proposal|proposal chahiye)\b/i.test(lower)
    ) {
      return { intent: 'MENU_GET_QUOTE', confidence: 0.9 };
    }

    // 7. Software solution interest
    if (
      /\b(software|erp|crm|billing|app|application|website|web app|school management|hospital management|billing software|inventory)\b/i.test(lower) &&
      !/\b(sms|bulk sms)\b/i.test(lower)
    ) {
      return { intent: 'MENU_SOFTWARE_SOLUTIONS', confidence: 0.85 };
    }

    // 8. SMS services interest
    if (
      /\b(sms|bulk sms|otp|otp sms|promotional sms|transactional sms|dlt|sms api|whatsapp api|message pack)\b/i.test(lower)
    ) {
      return { intent: 'MENU_SMS_SERVICES', confidence: 0.85 };
    }

    // 9. Support / Issue complaints
    if (
      /\b(problem|issue|dikkat|pareshani|error|bug|not working|down|complaint|shikayat|ticket|madad|kharab|chal nahi raha)\b/i.test(lower)
    ) {
      return { intent: 'MENU_SUPPORT', confidence: 0.85 };
    }

    // 10. Contact / Address info
    if (
      /\b(contact|phone number|address|location|office|kahan hai|map|email|opening hours|timings|timing|pata)\b/i.test(lower)
    ) {
      return { intent: 'MENU_CONTACT', confidence: 0.9 };
    }

    // 11. FAQ search
    const matchedFaq = this.findMatchingFaq(lower);
    if (matchedFaq) {
      return { intent: 'FAQ_MATCH', confidence: 0.85, data: matchedFaq };
    }

    return { intent: 'GENERAL_QUERY', confidence: 0.5 };
  }

  /**
   * Search FAQs based on meaningful keywords across languages
   */
  findMatchingFaq(text) {
    const faqs = db.getFaqs();
    if (!faqs || faqs.length === 0) return null;

    const STOP_WORDS = new Set([
      'the', 'and', 'for', 'you', 'can', 'are', 'this', 'that', 'with', 'from',
      'have', 'has', 'what', 'does', 'your', 'our', 'all', 'how', 'who', 'why',
      'when', 'where', 'will', 'would', 'could', 'should', 'been', 'about', 'some',
      'any', 'sell', 'give', 'want', 'tell', 'need', 'kya', 'hai', 'hain', 'ho',
      'aur', 'par', 'yeh', 'woh', 'kar', 'karen', 'batao', 'bataiye'
    ]);

    const lower = text.toLowerCase();
    const queryTokens = lower
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length >= 3 && !STOP_WORDS.has(t));

    if (queryTokens.length === 0) return null;

    let bestMatch = null;
    let highestScore = 0;

    for (const faq of faqs) {
      let score = 0;
      const qEn = ` ${(faq.question || '').toLowerCase()} `;
      const qHi = ` ${(faq.questionHi || '').toLowerCase()} `;
      const qHing = ` ${(faq.questionHinglish || '').toLowerCase()} `;
      const ans = ` ${(faq.answer || '').toLowerCase()} `;

      for (const token of queryTokens) {
        const regex = new RegExp(`\\b${token}\\b`, 'i');
        if (regex.test(qEn)) score += 5;
        if (regex.test(qHing)) score += 5;
        if (regex.test(qHi)) score += 5;
        if (regex.test(ans)) score += 2;
      }

      if (score > highestScore && score >= 7) {
        highestScore = score;
        bestMatch = faq;
      }
    }

    return bestMatch;
  }

  /**
   * Optional LLM answer generation with strict business guardrails
   */
  async generateLlmResponse({ userMessage, language, conversationHistory = [] }) {
    const config = db.getBotConfig();
    const company = db.getCompany();
    const services = db.getActiveServices();
    const pricing = db.getActivePricing();
    const faqs = db.getFaqs();

    // If Gemini or OpenAI API is not configured, return null so rule-based engine handles it
    if (!config.geminiApiKey && !config.openaiApiKey) {
      return null;
    }

    const systemPrompt = `You are a professional customer-care and sales AI assistant for "${company.name}".
Language instructions:
- The customer is speaking in: ${language.toUpperCase()} (Hindi, Hinglish, or English).
- Always respond in the EXACT same language:
  * If Hindi: use polite Hindi.
  * If Hinglish: use natural, polite conversational Hinglish (Roman script, Indian colloquial).
  * If English: use polite, professional English.
- Keep WhatsApp messages short, well-structured, and easy to read.
- Use emojis moderately (1-3 emojis per message).
- CRITICAL RULES:
  * NEVER invent or make up prices, services, addresses, phone numbers, or company details.
  * Only answer using the strictly verified business information provided below.
  * If the requested information is not provided below or if you are not 100% certain, you MUST respond ONLY with the exact fallback:
    - English: "I don't have that information right now. Let me connect you with our team."
    - Hindi: "मेरे पास अभी यह जानकारी उपलब्ध नहीं है। मैं आपको हमारी टीम से कनेक्ट कर देता हूँ।"
    - Hinglish: "Mere paas abhi yeh information available nahi hai. Main aapko hamari team se connect kar deta hoon."

VERIFIED BUSINESS KNOWLEDGE BASE:
Company: ${company.name} - ${company.tagline}
Phone: ${company.phone} | Alternate: ${company.altPhone}
Email: ${company.email}
Address: ${company.address}
Business Hours: Monday to Saturday: 9:30 AM – 6:30 PM (IST). Sunday Closed.
Website: ${company.website}
Google Maps: ${company.googleMapsUrl}

AVAILABLE SERVICES:
${services.map(s => `- ${s.name}: ${s.shortDesc} (Features: ${s.features?.join(', ')})`).join('\n')}

VERIFIED PRICING:
${pricing.map(p => `- ${p.planName}: ${p.pricePerUnit} (Validity: ${p.validity}) - Features: ${p.features?.join(', ')}`).join('\n')}

FAQS:
${faqs.map(f => `Q: ${f.question}\nA: ${f.answer}`).join('\n')}
`;

    // Try Gemini if configured
    if (config.geminiApiKey) {
      try {
        const response = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${config.geminiApiKey}`,
          {
            contents: [
              { role: 'user', parts: [{ text: `${systemPrompt}\n\nCustomer Message: ${userMessage}` }] }
            ],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 300
            }
          },
          { timeout: 8000 }
        );

        const reply = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply) return reply.trim();
      } catch (err) {
        console.error('[AI Engine] Gemini call failed:', err.message);
      }
    }

    // Try OpenAI if configured
    if (config.openaiApiKey) {
      try {
        const response = await axios.post(
          'https://api.openai.com/v1/chat/completions',
          {
            model: 'gpt-4o-mini',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userMessage }
            ],
            temperature: 0.2,
            max_tokens: 300
          },
          {
            headers: {
              Authorization: `Bearer ${config.openaiApiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 8000
          }
        );

        const reply = response.data?.choices?.[0]?.message?.content;
        if (reply) return reply.trim();
      } catch (err) {
        console.error('[AI Engine] OpenAI call failed:', err.message);
      }
    }

    return null;
  }
}

module.exports = new AiEngine();
