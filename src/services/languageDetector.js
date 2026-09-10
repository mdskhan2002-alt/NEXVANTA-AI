/**
 * Language Detector for Hindi, Hinglish, and English
 */

// Devanagari script regex range: \u0900-\u097F
const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

// Common Hinglish / Romanized Hindi indicators
const HINGLISH_KEYWORDS = [
  'aap', 'aapka', 'aapki', 'aapko', 'aapse',
  'mujhe', 'hum', 'hume', 'humko', 'hamara', 'hamari', 'hamare',
  'kya', 'kyun', 'kese', 'kaise', 'kab', 'kahan', 'kitna', 'kitne', 'kitni',
  'hai', 'hain', 'ho', 'hoga', 'hogi', 'honge', 'tha', 'thi', 'the',
  'chahiye', 'mangta', 'dena', 'bhejo', 'batao', 'batayein', 'bataiye',
  'karo', 'kariye', 'karna', 'karwana', 'chahata', 'chahta', 'chahte',
  'bhai', 'sirji', 'yaar', 'bolo', 'suniyee', 'sunao', 'dekho',
  'daam', 'bhav', 'kharidna', 'lena', 'dena', 'pesa', 'paise', 'rupaye',
  'madad', 'sahayata', 'pareshani', 'dikkat', 'chal', 'raha', 'rahi', 'rahe',
  'baat', 'karni', 'karna', 'bolna', 'milna', 'sampark',
  'nahi', 'nhi', 'mat', 'theek', 'thik', 'shukriya', 'dhanyawad', 'namaste',
  'achha', 'accha', 'jaldi', 'turant', 'abhi', 'kal', 'aaj', 'parso'
];

function detectLanguage(text, existingLang = null) {
  if (!text || typeof text !== 'string') {
    return existingLang || 'en';
  }

  const clean = text.trim();

  // If number only (e.g. 1, 2, 3) or short command, keep existing language or default to English
  if (/^\d+$/.test(clean) || clean.length < 2) {
    return existingLang || 'en';
  }

  // 1. Check for Devanagari Hindi
  if (DEVANAGARI_REGEX.test(clean)) {
    return 'hi';
  }

  // 2. Tokenize lowercase words for Hinglish detection
  const lower = clean.toLowerCase();
  const words = lower.replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);

  let hinglishMatches = 0;
  for (const word of words) {
    if (HINGLISH_KEYWORDS.includes(word)) {
      hinglishMatches++;
    }
  }

  // If contains multiple hinglish marker words or high density
  if (hinglishMatches >= 1) {
    return 'hinglish';
  }

  // If user previously used Hindi or Hinglish and this message is ambiguous, maintain context
  if (existingLang && (existingLang === 'hi' || existingLang === 'hinglish') && words.length <= 2) {
    return existingLang;
  }

  return 'en';
}

module.exports = {
  detectLanguage,
  DEVANAGARI_REGEX
};
