"""
WhatsApp Bot Python API & Test Client
Provides both a reusable Python client library (WhatsAppBotClient)
and an interactive CLI with interactive chat, webhook testing, and automated test suite.

Usage:
    python bot_client.py chat                     # Interactive terminal chat with bot
    python bot_client.py send "Hi"                # Send single message
    python bot_client.py test                     # Run end-to-end automated test suite
    python bot_client.py verify                   # Test Meta webhook GET verification
    python bot_client.py webhook --text "Hello"   # Simulate inbound Meta WhatsApp payload
    python bot_client.py metrics                  # View dashboard metrics
    python bot_client.py leads                    # List captured leads
"""
import sys
import argparse
import requests
from dataclasses import dataclass
from typing import Optional, Dict, Any, List

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')


@dataclass
class BotResponse:
    success: bool
    customer_text: str
    bot_text: Optional[str]
    action_taken: Optional[str]
    raw: Dict[str, Any]


class WhatsAppBotClient:
    """Client to interact with the WhatsApp Chatbot Server (Node.js or Python FastAPI)."""

    def __init__(self, base_url: str = "http://localhost:8000", default_phone: str = "919876543210"):
        self.base_url = base_url.rstrip("/")
        self.default_phone = default_phone

    def is_alive(self) -> bool:
        """Check if server is running."""
        try:
            r = requests.get(f"{self.base_url}/api/admin/metrics", timeout=2)
            return r.status_code == 200
        except Exception:
            return False

    def chat(self, text: str, phone: Optional[str] = None, customer_name: str = "Client Tester") -> BotResponse:
        """Send message via Simulator API."""
        url = f"{self.base_url}/api/simulator/send"
        target_phone = phone or self.default_phone
        payload = {
            "phone": target_phone,
            "text": text,
            "customerName": customer_name
        }
        resp = requests.post(url, json=payload, timeout=10)
        data = resp.json()
        bot_text = data.get("botReply", {}).get("text") if data.get("botReply") else None
        return BotResponse(
            success=data.get("success", False),
            customer_text=text,
            bot_text=bot_text,
            action_taken=data.get("actionTaken"),
            raw=data
        )

    def reset(self, phone: Optional[str] = None) -> Dict[str, Any]:
        """Reset conversational flow state."""
        url = f"{self.base_url}/api/simulator/reset"
        target_phone = phone or self.default_phone
        resp = requests.post(url, json={"phone": target_phone}, timeout=5)
        return resp.json()

    def verify_webhook(self, token: str = "infotech_verify_token_2026", challenge: str = "CHALLENGE_TEST_123") -> str:
        """Simulate Meta WhatsApp Webhook GET Verification."""
        url = f"{self.base_url}/webhook"
        params = {
            "hub.mode": "subscribe",
            "hub.verify_token": token,
            "hub.challenge": challenge
        }
        resp = requests.get(url, params=params, timeout=5)
        resp.raise_for_status()
        return resp.text

    def send_webhook_payload(self, text: str, phone: Optional[str] = None, sender_name: str = "WhatsApp User") -> requests.Response:
        """Send a real Meta WhatsApp Cloud API formatted inbound webhook payload."""
        url = f"{self.base_url}/webhook"
        target_phone = phone or self.default_phone
        payload = {
            "object": "whatsapp_business_account",
            "entry": [
                {
                    "id": "WHATSAPP_BUSINESS_ACCOUNT_ID",
                    "changes": [
                        {
                            "value": {
                                "messaging_product": "whatsapp",
                                "metadata": {
                                    "display_phone_number": "919876543210",
                                    "phone_number_id": "1234567890"
                                },
                                "contacts": [{"profile": {"name": sender_name}, "wa_id": target_phone}],
                                "messages": [
                                    {
                                        "from": target_phone,
                                        "id": f"wamid.HBgL{target_phone}==",
                                        "timestamp": "1720000000",
                                        "text": {"body": text},
                                        "type": "text"
                                    }
                                ]
                            },
                            "field": "messages"
                        }
                    ]
                }
            ]
        }
        return requests.post(url, json=payload, timeout=10)

    # ---- Admin Endpoints ----
    def get_metrics(self) -> Dict[str, Any]:
        resp = requests.get(f"{self.base_url}/api/admin/metrics", timeout=5)
        return resp.json().get("metrics", {})

    def get_leads(self) -> List[Dict[str, Any]]:
        resp = requests.get(f"{self.base_url}/api/admin/leads", timeout=5)
        return resp.json().get("leads", [])

    def get_tickets(self) -> List[Dict[str, Any]]:
        resp = requests.get(f"{self.base_url}/api/admin/tickets", timeout=5)
        return resp.json().get("tickets", [])


