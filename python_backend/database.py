"""
JSON Database Module for Python Backend
Interoperable with data/db.json used by Node.js server
"""
import os  # noqa: I001
import json
import uuid
import datetime
from threading import Lock
import tempfile
from typing import Dict, List, Any, Optional  # noqa: UP035

is_serverless = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME") or os.getenv("NOW_REGION"))
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCAL_DATA_DIR = os.path.join(BASE_DIR, 'data')
SERVERLESS_DATA_DIR = os.path.join(tempfile.gettempdir(), 'infotech-whatsapp-bot')

DATA_DIR = SERVERLESS_DATA_DIR if is_serverless else LOCAL_DATA_DIR
DB_FILE = os.path.join(DATA_DIR, 'db.json')
SEED_FILE = os.path.join(LOCAL_DATA_DIR, 'db.json')


class Database:
    def __init__(self, db_path: str = DB_FILE):
        self.db_path = db_path
        self.lock = Lock()
        self.data: Dict[str, Any] = {
            "company": {},
            "botConfig": {},
            "services": [],
            "pricing": [],
            "faqs": [],
            "leads": [],
            "tickets": [],
            "conversations": {},
            "messages": [],
            "leadCounter": 1004,
            "ticketCounter": 1002
        }
        self.load()

    def load(self):
        with self.lock:
            path_to_load = None
            if os.path.exists(self.db_path):
                path_to_load = self.db_path
            elif os.path.exists(SEED_FILE):
                path_to_load = SEED_FILE

            if path_to_load:
                try:
                    with open(path_to_load, 'r', encoding='utf-8') as f:
                        loaded = json.load(f)
                        self.data.update(loaded)
                except Exception as e:
                    print(f"[Database Error] Could not load db.json: {e}")

    def save(self):
        with self.lock:
            try:
                os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
                with open(self.db_path, 'w', encoding='utf-8') as f:
                    json.dump(self.data, f, indent=2, ensure_ascii=False)
            except Exception as e:
                print(f"[Database Error] Could not save db.json: {e}")

    # ---- Company & Bot Config ----
    def get_company(self) -> Dict[str, Any]:
        return self.data.get("company", {})

    def update_company(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        self.data["company"].update(updates)
        self.save()
        return self.data["company"]

    def get_bot_config(self) -> Dict[str, Any]:
        return self.data.get("botConfig", {})

    def update_bot_config(self, updates: Dict[str, Any]) -> Dict[str, Any]:
        self.data["botConfig"].update(updates)
        self.save()
        return self.data["botConfig"]

    # ---- Services ----
    def get_services(self) -> List[Dict[str, Any]]:
        return self.data.get("services", [])

    def get_active_services(self) -> List[Dict[str, Any]]:
        return [s for s in self.get_services() if s.get("active", True)]

    def add_service(self, service: Dict[str, Any]) -> Dict[str, Any]:
        if "id" not in service:
            service["id"] = f"srv_{uuid.uuid4().hex[:8]}"
        if "active" not in service:
            service["active"] = True
        self.data["services"].append(service)
        self.save()
        return service

    def update_service(self, service_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        for i, s in enumerate(self.data["services"]):
            if s.get("id") == service_id:
                self.data["services"][i].update(updates)
                self.save()
                return self.data["services"][i]
        return None

    def delete_service(self, service_id: str) -> bool:
        before = len(self.data["services"])
        self.data["services"] = [s for s in self.data["services"] if s.get("id") != service_id]
        if len(self.data["services"]) != before:
            self.save()
            return True
        return False

    # ---- Pricing ----
    def get_pricing(self) -> List[Dict[str, Any]]:
        return self.data.get("pricing", [])

    def get_active_pricing(self) -> List[Dict[str, Any]]:
        return [p for p in self.get_pricing() if p.get("active", True)]

    def add_pricing(self, plan: Dict[str, Any]) -> Dict[str, Any]:
        if "id" not in plan:
            plan["id"] = f"plan_{uuid.uuid4().hex[:8]}"
        if "active" not in plan:
            plan["active"] = True
        self.data["pricing"].append(plan)
        self.save()
        return plan

    def update_pricing(self, plan_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        for i, p in enumerate(self.data["pricing"]):
            if p.get("id") == plan_id:
                self.data["pricing"][i].update(updates)
                self.save()
                return self.data["pricing"][i]
        return None

    def delete_pricing(self, plan_id: str) -> bool:
        before = len(self.data["pricing"])
        self.data["pricing"] = [p for p in self.data["pricing"] if p.get("id") != plan_id]
        if len(self.data["pricing"]) != before:
            self.save()
            return True
        return False

    # ---- FAQs ----
    def get_faqs(self) -> List[Dict[str, Any]]:
        return self.data.get("faqs", [])

    def add_faq(self, faq: Dict[str, Any]) -> Dict[str, Any]:
        if "id" not in faq:
            faq["id"] = f"faq_{uuid.uuid4().hex[:8]}"
        self.data["faqs"].append(faq)
        self.save()
        return faq

    def update_faq(self, faq_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        for i, f in enumerate(self.data["faqs"]):
            if f.get("id") == faq_id:
                self.data["faqs"][i].update(updates)
                self.save()
                return self.data["faqs"][i]
        return None

    def delete_faq(self, faq_id: str) -> bool:
        before = len(self.data["faqs"])
        self.data["faqs"] = [f for f in self.data["faqs"] if f.get("id") != faq_id]
        if len(self.data["faqs"]) != before:
            self.save()
            return True
        return False

    # ---- Leads ----
    def get_leads(self) -> List[Dict[str, Any]]:
        return self.data.get("leads", [])

    def create_lead(self, lead_data: Dict[str, Any]) -> Dict[str, Any]:
        self.data["leadCounter"] = self.data.get("leadCounter", 1000) + 1
        lead_id = f"LEAD-{self.data['leadCounter']}"

        lead = {
            "id": lead_id,
            "name": lead_data.get("name", "New Enquiry"),
            "mobile": lead_data.get("mobile", ""),
            "businessName": lead_data.get("businessName", ""),
            "serviceRequired": lead_data.get("serviceRequired", "General"),
            "requirements": lead_data.get("requirements", ""),
            "usersCount": lead_data.get("usersCount", ""),
            "budget": lead_data.get("budget", ""),
            "status": lead_data.get("status", "New"),
            "source": lead_data.get("source", "whatsapp"),
            "notes": lead_data.get("notes", ""),
            "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat()
        }
        self.data.setdefault("leads", []).append(lead)
        self.save()
        return lead

    def update_lead(self, lead_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        for i, l in enumerate(self.data.get("leads", [])):
            if l.get("id") == lead_id:
                self.data["leads"][i].update(updates)
                self.save()
                return self.data["leads"][i]
        return None

    def delete_lead(self, lead_id: str) -> bool:
        before = len(self.data.get("leads", []))
        self.data["leads"] = [l for l in self.data.get("leads", []) if l.get("id") != lead_id]
        if len(self.data["leads"]) != before:
            self.save()
            return True
        return False

    # ---- Tickets ----
    def get_tickets(self) -> List[Dict[str, Any]]:
        return self.data.get("tickets", [])

    def create_ticket(self, ticket_data: Dict[str, Any]) -> Dict[str, Any]:
        self.data["ticketCounter"] = self.data.get("ticketCounter", 1000) + 1
        ticket_num = f"TICK-{self.data['ticketCounter']}"

        ticket = {
            "id": f"tkt_{uuid.uuid4().hex[:8]}",
            "ticketNumber": ticket_num,
            "customerName": ticket_data.get("customerName", "Valued Customer"),
            "customerPhone": ticket_data.get("customerPhone", ""),
            "problemDescription": ticket_data.get("problemDescription", ""),
            "priority": ticket_data.get("priority", "Medium"),
            "status": ticket_data.get("status", "Open"),
            "assignedTo": ticket_data.get("assignedTo", "Unassigned"),
            "resolutionNotes": ticket_data.get("resolutionNotes", ""),
            "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat()
        }
        self.data.setdefault("tickets", []).append(ticket)
        self.save()
        return ticket

    def update_ticket(self, ticket_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        for i, t in enumerate(self.data.get("tickets", [])):
            if t.get("id") == ticket_id or t.get("ticketNumber") == ticket_id:
                self.data["tickets"][i].update(updates)
                self.save()
                return self.data["tickets"][i]
        return None

    def delete_ticket(self, ticket_id: str) -> bool:
        before = len(self.data.get("tickets", []))
        self.data["tickets"] = [
            t for t in self.data.get("tickets", [])
            if t.get("id") != ticket_id and t.get("ticketNumber") != ticket_id
        ]
        if len(self.data["tickets"]) != before:
            self.save()
            return True
        return False

    # ---- Conversations ----
    def get_conversation(self, phone: str) -> Dict[str, Any]:
        clean_phone = "".join(c for c in str(phone) if c.isdigit())
        if not clean_phone:
            clean_phone = str(phone)

        convs = self.data.setdefault("conversations", {})
        if clean_phone not in convs:
            now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
            convs[clean_phone] = {
                "phone": clean_phone,
                "name": "",
                "language": "en",
                "flowState": "IDLE",
                "flowData": {},
                "humanAgentTakeover": False,
                "unreadCount": 0,
                "lastMessage": "",
                "lastMessageAt": now_iso,
                "createdAt": now_iso
            }
            self.save()
        return convs[clean_phone]

    def update_conversation(self, phone: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        conv = self.get_conversation(phone)
        conv.update(updates)
        self.save()
        return conv

    def reset_conversation_flow(self, phone: str) -> Dict[str, Any]:
        return self.update_conversation(phone, {
            "flowState": "IDLE",
            "flowData": {},
            "humanAgentTakeover": False
        })

    def get_all_conversations(self) -> List[Dict[str, Any]]:
        return list(self.data.get("conversations", {}).values())

    def mark_conversation_read(self, phone: str) -> Dict[str, Any]:
        return self.update_conversation(phone, {"unreadCount": 0})

    # ---- Messages ----
    def add_message(self, msg_data: Dict[str, Any]) -> Dict[str, Any]:
        phone = msg_data.get("conversationPhone", "")
        direction = msg_data.get("direction", "inbound")
        text = msg_data.get("text", "")
        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

        msg = {
            "id": f"msg_{int(datetime.datetime.now().timestamp() * 1000)}_{uuid.uuid4().hex[:6]}",
            "conversationPhone": phone,
            "direction": direction,
            "senderType": msg_data.get("senderType", "customer"),
            "text": text,
            "messageType": msg_data.get("messageType", "text"),
            "rawPayload": msg_data.get("rawPayload"),
            "timestamp": now_iso
        }
        self.data.setdefault("messages", []).append(msg)

        # Update conversation summary
        conv = self.get_conversation(phone)
        conv["lastMessage"] = text
        conv["lastMessageAt"] = now_iso
        if direction == "inbound":
            conv["unreadCount"] = conv.get("unreadCount", 0) + 1
        self.save()
        return msg

    def get_messages_by_conversation(self, phone: str, limit: int = 100) -> List[Dict[str, Any]]:
        clean_phone = "".join(c for c in str(phone) if c.isdigit()) or str(phone)
        matched = [m for m in self.data.get("messages", []) if m.get("conversationPhone") == clean_phone]
        return matched[-limit:]

    # ---- Metrics ----
    def get_dashboard_metrics(self) -> Dict[str, Any]:
        today = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
        leads = self.data.get("leads", [])
        tickets = self.data.get("tickets", [])
        conversations = list(self.data.get("conversations", {}).values())

        today_leads = sum(1 for l in leads if str(l.get("createdAt", "")).startswith(today))
        new_enquiries = sum(1 for l in leads if l.get("status") == "New")
        pending_tickets = sum(1 for t in tickets if t.get("status") in ("Open", "In Progress"))
        human_handovers = sum(1 for c in conversations if c.get("humanAgentTakeover") is True)

        return {
            "totalCustomers": len(conversations),
            "newEnquiries": new_enquiries,
            "todayLeads": today_leads,
            "pendingSupportRequests": pending_tickets,
            "totalLeads": len(leads),
            "totalTickets": len(tickets),
            "humanHandovers": human_handovers,
            "totalServices": len(self.data.get("services", [])),
            "totalPricingPlans": len(self.data.get("pricing", []))
        }


# Singleton instance
db = Database()
