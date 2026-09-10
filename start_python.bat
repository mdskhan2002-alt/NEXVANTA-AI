@echo off
title WhatsApp Chatbot Python Backend & Simulator
echo ======================================================
echo Starting Infotech WhatsApp Chatbot (Python FastAPI)...
echo ======================================================
cd /d "%~dp0"

echo Checking Python environment...
python -m pip install -r requirements.txt --quiet

echo.
echo Opening Chat Simulator at http://localhost:8000 ...
timeout /t 2 /nobreak >nul
start http://localhost:8000

echo.
echo Starting Python FastAPI Server (Press Ctrl+C to stop)...
python python_server.py
pause
