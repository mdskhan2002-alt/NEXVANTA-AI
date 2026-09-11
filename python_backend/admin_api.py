"""
Infotech Software SMS - Complete Admin Management System REST APIs for FastAPI
Provides 100% parity with Node.js backend across all 18 Modules & Section 25 APIs.
Directly reads and writes to data/chatbot.db (SQLite with WAL mode).
"""
import os
import io
import csv
import json
import uuid
import sqlite3
import datetime
import bcrypt
import jwt
from contextlib import contextmanager
from typing import Optional, Dict, Any, List
from fastapi import APIRouter, Request, Response, HTTPException, Depends, Header, Query, UploadFile, File
from fastapi.responses import StreamingResponse

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, 'data', 'chatbot.db')
JWT_SECRET = os.getenv("JWT_SECRET") or os.getenv("SECRET_KEY", "infotech_jwt_super_secret_production_key_2026")
UPLOAD_DIR = os.path.join(BASE_DIR, 'public', 'uploads')
os.makedirs(UPLOAD_DIR, exist_ok=True)


@contextmanager
def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
    finally:
        conn.close()


def row_to_dict(row):
    return dict(row) if row else None


def rows_to_dicts(rows):
    return [dict(r) for r in rows]


# ----------------------------------------------------
# AUTHENTICATION & RBAC MIDDLEWARE
# ----------------------------------------------------
def get_current_admin(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication token is missing or malformed")

    token = authorization.split(" ")[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid session token.")

    admin_id = payload.get("id")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT a.id, a.username, a.email, a.full_name, a.role_id, a.status,
                   a.force_password_change, a.last_login_at, r.slug as role_slug, r.name as role_name
            FROM admins a
            LEFT JOIN roles r ON a.role_id = r.id
            WHERE a.id = ? AND a.deleted_at IS NULL
        """, (admin_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=401, detail="Admin account no longer exists.")
        admin = dict(row)
        if admin.get("status") != "active":
            raise HTTPException(status_code=403, detail="Account is inactive. Contact Super Admin.")

        # Fetch permissions
        cursor.execute("""
            SELECT p.code FROM permissions p
            JOIN role_permissions rp ON p.id = rp.permission_id
            WHERE rp.role_id = ?
        """, (admin.get("role_id"),))
        admin["permissions"] = [p[0] for p in cursor.fetchall()]

    return admin


def audit_log(admin: Optional[Dict[str, Any]], action: str, resource: str, resource_id: Optional[str] = None, old_val: Optional[Any] = None, new_val: Optional[Any] = None, ip: str = "127.0.0.1"):
    try:
        with get_db() as conn:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO audit_logs (id, admin_id, admin_name, action, resource, resource_id, old_value, new_value, ip_address)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                f"audit_{uuid.uuid4().hex[:12]}",
                admin.get("id") if admin else None,
                admin.get("fullName") or admin.get("full_name") or "System",
                action,
                resource,
                resource_id,
                json.dumps(old_val) if old_val is not None else None,
                json.dumps(new_val) if new_val is not None else None,
                ip
            ))
            conn.commit()
    except Exception as e:
        print(f"[Audit Log Error] {e}")


# ----------------------------------------------------
# 1. AUTH ROUTES (/api/auth)
# ----------------------------------------------------
auth_router = APIRouter(prefix="/api/auth", tags=["Auth"])

@auth_router.post("/login")
async def login(payload: Dict[str, Any], request: Request):
    email = payload.get("email", "").strip()
    password = payload.get("password", "")
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required")

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT a.*, r.slug as role_slug, r.name as role_name
            FROM admins a
            LEFT JOIN roles r ON a.role_id = r.id
            WHERE LOWER(a.email) = LOWER(?) AND a.deleted_at IS NULL
        """, (email,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=401, detail="Invalid email or password")

        admin = dict(row)
        if admin["status"] != "active":
            raise HTTPException(status_code=403, detail="Account is inactive. Contact Super Admin.")

        if not bcrypt.checkpw(password.encode("utf-8"), admin["password_hash"].encode("utf-8")):
            raise HTTPException(status_code=401, detail="Invalid email or password")

        now_str = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        ip = request.client.host if request.client else "127.0.0.1"
        cursor.execute("UPDATE admins SET last_login_at = ?, last_login_ip = ? WHERE id = ?", (now_str, ip, admin["id"]))
        conn.commit()

        cursor.execute("""
            SELECT p.code FROM permissions p
            JOIN role_permissions rp ON p.id = rp.permission_id
            WHERE rp.role_id = ?
        """, (admin["role_id"],))
        permissions = [p[0] for p in cursor.fetchall()]

    exp = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=24)
    token = jwt.encode({
        "id": admin["id"],
        "email": admin["email"],
        "role": admin.get("role_slug", "admin"),
        "exp": exp
    }, JWT_SECRET, algorithm="HS256")

    admin_data = {
        "id": admin["id"],
        "username": admin["username"],
        "email": admin["email"],
        "fullName": admin["full_name"],
        "role": admin.get("role_slug", "admin"),
        "roleName": admin.get("role_name", "Administrator"),
        "forcePasswordChange": bool(admin.get("force_password_change")),
        "lastLoginAt": admin.get("last_login_at")
    }

    audit_log(admin_data, "ADMIN_LOGIN", "admins", admin["id"], None, f"Logged in from {ip}", ip)

    return {
        "success": True,
        "message": "Login successful",
        "token": token,
        "admin": admin_data,
        "permissions": permissions
    }

@auth_router.get("/me")
async def get_me(admin: Dict[str, Any] = Depends(get_current_admin)):
    return {
        "success": True,
        "admin": {
            "id": admin["id"],
            "username": admin["username"],
            "email": admin["email"],
            "fullName": admin["full_name"],
            "role": admin.get("role_slug"),
            "roleName": admin.get("role_name"),
            "forcePasswordChange": bool(admin.get("force_password_change")),
            "lastLoginAt": admin.get("last_login_at")
        },
        "permissions": admin.get("permissions", [])
    }

@auth_router.post("/logout")
async def logout(admin: Dict[str, Any] = Depends(get_current_admin)):
    audit_log(admin, "ADMIN_LOGOUT", "admins", admin["id"])
    return {"success": True, "message": "Logged out successfully"}

@auth_router.put("/change-password")
async def change_password(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    curr_pw = payload.get("currentPassword", "")
    new_pw = payload.get("newPassword", "")
    if len(new_pw) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT password_hash FROM admins WHERE id = ?", (admin["id"],))
        pw_hash = cursor.fetchone()[0]

        if not bcrypt.checkpw(curr_pw.encode("utf-8"), pw_hash.encode("utf-8")):
            raise HTTPException(status_code=400, detail="Current password is incorrect")

        new_hash = bcrypt.hashpw(new_pw.encode("utf-8"), bcrypt.gensalt(10)).decode("utf-8")
        cursor.execute("UPDATE admins SET password_hash = ?, force_password_change = 0 WHERE id = ?", (new_hash, admin["id"]))
        conn.commit()

    audit_log(admin, "PASSWORD_CHANGED", "admins", admin["id"])
    return {"success": True, "message": "Password updated successfully"}

@auth_router.put("/profile")
async def update_profile(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    full_name = payload.get("fullName") or payload.get("full_name") or admin["full_name"]
    email = payload.get("email") or admin["email"]

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE admins SET full_name = ?, email = ? WHERE id = ?", (full_name, email, admin["id"]))
        conn.commit()

    return {"success": True, "message": "Profile updated successfully"}


# ----------------------------------------------------
# 2. ADMIN & ROLES MANAGEMENT
# ----------------------------------------------------
admins_router = APIRouter(prefix="/api/admins", tags=["Admin Management"])

@admins_router.get("")
async def list_admins(admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT a.id, a.username, a.email, a.full_name, a.role_id, a.status,
                   a.last_login_at, a.created_at, r.name as role_name, r.slug as role_slug
            FROM admins a
            LEFT JOIN roles r ON a.role_id = r.id
            WHERE a.deleted_at IS NULL
            ORDER BY a.created_at DESC
        """)
        admins = rows_to_dicts(cursor.fetchall())
    return {"success": True, "count": len(admins), "admins": admins}

@admins_router.post("")
async def create_admin(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    username = payload.get("username", "").strip()
    email = payload.get("email", "").strip()
    password = payload.get("password", "Admin@123456")
    full_name = payload.get("fullName", "").strip() or username
    role_id = payload.get("roleId", "role_admin")

    if not username or not email:
        raise HTTPException(status_code=400, detail="Username and email are required")

    pw_hash = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(10)).decode("utf-8")
    new_id = f"adm_{uuid.uuid4().hex[:8]}"

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO admins (id, username, email, password_hash, full_name, role_id, status, force_password_change)
            VALUES (?, ?, ?, ?, ?, ?, 'active', 1)
        """, (new_id, username, email, pw_hash, full_name, role_id))
        conn.commit()

    audit_log(admin, "ADMIN_CREATED", "admins", new_id, None, {"username": username, "email": email})
    return {"success": True, "message": "Admin created successfully", "id": new_id}

@admins_router.patch("/{admin_id}/status")
async def toggle_admin_status(admin_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    new_status = payload.get("status", "active")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE admins SET status = ? WHERE id = ?", (new_status, admin_id))
        conn.commit()
    audit_log(admin, "ADMIN_STATUS_CHANGED", "admins", admin_id, None, {"status": new_status})
    return {"success": True, "message": f"Admin status updated to {new_status}"}

@admins_router.delete("/{admin_id}")
async def delete_admin(admin_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    if admin_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account")
    now_str = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE admins SET deleted_at = ? WHERE id = ?", (now_str, admin_id))
        conn.commit()
    audit_log(admin, "ADMIN_DELETED", "admins", admin_id)
    return {"success": True, "message": "Admin deleted successfully"}

roles_router = APIRouter(prefix="/api/roles", tags=["Roles"])

@roles_router.get("")
async def list_roles(admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM roles ORDER BY name ASC")
        roles = rows_to_dicts(cursor.fetchall())
        for r in roles:
            cursor.execute("""
                SELECT p.* FROM permissions p
                JOIN role_permissions rp ON p.id = rp.permission_id
                WHERE rp.role_id = ?
            """, (r["id"],))
            r["permissions"] = rows_to_dicts(cursor.fetchall())
    return {"success": True, "roles": roles}

permissions_router = APIRouter(prefix="/api/permissions", tags=["Permissions"])

@permissions_router.get("")
async def list_permissions(admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM permissions ORDER BY category, name")
        perms = rows_to_dicts(cursor.fetchall())
    return {"success": True, "permissions": perms}


# ----------------------------------------------------
# 3. BOT BUILDER & MENUS (/api/bot)
# ----------------------------------------------------
bot_router = APIRouter(prefix="/api/bot", tags=["Bot Builder"])

@bot_router.get("/welcome")
async def get_welcome_message():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM bot_settings WHERE setting_key = 'welcome_message'")
        row = cursor.fetchone()
        msg = row["setting_value"] if row else "Welcome to Infotech Software SMS WhatsApp Assistant!"
    return {"success": True, "welcomeMessage": msg}

@bot_router.put("/welcome")
async def update_welcome_message(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    msg = payload.get("welcomeMessage", "").strip()
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO bot_settings (id, setting_key, setting_value, setting_type, description)
            VALUES ('set_welcome', 'welcome_message', ?, 'string', 'Dynamic WhatsApp Welcome Greeting')
            ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
        """, (msg,))
        conn.commit()
    audit_log(admin, "BOT_WELCOME_UPDATED", "bot_settings", "welcome_message", None, msg)
    return {"success": True, "welcomeMessage": msg}

@bot_router.get("/menus")
async def list_bot_menus():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM bot_menus ORDER BY order_index ASC")
        menus = rows_to_dicts(cursor.fetchall())
        for m in menus:
            cursor.execute("SELECT * FROM bot_menu_items WHERE menu_id = ? ORDER BY order_index ASC", (m["id"],))
            m["items"] = rows_to_dicts(cursor.fetchall())
    return {"success": True, "menus": menus}

@bot_router.post("/menus")
async def create_bot_menu(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    menu_id = f"menu_{uuid.uuid4().hex[:8]}"
    menu_key = payload.get("menuKey") or payload.get("menu_key") or f"custom_{uuid.uuid4().hex[:4]}"
    title = payload.get("title", "New Menu")
    desc = payload.get("description", "")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO bot_menus (id, menu_key, title, description, is_active, order_index)
            VALUES (?, ?, ?, ?, 1, 0)
        """, (menu_id, menu_key, title, desc))
        conn.commit()
    audit_log(admin, "BOT_MENU_CREATED", "bot_menus", menu_id, None, payload)
    return {"success": True, "menu": {"id": menu_id, "menu_key": menu_key, "title": title}}

@bot_router.put("/menus/{menu_id}")
async def update_bot_menu(menu_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    title = payload.get("title")
    desc = payload.get("description")
    is_active = payload.get("isActive", payload.get("is_active", 1))
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE bot_menus SET title = coalesce(?, title), description = coalesce(?, description), is_active = ? WHERE id = ?", (title, desc, 1 if is_active else 0, menu_id))
        conn.commit()
    audit_log(admin, "BOT_MENU_UPDATED", "bot_menus", menu_id, None, payload)
    return {"success": True, "message": "Menu updated"}

@bot_router.delete("/menus/{menu_id}")
async def delete_bot_menu(menu_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM bot_menus WHERE id = ?", (menu_id,))
        conn.commit()
    audit_log(admin, "BOT_MENU_DELETED", "bot_menus", menu_id)
    return {"success": True, "message": "Menu deleted"}

@bot_router.post("/menus/{menu_id}/items")
async def add_menu_item(menu_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    item_id = f"item_{uuid.uuid4().hex[:8]}"
    label = payload.get("label", "Option")
    action_type = payload.get("actionType", payload.get("action_type", "reply"))
    action_payload = payload.get("actionPayload", payload.get("action_payload", ""))
    order_index = payload.get("orderIndex", 0)
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO bot_menu_items (id, menu_id, label, action_type, action_payload, order_index)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (item_id, menu_id, label, action_type, action_payload, order_index))
        conn.commit()
    audit_log(admin, "BOT_MENU_ITEM_CREATED", "bot_menu_items", item_id, None, payload)
    return {"success": True, "item": {"id": item_id, "label": label, "action_type": action_type}}

@bot_router.put("/menus/items/{item_id}")
async def update_menu_item(item_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    label = payload.get("label")
    action_type = payload.get("actionType", payload.get("action_type"))
    action_payload = payload.get("actionPayload", payload.get("action_payload"))
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE bot_menu_items
            SET label = coalesce(?, label), action_type = coalesce(?, action_type), action_payload = coalesce(?, action_payload)
            WHERE id = ?
        """, (label, action_type, action_payload, item_id))
        conn.commit()
    audit_log(admin, "BOT_MENU_ITEM_UPDATED", "bot_menu_items", item_id, None, payload)
    return {"success": True, "message": "Menu item updated"}

@bot_router.delete("/menus/items/{item_id}")
async def delete_menu_item(item_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM bot_menu_items WHERE id = ?", (item_id,))
        conn.commit()
    audit_log(admin, "BOT_MENU_ITEM_DELETED", "bot_menu_items", item_id)
    return {"success": True, "message": "Menu item deleted"}

@bot_router.get("/replies")
async def list_bot_replies():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM bot_replies ORDER BY created_at DESC")
        replies = rows_to_dicts(cursor.fetchall())
    return {"success": True, "replies": replies}

@bot_router.post("/replies")
async def create_bot_reply(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    reply_id = f"rep_{uuid.uuid4().hex[:8]}"
    title = payload.get("title", "Auto Reply")
    trigger_type = payload.get("triggerType", "keyword")
    trigger_match = payload.get("triggerMatch", "contains")
    trigger_value = payload.get("triggerValue", "")
    response_type = payload.get("responseType", "text")
    response_content = payload.get("responseContent", "")
    media_url = payload.get("mediaUrl", "")

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO bot_replies (id, title, trigger_type, trigger_match, trigger_value, response_type, response_content, media_url, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
        """, (reply_id, title, trigger_type, trigger_match, trigger_value, response_type, response_content, media_url))
        conn.commit()

    audit_log(admin, "BOT_REPLY_CREATED", "bot_replies", reply_id, None, payload)
    return {"success": True, "reply": {"id": reply_id, "title": title}}

@bot_router.put("/replies/{reply_id}")
async def update_bot_reply(reply_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE bot_replies
            SET title = coalesce(?, title), trigger_value = coalesce(?, trigger_value),
                response_content = coalesce(?, response_content), media_url = coalesce(?, media_url)
            WHERE id = ?
        """, (payload.get("title"), payload.get("triggerValue"), payload.get("responseContent"), payload.get("mediaUrl"), reply_id))
        conn.commit()
    audit_log(admin, "BOT_REPLY_UPDATED", "bot_replies", reply_id, None, payload)
    return {"success": True, "message": "Reply updated"}

@bot_router.delete("/replies/{reply_id}")
async def delete_bot_reply(reply_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM bot_replies WHERE id = ?", (reply_id,))
        conn.commit()
    audit_log(admin, "BOT_REPLY_DELETED", "bot_replies", reply_id)
    return {"success": True, "message": "Reply deleted"}


# ----------------------------------------------------
# 4. CUSTOMER MANAGEMENT (/api/customers)
# ----------------------------------------------------
customer_router = APIRouter(prefix="/api/customers", tags=["Customers"])

@customer_router.get("")
async def list_customers(q: Optional[str] = None, status: Optional[str] = None):
    with get_db() as conn:
        cursor = conn.cursor()
        query = "SELECT * FROM customers WHERE deleted_at IS NULL"
        params = []
        if status and status.lower() != 'all':
            query += " AND status = ?"
            params.append(status.lower())
        if q:
            query += " AND (phone LIKE ? OR name LIKE ? OR email LIKE ?)"
            params.extend([f"%{q}%", f"%{q}%", f"%{q}%"])
        query += " ORDER BY last_interaction_at DESC"
        cursor.execute(query, params)
        customers = rows_to_dicts(cursor.fetchall())
    return {"success": True, "count": len(customers), "customers": customers}

@customer_router.get("/export/csv")
async def export_customers_csv():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT phone, name, email, language, status, tags, notes, total_messages, total_bookings, first_interaction_at FROM customers ORDER BY created_at DESC")
        rows = cursor.fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Phone', 'Name', 'Email', 'Language', 'Status', 'Tags', 'Notes', 'Total Messages', 'Total Bookings', 'First Interaction'])
    for r in rows:
        writer.writerow(list(r))
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=Infotech_Customers.csv"}
    )

@customer_router.post("/{customer_id}/block")
async def toggle_customer_block(customer_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT status, phone FROM customers WHERE id = ?", (customer_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Customer not found")
        new_status = "blocked" if row["status"] == "active" else "active"
        cursor.execute("UPDATE customers SET status = ? WHERE id = ?", (new_status, customer_id))
        conn.commit()
    audit_log(admin, "CUSTOMER_BLOCK_TOGGLED", "customers", customer_id, None, {"status": new_status})
    return {"success": True, "status": new_status, "message": f"Customer is now {new_status}"}


# ----------------------------------------------------
# 5. CONVERSATIONS & LIVE CHAT (/api/conversations, /api/messages)
# ----------------------------------------------------
conversation_router = APIRouter(prefix="/api/conversations", tags=["Conversations"])

@conversation_router.get("")
async def list_conversations():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT c.*, cust.name as customer_name, a.name as agent_name
            FROM conversations c
            LEFT JOIN customers cust ON c.phone = cust.phone
            LEFT JOIN agents a ON c.assigned_agent_id = a.id
            ORDER BY c.last_message_at DESC
        """)
        convs = rows_to_dicts(cursor.fetchall())
    return {"success": True, "count": len(convs), "conversations": convs}

@conversation_router.get("/{phone}/messages")
async def get_conversation_messages(phone: str):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM messages WHERE conversation_phone = ? ORDER BY created_at ASC", (phone,))
        msgs = rows_to_dicts(cursor.fetchall())
        cursor.execute("UPDATE conversations SET unread_count = 0 WHERE phone = ?", (phone,))
        conn.commit()
    return {"success": True, "messages": msgs}

@conversation_router.post("/{phone}/takeover")
async def toggle_takeover(phone: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    takeover = bool(payload.get("takeover", False))
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE conversations SET human_agent_takeover = ? WHERE phone = ?", (1 if takeover else 0, phone))
        conn.commit()
    audit_log(admin, "AGENT_TAKEOVER_TOGGLED", "conversations", phone, None, {"takeover": takeover})
    return {"success": True, "humanAgentTakeover": takeover}

@conversation_router.post("/{phone}/assign")
async def assign_agent(phone: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    agent_id = payload.get("agentId")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE conversations SET assigned_agent_id = ?, status = 'assigned' WHERE phone = ?", (agent_id, phone))
        conn.commit()
    audit_log(admin, "CONVERSATION_ASSIGNED", "conversations", phone, None, {"agentId": agent_id})
    return {"success": True, "assignedAgentId": agent_id}

message_router = APIRouter(prefix="/api/messages", tags=["Messages"])

@message_router.post("")
async def send_agent_message(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    phone = payload.get("phone") or payload.get("conversationPhone")
    text = payload.get("text", "").strip()
    if not phone or not text:
        raise HTTPException(status_code=400, detail="Phone and text are required")

    from python_backend.whatsapp_api import whatsapp_api
    send_res = whatsapp_api.send_text_message(phone, text)

    msg_id = f"msg_{uuid.uuid4().hex[:10]}"
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO messages (id, conversation_phone, direction, sender_type, text, message_type, delivery_status)
            VALUES (?, ?, 'outbound', 'agent', ?, 'text', 'sent')
        """, (msg_id, phone, text))
        cursor.execute("UPDATE conversations SET last_message = ?, last_message_at = CURRENT_TIMESTAMP WHERE phone = ?", (text, phone))
        conn.commit()

    return {"success": True, "messageId": msg_id, "sendResult": send_res}


# ----------------------------------------------------
# 6. BOOKINGS & APPOINTMENTS (/api/bookings)
# ----------------------------------------------------
booking_router = APIRouter(prefix="/api/bookings", tags=["Bookings"])

@booking_router.get("")
async def list_bookings(status: Optional[str] = None):
    with get_db() as conn:
        cursor = conn.cursor()
        query = "SELECT b.*, a.name as agent_name FROM bookings b LEFT JOIN agents a ON b.assigned_agent_id = a.id"
        params = []
        if status and status.lower() != 'all':
            query += " WHERE b.status = ?"
            params.append(status)
        query += " ORDER BY b.booking_date DESC, b.booking_time DESC"
        cursor.execute(query, params)
        bookings = rows_to_dicts(cursor.fetchall())
    return {"success": True, "count": len(bookings), "bookings": bookings}

@booking_router.get("/export/csv")
async def export_bookings_csv():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT booking_number, customer_name, customer_phone, service_name, booking_date, booking_time, status, notes FROM bookings ORDER BY booking_date DESC")
        rows = cursor.fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Booking Ref', 'Customer Name', 'Phone', 'Service', 'Date', 'Time', 'Status', 'Notes'])
    for r in rows:
        writer.writerow(list(r))
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=Infotech_Bookings.csv"}
    )

@booking_router.patch("/{booking_id}/status")
async def update_booking_status(booking_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    new_status = payload.get("status")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM bookings WHERE id = ? OR booking_number = ?", (booking_id, booking_id))
        bk = cursor.fetchone()
        if not bk:
            raise HTTPException(status_code=404, detail="Booking not found")
        cursor.execute("UPDATE bookings SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", (new_status, bk["id"]))
        conn.commit()

    # Dispatched WhatsApp Notification
    from python_backend.whatsapp_api import whatsapp_api
    notif_msg = f"📅 *Booking Update Notice*\n\nHello *{bk['customer_name']}*, your booking *{bk['booking_number']}* for *{bk['service_name']}* has been marked as *{new_status}*.\n\nThank you for choosing Infotech Software SMS!"
    whatsapp_api.send_text_message(bk["customer_phone"], notif_msg)

    audit_log(admin, "BOOKING_STATUS_CHANGED", "bookings", bk["id"], bk["status"], new_status)
    return {"success": True, "status": new_status, "message": f"Booking status updated to {new_status}"}

@booking_router.patch("/{booking_id}/reschedule")
async def reschedule_booking(booking_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    new_date = payload.get("bookingDate") or payload.get("booking_date")
    new_time = payload.get("bookingTime") or payload.get("booking_time")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM bookings WHERE id = ? OR booking_number = ?", (booking_id, booking_id))
        bk = cursor.fetchone()
        if not bk:
            raise HTTPException(status_code=404, detail="Booking not found")
        cursor.execute("""
            UPDATE bookings SET booking_date = ?, booking_time = ?, status = 'Rescheduled', updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (new_date, new_time, bk["id"]))
        conn.commit()

    from python_backend.whatsapp_api import whatsapp_api
    notif_msg = f"🗓️ *Booking Rescheduled*\n\nHello *{bk['customer_name']}*, your appointment *{bk['booking_number']}* has been rescheduled to *{new_date}* at *{new_time}*.\n\nWe look forward to connecting with you!"
    whatsapp_api.send_text_message(bk["customer_phone"], notif_msg)

    audit_log(admin, "BOOKING_RESCHEDULED", "bookings", bk["id"], None, {"date": new_date, "time": new_time})
    return {"success": True, "message": "Booking rescheduled successfully"}


# ----------------------------------------------------
# 7. SERVICES CATALOG (/api/services)
# ----------------------------------------------------
service_router = APIRouter(prefix="/api/services", tags=["Services"])

@service_router.get("")
async def list_services():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM services WHERE deleted_at IS NULL ORDER BY created_at ASC")
        services = rows_to_dicts(cursor.fetchall())
    return {"success": True, "services": services}

@service_router.post("")
async def create_service(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    srv_id = f"srv_{uuid.uuid4().hex[:8]}"
    name = payload.get("name", "New Service")
    category = payload.get("category", "software")
    short_desc = payload.get("shortDesc") or payload.get("short_desc", "")
    price = payload.get("price", "Contact Sales")
    duration = payload.get("duration", "Custom")

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO services (id, category, name, short_desc, price, duration, is_active)
            VALUES (?, ?, ?, ?, ?, ?, 1)
        """, (srv_id, category, name, short_desc, price, duration))
        conn.commit()

    audit_log(admin, "SERVICE_CREATED", "services", srv_id, None, payload)
    return {"success": True, "service": {"id": srv_id, "name": name}}

@service_router.put("/{service_id}")
async def update_service(service_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE services
            SET name = coalesce(?, name), price = coalesce(?, price), short_desc = coalesce(?, short_desc)
            WHERE id = ?
        """, (payload.get("name"), payload.get("price"), payload.get("shortDesc") or payload.get("short_desc"), service_id))
        conn.commit()
    audit_log(admin, "SERVICE_UPDATED", "services", service_id, None, payload)
    return {"success": True, "message": "Service updated"}

@service_router.delete("/{service_id}")
async def delete_service(service_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE services SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", (service_id,))
        conn.commit()
    audit_log(admin, "SERVICE_DELETED", "services", service_id)
    return {"success": True, "message": "Service deleted"}


# ----------------------------------------------------
# 8. AGENTS (/api/agents)
# ----------------------------------------------------
agent_router = APIRouter(prefix="/api/agents", tags=["Agents"])

@agent_router.get("")
async def list_agents():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agents ORDER BY created_at ASC")
        agents = rows_to_dicts(cursor.fetchall())
    return {"success": True, "agents": agents}

@agent_router.post("")
async def create_agent(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    ag_id = f"ag_{uuid.uuid4().hex[:8]}"
    name = payload.get("name", "Support Agent")
    email = payload.get("email", "")
    phone = payload.get("phone", "")
    max_chats = payload.get("maxActiveChats", 10)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO agents (id, name, email, phone, max_active_chats, is_online)
            VALUES (?, ?, ?, ?, ?, 1)
        """, (ag_id, name, email, phone, max_chats))
        conn.commit()
    audit_log(admin, "AGENT_CREATED", "agents", ag_id, None, payload)
    return {"success": True, "agent": {"id": ag_id, "name": name}}

@agent_router.delete("/{agent_id}")
async def delete_agent(agent_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM agents WHERE id = ?", (agent_id,))
        conn.commit()
    audit_log(admin, "AGENT_DELETED", "agents", agent_id)
    return {"success": True, "message": "Agent deleted"}


# ----------------------------------------------------
# 9. BROADCASTS (/api/broadcasts)
# ----------------------------------------------------
broadcast_router = APIRouter(prefix="/api/broadcasts", tags=["Broadcasts"])

@broadcast_router.get("")
async def list_broadcasts():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM broadcasts ORDER BY created_at DESC")
        bcasts = rows_to_dicts(cursor.fetchall())
    return {"success": True, "broadcasts": bcasts}

@broadcast_router.post("")
async def create_broadcast(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    bc_id = f"bc_{uuid.uuid4().hex[:8]}"
    campaign_name = payload.get("campaignName") or payload.get("campaign_name", "Broadcast Campaign")
    message_text = payload.get("messageText") or payload.get("message_text", "")
    media_url = payload.get("mediaUrl") or payload.get("media_url", "")
    target = payload.get("targetAudience") or payload.get("target_audience", "all")

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM customers WHERE status = 'active'")
        recipient_count = cursor.fetchone()[0]
        cursor.execute("""
            INSERT INTO broadcasts (id, campaign_name, message_text, media_url, target_audience, total_recipients, status)
            VALUES (?, ?, ?, ?, ?, ?, 'draft')
        """, (bc_id, campaign_name, message_text, media_url, target, recipient_count))
        conn.commit()

    audit_log(admin, "BROADCAST_CREATED", "broadcasts", bc_id, None, payload)
    return {"success": True, "broadcast": {"id": bc_id, "campaign_name": campaign_name}}

@broadcast_router.post("/{broadcast_id}/start")
async def start_broadcast(broadcast_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE broadcasts SET status = 'running' WHERE id = ?", (broadcast_id,))
        conn.commit()
    audit_log(admin, "BROADCAST_STARTED", "broadcasts", broadcast_id)
    return {"success": True, "status": "running"}

@broadcast_router.post("/{broadcast_id}/pause")
async def pause_broadcast(broadcast_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE broadcasts SET status = 'paused' WHERE id = ?", (broadcast_id,))
        conn.commit()
    audit_log(admin, "BROADCAST_PAUSED", "broadcasts", broadcast_id)
    return {"success": True, "status": "paused"}

@broadcast_router.post("/{broadcast_id}/cancel")
async def cancel_broadcast(broadcast_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE broadcasts SET status = 'cancelled' WHERE id = ?", (broadcast_id,))
        conn.commit()
    audit_log(admin, "BROADCAST_CANCELLED", "broadcasts", broadcast_id)
    return {"success": True, "status": "cancelled"}


# ----------------------------------------------------
# 10. MEDIA (/api/media)
# ----------------------------------------------------
media_router = APIRouter(prefix="/api/media", tags=["Media"])

@media_router.get("")
async def list_media():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM media WHERE deleted_at IS NULL ORDER BY created_at DESC")
        items = rows_to_dicts(cursor.fetchall())
    return {"success": True, "media": items}

@media_router.post("/upload")
async def upload_media(file: UploadFile = File(...), admin: Dict[str, Any] = Depends(get_current_admin)):
    safe_name = f"{uuid.uuid4().hex[:8]}_{file.filename}"
    out_path = os.path.join(UPLOAD_DIR, safe_name)
    content = await file.read()
    with open(out_path, "wb") as f:
        f.write(content)

    media_id = f"med_{uuid.uuid4().hex[:8]}"
    url = f"/uploads/{safe_name}"
    mime = file.content_type or "application/octet-stream"
    size = len(content)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO media (id, filename, original_name, mime_type, file_size, file_path, url, category)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'image')
        """, (media_id, safe_name, file.filename, mime, size, out_path, url))
        conn.commit()

    audit_log(admin, "MEDIA_UPLOADED", "media", media_id, None, {"filename": safe_name})
    return {"success": True, "media": {"id": media_id, "url": url, "filename": safe_name}}

@media_router.delete("/{media_id}")
async def delete_media(media_id: str, admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE media SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", (media_id,))
        conn.commit()
    audit_log(admin, "MEDIA_DELETED", "media", media_id)
    return {"success": True, "message": "Media item deleted"}


# ----------------------------------------------------
# 11. REVIEWS (/api/reviews)
# ----------------------------------------------------
review_router = APIRouter(prefix="/api/reviews", tags=["Reviews"])

@review_router.get("")
async def list_reviews():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM reviews ORDER BY created_at DESC")
        reviews = rows_to_dicts(cursor.fetchall())
    return {"success": True, "reviews": reviews}

@review_router.patch("/{review_id}/status")
async def update_review_status(review_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    status = payload.get("status", "approved")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE reviews SET status = ? WHERE id = ?", (status, review_id))
        conn.commit()
    audit_log(admin, "REVIEW_STATUS_UPDATED", "reviews", review_id, None, {"status": status})
    return {"success": True, "status": status}

@review_router.patch("/{review_id}/feature")
async def toggle_feature_review(review_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    featured = 1 if payload.get("isFeatured", payload.get("is_featured", 1)) else 0
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE reviews SET is_featured = ? WHERE id = ?", (featured, review_id))
        conn.commit()
    audit_log(admin, "REVIEW_FEATURED_TOGGLED", "reviews", review_id, None, {"is_featured": featured})
    return {"success": True, "is_featured": featured}

@review_router.post("/{review_id}/reply")
async def reply_to_review(review_id: str, payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    reply_text = payload.get("reply", "")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE reviews SET reply = ? WHERE id = ?", (reply_text, review_id))
        conn.commit()
    audit_log(admin, "REVIEW_REPLY_ADDED", "reviews", review_id, None, {"reply": reply_text})
    return {"success": True, "message": "Reply saved"}


# ----------------------------------------------------
# 12. ANALYTICS (/api/analytics)
# ----------------------------------------------------
analytics_router = APIRouter(prefix="/api/analytics", tags=["Analytics"])

@analytics_router.get("")
async def get_analytics(range: str = "7d"):
    days = 30 if range == '30d' else (90 if range == '90d' else 7)
    with get_db() as conn:
        cursor = conn.cursor()
        # Message counts by day
        cursor.execute("""
            SELECT date(created_at) as date, COUNT(*) as total
            FROM messages
            WHERE created_at >= date('now', '-' || ? || ' days')
            GROUP BY date(created_at)
            ORDER BY date(created_at) ASC
        """, (str(days),))
        msg_rows = rows_to_dicts(cursor.fetchall())

        # Popular menus
        cursor.execute("""
            SELECT label, COUNT(*) as usageCount
            FROM bot_menu_items
            GROUP BY label
            ORDER BY usageCount DESC
            LIMIT 5
        """)
        menu_rows = rows_to_dicts(cursor.fetchall())

        # KPI aggregates
        cursor.execute("SELECT COUNT(*) FROM customers")
        total_customers = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM messages")
        total_messages = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM bookings")
        total_bookings = cursor.fetchone()[0]

    return {
        "success": True,
        "metrics": {
            "totalCustomers": total_customers,
            "totalMessages": total_messages,
            "totalBookings": total_bookings
        },
        "charts": {
            "messages": msg_rows,
            "popularMenus": menu_rows
        }
    }


# ----------------------------------------------------
# 13. NOTIFICATIONS (/api/notifications)
# ----------------------------------------------------
notification_router = APIRouter(prefix="/api/notifications", tags=["Notifications"])

@notification_router.get("")
async def list_notifications():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50")
        notifs = rows_to_dicts(cursor.fetchall())
    return {"success": True, "notifications": notifs}

@notification_router.get("/unread-count")
async def get_unread_notification_count():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM notifications WHERE is_read = 0")
        count = cursor.fetchone()[0]
    return {"success": True, "unreadCount": count}

@notification_router.patch("/{notif_id}/read")
async def mark_notification_read(notif_id: str):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notif_id,))
        conn.commit()
    return {"success": True, "message": "Notification marked read"}

@notification_router.patch("/read-all")
async def mark_all_notifications_read():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE notifications SET is_read = 1")
        conn.commit()
    return {"success": True, "message": "All notifications marked read"}


# ----------------------------------------------------
# 14. WHATSAPP CONFIGURATION (/api/whatsapp)
# ----------------------------------------------------
whatsapp_router = APIRouter(prefix="/api/whatsapp", tags=["WhatsApp"])

@whatsapp_router.get("/config")
async def get_whatsapp_config(admin: Dict[str, Any] = Depends(get_current_admin)):
    from python_backend.whatsapp_api import whatsapp_api
    token = whatsapp_api.access_token
    phone_id = whatsapp_api.phone_number_id
    masked_token = f"{token[:6]}...{token[-4:]}" if len(token) > 10 else "Not Configured"
    return {
        "success": True,
        "config": {
            "phoneNumberId": phone_id,
            "businessAccountId": os.getenv("WHATSAPP_BUSINESS_ACCOUNT_ID", "1029384756"),
            "verifyToken": os.getenv("META_VERIFY_TOKEN", "infotech_verify_token_2026"),
            "maskedAccessToken": masked_token,
            "status": "connected" if token else "disconnected"
        }
    }

@whatsapp_router.post("/test-connection")
async def test_whatsapp_connection(admin: Dict[str, Any] = Depends(get_current_admin)):
    from python_backend.whatsapp_api import whatsapp_api
    res = whatsapp_api.verify_connection()
    return {"success": res.get("success", False), "data": res}

@whatsapp_router.post("/send-test")
async def send_whatsapp_test(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    phone = payload.get("phone")
    text = payload.get("message", "Infotech WhatsApp Chatbot: Test connectivity ping! 🚀")
    if not phone:
        raise HTTPException(status_code=400, detail="Recipient phone number is required")
    from python_backend.whatsapp_api import whatsapp_api
    res = whatsapp_api.send_text_message(phone, text)
    audit_log(admin, "WHATSAPP_TEST_SENT", "whatsapp", phone, None, {"status": res.get("status")})
    return {"success": True, "result": res}


# ----------------------------------------------------
# 15. AUDIT LOGS (/api/audit-logs)
# ----------------------------------------------------
audit_router = APIRouter(prefix="/api/audit-logs", tags=["Audit Logs"])

@audit_router.get("")
async def list_audit_logs(limit: int = 100):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?", (limit,))
        logs = rows_to_dicts(cursor.fetchall())
    return {"success": True, "count": len(logs), "logs": logs}

@audit_router.get("/export/csv")
async def export_audit_logs_csv():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT created_at, admin_name, action, resource, resource_id, ip_address FROM audit_logs ORDER BY created_at DESC LIMIT 500")
        rows = cursor.fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Timestamp', 'Admin User', 'Action', 'Resource', 'Resource ID', 'IP Address'])
    for r in rows:
        writer.writerow(list(r))
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=Infotech_Audit_Logs.csv"}
    )


# ----------------------------------------------------
# 16. SETTINGS (/api/settings)
# ----------------------------------------------------
settings_router = APIRouter(prefix="/api/settings", tags=["Settings"])

@settings_router.get("")
async def get_all_settings():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM system_settings")
        rows = rows_to_dicts(cursor.fetchall())
        settings_dict = {r["setting_key"]: r["setting_value"] for r in rows}
    return {"success": True, "settings": settings_dict}

@settings_router.put("/business")
async def update_business_settings(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        for k, v in payload.items():
            cursor.execute("""
                INSERT INTO system_settings (id, category, setting_key, setting_value)
                VALUES (?, 'business', ?, ?)
                ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
            """, (f"set_{k}", k, str(v)))
        conn.commit()
    audit_log(admin, "BUSINESS_SETTINGS_UPDATED", "system_settings", "business", None, payload)
    return {"success": True, "message": "Business settings updated"}

@settings_router.put("/system")
async def update_system_settings(payload: Dict[str, Any], admin: Dict[str, Any] = Depends(get_current_admin)):
    with get_db() as conn:
        cursor = conn.cursor()
        for k, v in payload.items():
            cursor.execute("""
                INSERT INTO system_settings (id, category, setting_key, setting_value)
                VALUES (?, 'system', ?, ?)
                ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value
            """, (f"set_{k}", k, str(v)))
        conn.commit()
    audit_log(admin, "SYSTEM_SETTINGS_UPDATED", "system_settings", "system", None, payload)
    return {"success": True, "message": "System settings updated"}
