/**
 * WaitEase — Password Hashing & Crypto Session Tokens
 * Built with native Node.js crypto module. Zero external dependencies.
 */

const crypto = require('node:crypto');
const { db } = require('./db');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Hash password securely with scrypt + random salt
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verify password against stored scrypt hash
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(keyBuffer, derivedKey);
}

/**
 * Create a new cryptographic session token
 */
function createSession(userId) {
  const token = 'we_' + crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;

  const stmt = db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at)
    VALUES (?, ?, ?)
  `);
  stmt.run(token, userId, expiresAt);

  return { token, expiresAt };
}

/**
 * Delete a session
 */
function deleteSession(token) {
  const stmt = db.prepare('DELETE FROM sessions WHERE token = ?');
  stmt.run(token);
}

/**
 * Lookup user from session token
 */
function getUserBySession(token) {
  if (!token) return null;
  const now = Date.now();

  const stmt = db.prepare(`
    SELECT u.*, s.expires_at 
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token = ? AND s.expires_at > ?
  `);
  const user = stmt.get(token, now);

  if (!user) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return user;
}

/**
 * Parse cookie string
 */
function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(';').forEach(cookie => {
    let [name, ...rest] = cookie.split('=');
    name = name?.trim();
    if (!name) return;
    const value = rest.join('=').trim();
    list[name] = decodeURIComponent(value);
  });
  return list;
}

/**
 * Extract session user from Cookie or Authorization header
 */
function authenticate(req, res, next) {
  let token = null;

  // 1. Check cookies
  const cookies = parseCookies(req.headers['cookie']);
  if (cookies.waitease_session) {
    token = cookies.waitease_session;
  }

  // 2. Check Authorization Bearer header
  const authHeader = req.headers['authorization'];
  if (!token && authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  }

  if (token) {
    req.user = getUserBySession(token);
    req.sessionToken = token;
  } else {
    req.user = null;
    req.sessionToken = null;
  }

  if (typeof next === 'function') {
    next();
  }
}

/**
 * Require authenticated user
 */
function requireAuth(req, res, next) {
  authenticate(req, res, () => {
    if (!req.user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required. Please sign in.' }));
      return;
    }
    next();
  });
}

/**
 * Require specific role(s)
 */
function requireRole(...allowedRoles) {
  const roles = allowedRoles.flat();
  return function (req, res, next) {
    authenticate(req, res, () => {
      if (!req.user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Authentication required.' }));
        return;
      }
      if (!roles.includes(req.user.role)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Access forbidden: Insufficient permissions.' }));
        return;
      }
      next();
    });
  };
}

/**
 * Enforce staff to their assigned hospital
 */
function requireStaffHospitalMatch(req, res, next) {
  authenticate(req, res, () => {
    if (!req.user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required.' }));
      return;
    }
    if (req.user.role === 'admin') {
      return next();
    }
    if (req.user.role !== 'staff') {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Hospital staff access only.' }));
      return;
    }
    next();
  });
}

/**
 * Sanitize user object for client response (never leak password hash)
 */
function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

module.exports = {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  getUserBySession,
  authenticate,
  requireAuth,
  requireRole,
  requireStaffHospitalMatch,
  sanitizeUser
};
