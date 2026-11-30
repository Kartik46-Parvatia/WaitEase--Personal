/**
 * WaitEase — Platform Admin Routes
 * Allows platform administrators to manage verified directory listings,
 * toggle WaitEase onboarding, trigger repeatable data imports, and inspect system stats.
 */

const { db } = require('../db');
const { requireRole } = require('../auth');
const { importHospitals, getCoverageReport } = require('../importHospitals');

function handleAdminRoutes(req, res, pathname, query) {
  if (!pathname.startsWith('/api/admin')) {
    return false;
  }

  requireRole('admin')(req, res, () => {
    // 1. GET /api/admin/stats — Overall platform statistics
    if (req.method === 'GET' && pathname === '/api/admin/stats') {
      try {
        const usersCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
        const hospitalsCount = db.prepare('SELECT COUNT(*) as count FROM hospitals').get().count;
        const onboardedCount = db.prepare('SELECT COUNT(*) as count FROM hospitals WHERE is_onboarded = 1').get().count;
        const consultationsCount = db.prepare('SELECT COUNT(*) as count FROM consultations').get().count;
        const coverage = getCoverageReport();

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          stats: {
            total_users: usersCount,
            total_hospitals: hospitalsCount,
            onboarded_hospitals: onboardedCount,
            directory_only_hospitals: hospitalsCount - onboardedCount,
            total_consultations: consultationsCount,
            coverage
          }
        }));
      } catch (err) {
        console.error('Error fetching admin stats:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to retrieve stats' }));
      }
      return;
    }

    // 2. PATCH /api/admin/hospitals/:id/onboard — Toggle onboarding status
    const onboardMatch = pathname.match(/^\/api\/admin\/hospitals\/([^/]+)\/onboard$/);
    if (req.method === 'PATCH' && onboardMatch) {
      const hospitalId = decodeURIComponent(onboardMatch[1]);
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        try {
          const data = JSON.parse(body || '{}');
          const is_onboarded = data.is_onboarded ? 1 : 0;

          const hospital = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(hospitalId);
          if (!hospital) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Hospital not found' }));
            return;
          }

          db.prepare('UPDATE hospitals SET is_onboarded = ? WHERE id = ?').run(is_onboarded, hospitalId);

          db.prepare(`
            INSERT INTO hospital_updates_log (hospital_id, action, changed_by, details)
            VALUES (?, 'toggle_onboarding', ?, ?)
          `).run(hospitalId, req.user.email, `Set is_onboarded to ${is_onboarded}`);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, hospital_id: hospitalId, is_onboarded }));
        } catch (err) {
          console.error('Error toggling onboarding:', err);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to toggle onboarding' }));
        }
      });
      return;
    }

    // 3. POST /api/admin/import — Trigger repeatable hospital importer
    if (req.method === 'POST' && pathname === '/api/admin/import') {
      try {
        const result = importHospitals();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, result }));
      } catch (err) {
        console.error('Error running import:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Data import failed' }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Admin endpoint not found' }));
  });

  return true;
}

module.exports = {
  handleAdminRoutes
};
