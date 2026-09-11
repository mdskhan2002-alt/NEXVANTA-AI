const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, auditLog } = require('../middleware/auth');

/**
 * Public or authenticated submission for reviews
 */
router.post('/', (req, res) => {
  const { customerName, customerPhone, serviceName, serviceId, rating, comment } = req.body;
  if (!customerName || !customerPhone || !rating) {
    return res.status(400).json({ success: false, error: 'customerName, customerPhone, and rating (1-5) are required' });
  }

  const review = db.createReview({ customerName, customerPhone, serviceName, serviceId, rating: parseInt(rating, 10), comment });

  db.createNotification({
    title: 'New Customer Review',
    message: `${customerName} left a ${rating}-star review for ${serviceName || 'Service'}`,
    type: 'customer',
    link: '/#reviews'
  });

  res.status(201).json({ success: true, review });
});

// Admin management routes
router.use(authenticateAdmin);

router.get('/', (req, res) => {
  const { status } = req.query;
  const reviews = db.getReviews({ status });
  res.json({ success: true, count: reviews.length, reviews });
});

router.put('/:id/status', (req, res) => {
  const { status } = req.body; // 'approved', 'rejected'
  const updated = db.updateReviewStatus(req.params.id, status);
  auditLog(req, `REVIEW_${status.toUpperCase()}`, 'reviews', req.params.id);
  res.json({ success: true, review: updated });
});

router.put('/:id/feature', (req, res) => {
  const updated = db.toggleFeaturedReview(req.params.id);
  auditLog(req, 'REVIEW_FEATURE_TOGGLED', 'reviews', req.params.id);
  res.json({ success: true, review: updated });
});

router.post('/:id/reply', (req, res) => {
  const { reply } = req.body;
  const updated = db.replyToReview(req.params.id, reply);
  auditLog(req, 'REVIEW_REPLIED', 'reviews', req.params.id, null, { reply });
  res.json({ success: true, review: updated });
});

router.delete('/:id', (req, res) => {
  db.deleteReview(req.params.id);
  auditLog(req, 'REVIEW_DELETED', 'reviews', req.params.id);
  res.json({ success: true, message: 'Review deleted' });
});

module.exports = router;
