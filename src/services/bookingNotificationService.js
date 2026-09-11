const whatsappCloudApi = require('./whatsappCloudApi');

/**
 * Service to dispatch automated WhatsApp notifications on booking status changes
 */
class BookingNotificationService {
  /**
   * Send WhatsApp notification to customer when their booking status changes
   */
  async notifyCustomerBookingStatus(booking, newStatus, extraNotes = '') {
    if (!booking || !booking.customer_phone) return;

    let message = '';
    const name = booking.customer_name || 'Valued Customer';
    const num = booking.booking_number;
    const service = booking.service_name;
    const date = booking.booking_date;
    const time = booking.booking_time;

    switch (newStatus) {
      case 'Confirmed':
        message = `✅ *Booking Confirmed!* (Ref: *${num}*)\n\nDear *${name}*,\nYour appointment for *${service}* on *${date}* at *${time}* has been confirmed by our team.\n\n${extraNotes ? `Note: ${extraNotes}\n\n` : ''}For any queries or adjustments, reply to this chat. Thank you for choosing Infotech Software SMS!`;
        break;

      case 'Rejected':
        message = `⚠️ *Booking Update* (Ref: *${num}*)\n\nDear *${name}*,\nWe regret to inform you that we are unable to accommodate your booking for *${service}* on *${date}* at *${time}*.\n\n${extraNotes ? `Reason: ${extraNotes}\n\n` : ''}Please reply to this chat or call us at +91 98765 43210 to reschedule.`;
        break;

      case 'Rescheduled':
        message = `🗓️ *Booking Rescheduled* (Ref: *${num}*)\n\nDear *${name}*,\nYour booking for *${service}* has been rescheduled to:\n📅 *Date:* ${date}\n⏰ *Time:* ${time}\n\n${extraNotes ? `Note: ${extraNotes}\n\n` : ''}If you need to change this time, simply reply to this message!`;
        break;

      case 'Cancelled':
        message = `❌ *Booking Cancelled* (Ref: *${num}*)\n\nDear *${name}*,\nYour booking for *${service}* on *${date}* has been cancelled.\n\nIf this was done in error or you wish to book again, please reply to this chat.`;
        break;

      case 'Completed':
        message = `🎉 *Service Completed!* (Ref: *${num}*)\n\nDear *${name}*,\nThank you for choosing *Infotech Software SMS* for *${service}*.\n\nWe hope you had a great experience! How would you rate our service from 1 to 5 stars? (Reply with a number 1-5 or your feedback!)`;
        break;

      default:
        message = `ℹ️ *Booking Update* (Ref: *${num}*)\n\nDear *${name}*, your booking status for *${service}* is now *${newStatus}*.`;
    }

    try {
      console.log(`[WhatsApp Notification] Sending booking ${newStatus} alert to ${booking.customer_phone}`);
      const result = await whatsappCloudApi.sendTextMessage(booking.customer_phone, message);
      return result;
    } catch (err) {
      console.error('[WhatsApp Notification Error]:', err.message);
      return { success: false, error: err.message };
    }
  }
}

module.exports = new BookingNotificationService();
