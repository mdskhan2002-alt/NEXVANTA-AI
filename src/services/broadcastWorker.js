const db = require('../database/db');
const whatsappCloudApi = require('./whatsappCloudApi');

class BroadcastWorker {
  constructor() {
    this.activeCampaigns = new Set();
  }

  /**
   * Run broadcast campaign safely with rate limiting (e.g. 5 messages per second)
   */
  async runCampaign(campaignId) {
    if (this.activeCampaigns.has(campaignId)) return;
    this.activeCampaigns.add(campaignId);

    try {
      const campaign = db.getBroadcastById(campaignId);
      if (!campaign || campaign.status === 'cancelled' || campaign.status === 'completed') {
        this.activeCampaigns.delete(campaignId);
        return;
      }

      db.updateBroadcast(campaignId, { status: 'running' });

      // Fetch audience
      let customers = [];
      if (campaign.target_audience === 'all') {
        customers = db.query("SELECT phone, name FROM customers WHERE status != 'blocked'");
      } else {
        customers = db.query("SELECT phone, name FROM customers WHERE status = 'active'");
      }

      console.log(`[Broadcast] Starting campaign "${campaign.campaign_name}" to ${customers.length} recipients.`);

      let sent = campaign.sent_count || 0;
      let delivered = campaign.delivered_count || 0;
      let failed = campaign.failed_count || 0;

      for (const customer of customers) {
        // Check if campaign was paused/cancelled
        const fresh = db.getBroadcastById(campaignId);
        if (!fresh || fresh.status === 'paused' || fresh.status === 'cancelled') {
          console.log(`[Broadcast] Campaign "${campaign.campaign_name}" was ${fresh?.status}. Halting.`);
          break;
        }

        const phone = customer.phone;
        const text = campaign.message_text.replace(/{{name}}/g, customer.name || 'Valued Customer');

        try {
          const res = await whatsappCloudApi.sendTextMessage(phone, text);
          if (res.success) {
            sent++;
            delivered++;
          } else {
            failed++;
          }
        } catch (e) {
          failed++;
        }

        db.updateBroadcast(campaignId, {
          sentCount: sent,
          deliveredCount: delivered,
          failedCount: failed
        });

        // Safe rate limit delay: 200ms per message (5 msgs/sec)
        await new Promise(r => setTimeout(r, 200));
      }

      const finalFresh = db.getBroadcastById(campaignId);
      if (finalFresh && finalFresh.status === 'running') {
        db.updateBroadcast(campaignId, { status: 'completed' });
        console.log(`[Broadcast] Campaign "${campaign.campaign_name}" completed. Sent: ${sent}, Failed: ${failed}`);
      }
    } catch (err) {
      console.error('[Broadcast Error]:', err);
      db.updateBroadcast(campaignId, { status: 'paused' });
    } finally {
      this.activeCampaigns.delete(campaignId);
    }
  }
}

module.exports = new BroadcastWorker();
