const express = require('express');
const router = express.Router();
const db = require('../database/db');
const bookingNotificationService = require('../services/bookingNotificationService');
const socketManager = require('../services/socketManager');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

/**
 * GET /api/bookings
 */
router.get('/', requirePermission('manage_bookings'), (req, res) => {
  const { status, q, page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
  const bookings = db.getBookings({ status, q, limit: parseInt(limit, 10), offset });
  const total = db.get('SELECT COUNT(*) as cnt FROM bookings')?.cnt || 0;

  res.json({
    success: true,
    total,
    page: parseInt(page, 10),
    limit: parseInt(limit, 10),
    count: bookings.length,
    bookings
  });
});

/**
 * GET /api/bookings/export/csv
 */
router.get('/export/csv', requirePermission('manage_bookings'), (req, res) => {
  const bookings = db.getBookings({ limit: 10000 });
  const headers = ['Booking ID', 'Booking Ref', 'Customer Name', 'Phone', 'Service', 'Date', 'Time', 'Status', 'Assigned Agent', 'Created At', 'Notes'];

  const rows = bookings.map(b => [
    `"${b.id || ''}"`,
    `"${b.booking_number || ''}"`,
    `"${(b.customer_name || '').replace(/"/g, '""')}"`,
    `"${b.customer_phone || ''}"`,
    `"${(b.service_name || '').replace(/"/g, '""')}"`,
    `"${b.booking_date || ''}"`,
    `"${b.booking_time || ''}"`,
    `"${b.status || ''}"`,
    `"${b.agent_name || ''}"`,
    `"${b.created_at || ''}"`,
    `"${(b.notes || '').replace(/"/g, '""')}"`
  ]);

  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename=Bookings_${new Date().toISOString().slice(0, 10)}.csv`);
  res.send(csv);
});

/**
 * GET /api/bookings/:id
 */
router.get('/:id', requirePermission('manage_bookings'), (req, res) => {
  const booking = db.getBookingById(req.params.id);
  if (!booking) return res.status(404).json({ success: false, error: 'Booking not found' });
  res.json({ success: true, booking });
});

/**
 * POST /api/bookings
 */
router.post('/', requirePermission('manage_bookings'), (req, res) => {
  const { customerName, customerPhone, serviceName, serviceId, bookingDate, bookingTime, notes, status } = req.body;

  if (!customerName || !customerPhone || !serviceName || !bookingDate || !bookingTime) {
    return res.status(400).json({
      success: false,
      error: 'Missing Fields',
      message: 'customerName, customerPhone, serviceName, bookingDate, and bookingTime are required.'
    });
  }

  const booking = db.createBooking({ customerName, customerPhone, serviceName, serviceId, bookingDate, bookingTime, notes, status });
  auditLog(req, 'BOOKING_CREATED', 'bookings', booking.id, null, booking);
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

  res.status(201).json({ success: true, booking });
});

/**
 * PUT /api/bookings/:id/status
 * Update booking status and automatically dispatch WhatsApp notification
 */
router.put('/:id/status', requirePermission('manage_bookings'), async (req, res) => {
  const { status, notes, notify = true } = req.body;
  const validStatuses = ['Pending', 'Confirmed', 'Rejected', 'Rescheduled', 'Cancelled', 'Completed'];

  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ success: false, error: `Status must be one of: [${validStatuses.join(', ')}]` });
  }

  const oldBooking = db.getBookingById(req.params.id);
  if (!oldBooking) return res.status(404).json({ success: false, error: 'Booking not found' });

  const updated = db.updateBookingStatus(req.params.id, status, notes);
  auditLog(req, `BOOKING_STATUS_${status.toUpperCase()}`, 'bookings', req.params.id, oldBooking.status, status);
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

  // Automatic WhatsApp notification
  let notificationResult = null;
  if (notify) {
    notificationResult = await bookingNotificationService.notifyCustomerBookingStatus(updated, status, notes);
  }

  res.json({
    success: true,
    booking: updated,
    notificationSent: Boolean(notificationResult?.success),
    message: `Booking status updated to ${status}`
  });
});

/**
 * PUT /api/bookings/:id/reschedule
 */
router.put('/:id/reschedule', requirePermission('manage_bookings'), async (req, res) => {
  const { date, time, notes, notify = true } = req.body;
  if (!date || !time) {
    return res.status(400).json({ success: false, error: 'date and time are required' });
  }

  const updated = db.rescheduleBooking(req.params.id, date, time);
  if (!updated) return res.status(404).json({ success: false, error: 'Booking not found' });

  auditLog(req, 'BOOKING_RESCHEDULED', 'bookings', req.params.id, null, { date, time });

  let notificationResult = null;
  if (notify) {
    notificationResult = await bookingNotificationService.notifyCustomerBookingStatus(updated, 'Rescheduled', notes);
  }

  res.json({
    success: true,
    booking: updated,
    notificationSent: Boolean(notificationResult?.success),
    message: 'Booking rescheduled successfully'
  });
});

/**
 * PUT /api/bookings/:id/assign
 */
router.put('/:id/assign', requirePermission('manage_bookings'), (req, res) => {
  const { agentId } = req.body;
  const updated = db.assignBookingAgent(req.params.id, agentId);
  if (!updated) return res.status(404).json({ success: false, error: 'Booking not found' });

  auditLog(req, 'BOOKING_ASSIGNED_TO_AGENT', 'bookings', req.params.id, null, { agentId });
  res.json({ success: true, booking: updated });
});
/**
 * PUT /api/bookings/:id
 * Fully edit booking details
 */
router.put('/:id', requirePermission('manage_bookings'), (req, res) => {
  const existing = db.getBookingById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, error: 'Booking not found' });

  const updated = db.updateBooking(req.params.id, req.body);
  auditLog(req, 'BOOKING_UPDATED', 'bookings', req.params.id, existing, req.body);
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

  res.json({ success: true, booking: updated, message: 'Booking updated successfully' });
});

/**
 * DELETE /api/bookings/:id
 */
router.delete('/:id', requirePermission('manage_bookings'), (req, res) => {
  const existing = db.getBookingById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, error: 'Booking not found' });

  db.deleteBooking(req.params.id);
  auditLog(req, 'BOOKING_DELETED', 'bookings', req.params.id, existing, null);
  socketManager.emitEvent('metrics_updated', db.getDashboardMetrics());

  res.json({ success: true, message: 'Booking deleted successfully' });
});

module.exports = router;
