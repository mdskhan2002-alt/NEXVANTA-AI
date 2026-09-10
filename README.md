# Infotech Software SMS - Professional AI WhatsApp Chatbot & Admin Dashboard

A comprehensive, production-ready AI-powered customer support and sales automation system built specifically for **Infotech Software SMS**.

---

## 🌟 Key Highlights & Capabilities

### 1. Official WhatsApp Business Platform / Cloud API Integration
- **Webhook Endpoint**: `GET /webhook` (Token verification with `hub.challenge`) and `POST /webhook` (Real-time message ingestion).
- **Official Meta Graph API v19.0**: Outbound messaging with standard formatting (`*bold*`, `_italics_`, emojis), interactive buttons, and list menus.
- **Auto Read Receipts**: Automatically marks inbound customer messages as read.
- **Interactive In-Browser WhatsApp Simulator**: Test and demo every flow directly in the browser at `http://localhost:3000/#simulator` without waiting for Meta approvals or paying for SMS credits!

### 2. Multi-Lingual Intelligence (Hindi, English, Hinglish)
- **Automatic Language Detection**: Detects Devanagari Hindi, Romanized Hindi, Colloquial Hinglish (e.g., *"Bhai mujhe bulk sms ka rate batao"*), and English.
- **Dynamic Localized Responses**: Formulates professional, friendly, and structured responses in the user's detected language.
- **Anti-Hallucination Grounding**: **Strictly forbids inventing prices, services, contact details, or false promises**. Every response is grounded directly in the business database.
- **Strict Fallback Guarantee**: If queried on an unlisted topic, the bot politely responds:
  - *English*: `"I don't have that information right now. Let me connect you with our team."`
  - *Hindi*: `"मेरे पास अभी यह जानकारी उपलब्ध नहीं है। मैं आपको हमारी टीम से कनेक्ट कर देता हूँ।"`
  - *Hinglish*: `"Mere paas abhi yeh information available nahi hai. Main aapko hamari team se connect kar deta hoon."`

---

## 📱 The 8 Core WhatsApp Functions

```
🌟 Welcome to Infotech Software SMS!
Thank you for contacting us. How can we help you today?

Please select an option:
1️⃣ Our Services
2️⃣ Software Solutions
3️⃣ SMS Services
4️⃣ Pricing & Plans
5️⃣ Get a Quote
6️⃣ Customer Support
7️⃣ Contact Us
8️⃣ Talk to a Human
```

1. **Our Services**: Explains ERP, CRM, Billing Software, School/Hospital ERP, Custom Mobile/Web Apps, Promotional SMS, Transactional SMS, OTP SMS, and API Integrations.
2. **Software Solutions**: Multi-step slot-filling flow (Name ➔ Business ➔ Mobile ➔ Software Type ➔ Number of Users ➔ Special Requirements ➔ Confirmation ➔ Automatic Lead Capture in Database).
3. **SMS Services**: Explains SMS categories (Promo, Trans, OTP, Bulk, API) ➔ Collects estimated volume & company details ➔ Automatic Lead Capture.
4. **Pricing & Plans**: Displays verified pricing straight from the database. Offers custom quote/sales representative connection if custom.
5. **Get a Quote**: Collects Customer Name, Business, Phone, Service, Approximate Budget, and Requirements ➔ Confirms details ➔ Saves Quotation Lead.
6. **Customer Support**: Collects issue details ➔ Creates support ticket with unique ID (`TICK-XXXX`) ➔ Alerts the dashboard in real-time.
7. **Contact Us**: Displays verified address, phone numbers, email, business hours, and Google Maps location.
8. **Talk to a Human**: Immediately flags the conversation for **Live Agent Takeover**, alerting the admin console for real-time live-chat intervention.

---

## 🖥️ Admin Dashboard Modules (`http://localhost:3000`)

- **KPI Analytics Bar**:
  - Total Customers
  - New Enquiries
  - Today's Leads
  - Pending Support Requests
  - Agent Takeover Alerts
- **Lead Management**:
  - Search, filter by status (`New`, `Contacted`, `In Discussion`, `Converted`, `Lost`), inline status editor, internal admin notes.
  - **1-Click CSV Export**: Download all leads formatted with timestamps, user counts, and budgets.
