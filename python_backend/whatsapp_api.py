"""
WhatsApp Cloud API Client (Meta Graph API v19.0)
Parallels src/services/whatsappCloudApi.js
"""
import os
import re
import requests
from typing import Dict, Any, List, Optional
from python_backend.database import db


class WhatsAppCloudApi:
    def __init__(self):
        self.graph_api_version = "v19.0"
        self.base_url = f"https://graph.facebook.com/{self.graph_api_version}"

    def get_credentials(self) -> Dict[str, str]:
        config = db.get_bot_config()
        return {
            "phone_number_id": config.get("metaPhoneNumberId") or os.getenv("META_PHONE_NUMBER_ID", ""),
            "access_token": config.get("metaAccessToken") or os.getenv("META_ACCESS_TOKEN", ""),
            "verify_token": config.get("metaVerifyToken") or os.getenv("META_VERIFY_TOKEN", "infotech_verify_token_2026")
        }

    def is_configured(self) -> bool:
        creds = self.get_credentials()
        return bool(creds["phone_number_id"] and creds["access_token"])

    def send_text_message(self, to: str, text: str, preview_url: bool = False) -> Dict[str, Any]:
        creds = self.get_credentials()
        clean_to = re.sub(r'[^\d]', '', str(to))

        if not creds["phone_number_id"] or not creds["access_token"] or creds["access_token"].startswith("your_"):
            print(f"[WhatsApp API Simulated] Sending text to {clean_to}: '{text[:80]}...'")
            return {"success": True, "simulated": True, "recipient": clean_to}

        try:
            url = f"{self.base_url}/{creds['phone_number_id']}/messages"
            payload = {
                "messaging_product": "whatsapp",
                "recipient_type": "individual",
                "to": clean_to,
                "type": "text",
                "text": {
                    "preview_url": preview_url,
                    "body": text
                }
            }
            headers = {
                "Authorization": f"Bearer {creds['access_token']}",
                "Content-Type": "application/json"
            }
            resp = requests.post(url, json=payload, headers=headers, timeout=10)
            resp.raise_for_status()
            return {"success": True, "data": resp.json()}
        except Exception as e:
            print(f"[WhatsApp API Error] send_text_message failed: {e}")
            return {"success": False, "error": str(e)}

    def send_button_message(
        self,
        to: str,
        body_text: str,
        buttons: List[Dict[str, str]],
        header_text: Optional[str] = None,
        footer_text: Optional[str] = None
    ) -> Dict[str, Any]:
        creds = self.get_credentials()
        clean_to = re.sub(r'[^\d]', '', str(to))

        if not creds["phone_number_id"] or not creds["access_token"]:
            print(f"[WhatsApp API Simulated] Sending buttons to {clean_to}")
            return {"success": True, "simulated": True}

        try:
            url = f"{self.base_url}/{creds['phone_number_id']}/messages"
            interactive_obj: Dict[str, Any] = {
                "type": "button",
                "body": {"text": body_text},
                "action": {
                    "buttons": [
                        {
                            "type": "reply",
                            "reply": {
                                "id": b["id"],
                                "title": b["title"][:20]
                            }
                        }
                        for b in buttons[:3]
                    ]
                }
            }
            if header_text:
                interactive_obj["header"] = {"type": "text", "text": header_text[:60]}
            if footer_text:
                interactive_obj["footer"] = {"text": footer_text[:60]}

            payload = {
                "messaging_product": "whatsapp",
                "recipient_type": "individual",
                "to": clean_to,
                "type": "interactive",
                "interactive": interactive_obj
            }
            headers = {
                "Authorization": f"Bearer {creds['access_token']}",
                "Content-Type": "application/json"
            }
            resp = requests.post(url, json=payload, headers=headers, timeout=10)
            resp.raise_for_status()
            return {"success": True, "data": resp.json()}
        except Exception as e:
            print(f"[WhatsApp API Error] send_button_message failed: {e}. Falling back to text.")
            return self.send_text_message(to, body_text)

    def mark_as_read(self, message_id: str) -> None:
        creds = self.get_credentials()
        if not creds["phone_number_id"] or not creds["access_token"] or not message_id:
            return

        try:
            url = f"{self.base_url}/{creds['phone_number_id']}/messages"
            payload = {
                "messaging_product": "whatsapp",
                "status": "read",
                "message_id": message_id
            }
            headers = {
                "Authorization": f"Bearer {creds['access_token']}",
                "Content-Type": "application/json"
            }
            requests.post(url, json=payload, headers=headers, timeout=5)
        except Exception:
            pass


whatsapp_api = WhatsAppCloudApi()
