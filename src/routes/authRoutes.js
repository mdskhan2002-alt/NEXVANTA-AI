const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('../database/db');
const { generateToken, authenticateAdmin, auditLog } = require('../middleware/auth');

/**
 * POST /api/auth/login
 * Admin Login with email/username and password
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'Email and password are required.'
      });
    }

    const admin = db.getAdminByEmail(email.trim());
    if (!admin) {
      return res.status(401).json({
        success: false,
        error: 'Authentication Failed',
        message: 'Invalid email or password.'
      });
    }

    if (admin.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'Account Inactive',
        message: 'Your account is deactivated. Please contact Super Admin.'
      });
    }

    const isMatch = bcrypt.compareSync(password, admin.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Authentication Failed',
        message: 'Invalid email or password.'
      });
    }

    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    db.updateAdminLastLogin(admin.id, String(ip));

    const token = generateToken(admin);
    const permissions = db.getAdminPermissions(admin.id);

    // Audit log
    auditLog(
      { admin, headers: req.headers, socket: req.socket },
      'ADMIN_LOGIN',
      'admins',
      admin.id,
      null,
      `Logged in from IP ${ip}`
    );

    res.json({
      success: true,
      message: 'Login successful',
      token,
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        fullName: admin.full_name,
        role: admin.role_slug,
        roleName: admin.role_name,
        forcePasswordChange: Boolean(admin.force_password_change),
        lastLoginAt: admin.last_login_at
      },
      permissions
    });
  } catch (err) {
    console.error('[Auth Login Error]:', err);
    res.status(500).json({ success: false, error: 'Internal Server Error' });
  }
});

/**
 * GET /api/auth/me
 * Current authenticated admin profile
 */
router.get('/me', authenticateAdmin, (req, res) => {
  const admin = db.getAdminById(req.admin.id) || req.admin;
  res.json({
    success: true,
    admin: {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      fullName: admin.full_name || admin.fullName,
      phone: admin.phone || '',
      avatarUrl: admin.avatar_url || '',
      jobTitle: admin.job_title || '',
      bio: admin.bio || '',
      role: admin.role_slug || admin.role,
      roleName: admin.role_name || admin.roleName,
      forcePasswordChange: Boolean(admin.force_password_change),
      lastLoginAt: admin.last_login_at
    },
    permissions: req.permissions
  });
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', authenticateAdmin, (req, res) => {
  auditLog(req, 'ADMIN_LOGOUT', 'admins', req.admin.id);
  res.json({ success: true, message: 'Logged out successfully' });
});

/**
 * POST /api/auth/forgot-password
 */
router.post('/forgot-password', (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ success: false, error: 'Email is required' });
  }

  const admin = db.getAdminByEmail(email.trim());
  if (!admin) {
    // Return success to avoid email enumeration
    return res.json({
      success: true,
      message: 'If the email is registered, a password reset link has been dispatched.'
    });
  }

  const resetToken = uuidv4();
  const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString(); // 1 hour
  db.setResetToken(admin.email, resetToken, expiresAt);

  auditLog({ headers: req.headers, socket: req.socket }, 'PASSWORD_RESET_REQUESTED', 'admins', admin.id, null, `Reset token generated`);

  res.json({
    success: true,
    message: 'If the email is registered, a password reset link has been dispatched.',
    // In local development, include token preview for test convenience
    resetToken: process.env.NODE_ENV === 'production' ? undefined : resetToken
  });
});

/**
 * POST /api/auth/reset-password
 */
router.post('/reset-password', (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, error: 'Valid reset token and password (min 6 chars) are required' });
  }

  const admin = db.getAdminByResetToken(token);
  if (!admin) {
    return res.status(400).json({ success: false, error: 'Invalid or expired password reset token' });
  }

  db.updateAdminPassword(admin.id, newPassword, true);
  auditLog({ headers: req.headers, socket: req.socket }, 'PASSWORD_RESET_COMPLETED', 'admins', admin.id);

  res.json({ success: true, message: 'Password has been reset successfully. You can now login.' });
});

/**
 * PUT /api/auth/change-password
 */
router.put('/change-password', authenticateAdmin, (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, error: 'New password must be at least 6 characters long' });
  }

  // If force_password_change is active, current password check is optional or verified
  const adminRow = db.get('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
  if (!req.admin.force_password_change) {
    if (!currentPassword || !bcrypt.compareSync(currentPassword, adminRow.password_hash)) {
      return res.status(400).json({ success: false, error: 'Current password is incorrect' });
    }
  }

  db.updateAdminPassword(req.admin.id, newPassword, true);
  auditLog(req, 'PASSWORD_CHANGED', 'admins', req.admin.id);

  res.json({ success: true, message: 'Password updated successfully' });
});

/**
 * PUT /api/auth/profile
 */
router.put('/profile', authenticateAdmin, (req, res) => {
  const { fullName, email, phone, avatarUrl, jobTitle, bio, currentPassword, newPassword } = req.body;
  if (!fullName || !email) {
    return res.status(400).json({ success: false, error: 'Full name and email are required.' });
  }

  // Handle password update if requested
  if (newPassword) {
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, error: 'New password must be at least 6 characters.' });
    }
    const adminRow = db.get('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
    if (!currentPassword || !bcrypt.compareSync(currentPassword, adminRow.password_hash)) {
      return res.status(400).json({ success: false, error: 'Current password is incorrect.' });
    }
    db.updateAdminPassword(req.admin.id, newPassword, true);
  }

  const old = {
    fullName: req.admin.full_name,
    email: req.admin.email,
    phone: req.admin.phone,
    avatarUrl: req.admin.avatar_url
  };

  const updated = db.updateAdmin(req.admin.id, { fullName, email, phone, avatarUrl, jobTitle, bio });
  auditLog(req, 'PROFILE_UPDATED', 'admins', req.admin.id, old, { fullName, email, phone, avatarUrl, jobTitle, bio });

  res.json({
    success: true,
    message: 'Profile updated successfully',
    admin: {
      id: updated.id,
      username: updated.username,
      email: updated.email,
      fullName: updated.full_name,
      phone: updated.phone || '',
      avatarUrl: updated.avatar_url || '',
      jobTitle: updated.job_title || '',
      bio: updated.bio || '',
      role: updated.role_slug,
      roleName: updated.role_name
    }
  });
});

module.exports = router;
