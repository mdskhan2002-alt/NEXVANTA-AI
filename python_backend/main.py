"""
FastAPI Server for Infotech Software SMS WhatsApp Chatbot
Supports WhatsApp Cloud API Webhooks, Simulator API, Admin Dashboard, and Static Frontend
"""
import os
import io
import csv
from typing import Optional, Dict, Any
from fastapi import FastAPI, Request, Response, HTTPException, Query, status, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, PlainTextResponse, StreamingResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from python_backend.database import db
from python_backend.bot_flow import bot_flow_handler
from python_backend.whatsapp_api import whatsapp_api
from python_backend.admin_api import (
    auth_router, admins_router, roles_router, permissions_router,
    bot_router, customer_router, conversation_router, message_router,
    booking_router, service_router, agent_router, broadcast_router,
    media_router, review_router, analytics_router, notification_router,
    whatsapp_router, audit_router, settings_router
)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DIR = os.path.join(BASE_DIR, 'public')

app = FastAPI(
    title="Infotech Software SMS - WhatsApp Chatbot API",
    description="Python FastAPI backend for WhatsApp Cloud API & Chatbot Simulator",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount comprehensive Section 25 Admin Management Routers
app.include_router(auth_router)
app.include_router(admins_router)
app.include_router(roles_router)
app.include_router(permissions_router)
app.include_router(bot_router)
app.include_router(customer_router)
app.include_router(conversation_router)
app.include_router(message_router)
app.include_router(booking_router)
app.include_router(service_router)
app.include_router(agent_router)
app.include_router(broadcast_router)
app.include_router(media_router)
app.include_router(review_router)
app.include_router(analytics_router)
app.include_router(notification_router)
app.include_router(whatsapp_router)
app.include_router(audit_router)
app.include_router(settings_router)


# ----------------------------------------------------
# 1. WEBHOOK ENDPOINTS (WhatsApp Cloud API)
# ----------------------------------------------------
@app.get("/webhook")
async def verify_webhook(request: Request):
    """
    WhatsApp Cloud API Webhook Verification
    Meta sends GET request when subscribing the callback URL
    """
    params = request.query_params
    mode = params.get("hub.mode")
    token = params.get("hub.verify_token")
    challenge = params.get("hub.challenge")

    config = db.get_bot_config()
    expected_token = config.get("metaVerifyToken") or os.getenv("META_VERIFY_TOKEN", "infotech_verify_token_2026")

    if mode and token:
        if mode == "subscribe" and token == expected_token:
            print("[Webhook Verified] Meta webhook subscription verified successfully!")
            return PlainTextResponse(content=challenge or "", status_code=200)
        else:
            print(f"[Webhook Error] Verify token mismatch. Received: {token}")
            raise HTTPException(status_code=403, detail="Forbidden")

    raise HTTPException(status_code=400, detail="Invalid verification request")


@app.post("/webhook")
async def receive_webhook(request: Request):
    """
    WhatsApp Cloud API Incoming Messages and Status Updates
    """
    try:
        body = await request.json()
    except Exception:
        return PlainTextResponse("EVENT_RECEIVED", status_code=200)

    if body.get("object") != "whatsapp_business_account":
        return PlainTextResponse("EVENT_RECEIVED", status_code=200)

    entries = body.get("entry", [])
    if not entries:
        return PlainTextResponse("EVENT_RECEIVED", status_code=200)

    changes = entries[0].get("changes", [])
    if not changes:
        return PlainTextResponse("EVENT_RECEIVED", status_code=200)

    val = changes[0].get("value", {})
    messages = val.get("messages", [])

    if not messages:
        # Status update (sent, delivered, read)
        return PlainTextResponse("EVENT_RECEIVED", status_code=200)

    message = messages[0]
    from_phone = str(message.get("from", ""))
    message_id = message.get("id", "")
    contacts = val.get("contacts", [{}])
    customer_name = contacts[0].get("profile", {}).get("name", "") if contacts else ""

    # Mark as read
    whatsapp_api.mark_as_read(message_id)

    # Extract text content
    msg_type = message.get("type", "text")
    incoming_text = ""

    if msg_type == "text":
        incoming_text = message.get("text", {}).get("body", "")
    elif msg_type == "interactive":
        interactive = message.get("interactive", {})
        itype = interactive.get("type")
        if itype == "button_reply":
            incoming_text = interactive.get("button_reply", {}).get("title") or interactive.get("button_reply", {}).get("id", "")
        elif itype == "list_reply":
            incoming_text = interactive.get("list_reply", {}).get("title") or interactive.get("list_reply", {}).get("id", "")
    elif msg_type == "button":
        incoming_text = message.get("button", {}).get("text", "")
    else:
        incoming_text = f"[Received {msg_type} message]"

    print(f"[Inbound WhatsApp] From: {from_phone} ({customer_name}): '{incoming_text}'")

    # 1. Record customer message in DB
    db.add_message({
        "conversationPhone": from_phone,
        "direction": "inbound",
        "senderType": "customer",
        "text": incoming_text,
        "messageType": msg_type,
        "rawPayload": message
    })

    # 2. Process via BotFlowHandler
    bot_result = bot_flow_handler.handle_incoming_message(from_phone, incoming_text, customer_name)

    if bot_result and bot_result.get("replyText"):
        reply_text = bot_result["replyText"]
        # 3. Send response back via WhatsApp Cloud API
        whatsapp_api.send_text_message(from_phone, reply_text)

        # 4. Record bot response in DB
        db.add_message({
            "conversationPhone": from_phone,
            "direction": "outbound",
            "senderType": "bot",
            "text": reply_text,
            "messageType": "text"
        })

    return PlainTextResponse("EVENT_RECEIVED", status_code=200)


# ----------------------------------------------------
# 2. SIMULATOR API (Interactive Testing Webhook)
# ----------------------------------------------------
class SimulatorSendRequest(BaseModel):
    phone: Optional[str] = "919876543210"
    text: str
    customerName: Optional[str] = "Simulated Customer"


@app.post("/api/simulator/send")
async def simulator_send(req: SimulatorSendRequest):
    clean_text = req.text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text message is required")

    phone = req.phone or "919876543210"
    customer_name = req.customerName or "Simulated Customer"

    # 1. Save customer message
    customer_msg = db.add_message({
        "conversationPhone": phone,
        "direction": "inbound",
        "senderType": "customer",
        "text": clean_text,
        "messageType": "text"
    })

    # 2. Process via bot flow
    bot_result = bot_flow_handler.handle_incoming_message(phone, clean_text, customer_name)

    bot_msg = None
    if bot_result and bot_result.get("replyText"):
        bot_msg = db.add_message({
            "conversationPhone": phone,
            "direction": "outbound",
            "senderType": "bot",
            "text": bot_result["replyText"],
            "messageType": "text"
        })

    return {
        "success": True,
        "customerMessage": customer_msg,
        "botReply": bot_msg,
        "actionTaken": bot_result.get("actionTaken") if bot_result else None,
        "conversation": db.get_conversation(phone)
    }


class SimulatorResetRequest(BaseModel):
    phone: Optional[str] = "919876543210"


@app.post("/api/simulator/reset")
async def simulator_reset(req: SimulatorResetRequest):
    phone = req.phone or "919876543210"
    conv = db.reset_conversation_flow(phone)
    conv["humanAgentTakeover"] = False
    db.save()
    return {"success": True, "conversation": conv}


# ----------------------------------------------------
# 3. ADMIN API (Dashboard, Leads, Tickets, Config)
# ----------------------------------------------------
@app.get("/api/admin/metrics")
async def get_metrics():
    return {"success": True, "metrics": db.get_dashboard_metrics()}


@app.get("/api/admin/leads")
async def get_leads(status: Optional[str] = None, q: Optional[str] = None):
    leads = db.get_leads()
    if status and status.lower() != 'all':
        leads = [l for l in leads if str(l.get("status", "")).lower() == status.lower()]

    if q:
        term = q.lower()
        leads = [
            l for l in leads
            if term in str(l.get("name", "")).lower()
            or term in str(l.get("businessName", "")).lower()
            or term in str(l.get("mobile", ""))
            or term in str(l.get("serviceRequired", "")).lower()
        ]

    return {"success": True, "count": len(leads), "leads": leads}


@app.post("/api/admin/leads")
async def create_lead(payload: Dict[str, Any]):
    lead = db.create_lead(payload)
    return {"success": True, "lead": lead}


@app.put("/api/admin/leads/{lead_id}")
async def update_lead(lead_id: str, payload: Dict[str, Any]):
    updated = db.update_lead(lead_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"success": True, "lead": updated}


@app.delete("/api/admin/leads/{lead_id}")
async def delete_lead(lead_id: str):
    deleted = db.delete_lead(lead_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"success": True, "message": "Lead deleted successfully"}


@app.get("/api/admin/leads/export/csv")
async def export_leads_csv():
    leads = db.get_leads()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Lead ID', 'Name', 'Mobile', 'Business Name', 'Service Required', 'Requirements', 'Users Count', 'Budget', 'Status', 'Date & Time', 'Notes'])

    for l in leads:
        writer.writerow([
            l.get('id', ''),
            l.get('name', ''),
            l.get('mobile', ''),
            l.get('businessName', ''),
            l.get('serviceRequired', ''),
            l.get('requirements', ''),
            l.get('usersCount', ''),
            l.get('budget', ''),
            l.get('status', ''),
            l.get('createdAt', ''),
            l.get('notes', '')
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=Infotech_Leads.csv"}
    )


@app.get("/api/admin/tickets")
async def get_tickets(status: Optional[str] = None, q: Optional[str] = None):
    tickets = db.get_tickets()
    if status and status.lower() != 'all':
        tickets = [t for t in tickets if str(t.get("status", "")).lower() == status.lower()]

    if q:
        term = q.lower()
        tickets = [
            t for t in tickets
            if term in str(t.get("ticketNumber", "")).lower()
            or term in str(t.get("customerName", "")).lower()
            or term in str(t.get("customerPhone", ""))
            or term in str(t.get("problemDescription", "")).lower()
        ]

    return {"success": True, "count": len(tickets), "tickets": tickets}


@app.put("/api/admin/tickets/{ticket_id}")
async def update_ticket(ticket_id: str, payload: Dict[str, Any]):
    updated = db.update_ticket(ticket_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return {"success": True, "ticket": updated}


@app.delete("/api/admin/tickets/{ticket_id}")
async def delete_ticket(ticket_id: str):
    deleted = db.delete_ticket(ticket_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return {"success": True, "message": "Ticket deleted"}


@app.get("/api/admin/services")
async def get_services():
    return {"success": True, "services": db.get_services()}


@app.post("/api/admin/services")
async def add_service(payload: Dict[str, Any]):
    srv = db.add_service(payload)
    return {"success": True, "service": srv}


@app.put("/api/admin/services/{service_id}")
async def update_service(service_id: str, payload: Dict[str, Any]):
    srv = db.update_service(service_id, payload)
    if not srv:
        raise HTTPException(status_code=404, detail="Service not found")
    return {"success": True, "service": srv}


@app.delete("/api/admin/services/{service_id}")
async def delete_service(service_id: str):
    deleted = db.delete_service(service_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Service not found")
    return {"success": True, "message": "Service deleted"}


@app.get("/api/admin/pricing")
async def get_pricing():
    return {"success": True, "pricing": db.get_pricing()}


@app.post("/api/admin/pricing")
async def add_pricing(payload: Dict[str, Any]):
    plan = db.add_pricing(payload)
    return {"success": True, "plan": plan}


@app.put("/api/admin/pricing/{plan_id}")
async def update_pricing(plan_id: str, payload: Dict[str, Any]):
    plan = db.update_pricing(plan_id, payload)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return {"success": True, "plan": plan}


@app.delete("/api/admin/pricing/{plan_id}")
async def delete_pricing(plan_id: str):
    deleted = db.delete_pricing(plan_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Plan not found")
    return {"success": True, "message": "Plan deleted"}


@app.get("/api/admin/faqs")
async def get_faqs():
    return {"success": True, "faqs": db.get_faqs()}


@app.post("/api/admin/faqs")
async def add_faq(payload: Dict[str, Any]):
    faq = db.add_faq(payload)
    return {"success": True, "faq": faq}


@app.put("/api/admin/faqs/{faq_id}")
async def update_faq(faq_id: str, payload: Dict[str, Any]):
    faq = db.update_faq(faq_id, payload)
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ not found")
    return {"success": True, "faq": faq}


@app.delete("/api/admin/faqs/{faq_id}")
async def delete_faq(faq_id: str):
    deleted = db.delete_faq(faq_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="FAQ not found")
    return {"success": True, "message": "FAQ deleted"}


@app.get("/api/admin/config")
async def get_config():
    return {
        "success": True,
        "company": db.get_company(),
        "botConfig": db.get_bot_config()
    }


@app.put("/api/admin/config/company")
async def update_company_config(payload: Dict[str, Any]):
    comp = db.update_company(payload)
    return {"success": True, "company": comp}


@app.put("/api/admin/config/bot")
async def update_bot_config(payload: Dict[str, Any]):
    bcfg = db.update_bot_config(payload)
    return {"success": True, "botConfig": bcfg}


@app.get("/api/admin/conversations")
async def get_conversations():
    return {"success": True, "conversations": db.get_all_conversations()}


@app.get("/api/admin/conversations/{phone}/messages")
async def get_conversation_messages(phone: str):
    msgs = db.get_messages_by_conversation(phone)
    db.mark_conversation_read(phone)
    return {"success": True, "messages": msgs}


class TakeoverRequest(BaseModel):
    takeover: bool


@app.post("/api/admin/conversations/{phone}/takeover")
async def toggle_takeover(phone: str, req: TakeoverRequest):
    conv = db.update_conversation(phone, {
        "humanAgentTakeover": bool(req.takeover),
        "flowState": "IDLE"
    })
    msg = "Human agent takeover activated" if conv.get("humanAgentTakeover") else "Bot control restored"
    return {"success": True, "humanAgentTakeover": conv.get("humanAgentTakeover"), "message": msg}


class SendMessageRequest(BaseModel):
    text: str


@app.post("/api/admin/conversations/{phone}/send-message")
async def send_agent_message(phone: str, req: SendMessageRequest):
    text = req.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Message text is required")

    send_result = whatsapp_api.send_text_message(phone, text)
    msg = db.add_message({
        "conversationPhone": phone,
        "direction": "outbound",
        "senderType": "agent",
        "text": text
    })
    return {"success": True, "message": msg, "sendResult": send_result}


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "backend": "python-fastapi",
        "version": "1.0.0",
        "timestamp": os.getenv("VERCEL_DEPLOYMENT_ID") or "local"
    }


# ----------------------------------------------------
# 3.5. WEBSOCKET & SOCKET.IO COMPATIBILITY
# ----------------------------------------------------
@app.get("/socket.io/")
async def socketio_polling(request: Request):
    sid = "py_" + str(int(os.getpid()))
    payload = f'0{{"sid":"{sid}","upgrades":["websocket"],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}}'
    return Response(content=payload, media_type="text/plain")


@app.post("/socket.io/")
async def socketio_post(request: Request):
    return Response(content="ok", media_type="text/plain")


@app.websocket("/socket.io/")
@app.websocket("/socket.io/{path:path}")
async def socketio_ws_endpoint(websocket: WebSocket, path: str = ""):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            if data == "2probe":
                await websocket.send_text("3probe")
            elif data.startswith("2"):
                await websocket.send_text("3")
    except (WebSocketDisconnect, Exception):
        pass


@app.websocket("/{path:path}")
async def catchall_ws_endpoint(websocket: WebSocket, path: str = ""):
    try:
        await websocket.close()
    except Exception:
        pass


# ----------------------------------------------------
# 4. STATIC ASSET SERVING
# ----------------------------------------------------
if os.path.exists(PUBLIC_DIR):
    app.mount("/static", StaticFiles(directory=PUBLIC_DIR), name="static")

    @app.get("/", response_class=HTMLResponse)
    async def serve_index():
        idx_path = os.path.join(PUBLIC_DIR, "index.html")
        if os.path.exists(idx_path):
            with open(idx_path, "r", encoding="utf-8") as f:
                return f.read()
        return "<h1>Infotech Software SMS Chatbot</h1>"

    @app.get("/admin.html", response_class=HTMLResponse)
    async def serve_admin():
        admin_path = os.path.join(PUBLIC_DIR, "admin.html")
        if os.path.exists(admin_path):
            with open(admin_path, "r", encoding="utf-8") as f:
                return f.read()
        return "<h1>Admin Dashboard</h1>"

    @app.get("/admin")
    async def redirect_admin():
        return RedirectResponse(url="/#dashboard")

    @app.get("/chat")
    async def redirect_chat():
        return RedirectResponse(url="/#simulator")

    # Also mount public static files at root for direct assets (css/styles.css, js/app.js)
    app.mount("/", StaticFiles(directory=PUBLIC_DIR, html=True), name="public_root")
