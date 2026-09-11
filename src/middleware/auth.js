const jwt = require('jsonwebtoken');
const db = require('../database/db');

const JWT_SECRET = process.env.JWT_SECRET || process.env.SECRET_KEY || 'infotech_jwt_super_secret_key_2026';
const TOKEN_EXPIRY = process.env.JWT_EXPIRES_IN || '24h';

/**
 * Generate JWT token for an authenticated admin
 */
function generateToken(admin) {
  return jwt.sign(
    {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      role: admin.role_slug,
      forcePasswordChange: Boolean(admin.force_password_change)
    },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRY }
  );
}

/**
 * Middleware: Verify Admin Authentication
 */
function authenticateAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Access token is required. Please login.'
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const admin = db.getAdminById(decoded.id);

    if (!admin) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Admin account not found or deactivated.'
      });
    }

    if (admin.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'Your admin account has been deactivated. Please contact Super Admin.'
      });
    }

    req.admin = admin;
    req.permissions = db.getAdminPermissions(admin.id);
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: err.name === 'TokenExpiredError' ? 'Token expired. Please login again.' : 'Invalid token.'
    });
  }
}

/**
 * Middleware: Role Guard
 * @param  {...string} roles - e.g. 'super_admin', 'admin', 'agent'
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    // super_admin always has access
    if (req.admin.role_slug === 'super_admin') {
      return next();
    }

    if (!roles.includes(req.admin.role_slug)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: `Access denied. Requires one of roles: [${roles.join(', ')}]`
      });
    }
    next();
  };
}

/**
 * Middleware: Permission Guard
 * @param {string} permCode - e.g. 'manage_bot', 'manage_bookings'
 */
function requirePermission(permCode) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    // Super Admin has all permissions
    if (req.admin.role_slug === 'super_admin' || (req.permissions && req.permissions.includes('full_access'))) {
      return next();
    }

    if (!req.permissions || !req.permissions.includes(permCode)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: `Missing required permission: ${permCode}`
      });
    }
    next();
  };
}

/**
 * Audit Logger Helper for controller actions
 */
function auditLog(req, action, resource, resourceId = null, oldValue = null, newValue = null) {
  try {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || null;
    const userAgent = req.headers['user-agent'] || null;
    const adminId = req.admin ? req.admin.id : null;
    const adminName = req.admin ? (req.admin.full_name || req.admin.username) : 'System';

    db.addAuditLog({
      adminId,
      adminName,
      action,
      resource,
      resourceId,
      oldValue,
      newValue,
      ip: String(ip),
      userAgent
    });
  } catch (err) {
    console.error('[Audit Log Error]:', err.message);
  }
}

module.exports = {
  JWT_SECRET,
  generateToken,
  authenticateAdmin,
  requireRole,
  requirePermission,
  auditLog
};