def detect_active_port() -> str:
    """Auto-detect whether port 8000 (Python) or port 3000 (Node.js) is active."""
    for port in ("8000", "3000"):
        try:
            r = requests.get(f"http://localhost:{port}/api/admin/metrics", timeout=0.5)
            if r.status_code == 200:
                return f"http://localhost:{port}"
        except Exception:
            pass
    return "http://localhost:8000"


# ----------------------------------------------------
# CLI MODES
# ----------------------------------------------------
def run_interactive_chat(client: WhatsAppBotClient, phone: str = "919876543210"):
    print("=" * 65)
    print("ðŸ“± WHATSAPP CHATBOT INTERACTIVE TERMINAL")
    print(f"ðŸ“¡ Connected to: {client.base_url}")
    print(f"ðŸ‘¤ Simulated User Phone: {phone}")
    print("Commands:")
    print("  'reset' or 'menu' - Return to main menu")
    print("  'exit' or 'quit'  - Exit chat session")
    print("=" * 65)

    client.reset(phone)
    # Send initial greeting
    res = client.chat("Hi", phone=phone)
    print(f"\nðŸ¤– Bot:\n{res.bot_text}\n")

    while True:
        try:
            user_input = input("You > ").strip()
            if not user_input:
                continue
            if user_input.lower() in ("exit", "quit"):
                print("Ending chat session. Goodbye!")
                break

            res = client.chat(user_input, phone=phone)
            reply = res.bot_text or "[Message forwarded to human agent]"
            print(f"\nðŸ¤– Bot:\n{reply}\n")
        except (KeyboardInterrupt, EOFError):
            print("\nExiting.")
            break


def run_automated_tests(client: WhatsAppBotClient):
    print("=" * 65)
    print(f"ðŸ§ª RUNNING AUTOMATED TEST SUITE ON {client.base_url}")
    print("=" * 65)

    tests_passed = 0
    total_tests = 0

    def assert_test(name: str, condition: bool, extra: str = ""):
        nonlocal tests_passed, total_tests
        total_tests += 1
        if condition:
            tests_passed += 1
            print(f"  âœ… PASS: {name}")
        else:
            print(f"  âŒ FAIL: {name} ({extra})")

    phone = "919999888877"

    # Test 1: Webhook GET Verification
    try:
        challenge = "test_challenge_abc_123"
        result = client.verify_webhook(challenge=challenge)
        assert_test("Meta Webhook GET Verification", result == challenge, f"Got {result}")
    except Exception as e:
        assert_test("Meta Webhook GET Verification", False, str(e))

    # Test 2: Main Menu
    client.reset(phone)
    res = client.chat("menu", phone=phone)
    assert_test("Main Menu Trigger", "Welcome" in (res.bot_text or "") or "à¤¸à¥à¤µà¤¾à¤—à¤¤" in (res.bot_text or ""))

    # Test 3: Option 1 (Services Overview)
    res = client.chat("1", phone=phone)
    assert_test("Option 1 - Services Overview", "Services" in (res.bot_text or "") or "à¤¸à¥‰à¤«à¥à¤Ÿà¤µà¥‡à¤¯à¤° à¤¸à¥‰à¤²à¥à¤¯à¥‚à¤¶à¤‚à¤¸" in (res.bot_text or ""))

    # Test 4: Option 4 (Pricing & Plans)
    client.reset(phone)
    res = client.chat("4", phone=phone)
    assert_test("Option 4 - Pricing & Plans", "Pricing" in (res.bot_text or "") or "à¤®à¥‚à¤²à¥à¤¯" in (res.bot_text or ""))

    # Test 5: Option 7 (Contact Details)
    client.reset(phone)
    res = client.chat("7", phone=phone)
    assert_test("Option 7 - Contact Details", "Office" in (res.bot_text or "") or "à¤•à¤¾à¤°à¥à¤¯à¤¾à¤²à¤¯" in (res.bot_text or "") or "Phone" in (res.bot_text or ""))

    # Test 6: Option 8 (Human Agent Takeover)
    client.reset(phone)
    res = client.chat("8", phone=phone)
    assert_test("Option 8 - Talk to Human", res.action_taken == "human_handover_activated" or "executive" in (res.bot_text or "").lower())

    # Test 7: Software Enquiry Flow (Slot filling lead capture)
    client.reset(phone)
    client.chat("2", phone=phone)                                 # Start software
    client.chat("Python Tester", phone=phone)                      # Name
    client.chat("Python Tech Corp", phone=phone)                   # Business
    client.chat("919999888877", phone=phone)                       # Phone
    client.chat("Custom ERP & CRM", phone=phone)                   # Type
    client.chat("10-20", phone=phone)                              # Users
    client.chat("Automated testing suite", phone=phone)            # Notes
    conf = client.chat("1", phone=phone)                           # Confirm
    assert_test("Software Flow - Lead Captured", conf.action_taken == "lead_captured" or "Ref:" in (conf.bot_text or ""))

    # Test 8: Support Ticket Flow (Ticket creation)
    client.reset(phone)
    client.chat("6", phone=phone)                                  # Start support
    client.chat("Aarav Sharma", phone=phone)                       # Name
    tkt_res = client.chat("Cannot connect to SMS API gateway", phone=phone) # Issue
    assert_test("Support Flow - Ticket Created", tkt_res.action_taken == "ticket_created" or "Ticket Number" in (tkt_res.bot_text or "") or "TICK-" in (tkt_res.bot_text or ""))

    # Test 9: Inbound Webhook POST Payload
    try:
        hook_res = client.send_webhook_payload("Hi from Meta", phone="919999111222")
        assert_test("Meta Inbound Webhook POST", hook_res.status_code == 200 and "EVENT_RECEIVED" in hook_res.text)
    except Exception as e:
        assert_test("Meta Inbound Webhook POST", False, str(e))

    # Test 10: Admin Metrics Endpoint
    metrics = client.get_metrics()
    assert_test("Admin Metrics API", "totalLeads" in metrics and "totalCustomers" in metrics)

    print("-" * 65)
    print(f"Results: {tests_passed}/{total_tests} Tests Passed ({(tests_passed/total_tests)*100:.0f}%)")
    print("=" * 65)


