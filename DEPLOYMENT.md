# 🚀 Production Deployment & Hosting Guide

This project is 100% prepared and pre-configured for instant deployment on **Vercel** as well as Render, Railway, Fly.io, or any VPS / container platform.

---

## 📋 Pre-configured Deployment Files

The repository is organized with:
- **`vercel.json`**: Official Vercel routing rules connecting public CDN assets and serverless functions (`/webhook`, `/api/*`, `/health`).
- **`api/index.js`**: Serverless Function entry point exporting the Express application for Vercel.
- **`index.js`**: Root export for zero-config hosting platforms.
- **`.vercelignore`**: Excludes tests, documentation, and container configs from Vercel deployment builds.
- **`src/app.js`**: Decoupled Express application architecture for serverless execution.
- **`src/server.js`**: Standalone HTTP & Socket.io server for local dev, Render, Railway, and Docker.
- **`src/database/db.js`**: Serverless-compatible database layer utilizing writable `/tmp` and packaged fallback seeding.
- **`.gitignore`**: Excludes `node_modules/`, `.env`, `.vercel/`, and logs.
- **`Procfile` & `render.yaml`**: Pre-configured startup process for Render and Railway.
- **`Dockerfile` & `.dockerignore`**: Containerized deployment for Fly.io, Railway, DigitalOcean, or VPS.

---

## 1️⃣ Deploy on Vercel (Recommended)

Vercel provides free, global edge hosting with an automatic `https://` domain (required by Meta WhatsApp Cloud API).

### Method A: Deploy via GitHub (1-Click & Continuous Deployment)

1. Push your repository to GitHub:
   ```bash
   git add .
   git commit -m "Organize project for Vercel deployment"
   git push origin main
   ```
2. Open [vercel.com/new](https://vercel.com/new) and log in.
3. Import your GitHub repository (`whatsapp-chatbot`).
4. In **Project Settings**:
   - **Framework Preset**: *Other* (automatically detected)
   - **Root Directory**: `./` (leave default)
   - **Build Command**: `npm run build` (or leave default)
   - **Output Directory**: Leave empty
5. Expand **Environment Variables** and add:
   | Variable | Value | Notes |
   |---|---|---|
   | `META_VERIFY_TOKEN` | `infotech_verify_token_2026` | Token you set in Meta Developer Portal |
   | `META_PHONE_NUMBER_ID` | *(Your Meta Phone Number ID)* | From Meta App Dashboard |
   | `META_ACCESS_TOKEN` | *(Your Meta System User Token)* | Permanent Meta WhatsApp access token |
   | `GEMINI_API_KEY` | *(Optional)* | For Gemini AI fallback |
   | `OPENAI_API_KEY` | *(Optional)* | For OpenAI AI fallback |
6. Click **Deploy**.
7. In ~30 seconds, Vercel will give you a live production URL:
   `https://your-project.vercel.app`

---

### Method B: Deploy via Vercel CLI (Direct from Terminal)

1. Install the Vercel CLI globally (if not already installed):
   ```bash
   npm i -g vercel
   ```
2. Run the deployment command from the project root:
   ```bash
   vercel
   ```
3. Follow the interactive prompts (select default options).
4. For production deployment:
   ```bash
   vercel --prod
   ```
5. Add environment variables via CLI:
   ```bash
   vercel env add META_VERIFY_TOKEN
   vercel env add META_PHONE_NUMBER_ID
   vercel env add META_ACCESS_TOKEN
   ```

---

## 2️⃣ Connect Live Vercel URL to Meta WhatsApp Cloud API

Once your project is live on Vercel:

1. Open [Meta for Developers](https://developers.facebook.com/) ➔ Select your WhatsApp App.
2. Under **WhatsApp** ➔ **Configuration**:
   - **Callback URL**: `https://<your-vercel-domain>.vercel.app/webhook`
     *(e.g., `https://infotech-whatsapp-bot.vercel.app/webhook`)*
   - **Verify Token**: `infotech_verify_token_2026`
3. Click **Verify and Save**. Meta will send a GET request and verify your live Vercel function instantly!
4. Under **Webhook fields**, click **Manage** ➔ Subscribe to **`messages`**.

---

## 3️⃣ Alternative Hosting Platforms

### Host on Render
1. Create a Web Service at [render.com](https://render.com).
2. Connect your GitHub repository.
3. Build Command: `npm install` | Start Command: `npm start`
4. Add environment variables and click **Create Web Service**.

### Host on Railway
1. Open [railway.app](https://railway.app) ➔ **New Project** ➔ **Deploy from GitHub repo**.
2. Add your environment variables under **Variables**.
3. Generate a public domain under **Settings ➔ Networking**.

---

## 4️⃣ Accessing the Live Application

Visit your live URL directly in any browser:
- **Admin Dashboard**: `https://<your-domain>/` or `https://<your-domain>/admin.html`
- **WhatsApp Web Simulator**: `https://<your-domain>/#simulator`
- **Uptime Health Check**: `https://<your-domain>/health`
- **Webhook Endpoint**: `https://<your-domain>/webhook`
