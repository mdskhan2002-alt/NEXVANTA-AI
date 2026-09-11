"""
Entry point to run the Python FastAPI WhatsApp Chatbot Server
Usage:
    python python_server.py
"""
import os
import sys

# Ensure UTF-8 output on Windows consoles
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

import uvicorn
from dotenv import load_dotenv

# Load .env if present
load_dotenv()

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])
    elif os.getenv("PYTHON_PORT"):
        port = int(os.getenv("PYTHON_PORT"))
    elif os.getenv("PORT") and os.getenv("PORT") != "3000":
        port = int(os.getenv("PORT"))
    else:
        port = 8000
    host = os.getenv("HOST", "0.0.0.0")

    print("=" * 60)
    print(">> INFOTECH SOFTWARE SMS - PYTHON FASTAPI BACKEND")
    print(f">> Server URL:        http://localhost:{port}")
    print(f">> Chat Simulator:    http://localhost:{port}/")
    print(f">> Admin Dashboard:   http://localhost:{port}/admin.html")
    print(f">> Webhook Endpoint:  http://localhost:{port}/webhook")
    print(f">> API Documentation: http://localhost:{port}/docs")
    print("=" * 60)

    uvicorn.run(
        "python_backend.main:app",
        host=host,
        port=port,
        reload=False
    )
