"""
Vercel Serverless Function entry point for Python FastAPI
Exports the FastAPI app instance for @vercel/python runtime
"""
import sys
import os

# Add repository root to sys.path so python_backend is importable
repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if repo_root not in sys.path:
    sys.path.insert(0, repo_root)

from python_backend.main import app

# Export app as required by Vercel Python runtime
__all__ = ["app"]
