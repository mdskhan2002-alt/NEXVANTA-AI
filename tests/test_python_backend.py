"""
Unit and Integration Test Suite for Python Backend
Runs with standard library: python -m unittest tests/test_python_backend.py
"""
import os
import sys
import unittest

from fastapi.testclient import TestClient

# Ensure root workspace is on python path
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from python_backend.ai_engine import ai_engine
from python_backend.bot_flow import bot_flow_handler
from python_backend.database import db
from python_backend.language_detector import detect_language
from python_backend.main import app


class TestPythonBackend(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    # 1. LANGUAGE DETECTION
    def test_language_detection(self):
        self.assertEqual(detect_language("नमस्ते, मुझे जानकारी चाहिए"), "hi")
        self.assertEqual(detect_language("Mujhe SMS service chahiye"), "hinglish")
        self.assertEqual(detect_language("Hello, what are your software solutions?"), "en")
        self.assertEqual(detect_language("1", existing_lang="hi"), "hi")

    # 2. INTENT CLASSIFICATION
    def test_intent_classification(self):
        self.assertEqual(ai_engine.classify_intent("1")["intent"], "MENU_SERVICES")
        self.assertEqual(ai_engine.classify_intent("2")["intent"], "MENU_SOFTWARE_SOLUTIONS")
        self.assertEqual(ai_engine.classify_intent("3")["intent"], "MENU_SMS_SERVICES")
        self.assertEqual(ai_engine.classify_intent("4")["intent"], "MENU_PRICING")
        self.assertEqual(ai_engine.classify_intent("5")["intent"], "MENU_GET_QUOTE")
        self.assertEqual(ai_engine.classify_intent("6")["intent"], "MENU_SUPPORT")
        self.assertEqual(ai_engine.classify_intent("7")["intent"], "MENU_CONTACT")
        self.assertEqual(ai_engine.classify_intent("8")["intent"], "MENU_HUMAN")
        self.assertEqual(ai_engine.classify_intent("hi there")["intent"], "GREETING")
        self.assertEqual(ai_engine.classify_intent("talk to human agent")["intent"], "MENU_HUMAN")
        self.assertEqual(ai_engine.classify_intent("what are your bulk sms prices?")["intent"], "MENU_PRICING")

    # 3. BOT FLOW - MAIN MENU & SERVICES
    def test_bot_flows_basic(self):
        phone = "919000111222"
        db.reset_conversation_flow(phone)

        # Welcome
        r = bot_flow_handler.handle_incoming_message(phone, "hi")
        self.assertEqual(r.get("actionTaken"), "welcome_menu")
        self.assertIn("Infotech Software SMS", r.get("replyText", ""))

        # Services
        r = bot_flow_handler.handle_incoming_message(phone, "1")
        self.assertEqual(r.get("actionTaken"), "services_overview")

        # Contact
        r = bot_flow_handler.handle_incoming_message(phone, "7")
        self.assertEqual(r.get("actionTaken"), "contact_info")

    # 4. BOT FLOW - SOFTWARE SLOT FILLING
    def test_software_flow_lead_generation(self):
        phone = "919111222333"
        db.reset_conversation_flow(phone)

        bot_flow_handler.handle_incoming_message(phone, "2")
        bot_flow_handler.handle_incoming_message(phone, "Vikram Malhotra")
        bot_flow_handler.handle_incoming_message(phone, "Malhotra Textiles")
        bot_flow_handler.handle_incoming_message(phone, "same")
        bot_flow_handler.handle_incoming_message(phone, "Custom ERP Software")
        bot_flow_handler.handle_incoming_message(phone, "15-25")
        bot_flow_handler.handle_incoming_message(phone, "Need inventory and GST invoicing")
        r_conf = bot_flow_handler.handle_incoming_message(phone, "1")

        self.assertEqual(r_conf.get("actionTaken"), "lead_captured")
        self.assertIn("Ref:", r_conf.get("replyText", ""))

    # 5. FASTAPI WEBHOOK VERIFICATION (GET)
    def test_webhook_get_verification(self):
        challenge = "CHALLENGE_STRING_7788"
        response = self.client.get("/webhook", params={ # type: ignore
            "hub.mode": "subscribe",
            "hub.verify_token": "infotech_verify_token_2026",
            "hub.challenge": challenge
        })
        self.assertEqual(response.status_code, 200) # type: ignore
        self.assertEqual(response.text, challenge) # type: ignore

    # 6. FASTAPI WEBHOOK WRONG TOKEN (GET)
    def test_webhook_get_invalid_token(self):
        response = self.client.get("/webhook", params={ # type: ignore
            "hub.mode": "subscribe",
            "hub.verify_token": "WRONG_TOKEN",
            "hub.challenge": "123"
        })
        self.assertEqual(response.status_code, 403) # type: ignore

    # 7. FASTAPI SIMULATOR CHAT (POST)
    def test_simulator_chat_endpoint(self):
        response = self.client.post("/api/simulator/send", json={ # type: ignore
            "phone": "918888777766",
            "text": "Hello, send main menu",
            "customerName": "Test Customer"
        })
        self.assertEqual(response.status_code, 200) # type: ignore
        data = response.json() # type: ignore
        self.assertTrue(data.get("success")) # type: ignore
        self.assertIsNotNone(data.get("botReply")) # type: ignore

    # 8. FASTAPI ADMIN METRICS (GET)
    def test_admin_metrics_endpoint(self):
        response = self.client.get("/api/admin/metrics") # type: ignore
        self.assertEqual(response.status_code, 200) # type: ignore
        data = response.json() # type: ignore
        self.assertTrue(data.get("success")) # type: ignore
        self.assertIn("totalLeads", data.get("metrics", {})) # type: ignore

    # 9. ADMIN AUTHENTICATION LOGIN & /ME
    def test_admin_auth_and_protected_route(self):
        # Test Login
        login_res = self.client.post("/api/auth/login", json={ # type: ignore
            "email": "admin@infotech.com",
            "password": "Admin@123456"
        })
        self.assertEqual(login_res.status_code, 200) # type: ignore
        data = login_res.json() # type: ignore
        self.assertTrue(data.get("success")) # type: ignore
        self.assertIn("token", data) # type: ignore
        token = data["token"] # type: ignore
        self.assertEqual(data["admin"]["email"], "admin@infotech.com")

        # Test Protected /me
        me_res = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}) # type: ignore
        self.assertEqual(me_res.status_code, 200) # type: ignore
        me_data = me_res.json() # type: ignore
        self.assertTrue(me_data.get("success")) # type: ignore
        self.assertEqual(me_data["admin"]["email"], "admin@infotech.com")

    # 10. DYNAMIC BOT BUILDER MENUS (GET)
    def test_bot_menus_endpoint(self):
        res = self.client.get("/api/bot/menus") # type: ignore
        self.assertEqual(res.status_code, 200) # type: ignore
        data = res.json() # type: ignore
        self.assertTrue(data.get("success")) # type: ignore
        self.assertIsInstance(data.get("menus"), list) # type: ignore

    # 11. BOOKINGS ENDPOINT (GET)
    def test_bookings_endpoint(self):
        res = self.client.get("/api/bookings") # type: ignore
        self.assertEqual(res.status_code, 200) # type: ignore
        data = res.json() # type: ignore
        self.assertTrue(data.get("success")) # type: ignore
        self.assertIsInstance(data.get("bookings"), list) # type: ignore

    # 12. ANALYTICS ENDPOINT (GET)
    def test_analytics_endpoint(self):
        res = self.client.get("/api/analytics?range=7d") # type: ignore
        self.assertEqual(res.status_code, 200) # type: ignore
        data = res.json() # type: ignore
        self.assertTrue(data.get("success")) # type: ignore
        self.assertIn("metrics", data) # type: ignore
        self.assertIn("charts", data) # type: ignore

    # 13. ADMIN REDIRECT ENDPOINT (GET)
    def test_admin_redirect(self):
        res = self.client.get("/admin", follow_redirects=False) # type: ignore
        self.assertEqual(res.status_code, 307) # type: ignore
        self.assertEqual(res.headers.get("location"), "/#dashboard") # type: ignore


if __name__ == "__main__":
    unittest.main()

