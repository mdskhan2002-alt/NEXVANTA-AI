@echo off
title WhatsApp Chatbot & Admin Dashboard
echo ======================================================
echo Starting Infotech WhatsApp Chatbot & Admin Dashboard...
echo ======================================================
cd /d "%~dp0"
if not exist "node_modules" (
    echo Installing dependencies...
    npm install
)
echo.
echo Opening browser at http://localhost:3000 in 2 seconds...
start http://localhost:3000
echo.
echo Starting Node server (Press Ctrl+C to stop)...
npm start
pause
