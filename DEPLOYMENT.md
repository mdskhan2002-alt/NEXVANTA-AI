# 🚀 Production Deployment & Hosting Guide

This project is 100% prepared and ready to deploy on any modern cloud hosting platform (Render, Railway, Fly.io, DigitalOcean, or Ubuntu VPS).

---

## 📋 Pre-configured Deployment Files

The repository is already configured with:
- **`.gitignore`**: Excludes `node_modules/`, `.env`, and temporary files.
- **`Procfile`**: Pre-configured startup process for Render, Heroku, and Railway (`web: npm start`).
- **`render.yaml`**: 1-Click Render Blueprint configuration.
- **`Dockerfile` & `.dockerignore`**: Containerized deployment for Fly.io, Railway, DigitalOcean, or VPS.
- **`/health` Endpoint**: Live uptime health check for cloud load balancers.
- **Git Repository**: Initialized on branch `main` with all files committed.

---

## 1️⃣ Push to GitHub (Recommended First Step)

1. Go to [github.com/new](https://github.com/new) and create a new repository (e.g., `whatsapp-chatbot`).
2. Run these commands in your PowerShell or terminal:

```bash
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/whatsapp-chatbot.git
git push -u origin main
```

---

## 2️⃣ Host on Render (Free & Easiest)

Render provides a free public `https://` domain which is required for Meta WhatsApp Cloud API webhooks.

1. Create a free account at [render.com](https://render.com).
2. Click **New +** ➔ **Web Service**.
3. Connect your GitHub repository (`whatsapp-chatbot`).
4. Configure the settings:
   - **Name**: `infotech-whatsapp-bot`
   - **Environment**: `Node`
   - **Region**: `Singapore` or nearest
   - **Branch**: `main`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
5. Under **Environment Variables**, add:
   - `NODE_ENV`: `production`
   - `META_VERIFY_TOKEN`: `infotech_verify_token_2026`
   - `META_PHONE_NUMBER_ID`: *(Your Meta Phone Number ID)*
   - `META_ACCESS_TOKEN`: *(Your Meta Permanent System User Access Token)*
   - `GEMINI_API_KEY`: *(Optional)*
   - `OPENAI_API_KEY`: *(Optional)*
6. Click **Create Web Service**.
7. Once deployed, Render will give you a public URL:
   `https://infotech-whatsapp-bot.onrender.com`

---

## 3️⃣ Host on Railway (Alternative)

1. Go to [railway.app](https://railway.app) and log in.
2. Click **New Project** ➔ **Deploy from GitHub repo**.
3. Select your repository.
4. Go to **Variables** and add your environment variables (`META_PHONE_NUMBER_ID`, `META_ACCESS_TOKEN`, `META_VERIFY_TOKEN`).
5. Under **Settings** ➔ **Networking**, click **Generate Domain** (gives you `https://your-bot.up.railway.app`).

---

## 4️⃣ Connect Live URL to Meta WhatsApp Cloud API

Once your bot is running on your live domain:

1. Open [Meta for Developers](https://developers.facebook.com/) ➔ Your WhatsApp App.
2. Under **WhatsApp** ➔ **Configuration**:
   - **Callback URL**: `https://<your-live-domain>/webhook`  
     *(e.g., `https://infotech-whatsapp-bot.onrender.com/webhook`)*
   - **Verify Token**: `infotech_verify_token_2026`
3. Click **Verify and Save**. Meta will immediately send a verification GET request and verify your server!
4. Under **Webhook fields**, click **Manage** ➔ Subscribe to **`messages`**.

---

## 5️⃣ Accessing the Live Admin Dashboard

Visit your live URL directly in any browser:
- **Admin Dashboard**: `https://<your-live-domain>/`
- **WhatsApp Simulator**: `https://<your-live-domain>/#simulator`
- **Health Check**: `https://<your-live-domain>/health`
