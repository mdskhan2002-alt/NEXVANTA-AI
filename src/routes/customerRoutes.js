const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

/**
 * GET /api/customers
 */
router.get('/', requirePermission('manage_users'), (req, res) => {
  const { q, status, page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
  const customers = db.getCustomers({ q, status, limit: parseInt(limit, 10), offset });
  const total = db.get('SELECT COUNT(*) as cnt FROM customers WHERE deleted_at IS NULL')?.cnt || 0;

  res.json({
    success: true,
    total,
    page: parseInt(page, 10),
    limit: parseInt(limit, 10),
    count: customers.length,
    customers
  });
});

/**
 * GET /api/customers/export/csv
 */
router.get('/export/csv', requirePermission('manage_users'), (req, res) => {
  const customers = db.getCustomers({ limit: 10000 });
  const headers = ['Customer ID', 'Phone', 'Name', 'Email', 'Language', 'Status', 'Tags', 'Total Messages', 'Total Bookings', 'First Interaction', 'Last Interaction', 'Notes'];

  const rows = customers.map(c => [
    `"${c.id || ''}"`,
    `"${c.phone || ''}"`,
    `"${(c.name || '').replace(/"/g, '""')}"`,
    `"${c.email || ''}"`,
    `"${c.language || 'en'}"`,
    `"${c.status || 'active'}"`,
    `"${(c.tags || '').replace(/"/g, '""')}"`,
    `"${c.total_messages || 0}"`,
    `"${c.total_bookings || 0}"`,
    `"${c.first_interaction_at || ''}"`,
    `"${c.last_interaction_at || ''}"`,
    `"${(c.notes || '').replace(/"/g, '""')}"`
  ]);

  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename=Customers_${new Date().toISOString().slice(0, 10)}.csv`);
  res.send(csv);
});

/**
 * GET /api/customers/:id
 */
router.get('/:id', requirePermission('manage_users'), (req, res) => {
  const customer = db.getCustomerById(req.params.id);
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

  const conversation = db.getConversation(customer.phone);
  const messages = db.getMessagesByConversation(customer.phone);
  const bookings = db.getBookings({ q: customer.phone, limit: 20 });

  res.json({
    success: true,
    customer,
    conversation,
    messages,
    bookings
  });
});

/**
 * PUT /api/customers/:id
 */
router.put('/:id', requirePermission('manage_users'), (req, res) => {
  const customer = db.getCustomerById(req.params.id);
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

  const updated = db.updateCustomer(req.params.id, req.body);
  auditLog(req, 'CUSTOMER_UPDATED', 'customers', req.params.id, customer, req.body);

  res.json({ success: true, customer: updated });
});

/**
 * POST /api/customers/:id/block
 */
router.post('/:id/block', requirePermission('manage_users'), (req, res) => {
  const { block } = req.body; // boolean
  const customer = db.getCustomerById(req.params.id);
  if (!customer) return res.status(404).json({ success: false, error: 'Customer not found' });

  const updated = db.blockCustomer(customer.phone, Boolean(block));
  auditLog(req, block ? 'CUSTOMER_BLOCKED' : 'CUSTOMER_UNBLOCKED', 'customers', req.params.id);

  res.json({
    success: true,
    customer: updated,
    message: block ? 'Customer blocked' : 'Customer unblocked'
  });
});

module.exports = router;
