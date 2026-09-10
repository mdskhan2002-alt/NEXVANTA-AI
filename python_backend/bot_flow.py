"""
Bot Flow Handler for Python Backend
Faithful port of src/services/botFlowHandler.js with multi-lingual support (English, Hindi, Hinglish)
"""
import re
from typing import Any, Dict, Optional

from python_backend.ai_engine import ai_engine
from python_backend.database import db
from python_backend.language_detector import detect_language


class BotFlowHandler:
    def handle_incoming_message(self, phone: str, text: str, customer_name: str = '') -> Dict[str, Any]:
        raw_text = str(text or '').strip()
        conv = db.get_conversation(phone)

        # Update customer name if provided and not yet set
        if customer_name and not conv.get("name"):
            db.update_conversation(phone, {"name": customer_name})

        # Detect / update language
        current_lang = conv.get("language") or 'en'
        detected_lang = detect_language(raw_text, current_lang)
        if detected_lang != current_lang:
            conv["language"] = detected_lang
            db.update_conversation(phone, {"language": detected_lang})
        lang = conv.get("language") or 'en'

        # Check if Human Agent Takeover is active
        if conv.get("humanAgentTakeover"):
            if re.match(r'^(menu|bot|restart|start|exit|shuru|reset)$', raw_text, re.IGNORECASE):
                db.update_conversation(phone, {
                    "humanAgentTakeover": False,
                    "flowState": "IDLE",
                    "flowData": {}
                })
                return self.send_main_menu(phone, lang)
            # Routed to agent
            return {"replyText": None, "actionTaken": "routed_to_human_agent"}

        # Explicit reset / menu commands
        if re.match(r'^(menu|start|shuru|restart|home|0|reset)$', raw_text, re.IGNORECASE):
            db.reset_conversation_flow(phone)
            return self.send_main_menu(phone, lang)

        state = conv.get("flowState") or "IDLE"

        # Active Multi-Step Slot-Filling Flows
        if state.startswith("SW_"):
            return self.handle_software_flow(phone, raw_text, state, lang)
        if state.startswith("SMS_"):
            return self.handle_sms_flow(phone, raw_text, state, lang)
        if state.startswith("QUOTE_"):
            return self.handle_quote_flow(phone, raw_text, state, lang)
        if state.startswith("SUPPORT_"):
            return self.handle_support_flow(phone, raw_text, state, lang)

        # Classify intent if in IDLE state
        intent_data = ai_engine.classify_intent(raw_text, state)
        intent = intent_data.get("intent")
        data = intent_data.get("data")

        if intent in ("GREETING", "SHOW_MENU"):
            return self.send_main_menu(phone, lang)
        elif intent == "MENU_SERVICES":
            return self.send_services_overview(phone, lang)
        elif intent == "MENU_SOFTWARE_SOLUTIONS":
            return self.start_software_flow(phone, lang)
        elif intent == "MENU_SMS_SERVICES":
            return self.start_sms_flow(phone, lang)
        elif intent == "MENU_PRICING":
            return self.send_pricing_overview(phone, lang)
        elif intent == "MENU_GET_QUOTE":
            return self.start_quote_flow(phone, lang)
        elif intent == "MENU_SUPPORT":
            return self.start_support_flow(phone, lang)
        elif intent == "MENU_CONTACT":
            return self.send_contact_info(phone, lang)
        elif intent == "MENU_HUMAN":
            return self.handle_human_handover(phone, lang)
        elif intent == "FAQ_MATCH":
            return self.send_faq_answer(phone, data, lang)
        else:
            return self.send_fallback(phone, lang)

    # 1. WELCOME & MAIN MENU
    def send_main_menu(self, phone: str, lang: str) -> Dict[str, Any]:
        config = db.get_bot_config()
        welcome_dict = config.get("welcomeMessage", {})
        text = welcome_dict.get(lang) or welcome_dict.get("en", "Welcome to Infotech Software SMS!")
        return {"replyText": text, "actionTaken": "welcome_menu"}

    # 2. SERVICES OVERVIEW
    def send_services_overview(self, phone: str, lang: str) -> Dict[str, Any]:
        services = db.get_active_services()
        sw_services = [s for s in services if s.get("category") == "software"]
        sms_services = [s for s in services if s.get("category") == "sms"]

        if lang == 'hi':
            sw_lines = "\n".join(f"• *{s.get('nameHi') or s.get('name')}*: {s.get('shortDesc')}" for s in sw_services)
            sms_lines = "\n".join(f"• *{s.get('nameHi') or s.get('name')}*: {s.get('shortDesc')}" for s in sms_services)
            text = (
                f"🏢 *इन्फोटेक सॉफ्टवेयर एसएमएस - हमारी मुख्य सेवाएं:*\n\n"
                f"💻 *सॉफ्टवेयर सॉल्यूशंस:*\n{sw_lines}\n\n"
                f"📲 *एसएमएस और मैसेजिंग सेवाएं:*\n{sms_lines}\n\n"
                f"📌 *आगे बढ़ने के लिए चुनें:*\n"
                f"*2* - सॉफ्टवेयर समाधान की जानकारी व पूछताछ\n"
                f"*3* - एसएमएस सेवा की दरें व जानकारी\n"
                f"*5* - कोटेशन (Quote) प्राप्त करें\n"
                f"*0* - मुख्य मेन्यू (Main Menu)"
            )
        elif lang == 'hinglish':
            sw_lines = "\n".join(f"• *{s.get('name')}*: {s.get('shortDesc')}" for s in sw_services)
            sms_lines = "\n".join(f"• *{s.get('name')}*: {s.get('shortDesc')}" for s in sms_services)
            text = (
                f"🏢 *Infotech Software SMS - Hamari Services:*\n\n"
                f"💻 *Software Solutions:*\n{sw_lines}\n\n"
                f"📲 *SMS & Messaging Services:*\n{sms_lines}\n\n"
                f"📌 *Aage ke options:*\n"
                f"*2* - Software Enquiry & Demo\n"
                f"*3* - SMS Services Requirement\n"
                f"*5* - Get a Quote\n"
                f"*0* - Main Menu"
            )
        else:
            sw_lines = "\n".join(f"• *{s.get('name')}*: {s.get('shortDesc')}" for s in sw_services)
            sms_lines = "\n".join(f"• *{s.get('name')}*: {s.get('shortDesc')}" for s in sms_services)
            text = (
                f"🏢 *Infotech Software SMS - Our Services:*\n\n"
                f"💻 *Software Solutions:*\n{sw_lines}\n\n"
                f"📲 *Enterprise SMS & Messaging:*\n{sms_lines}\n\n"
                f"📌 *Next Steps:*\n"
                f"Reply *2* for Software Solutions Enquiry\n"
                f"Reply *3* for SMS Services & Packages\n"
                f"Reply *5* to Get a Custom Quote\n"
                f"Reply *0* for Main Menu"
            )

        return {"replyText": text, "actionTaken": "services_overview"}

    # 3. SOFTWARE SOLUTIONS FLOW
    def start_software_flow(self, phone: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        conv["flowState"] = 'SW_NAME'
        conv["flowData"] = {'serviceRequired': 'Software Solutions', 'mobile': phone}
        db.save()

        if lang == 'hi':
            text = "💻 *सॉफ्टवेयर सॉल्यूशंस पूछताछ (Software Enquiry)*\n\nहम आपकी जरूरत के अनुसार बेहतरीन सॉफ्टवेयर तैयार करते हैं।\n\nकृपया अपना *पूरा नाम* बताएं:"
        elif lang == 'hinglish':
            text = "💻 *Software Solutions Enquiry*\n\nHum aapke business ke liye best custom software provide karte hain!\n\nPlease apna *Full Name* batayein:"
        else:
            text = "💻 *Software Solutions Enquiry*\n\nWe build powerful custom software tailored to your business needs!\n\nPlease tell us your *Full Name*:"

        return {"replyText": text, "actionTaken": "software_flow_started"}

    def handle_software_flow(self, phone: str, input_text: str, state: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        data = conv.get("flowData", {})

        if state == 'SW_NAME':
            data['name'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SW_BIZ'
            db.save()
            text = (
                f"धन्यवाद {data['name']}! आपकी *कंपनी या व्यवसाय (Business Name)* का क्या नाम है?"
                if lang == 'hi' else
                f"Thanks {data['name']}! Aapke *Business / Company* ka kya naam hai?"
                if lang == 'hinglish' else
                f"Thank you, {data['name']}! What is your *Business or Company Name*?"
            )
            return {"replyText": text}

        if state == 'SW_BIZ':
            data['businessName'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SW_MOBILE'
            db.save()
            text = (
                "कृपया अपना संपर्क *मोबाइल नंबर* दर्ज करें (या 'सेम' टाइप करें यदि यह व्हाट्सऐप नंबर ही है):"
                if lang == 'hi' else
                "Please apna contact *Mobile Number* share karein (ya 'same' likhein agar yahi WhatsApp number hai):"
                if lang == 'hinglish' else
                "Please provide your contact *Mobile Number* (or reply 'same' if this WhatsApp number is preferred):"
            )
            return {"replyText": text}

        if state == 'SW_MOBILE':
            lower = input_text.lower()
            if lower in ('same', 'yahi', 'ha', 'yes'):
                data['mobile'] = phone
            else:
                cleaned = re.sub(r'[^\d+]', '', input_text)
                data['mobile'] = cleaned if len(cleaned) >= 7 else phone
            conv['flowData'] = data
            conv['flowState'] = 'SW_TYPE'
            db.save()
            text = (
                "आपको किस प्रकार का सॉफ्टवेयर चाहिए?\n(उदा: ERP, CRM, बिलिंग/इनवॉइसिंग, स्कूल ERP, अस्पताल प्रबंधन, या कस्टम वेब/ऐप):"
                if lang == 'hi' else
                "Aapko kis type ka software chahiye?\n(e.g., ERP, CRM, Billing & Invoicing, School/Hospital ERP, Mobile App, etc.):"
                if lang == 'hinglish' else
                "What type of software do you need?\n(e.g., ERP, CRM, Billing & Invoicing, School/Hospital ERP, Mobile App, or Custom Web Application):"
            )
            return {"replyText": text}

        if state == 'SW_TYPE':
            data['softwareType'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SW_USERS'
            db.save()
            text = (
                "अनुमानित रूप से कितने *यूज़र्स (Users) या शाखाएं (Branches)* इस सॉफ्टवेयर का उपयोग करेंगे? (उदा: 1-5, 10-20, या अनलिमिटेड):"
                if lang == 'hi' else
                "Approx kitne *Users ya Branches* is software ko use karenge? (e.g. 1-5, 10-20, ya Unlimited):"
                if lang == 'hinglish' else
                "Approximately how many *users or branches* will use the software? (e.g., 1-5, 10-20, or Unlimited):"
            )
            return {"replyText": text}

        if state == 'SW_USERS':
            data['usersCount'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SW_REQ'
            db.save()
            text = (
                "क्या कोई विशेष फीचर्स या आवश्यकताएं हैं जिन्हें आप शामिल करना चाहते हैं? (या 'नहीं' टाइप करें):"
                if lang == 'hi' else
                "Koi specific requirement ya special features jo aapko chahiye? (ya 'nahi' type karein):"
                if lang == 'hinglish' else
                "Any special requirements, integrations, or specific features? (or reply 'None'):"
            )
            return {"replyText": text}

        if state == 'SW_REQ':
            data['requirements'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SW_CONFIRM'
            db.save()
            summary = (
                f"📋 *Please verify your details:*\n\n"
                f"• *Name:* {data.get('name')}\n"
                f"• *Business:* {data.get('businessName')}\n"
                f"• *Mobile:* {data.get('mobile')}\n"
                f"• *Software:* {data.get('softwareType')}\n"
                f"• *Users:* {data.get('usersCount')}\n"
                f"• *Requirements:* {data.get('requirements')}\n\n"
                f"Reply *1* to Confirm & Submit\n"
                f"Reply *2* to Cancel / Restart"
            )
            return {"replyText": summary}

        if state == 'SW_CONFIRM':
            if input_text == '1' or re.match(r'^(yes|haan|confirm|ok|submit|theek)$', input_text, re.IGNORECASE):
                new_lead = db.create_lead({
                    "name": data.get("name"),
                    "mobile": data.get("mobile") or phone,
                    "businessName": data.get("businessName"),
                    "serviceRequired": f"Software: {data.get('softwareType', 'Custom')}",
                    "requirements": f"Users: {data.get('usersCount', 'N/A')} | Notes: {data.get('requirements', 'N/A')}",
                    "usersCount": data.get("usersCount"),
                    "source": "whatsapp"
                })
                db.reset_conversation_flow(phone)
                text = (
                    f"✅ *Thank you, {data.get('name')}!* Your software enquiry (Ref: *{new_lead['id']}*) has been successfully received.\n\n"
                    f"Our senior software consultant will connect with you shortly.\n\n"
                    f"Type *0* or *Menu* to return to the main menu."
                )
                return {"replyText": text, "actionTaken": "lead_captured"}
            else:
                db.reset_conversation_flow(phone)
                return {"replyText": "Enquiry cancelled. Type *0* or *Menu* to return to main menu."}

        return self.send_fallback(phone, lang)

    # 4. SMS SERVICES FLOW
    def start_sms_flow(self, phone: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        conv["flowState"] = 'SMS_TYPE'
        conv["flowData"] = {'serviceRequired': 'SMS Services', 'mobile': phone}
        db.save()

        text = (
            f"📲 *Infotech Enterprise SMS Services*\n\n"
            f"1️⃣ *Promotional SMS* - Marketing, offers & festive announcements (10am-9pm)\n"
            f"2️⃣ *Transactional SMS* - 24x7 alerts, booking & order updates (all numbers)\n"
            f"3️⃣ *OTP SMS Service* - 2-4 second ultra-fast direct operator routes\n"
            f"4️⃣ *Bulk SMS Portal* - Web portal with Excel/CSV upload\n"
            f"5️⃣ *SMS & WhatsApp API* - Easy REST API integration for websites & CRMs\n\n"
            f"Which SMS service are you interested in? (Reply with 1-5 or describe):"
        )
        return {"replyText": text, "actionTaken": "sms_flow_started"}

    def handle_sms_flow(self, phone: str, input_text: str, state: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        data = conv.get("flowData", {})

        if state == 'SMS_TYPE':
            types_map = {
                '1': 'Promotional SMS',
                '2': 'Transactional SMS',
                '3': 'OTP SMS Service',
                '4': 'Bulk SMS Portal',
                '5': 'SMS API Integration'
            }
            data['smsType'] = types_map.get(input_text, input_text)
            conv['flowData'] = data
            conv['flowState'] = 'SMS_VOLUME'
            db.save()
            text = "Great! What is your estimated monthly SMS volume?\n(e.g., 10,000 / 50,000 / 100,000+):"
            return {"replyText": text}

        if state == 'SMS_VOLUME':
            data['smsVolume'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SMS_NAME'
            db.save()
            text = "Please share your *Name and Company/Business Name*:"
            return {"replyText": text}

        if state == 'SMS_NAME':
            data['name'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SMS_CONFIRM'
            db.save()
            summary = (
                f"📋 *Please confirm your details:*\n\n"
                f"• *SMS Service:* {data.get('smsType')}\n"
                f"• *Monthly Volume:* {data.get('smsVolume')}\n"
                f"• *Customer/Company:* {data.get('name')}\n"
                f"• *Mobile:* {phone}\n\n"
                f"Reply *1* to Submit Enquiry\nReply *2* to Cancel"
            )
            return {"replyText": summary}

        if state == 'SMS_CONFIRM':
            if input_text == '1' or re.match(r'^(yes|haan|confirm|ok|submit)$', input_text, re.IGNORECASE):
                new_lead = db.create_lead({
                    "name": data.get("name"),
                    "mobile": phone,
                    "businessName": data.get("name"),
                    "serviceRequired": f"SMS: {data.get('smsType', 'Bulk SMS')}",
                    "requirements": f"Expected Volume: {data.get('smsVolume', 'N/A')}",
                    "source": "whatsapp"
                })
                db.reset_conversation_flow(phone)
                text = (
                    f"✅ *Thank you!* Your SMS enquiry (Ref: *{new_lead['id']}*) has been received. "
                    f"Our SMS specialist will contact you shortly with the best discounted rates!\n\n"
                    f"Type *0* or *Menu* to return."
                )
                return {"replyText": text, "actionTaken": "sms_lead_captured"}
            else:
                db.reset_conversation_flow(phone)
                return {"replyText": "Cancelled. Type *0* for main menu."}

        return self.send_fallback(phone, lang)

    # 5. PRICING & PLANS
    def send_pricing_overview(self, phone: str, lang: str) -> Dict[str, Any]:
        pricing = db.get_active_pricing()
        if not pricing:
            return {"replyText": "Pricing plans are currently being updated. Please contact us for a custom quotation! 📞"}

        sms_plans = [p for p in pricing if p.get("category") == "sms"]
        sw_plans = [p for p in pricing if p.get("category") == "software"]

        sms_lines = "\n".join(f"• *{p.get('planName')}*: {p.get('pricePerUnit')} ({p.get('validity')})" for p in sms_plans)
        sw_lines = "\n".join(f"• *{p.get('planName')}*: {p.get('pricePerUnit')} ({p.get('validity')})" for p in sw_plans)

        text = (
            f"💰 *Infotech Software SMS - Verified Pricing & Plans:*\n\n"
            f"📲 *SMS Packages:*\n{sms_lines}\n\n"
            f"💻 *Software Solutions:*\n{sw_lines}\n\n"
            f"💡 *Note:* Bulk discounts available for large volumes & enterprise projects.\n\n"
            f"Reply *5* to Get a Custom Quote\n"
            f"Reply *8* to Talk to a Sales Executive\n"
            f"Reply *0* for Main Menu"
        )
        return {"replyText": text, "actionTaken": "pricing_overview"}

    # 6. GET A QUOTE FLOW
    def start_quote_flow(self, phone: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        conv["flowState"] = 'QUOTE_NAME'
        conv["flowData"] = {'mobile': phone}
        db.save()
        text = "📝 *Get a Quote*\n\nWe will prepare a customized quotation for your project.\n\nPlease provide your *Full Name*:"
        return {"replyText": text, "actionTaken": "quote_flow_started"}

    def handle_quote_flow(self, phone: str, input_text: str, state: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        data = conv.get("flowData", {})

        if state == 'QUOTE_NAME':
            data['name'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'QUOTE_BIZ'
            db.save()
            return {"replyText": f"Thank you, {data['name']}! What is your *Company or Business Name*?"}

        if state == 'QUOTE_BIZ':
            data['businessName'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'QUOTE_PHONE'
            db.save()
            return {"replyText": "Please provide your contact *Phone Number* (or type 'same'):"}

        if state == 'QUOTE_PHONE':
            lower = input_text.lower()
            data['mobile'] = phone if lower in ('same', 'yahi', 'yes') else re.sub(r'[^\d+]', '', input_text)
            conv['flowData'] = data
            conv['flowState'] = 'QUOTE_SERVICE'
            db.save()
            return {"replyText": "Which service do you need a quotation for?\n(e.g., Bulk SMS, Custom ERP, Billing Software, Mobile App, etc.):"}

        if state == 'QUOTE_SERVICE':
            data['serviceRequired'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'QUOTE_BUDGET'
            db.save()
            return {"replyText": "What is your *Approximate Budget*? (e.g., ₹10,000 - ₹25,000, ₹50,000+, or Flexible):"}

        if state == 'QUOTE_BUDGET':
            data['budget'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'QUOTE_REQ'
            db.save()
            return {"replyText": "Please briefly describe your specific project requirements or features:"}

        if state == 'QUOTE_REQ':
            data['requirements'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'QUOTE_CONFIRM'
            db.save()
            summary = (
                f"📋 *Please verify your quotation details:*\n\n"
                f"• *Name:* {data.get('name')}\n"
                f"• *Company:* {data.get('businessName')}\n"
                f"• *Phone:* {data.get('mobile')}\n"
                f"• *Service:* {data.get('serviceRequired')}\n"
                f"• *Budget:* {data.get('budget')}\n"
                f"• *Requirements:* {data.get('requirements')}\n\n"
                f"Reply *1* to Confirm & Submit\nReply *2* to Cancel"
            )
            return {"replyText": summary}

        if state == 'QUOTE_CONFIRM':
            if input_text == '1' or re.match(r'^(yes|haan|confirm|ok|submit)$', input_text, re.IGNORECASE):
                new_lead = db.create_lead({
                    "name": data.get("name"),
                    "mobile": data.get("mobile") or phone,
                    "businessName": data.get("businessName"),
                    "serviceRequired": f"Quote: {data.get('serviceRequired')}",
                    "requirements": data.get("requirements"),
                    "budget": data.get("budget"),
                    "source": "whatsapp"
                })
                db.reset_conversation_flow(phone)
                text = (
                    f"✅ *Thank you, {data.get('name')}!* Your quotation request (Ref: *${new_lead['id']}*) has been confirmed.\n\n"
                    f"Our sales team will get in touch with you shortly with a detailed proposal.\n\n"
                    f"Type *0* or *Menu* to return."
                )
                return {"replyText": text, "actionTaken": "quote_captured"}
            else:
                db.reset_conversation_flow(phone)
                return {"replyText": "Cancelled. Type *0* for main menu."}

        return self.send_fallback(phone, lang)

    # 7. CUSTOMER SUPPORT
    def start_support_flow(self, phone: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        conv["flowState"] = 'SUPPORT_NAME'
        conv["flowData"] = {'customerPhone': phone}
        db.save()
        text = "🛠️ *Customer Support Desk*\n\nWe are here to assist you with any technical or account queries.\n\nPlease enter your *Name*:"
        return {"replyText": text, "actionTaken": "support_flow_started"}

    def handle_support_flow(self, phone: str, input_text: str, state: str, lang: str) -> Dict[str, Any]:
        conv = db.get_conversation(phone)
        data = conv.get("flowData", {})

        if state == 'SUPPORT_NAME':
            data['customerName'] = input_text
            conv['flowData'] = data
            conv['flowState'] = 'SUPPORT_PROBLEM'
            db.save()
            return {"replyText": f"Thank you, {data['customerName']}! Please describe your *problem or issue in detail*:"}

        if state == 'SUPPORT_PROBLEM':
            data['problemDescription'] = input_text
            ticket = db.create_ticket({
                "customerName": data.get("customerName"),
                "customerPhone": phone,
                "problemDescription": data.get("problemDescription"),
                "priority": "Medium",
                "status": "Open"
            })
            db.reset_conversation_flow(phone)
            text = (
                f"🎫 *Support Ticket Created Successfully!*\n\n"
                f"• *Ticket Number:* *{ticket['ticketNumber']}*\n"
                f"• *Status:* Open\n\n"
                f"Our technical support team has been notified and will resolve your issue promptly.\n\n"
                f"Type *0* or *Menu* to return to the main menu."
            )
            return {"replyText": text, "actionTaken": "ticket_created"}

        return self.send_fallback(phone, lang)

    # 8. CONTACT US
    def send_contact_info(self, phone: str, lang: str) -> Dict[str, Any]:
        company = db.get_company()
        hours = company.get("businessHours", {}).get(lang) or company.get("businessHours", {}).get("en", "Monday - Saturday: 9:30 AM - 6:30 PM")
        text = (
            f"📍 *Infotech Software SMS - Verified Contact Details:*\n\n"
            f"🏢 *Head Office Address:*\n{company.get('address')}\n\n"
            f"📞 *Phone:* {company.get('phone')} / {company.get('altPhone')}\n"
            f"💬 *WhatsApp:* {company.get('whatsapp')}\n"
            f"✉️ *Email:* {company.get('email')}\n"
            f"🌐 *Website:* {company.get('website')}\n"
            f"⏰ *Business Hours:*\n{hours}\n\n"
            f"🗺️ *Google Maps Location:*\n{company.get('googleMapsUrl')}\n\n"
            f"Reply *0* or *Menu* to return to the main menu."
        )
        return {"replyText": text, "actionTaken": "contact_info"}

    # 9. HUMAN HANDOVER
    def handle_human_handover(self, phone: str, lang: str) -> Dict[str, Any]:
        db.update_conversation(phone, {"humanAgentTakeover": True})
        config = db.get_bot_config()
        handover_dict = config.get("humanHandoverMessage", {})
        reply_text = handover_dict.get(lang) or handover_dict.get("en", "Connecting you with our support executive now. 👨‍💼")
        return {"replyText": reply_text, "actionTaken": "human_handover_activated"}

    # 10. FAQ ANSWER
    def send_faq_answer(self, phone: str, faq: Dict[str, Any], lang: str) -> Dict[str, Any]:
        q = faq.get("question", "")
        a = faq.get("answer", "")
        if lang == 'hi' and faq.get("answerHi"):
            q = faq.get("questionHi") or q
            a = faq.get("answerHi")
        elif lang == 'hinglish' and faq.get("answerHinglish"):
            q = faq.get("questionHinglish") or q
            a = faq.get("answerHinglish")

        text = f"💡 *Q: {q}*\n\n{a}\n\n_(Type *Menu* to see all options or *8* to talk to human support)_"
        return {"replyText": text, "actionTaken": "faq_answered"}

    # 11. STRICT FALLBACK
    def send_fallback(self, phone: str, lang: str) -> Dict[str, Any]:
        config = db.get_bot_config()
        fallback_dict = config.get("fallbackMessage", {})
        fallback_text = fallback_dict.get(lang) or fallback_dict.get("en", "I don't have that information right now.")
        text = f"ℹ️ {fallback_text}\n\n📞 Reply *8* to Talk to Human Agent\n🏠 Reply *0* or *Menu* for Main Menu"
        return {"replyText": text, "actionTaken": "strict_fallback"}


bot_flow_handler = BotFlowHandler()
