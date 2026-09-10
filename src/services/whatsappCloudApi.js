const axios = require('axios');
const db = require('../database/db');

class WhatsAppCloudApi {
  constructor() {
    this.graphApiVersion = 'v19.0';
    this.baseUrl = `https://graph.facebook.com/${this.graphApiVersion}`;
  }

  getCredentials() {
    const config = db.getBotConfig();
    return {
      phoneNumberId: config.metaPhoneNumberId || process.env.META_PHONE_NUMBER_ID || '',
      accessToken: config.metaAccessToken || process.env.META_ACCESS_TOKEN || '',
      verifyToken: config.metaVerifyToken || process.env.META_VERIFY_TOKEN || 'infotech_verify_token_2026'
    };
  }

  isConfigured() {
    const { phoneNumberId, accessToken } = this.getCredentials();
    return Boolean(phoneNumberId && accessToken);
  }

  /**
   * Send a standard text message
   */
  async sendTextMessage(to, text, previewUrl = false) {
    const { phoneNumberId, accessToken } = this.getCredentials();
    const cleanTo = String(to).replace(/[^\d]/g, '');

    // If Meta API credentials are not set or placeholder, record outbound message and return simulated status
    if (!phoneNumberId || !accessToken || accessToken.startsWith('your_')) {
      console.log(`[WhatsApp API Simulated] Sending text to ${cleanTo}: "${text.slice(0, 80)}..."`);
      return { success: true, simulated: true, recipient: cleanTo };
    }

    try {
      const url = `${this.baseUrl}/${phoneNumberId}/messages`;
      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanTo,
        type: 'text',
        text: {
          preview_url: previewUrl,
          body: text
        }
      };

      const response = await axios.post(url, payload, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      return { success: true, data: response.data };
    } catch (err) {
      console.error('[WhatsApp API Error] sendTextMessage failed:', err.response?.data || err.message);
      return { success: false, error: err.response?.data || err.message };
    }
  }

  /**
   * Send interactive quick reply buttons (up to 3 buttons)
   */
  async sendButtonMessage(to, bodyText, buttons, headerText = null, footerText = null) {
    const { phoneNumberId, accessToken } = this.getCredentials();
    const cleanTo = String(to).replace(/[^\d]/g, '');

    if (!phoneNumberId || !accessToken) {
      console.log(`[WhatsApp API Simulated] Sending buttons to ${cleanTo}`);
      return { success: true, simulated: true };
    }

    try {
      const url = `${this.baseUrl}/${phoneNumberId}/messages`;
      const interactiveObj = {
        type: 'button',
        body: { text: bodyText },
        action: {
          buttons: buttons.slice(0, 3).map(b => ({
            type: 'reply',
            reply: {
              id: b.id,
              title: b.title.slice(0, 20) // Meta max 20 chars
            }
          }))
        }
      };

      if (headerText) interactiveObj.header = { type: 'text', text: headerText.slice(0, 60) };
      if (footerText) interactiveObj.footer = { text: footerText.slice(0, 60) };

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanTo,
        type: 'interactive',
        interactive: interactiveObj
      };

      const response = await axios.post(url, payload, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      return { success: true, data: response.data };
    } catch (err) {
      console.error('[WhatsApp API Error] sendButtonMessage failed:', err.response?.data || err.message);
      // Fallback to text message
      return this.sendTextMessage(to, bodyText);
    }
  }

  /**
   * Send interactive list menu
   */
  async sendListMessage(to, bodyText, buttonText, sections, headerText = null, footerText = null) {
    const { phoneNumberId, accessToken } = this.getCredentials();
    const cleanTo = String(to).replace(/[^\d]/g, '');

    if (!phoneNumberId || !accessToken) {
      console.log(`[WhatsApp API Simulated] Sending list menu to ${cleanTo}`);
      return { success: true, simulated: true };
    }

    try {
      const url = `${this.baseUrl}/${phoneNumberId}/messages`;
      const interactiveObj = {
        type: 'list',
        body: { text: bodyText },
        action: {
          button: buttonText.slice(0, 20),
          sections: sections
        }
      };

      if (headerText) interactiveObj.header = { type: 'text', text: headerText.slice(0, 60) };
      if (footerText) interactiveObj.footer = { text: footerText.slice(0, 60) };

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanTo,
        type: 'interactive',
        interactive: interactiveObj
      };

      const response = await axios.post(url, payload, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });

      return { success: true, data: response.data };
    } catch (err) {
      console.error('[WhatsApp API Error] sendListMessage failed:', err.response?.data || err.message);
      return this.sendTextMessage(to, bodyText);
    }
  }

  /**
   * Mark an incoming message as read
   */
  async markAsRead(messageId) {
    const { phoneNumberId, accessToken } = this.getCredentials();
    if (!phoneNumberId || !accessToken || !messageId) return;

    try {
      const url = `${this.baseUrl}/${phoneNumberId}/messages`;
      await axios.post(
        url,
        {
          messaging_product: 'whatsapp',
          status: 'read',
          message_id: messageId
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          timeout: 5000
        }
      );
    } catch (err) {
      // Ignore read receipt errors
    }
  }
}

module.exports = new WhatsAppCloudApi();
