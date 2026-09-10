@echo off
title WhatsApp Chatbot Python Backend & Simulator
echo ======================================================
echo Starting Infotech WhatsApp Chatbot (Python FastAPI)...
echo ======================================================
cd /d "%~dp0"

set PYTHON_EXEC=python
if exist ".venv\Scripts\python.exe" (
    set "PYTHON_EXEC=.venv\Scripts\python.exe"
)

echo Checking Python environment...
"%PYTHON_EXEC%" -m pip install -r requirements.txt --quiet

echo.
echo Opening Chat Simulator at http://localhost:8000 ...
timeout /t 2 /nobreak >nul
start http://localhost:8000

echo.
echo Starting Python FastAPI Server (Press Ctrl+C to stop)...
"%PYTHON_EXEC%" python_server.py
pause
