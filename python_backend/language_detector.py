"""
Language Detector for Hindi, Hinglish, and English
Matches the logic of languageDetector.js
"""
import re

# Devanagari script regex range: \u0900-\u097F
DEVANAGARI_REGEX = re.compile(r'[\u0900-\u097F]')

# Common Hinglish / Romanized Hindi indicators
HINGLISH_KEYWORDS = {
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
}


def detect_language(text: str, existing_lang: str = None) -> str:
    """Detect whether input is Hindi ('hi'), Hinglish ('hinglish'), or English ('en')."""
    if not text or not isinstance(text, str):
        return existing_lang or 'en'

    clean = text.strip()

    # If number only (e.g. 1, 2, 3) or short command, keep existing language or default to English
    if clean.isdigit() or len(clean) < 2:
        return existing_lang or 'en'

    # 1. Check for Devanagari Hindi
    if DEVANAGARI_REGEX.search(clean):
        return 'hi'

    # 2. Tokenize lowercase words for Hinglish detection
    lower = clean.lower()
    words = [w for w in re.sub(r'[^\w\s]', ' ', lower).split() if w]

    hinglish_matches = sum(1 for w in words if w in HINGLISH_KEYWORDS)

    # If contains multiple hinglish marker words or high density
    if hinglish_matches >= 1:
        return 'hinglish'

    # If user previously used Hindi or Hinglish and this message is ambiguous, maintain context
    if existing_lang in ('hi', 'hinglish') and len(words) <= 2:
        return existing_lang

    return 'en'
