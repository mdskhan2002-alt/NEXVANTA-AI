"""
AI & Intent Classification Engine in Python
Parallels src/services/aiEngine.js
"""
import re
from typing import Dict, Any, Optional
from python_backend.database import db

STOP_WORDS = {
    'the', 'and', 'for', 'you', 'can', 'are', 'this', 'that', 'with', 'from',
    'have', 'has', 'what', 'does', 'your', 'our', 'all', 'how', 'who', 'why',
    'when', 'where', 'will', 'would', 'could', 'should', 'been', 'about', 'some',
    'any', 'sell', 'give', 'want', 'tell', 'need', 'kya', 'hai', 'hain', 'ho',
    'aur', 'par', 'yeh', 'woh', 'kar', 'karen', 'batao', 'bataiye'
}


class AiEngine:
    def classify_intent(self, text: str, current_flow_state: str = 'IDLE') -> Dict[str, Any]:
        if not text:
            return {'intent': 'UNKNOWN', 'confidence': 0.0}

        clean = text.strip()
        lower = clean.lower()

        # 1. Direct Menu Numbers (1 to 8)
        if re.match(r'^1(\.|\s|$)', clean) or lower in ('services', '1'):
            return {'intent': 'MENU_SERVICES', 'confidence': 1.0}
        if re.match(r'^2(\.|\s|$)', clean) or lower in ('software', '2'):
            return {'intent': 'MENU_SOFTWARE_SOLUTIONS', 'confidence': 1.0}
        if re.match(r'^3(\.|\s|$)', clean) or lower in ('sms', '3'):
            return {'intent': 'MENU_SMS_SERVICES', 'confidence': 1.0}
        if re.match(r'^4(\.|\s|$)', clean) or lower in ('pricing', 'plans', 'price', '4'):
            return {'intent': 'MENU_PRICING', 'confidence': 1.0}
        if re.match(r'^5(\.|\s|$)', clean) or lower in ('quote', 'get quote', '5'):
            return {'intent': 'MENU_GET_QUOTE', 'confidence': 1.0}
        if re.match(r'^6(\.|\s|$)', clean) or lower in ('support', 'ticket', 'help', '6'):
            return {'intent': 'MENU_SUPPORT', 'confidence': 1.0}
        if re.match(r'^7(\.|\s|$)', clean) or lower in ('contact', 'address', '7'):
            return {'intent': 'MENU_CONTACT', 'confidence': 1.0}
        if re.match(r'^8(\.|\s|$)', clean) or lower in ('human', 'agent', 'representative', '8'):
            return {'intent': 'MENU_HUMAN', 'confidence': 1.0}

        # 2. Greetings
        if re.search(r'^(hi|hello|hey|hola|namaste|namaskar|pranam|ram ram|salaam|good morning|good afternoon|good evening)\b', lower):
            return {'intent': 'GREETING', 'confidence': 0.95}

        # 3. Reset / Menu request
        if re.search(r'^(menu|main menu|start|restart|home|options|shuru|reset|0)$', lower):
            return {'intent': 'SHOW_MENU', 'confidence': 0.99}

        # 4. Human handover request (Natural language in EN, HI, Hinglish)
        if re.search(r'\b(human|agent|person|executive|representative|operator|manager|insan|aadmi|banda|talk to human|speak to someone|real person|call me|mujhe baat karni hai|kisi se baat karao|kisi insaan se)\b', lower):
            return {'intent': 'MENU_HUMAN', 'confidence': 0.95}

        # 5. Pricing requests
        if re.search(r'\b(price|prices|pricing|cost|rate|rates|charge|charges|kitna lagega|kitna kharcha|bhav|daam|paise|fees|plan|plans|pack|package)\b', lower):
            return {'intent': 'MENU_PRICING', 'confidence': 0.9}

        # 6. Quote requests
        if re.search(r'\b(quote|quotation|estimate|estimate chahiye|cost estimate|proposal|proposal chahiye)\b', lower):
            return {'intent': 'MENU_GET_QUOTE', 'confidence': 0.9}

        # 7. Software solution interest
        if re.search(r'\b(software|erp|crm|billing|app|application|website|web app|school management|hospital management|billing software|inventory)\b', lower) and not re.search(r'\b(sms|bulk sms)\b', lower):
            return {'intent': 'MENU_SOFTWARE_SOLUTIONS', 'confidence': 0.85}

        # 8. SMS services interest
        if re.search(r'\b(sms|bulk sms|otp|otp sms|promotional sms|transactional sms|dlt|sms api|whatsapp api|message pack)\b', lower):
            return {'intent': 'MENU_SMS_SERVICES', 'confidence': 0.85}

        # 9. Support / Issue complaints
        if re.search(r'\b(problem|issue|dikkat|pareshani|error|bug|not working|down|complaint|shikayat|ticket|madad|kharab|chal nahi raha)\b', lower):
            return {'intent': 'MENU_SUPPORT', 'confidence': 0.85}

        # 10. Contact / Address info
        if re.search(r'\b(contact|phone number|address|location|office|kahan hai|map|email|opening hours|timings|timing|pata)\b', lower):
            return {'intent': 'MENU_CONTACT', 'confidence': 0.9}

        # 11. FAQ search
        matched_faq = self.find_matching_faq(lower)
        if matched_faq:
            return {'intent': 'FAQ_MATCH', 'confidence': 0.85, 'data': matched_faq}

        return {'intent': 'GENERAL_QUERY', 'confidence': 0.5}

    def find_matching_faq(self, text: str) -> Optional[Dict[str, Any]]:
        faqs = db.get_faqs()
        if not faqs:
            return None

        tokens = [t for t in re.sub(r'[^\w\s]', ' ', text.lower()).split() if len(t) >= 3 and t not in STOP_WORDS]
        if not tokens:
            return None

        best_match = None
        highest_score = 0

        for faq in faqs:
            score = 0
            q_en = f" {faq.get('question', '').lower()} "
            q_hi = f" {faq.get('questionHi', '').lower()} "
            q_hing = f" {faq.get('questionHinglish', '').lower()} "
            ans = f" {faq.get('answer', '').lower()} "

            for token in tokens:
                pattern = re.compile(rf'\b{re.escape(token)}\b', re.IGNORECASE)
                if pattern.search(q_en):
                    score += 5
                if pattern.search(q_hing):
                    score += 5
                if pattern.search(q_hi):
                    score += 5
                if pattern.search(ans):
                    score += 2

            if score > highest_score and score >= 7:
                highest_score = score
                best_match = faq

        return best_match


ai_engine = AiEngine()