- **Customer Support Tickets**:
  - View open tickets, problem descriptions, priority (`Low`, `Medium`, `High`), and resolve tickets.
- **Live WhatsApp Chat & Human Takeover Console**:
  - Two-pane WhatsApp interface.
  - Toggle switch between **AI Bot Active** and **Live Agent Active**.
  - Send messages directly as a human support executive to the customer's WhatsApp!
- **Services Catalog Manager**:
  - Add, edit, or remove services without touching code.
- **Pricing & Plans Manager**:
  - Manage SMS packs and Software licensing rates.
- **FAQ Knowledge Base**:
  - Add multilingual questions and answers (English, Hindi, Hinglish).
- **Chatbot & API Settings**:
  - Customize Welcome Messages, Fallback Messages, Company Profile, Office Address, and Working Hours.
  - Configure Meta WhatsApp Cloud API credentials (`Phone Number ID`, `Permanent Access Token`, `Verify Token`).
  - Optional AI Supercharging: Add Google Gemini or OpenAI API keys.
  - WhatsApp Test Message Sender: Send a live test message to any phone number.

---

## 🚀 Quick Start Guide

### Prerequisites
- Node.js (v18 or higher)
- npm (v9 or higher)

### 1. Installation
The dependencies are already installed in this directory:
```bash
npm install
```

### 2. Run Tests
Verify all functions, language detection, and anti-hallucination guardrails:
```bash
node tests/testBot.js
```

### 3. Start the Server
```bash
npm start
```

Open your browser at:
- **Admin Dashboard**: [http://localhost:3000](http://localhost:3000)
- **WhatsApp Simulator**: [http://localhost:3000/#simulator](http://localhost:3000/#simulator)

---

## ⚙️ Meta WhatsApp Cloud API Setup Guide

1. Log in to [Meta for Developers](https://developers.facebook.com/).
2. Create an App ➔ Select **Business** type.
3. Under **Add products to your app**, click **Set up** on **WhatsApp**.
4. In **API Setup**:
   - Copy **Phone Number ID** ➔ Paste into `.env` as `META_PHONE_NUMBER_ID` (or in the Admin Dashboard Settings).
   - Generate a **Permanent System User Access Token** ➔ Paste as `META_ACCESS_TOKEN`.
5. In **Configuration**:
   - Set **Callback URL** to: `https://<your-vercel-domain>.vercel.app/webhook` (or Render/Ngrok URL).
   - Set **Verify Token** to: `infotech_verify_token_2026` (or the token configured in Admin Settings).
   - Click **Verify and save**.
   - Under **Webhook fields**, click **Manage** and subscribe to `messages`.

---

## 🐍 Python Implementation & Testing Tools

The repository includes a complete **Python FastAPI backend** and a versatile **Python API & Test Client** operating alongside the Node.js server and sharing the same database (`data/db.json`).

### 1. Install Python Dependencies
```bash
pip install -r requirements.txt
```

### 2. Start the Python FastAPI Server
```bash
# Direct command
python python_server.py

# Or one-click on Windows
start_python.bat

# Or via npm
npm run start:python
```
- **Simulator & Dashboard**: [http://localhost:8000](http://localhost:8000)
- **Interactive API Docs (Swagger)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Meta Webhook Endpoint**: `http://localhost:8000/webhook`

### 3. Interactive Python Client & Automated Testing (`bot_client.py`)
```bash
# 💬 Interactive CLI Chat with the bot right in your terminal
python bot_client.py chat

# 🧪 Run full 10-step end-to-end automated test suite
python bot_client.py test

# 🔗 Verify Meta Webhook subscription
python bot_client.py verify

# 📤 Send simulated Meta WhatsApp Cloud API webhook message
python bot_client.py webhook --text "Hello" --phone 919876543210

# 📊 View real-time leads and support tickets from Python
python bot_client.py leads
python bot_client.py tickets
python bot_client.py metrics
```

### 4. Run Python Unit Tests
```bash
python -m unittest tests/test_python_backend.py
# Or via npm
npm run test:python
```

