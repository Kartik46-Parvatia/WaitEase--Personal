/**
 * WaitEase — Notification Routes
 * In-app notifications with read/unread tracking and unread badges.
 */

const { db } = require('../db');
const { requireAuth } = require('../auth');

function handleNotificationRoutes(req, res, pathname, query) {
  // 1. GET /api/notifications — List notifications for authenticated user
  if (req.method === 'GET' && pathname === '/api/notifications') {
    requireAuth(req, res, () => {
      try {
        const stmt = db.prepare(`
          SELECT * FROM notifications
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 50
        `);
        const notifications = stmt.all(req.user.id);

        const unreadStmt = db.prepare(`
          SELECT COUNT(*) as unread_count FROM notifications
          WHERE user_id = ? AND read = 0
        `);
        const unreadRow = unreadStmt.get(req.user.id);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          unread_count: unreadRow ? unreadRow.unread_count : 0,
          notifications
        }));
      } catch (err) {
        console.error('Error fetching notifications:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to fetch notifications' }));
      }
    });
    return true;
  }

  // 2. PATCH /api/notifications/:id/read — Mark single notification as read
  const readMatch = pathname.match(/^\/api\/notifications\/(\d+)\/read$/);
  if (req.method === 'PATCH' && readMatch) {
    requireAuth(req, res, () => {
      const notifId = parseInt(readMatch[1], 10);
      try {
        db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(notifId, req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to update notification' }));
      }
    });
    return true;
  }

  // 3. POST /api/notifications/read-all — Mark all as read
  if (req.method === 'POST' && pathname === '/api/notifications/read-all') {
    requireAuth(req, res, () => {
      try {
        db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to mark all as read' }));
      }
    });
    return true;
  }

  return false;
}

module.exports = {
  handleNotificationRoutes
};
