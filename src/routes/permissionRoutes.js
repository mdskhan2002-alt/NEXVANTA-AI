const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin } = require('../middleware/auth');

router.use(authenticateAdmin);

router.get('/', (req, res) => {
  const permissions = db.getPermissions();
  res.json({ success: true, count: permissions.length, permissions });
});

module.exports = router;
