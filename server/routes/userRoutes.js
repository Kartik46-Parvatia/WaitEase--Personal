/**
 * WaitEase — User & Health Profile Routes
 * Handles user profile demographic updates, preferred location coordinates,
 * and confidential health profile CRUD operations with access isolation.
 */

const { db } = require('../db');
const { requireAuth, sanitizeUser } = require('../auth');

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

function handleUserRoutes(req, res, pathname, query) {
  // Guard all user routes
  if (!pathname.startsWith('/api/user')) {
    return false;
  }

  // 1. GET /api/user/profile
  if (req.method === 'GET' && pathname === '/api/user/profile') {
    requireAuth(req, res, () => {
      try {
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
        const health = db.prepare('SELECT * FROM health_profiles WHERE user_id = ?').get(req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          user: sanitizeUser(user),
          healthProfile: health || null
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to fetch user profile' }));
      }
    });
    return true;
  }

  // 2. PUT /api/user/profile
  if (req.method === 'PUT' && pathname === '/api/user/profile') {
    requireAuth(req, res, () => {
      readJsonBody(req).then(data => {
        try {
          const { name, email, phone, preferred_city, preferred_state, preferred_pincode, preferred_lat, preferred_lng } = data;
          const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
          if (!existing) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'User not found' }));
            return;
          }

          if (email && email.toLowerCase() !== existing.email.toLowerCase()) {
            const emailDup = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email.toLowerCase(), req.user.id);
            if (emailDup) {
              res.writeHead(409, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Email address already in use by another account.' }));
              return;
            }
          }

          if (phone && phone !== existing.phone) {
            const phoneDup = db.prepare('SELECT id FROM users WHERE phone = ? AND id != ?').get(phone, req.user.id);
            if (phoneDup) {
              res.writeHead(409, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Phone number already in use by another account.' }));
              return;
            }
          }

          db.prepare(`
            UPDATE users SET
              name = coalesce(?, name),
              email = coalesce(?, email),
              phone = coalesce(?, phone),
              preferred_city = coalesce(?, preferred_city),
              preferred_state = coalesce(?, preferred_state),
              preferred_pincode = coalesce(?, preferred_pincode),
              preferred_lat = coalesce(?, preferred_lat),
              preferred_lng = coalesce(?, preferred_lng),
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(
            name || null,
            email ? email.toLowerCase() : null,
            phone || null,
            preferred_city || null,
            preferred_state || null,
            preferred_pincode || null,
            preferred_lat !== undefined ? preferred_lat : null,
            preferred_lng !== undefined ? preferred_lng : null,
            req.user.id
          );

          const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, user: sanitizeUser(updated) }));
        } catch (err) {
          console.error('Error updating profile:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to update profile' }));
        }
      }).catch(err => {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      });
    });
    return true;
  }

  // 3. PUT /api/user/location
  if (req.method === 'PUT' && pathname === '/api/user/location') {
    requireAuth(req, res, () => {
      readJsonBody(req).then(data => {
        try {
          const { lat, lng, city, state, pincode } = data;
          db.prepare(`
            UPDATE users SET
              preferred_lat = coalesce(?, preferred_lat),
              preferred_lng = coalesce(?, preferred_lng),
              preferred_city = coalesce(?, preferred_city),
              preferred_state = coalesce(?, preferred_state),
              preferred_pincode = coalesce(?, preferred_pincode),
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(
            lat !== undefined ? lat : null,
            lng !== undefined ? lng : null,
            city || null,
            state || null,
            pincode || null,
            req.user.id
          );

          const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, user: sanitizeUser(updated) }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to update location preferences' }));
        }
      }).catch(err => {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      });
    });
    return true;
  }

  // 4. GET /api/user/health-profile
  if (req.method === 'GET' && pathname === '/api/user/health-profile') {
    requireAuth(req, res, () => {
      try {
        const hp = db.prepare('SELECT * FROM health_profiles WHERE user_id = ?').get(req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, health_profile: hp || null }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to get health profile' }));
      }
    });
    return true;
  }

  // 5. PUT /api/user/health-profile
  if (req.method === 'PUT' && pathname === '/api/user/health-profile') {
    requireAuth(req, res, () => {
      readJsonBody(req).then(data => {
        try {
          const { known_conditions, allergies, medications, blood_group, emergency_contact_name, emergency_contact_phone, notes } = data;
          db.prepare(`
            INSERT INTO health_profiles (user_id, known_conditions, allergies, medications, blood_group, emergency_contact_name, emergency_contact_phone, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
              known_conditions = excluded.known_conditions,
              allergies = excluded.allergies,
              medications = excluded.medications,
              blood_group = excluded.blood_group,
              emergency_contact_name = excluded.emergency_contact_name,
              emergency_contact_phone = excluded.emergency_contact_phone,
              notes = excluded.notes,
              updated_at = CURRENT_TIMESTAMP
          `).run(
            req.user.id,
            known_conditions || '',
            allergies || '',
            medications || '',
            blood_group || '',
            emergency_contact_name || '',
            emergency_contact_phone || '',
            notes || ''
          );

          const hp = db.prepare('SELECT * FROM health_profiles WHERE user_id = ?').get(req.user.id);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, health_profile: hp }));
        } catch (err) {
          console.error('Error saving health profile:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to save health profile' }));
        }
      }).catch(err => {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      });
    });
    return true;
  }

  // 6. DELETE /api/user/health-profile
  if (req.method === 'DELETE' && pathname === '/api/user/health-profile') {
    requireAuth(req, res, () => {
      try {
        db.prepare('DELETE FROM health_profiles WHERE user_id = ?').run(req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Confidential health profile entries removed.' }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to delete health profile' }));
      }
    });
    return true;
  }

  return false;
}

module.exports = {
  handleUserRoutes
};
