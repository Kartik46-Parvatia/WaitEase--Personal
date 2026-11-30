/**
 * WaitEase — Authentication & Session Routes
 * Handles registration, login (email or phone), logout, session verification,
 * and simulated password recovery.
 */

const { db } = require('../db');
const {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  authenticate,
  sanitizeUser
} = require('../auth');

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(new Error('Invalid JSON format'));
      }
    });
    req.on('error', reject);
  });
}

function handleAuthRoutes(req, res, pathname, query) {
  // 1. POST /api/auth/register
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    readJsonBody(req).then(data => {
      try {
        const { name, email, phone, password, preferred_city, preferred_state } = data;

        if (!name || typeof name !== 'string' || name.trim().length < 2) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Please provide a valid full name.' }));
          return;
        }
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Please provide a valid email address.' }));
          return;
        }
        if (!phone || phone.trim().replace(/[^0-9]/g, '').length < 10) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Please provide a valid 10-digit mobile number.' }));
          return;
        }
        if (!password || password.length < 6) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Password must be at least 6 characters.' }));
          return;
        }

        const cleanEmail = email.trim().toLowerCase();
        const cleanPhone = phone.trim();

        const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
        if (existingEmail) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'An account with this email address already exists.' }));
          return;
        }
        const existingPhone = db.prepare('SELECT id FROM users WHERE phone = ?').get(cleanPhone);
        if (existingPhone) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'An account with this phone number already exists.' }));
          return;
        }

        const passwordHash = hashPassword(password);
        const result = db.prepare(`
          INSERT INTO users (name, email, phone, password_hash, role, preferred_city, preferred_state)
          VALUES (?, ?, ?, ?, 'patient', ?, ?)
        `).run(name.trim(), cleanEmail, cleanPhone, passwordHash, preferred_city || 'Ahmedabad', preferred_state || 'Gujarat');

        const userId = Number(result.lastInsertRowid);
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

        const session = createSession(userId);

        // Set HttpOnly Cookie
        res.setHeader('Set-Cookie', `waitease_session=${session.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          message: 'Account registered successfully.',
          user: sanitizeUser(user),
          session_token: session.token
        }));
      } catch (err) {
        console.error('Registration error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Registration failed due to a server error.' }));
      }
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return true;
  }

  // 2. POST /api/auth/login
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    readJsonBody(req).then(data => {
      try {
        const identifier = (data.contact || data.identifier || '').trim();
        const password = data.password || '';

        if (!identifier || !password) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Please enter your email or phone number and password.' }));
          return;
        }

        const user = db.prepare(`
          SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR phone = ?
        `).get(identifier, identifier);

        if (!user || !verifyPassword(password, user.password_hash)) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid email, phone number, or password.' }));
          return;
        }

        const session = createSession(user.id);

        res.setHeader('Set-Cookie', `waitease_session=${session.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          message: 'Signed in successfully.',
          user: sanitizeUser(user),
          session_token: session.token
        }));
      } catch (err) {
        console.error('Login error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Sign in failed due to an unexpected error.' }));
      }
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return true;
  }

  // 3. POST /api/auth/logout
  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    authenticate(req, res, () => {
      if (req.sessionToken) {
        deleteSession(req.sessionToken);
      }
      res.setHeader('Set-Cookie', 'waitease_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, message: 'Signed out successfully.' }));
    });
    return true;
  }

  // 4. GET /api/auth/me
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    authenticate(req, res, () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        user: req.user ? sanitizeUser(req.user) : null
      }));
    });
    return true;
  }

  // 5. POST /api/auth/forgot-password
  if (req.method === 'POST' && pathname === '/api/auth/forgot-password') {
    readJsonBody(req).then(data => {
      const contact = (data.contact || '').trim();
      const user = db.prepare('SELECT id, email, phone FROM users WHERE LOWER(email) = LOWER(?) OR phone = ?').get(contact, contact);
      if (!user) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: 'If this account exists, recovery instructions have been sent.' }));
        return;
      }
      const resetToken = 'rst_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 8);
      db.prepare(`
        INSERT INTO password_resets (token, user_id, expires_at)
        VALUES (?, ?, ?)
      `).run(resetToken, user.id, Date.now() + 3600000);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        message: 'Password reset token generated.',
        reset_token: resetToken
      }));
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return true;
  }

  // 6. POST /api/auth/reset-password
  if (req.method === 'POST' && pathname === '/api/auth/reset-password') {
    readJsonBody(req).then(data => {
      const { token, new_password } = data;
      if (!token || !new_password || new_password.length < 6) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Valid token and minimum 6-character password required.' }));
        return;
      }
      const resetRecord = db.prepare('SELECT * FROM password_resets WHERE token = ? AND used = 0').get(token);
      if (!resetRecord || resetRecord.expires_at < Date.now()) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Reset token is invalid or has expired.' }));
        return;
      }
      const newHash = hashPassword(new_password);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, resetRecord.user_id);
      db.prepare('UPDATE password_resets SET used = 1 WHERE token = ?').run(token);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, message: 'Password has been updated. You can now sign in.' }));
    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return true;
  }

  return false;
}

module.exports = {
  handleAuthRoutes
};