def main():
    parser = argparse.ArgumentParser(description="Infotech WhatsApp Bot Python Client & Tester")
    parser.add_argument("command", nargs="?", default="chat", choices=["chat", "send", "test", "verify", "webhook", "metrics", "leads", "tickets"],
                        help="Command to execute (default: chat)")
    parser.add_argument("text", nargs="?", default="Hi", help="Text to send for 'send' command")
    parser.add_argument("--url", default=None, help="Base server URL (default: auto-detect port 8000 or 3000)")
    parser.add_argument("--phone", default="919876543210", help="Customer phone number")

    args = parser.parse_args()

    base_url = args.url or detect_active_port()
    client = WhatsAppBotClient(base_url=base_url, default_phone=args.phone)

    if args.command == "chat":
        if not client.is_alive():
            print(f"âš ï¸  Warning: Server does not appear to be running at {base_url}.")
            print("Start the Python server with: python python_server.py")
            print("Or start Node.js server with: npm start")
            print("Attempting to connect anyway...\n")
        run_interactive_chat(client, phone=args.phone)

    elif args.command == "send":
        res = client.chat(args.text, phone=args.phone)
        print(f"Bot Reply:\n{res.bot_text}")

    elif args.command == "test":
        if not client.is_alive():
            print(f"âŒ Error: Server not running at {base_url}.")
            print("Please launch either:")
            print("  Python backend:  python python_server.py")
            print("  Node.js backend: npm start")
            sys.exit(1)
        run_automated_tests(client)

    elif args.command == "verify":
        try:
            res = client.verify_webhook()
            print(f"âœ… Webhook Verification Succeeded! Challenge echoed: {res}")
        except Exception as e:
            print(f"âŒ Webhook Verification Failed: {e}")

    elif args.command == "webhook":
        resp = client.send_webhook_payload(args.text, phone=args.phone)
        print(f"Status Code: {resp.status_code}")
        print(f"Response: {resp.text}")

    elif args.command == "metrics":
        m = client.get_metrics()
        print("\nðŸ“Š Dashboard Metrics:")
        for k, v in m.items():
            print(f"  â€¢ {k:25}: {v}")
        print()

    elif args.command == "leads":
        leads = client.get_leads()
        print(f"\nðŸ“‹ Total Leads: {len(leads)}")
        for l in leads[-10:]:
            print(f"  [{l.get('id')}] {l.get('name')} ({l.get('mobile')}) - {l.get('serviceRequired')} [{l.get('status')}]")
        print()

    elif args.command == "tickets":
        tickets = client.get_tickets()
        print(f"\nðŸŽ« Total Support Tickets: {len(tickets)}")
        for t in tickets[-10:]:
            print(f"  [{t.get('ticketNumber')}] {t.get('customerName')} - {t.get('problemDescription')} [{t.get('status')}]")
        print()


if __name__ == "__main__":
    main()
