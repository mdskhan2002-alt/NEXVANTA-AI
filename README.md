# Infotech Software SMS - WhatsApp Chatbot + Complete Admin Management System

A production-grade, enterprise-ready WhatsApp Chatbot and Admin Management System designed for **Infotech Software SMS**. The platform is powered by an ANSI SQL relational database with native SQLite and WAL mode, offers dual Node.js / Python FastAPI runtime backends, features a 100% dynamic Bot Builder with zero code modifications needed by administrators, and includes a full-featured Admin Management Portal.

---

## 📑 Table of Contents

1. [Architectural Overview](#-architectural-overview)
2. [Key Features & Capabilities](#-key-features--capabilities)
3. [The 18 Admin Management Modules](#-the-18-admin-management-modules)
4. [Dynamic Chatbot Architecture](#-dynamic-chatbot-architecture)
5. [Relational Database Schema & Data Integrity](#-relational-database-schema--data-integrity)
6. [Complete REST API Catalogue](#-complete-rest-api-catalogue)
7. [Meta WhatsApp Cloud API Integration](#-meta-whatsapp-cloud-api-integration)
8. [Default Test Credentials](#-default-test-credentials)
9. [Installation & Setup Guide](#-installation--setup-guide)
10. [Automated Verification & Test Suites](#-automated-verification--test-suites)
11. [Deployment Guide (Vercel, Docker, VPS)](#-deployment-guide)

---

## 🏗️ Architectural Overview

The system is architected for zero-downtime operations, high throughput, and strict security compliance:

```
                          ┌───────────────────────────┐
                          │   Meta WhatsApp Platform  │
                          │   (Cloud API v21.0)       │
                          └─────────────┬─────────────┘
                                        │ Webhook POST / GET
                                        ▼
    ┌──────────────────────────────────────────────────────────────────┐
    │                       INSPECTION & SECURITY                      │
    │  - HMAC-SHA256 Signature Verification (X-Hub-Signature-256)      │
    │  - Idempotent Message Deduplication (message_dedup table)        │
    │  - Rate Limiting & Tamper-Evident Audit Logging                  │
    └─────────────────┬──────────────────────────────┬─────────────────┘
                      │                              │
                      ▼                              ▼
    ┌─────────────────────────────────┐ ┌──────────────────────────────┐
    │     Node.js Express Backend     │ │     Python FastAPI Backend   │
    │   - src/server.js & src/app.js  │ │   - python_server.py         │
    │   - Full 19 REST API Routers    │ │   - python_backend/          │
    │   - Socket.IO Live Broadcast    │ │   - Complete Admin API       │
    └─────────────────┬───────────────┘ └──────────────┬───────────────┘
                      │                                │
                      └────────────────┬───────────────┘
                                       ▼
    ┌──────────────────────────────────────────────────────────────────┐
    │                  HIGH PERFORMANCE STORAGE ENGINE                 │
    │  - Relational SQLite 3 (data/chatbot.db) with WAL Journal Mode   │
    │  - 23 ANSI SQL Tables with Foreign Keys & B-Tree Indexes         │
    │  - Real-time Bidirectional JSON Sync (data/db.json)              │
    └──────────────────────────────────────────────────────────────────┘
```

---

## 🌟 Key Features & Capabilities

- **Zero-Code Bot Builder**: Dynamically configure menus, buttons, submenus, auto-replies, and business details straight from the Admin Portal without redeploying.
- **Enterprise RBAC**: Role-Based Access Control (`super_admin`, `admin`, `agent`) with fine-grained capability checks.
- **Multi-Lingual Engine**: Natural processing of English, Devanagari Hindi, and Romanized Hinglish with anti-hallucination grounding.
- **Appointment & Booking System**: Multi-step booking engine with automated WhatsApp status dispatches (`Confirmed`, `Rescheduled`, `Cancelled`, `Completed`).
- **Live Human Handover**: Real-time agent takeover console with unread counters and bi-directional message dispatch.
- **Broadcast Campaign Engine**: Rate-limited WhatsApp broadcast worker (5 msgs/sec) with pause, resume, and cancellation controls.
- **Tamper-Evident Audit Trail**: Automatic logging of all administrative actions with client IP, timestamp, and diff snapshots.

---

## 🖥️ The 18 Admin Management Modules

Access the Admin Portal by opening `http://localhost:3000/admin.html` in your browser:

1. **Dashboard & KPI Analytics**: Real-time summary cards for total users, messages, bookings, active agents, and takeover alerts. Includes Chart.js graphs for message trends and popular menus.
2. **Dynamic Bot Builder**: Visual tree builder to create, edit, reorder, and activate/deactivate WhatsApp menus, submenus, and button actions.
3. **Keyword Auto Replies**: Configure instant automated replies matching exact keywords, substring patterns, or regex with text, images, or documents.
4. **Live Inbox & Agent Takeover**: Split-view live chat console to monitor conversations, claim human takeover, and send messages directly as an agent.
5. **Conversations Manager**: Search, filter, and inspect past and active customer dialogues with tags and status indicators.
6. **Customer Directory**: Manage customer profiles, language preferences, tags, internal notes, and one-click account block/unblock controls.
7. **Bookings & Appointments**: View bookings, filter by status, change appointment slots, reschedule dates, and assign technicians.
8. **Services Catalog**: Manage software products, SMS packs, pricing, descriptions, and duration limits.
9. **Support Agents**: Directory of support staff, toggle online/offline availability, and set concurrent chat caps.
10. **Broadcast Campaigns**: Create and schedule marketing campaigns, target active or tagged audiences, and monitor delivery/read rates in real-time.
11. **Media Library**: Upload and manage product images, brochures, videos, and PDFs up to 16MB with MIME-type validation.
12. **Reviews & Feedback**: Moderate customer testimonials, toggle featured status for marketing display, and reply to reviews.
13. **Analytics & Reports**: Deep analytics on user acquisition, conversation volume, popular options, and CSV exports.
14. **In-App Notifications**: Real-time notifications for new bookings, leads, support tickets, and system events.
15. **WhatsApp Cloud API Configuration**: Masked credentials viewer, connection health check against Meta Graph API, and live test message sender.
16. **Admins & Role-Based Access**: Manage administrative accounts, assign custom roles, and configure system permissions.
17. **Audit Logs**: Tamper-evident record of all administrative logins, CRUD modifications, and configuration changes.
18. **Business & System Settings**: Configure business profiles, address, operating hours, currency, and system-wide toggles.

---

## 🤖 Dynamic Chatbot Architecture

The WhatsApp bot reads all routing and responses dynamically from the relational database:

1. **Welcome Greeting & Main Menu**:
   - Pulled directly from `bot_menus` where `menu_key = 'main_menu'` and `bot_settings` where `setting_key = 'welcome_message'`.
   - Admin modifications appear immediately in the chat with zero cache lag.
2. **Multi-Step Slot-Filling Flows**:
   - State machine stored in `conversation_flows` table.
   - Handled flows: `software` (Lead generation), `sms` (Volume estimations), `quote` (Price estimates), `support` (Ticketing), and `booking` (Appointments).
3. **Keyword & Regex Trigger Matching**:
   - Inbound messages are evaluated against active triggers in `bot_replies` using exact, substring, or regex evaluations.
4. **Strict Fallback Guarantee**:
   - If an intent cannot be grounded in verified database records, the bot responds with a graceful fallback directing the user to human support (`8`) or the main menu (`0`).

---

## 🗄️ Relational Database Schema & Data Integrity

The SQLite database file is located at `data/chatbot.db` and operates in **WAL (Write-Ahead Logging)** journal mode with **foreign key enforcement**:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
```

### Table Directory (23 Tables):
- **Admins & RBAC**: `admins`, `roles`, `permissions`, `role_permissions`, `admin_roles`
- **Dynamic Bot Engine**: `bot_settings`, `bot_menus`, `bot_menu_items`, `bot_replies`, `conversation_flows`
- **Customer & CRM**: `customers`, `agents`, `conversations`, `messages`, `message_dedup`
- **E-Commerce & Service**: `services`, `bookings`
- **Marketing & Media**: `media`, `broadcasts`
- **Engagement & System**: `notifications`, `reviews`, `audit_logs`, `system_settings`

### Database Indexes for High Concurrency:
- `idx_admins_email`, `idx_customers_phone`, `idx_conversations_phone`
- `idx_messages_phone`, `idx_messages_created`, `idx_bookings_status`
- `idx_bot_menu_items_menu`, `idx_audit_logs_created`, `idx_notifications_user_read`

---

## 🔌 Complete REST API Catalogue

All administrative API endpoints are prefixed with `/api` and require an `Authorization: Bearer <token>` header (except `/api/auth/login`).

| Endpoint | Method | Permission | Description |
|---|---|---|---|
| `/api/auth/login` | POST | Public | Authenticate admin, returns JWT & permissions |
| `/api/auth/me` | GET | Authenticated | Retrieve current admin profile & permissions |
| `/api/auth/change-password` | PUT | Authenticated | Update password and clear force-reset flag |
| `/api/admins` | GET, POST | `manage_admins` | List or create administrative accounts |
| `/api/admins/:id/status` | PATCH | `manage_admins` | Activate or deactivate an admin account |
| `/api/roles` | GET, POST, PUT | `manage_roles` | Manage custom roles and assign permissions |
| `/api/permissions` | GET | `manage_roles` | List all available system permissions |
| `/api/bot/welcome` | GET, PUT | `manage_bot` | View and edit WhatsApp welcome greeting |
| `/api/bot/menus` | GET, POST, PUT, DEL | `manage_bot` | Dynamic WhatsApp menu navigation CRUD |
| `/api/bot/menus/:id/items` | POST | `manage_bot` | Add button or menu option to a menu |
| `/api/bot/replies` | GET, POST, PUT, DEL | `manage_bot` | Keyword-based auto reply manager |
| `/api/customers` | GET, POST, PUT | `manage_customers`| Customer CRM directory & search |
| `/api/customers/:id/block`| POST | `manage_customers`| Toggle customer block status |
| `/api/customers/export/csv`| GET | `export_data` | Export customer directory as CSV |
| `/api/conversations` | GET | `manage_inbox` | List WhatsApp conversations with unread count |
| `/api/conversations/:phone/takeover` | POST | `manage_inbox` | Toggle live human agent takeover |
| `/api/messages` | POST | `manage_inbox` | Send message directly from agent to WhatsApp |
| `/api/bookings` | GET, POST, PUT | `manage_bookings` | Appointment bookings directory |
| `/api/bookings/:id/status` | PATCH | `manage_bookings` | Update status (dispatches WhatsApp alert) |
| `/api/bookings/:id/reschedule`| PATCH | `manage_bookings` | Reschedule booking date/time |
| `/api/services` | GET, POST, PUT, DEL | `manage_services` | Service catalog CRUD |
| `/api/agents` | GET, POST, PUT, DEL | `manage_agents` | Agent directory & concurrent chat caps |
| `/api/broadcasts` | GET, POST | `manage_broadcasts`| Manage WhatsApp broadcast campaigns |
| `/api/broadcasts/:id/start` | POST | `manage_broadcasts`| Start rate-limited campaign delivery |
| `/api/media/upload` | POST | `manage_media` | Upload media files (images, docs, audio) |
| `/api/reviews` | GET, PATCH | `manage_reviews` | Moderate reviews & toggle featured flag |
| `/api/analytics` | GET | `view_analytics` | Dashboard KPIs and Chart.js series data |
| `/api/notifications` | GET, PATCH | Authenticated | Real-time alerts and mark read |
| `/api/whatsapp/config` | GET | `manage_settings`| View masked WhatsApp Cloud API credentials |
| `/api/whatsapp/test-connection` | POST | `manage_settings`| Test Meta Graph API connectivity |
| `/api/audit-logs` | GET | `view_audit_logs` | Tamper-evident administrative audit log |
| `/api/settings` | GET, PUT | `manage_settings`| Update business profile & system toggles |

---

## 📲 Meta WhatsApp Cloud API Integration

### 1. Webhook Setup
In your Meta for Developers App Console:
- **Callback URL**: `https://<your-domain>/webhook`
- **Verify Token**: `infotech_verify_token_2026` (or custom token in `.env`)
- **Webhook Fields**: Subscribe to `messages`.

### 2. Message Deduplication & Security
- **HMAC-SHA256**: If `META_APP_SECRET` is set in `.env`, every inbound webhook is cryptographically verified against the `X-Hub-Signature-256` header.
- **Deduplication**: Message IDs are stored in the `message_dedup` table to ensure Meta retries are never processed twice.

---

## 🔑 Default Test Credentials

Upon database initialization, the default Super Administrator account is pre-seeded:

- **Admin Login Portal**: `http://localhost:3000/admin.html`
- **Email**: `admin@infotech.com`
- **Password**: `Admin@123456`
- **Role**: `super_admin` (Full Access to all 18 modules)
- **Security Note**: On first login, the admin is prompted to set a new secure password.

---

## 🚀 Installation & Setup Guide

### Prerequisites
- Node.js (v18 or higher) and npm
- Python (v3.10 or higher) with pip (optional, if running Python backend)

### Step 1: Clone and Install
```bash
# Clone the repository
git clone <repo-url>
cd "whataaps chatbout"

# Install Node.js dependencies
npm install

# Optional: Install Python dependencies
pip install -r requirements.txt
```

### Step 2: Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Fill in your Meta WhatsApp Cloud API credentials (`META_PHONE_NUMBER_ID`, `META_ACCESS_TOKEN`, `META_VERIFY_TOKEN`).

### Step 3: Launch the Server

#### Node.js Server (Recommended):
```bash
npm start
```
- **Admin Management System**: `http://localhost:3000/admin.html`
- **WhatsApp Simulator & Landing Page**: `http://localhost:3000`

#### Python FastAPI Server:
```bash
npm run start:python
# or
python python_server.py
```
- **Admin Management System**: `http://localhost:8000/admin.html`
- **Interactive Swagger Docs**: `http://localhost:8000/docs`

---

## 🧪 Automated Verification & Test Suites

The codebase includes an exhaustive test suite covering Vercel deployments, Bot conversational intelligence, Express REST endpoints, Python backend parity, and Admin Management APIs.

Run all Node.js tests:
```bash
npm test
```
*Executes `testVercel.js`, `testBot.js`, `testServerEndpoints.js`, and `testAdminApis.js`.*

Run all Python FastAPI tests:
```bash
npm run test:python
# or
python -m unittest tests/test_python_backend.py
```
*Executes all 13 unit and integration test suites covering language detection, intent classification, slot filling, webhook challenges, admin authentication, dynamic bot menus, bookings, analytics, and redirects.*

---

## 🌐 Deployment Guide

### Vercel Serverless Deployment
The repository is fully configured for Vercel with zero extra build steps:
1. Connect your repository to Vercel.
2. In Project Settings > Environment Variables, add the keys from `.env.example`.
3. Deploy! Static assets are served via Vercel CDN, while `/api/*` and `/webhook` are executed by the serverless handler (`api/index.js`).

### Docker Deployment
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "src/server.js"]
```
```bash
docker build -t infotech-whatsapp-bot .
docker run -d -p 3000:3000 --env-file .env infotech-whatsapp-bot
```

### VPS (PM2 / Systemd)
```bash
npm install -g pm2
pm2 start src/server.js --name "infotech-whatsapp-bot"
pm2 startup
pm2 save
```
# NEXVANTA
# NEXVANTA
