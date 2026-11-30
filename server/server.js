/**
 * WaitEase — Full-Stack Node.js Application Server
 * Built with native Node.js (zero external dependencies).
 * Serves REST APIs, authentication, sessions, and static frontend assets.
 */

const http = require('node:http');
const url = require('node:url');
const fs = require('node:fs');
const path = require('node:path');

// Route handlers
const { seedUsers } = require('./seedUsers');
const { importHospitalsDataset } = require('./importHospitals');
const { handleAuthRoutes } = require('./routes/authRoutes');
const { handleUserRoutes } = require('./routes/userRoutes');
const { handleHospitalRoutes } = require('./routes/hospitalRoutes');
const { handleConsultationRoutes } = require('./routes/consultationRoutes');
const { handleNotificationRoutes } = require('./routes/notificationRoutes');
const { handleStaffRoutes } = require('./routes/staffRoutes');
const { handleAdminRoutes } = require('./routes/adminRoutes');
const { handleFeatureRoutes } = require('./routes/featureRoutes');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

/**
 * Handle HTTP Requests
 */
const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const query = Object.fromEntries(parsedUrl.searchParams.entries());

  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // API Route Dispatching
  if (pathname.startsWith('/api/')) {
    if (handleAuthRoutes(req, res, pathname, query)) return;
    if (handleUserRoutes(req, res, pathname, query)) return;
    if (handleHospitalRoutes(req, res, pathname, query)) return;
    if (handleFeatureRoutes(req, res, pathname, query)) return;
    if (handleConsultationRoutes(req, res, pathname, query)) return;
    if (handleNotificationRoutes(req, res, pathname, query)) return;
    if (handleStaffRoutes(req, res, pathname, query)) return;
    if (handleAdminRoutes(req, res, pathname, query)) return;

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: `API route ${req.method} ${pathname} not found` }));
    return;
  }

  // Static File Serving
  let relativePath = pathname === '/' ? 'index.html' : pathname;
  // Strip leading slash
  if (relativePath.startsWith('/')) {
    relativePath = relativePath.slice(1);
  }

  const filePath = path.normalize(path.join(PUBLIC_DIR, relativePath));

  // Prevent directory traversal attacks
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  // Check file existence
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback: If requesting an HTML route without extension (e.g. /login), try adding .html
      const htmlFallback = filePath + '.html';
      if (fs.existsSync(htmlFallback) && fs.statSync(htmlFallback).isFile()) {
        serveFile(htmlFallback, res);
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!DOCTYPE html>
        <html lang="en">
        <head><title>404 Not Found - WaitEase</title><link rel="stylesheet" href="/css/styles.css"></head>
        <body style="display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column;font-family:sans-serif;text-align:center;">
          <h1 style="color:#0f4c5c;">404 - Page Not Found</h1>
          <p style="color:#64748b;">The requested path <code>${escapeHtml(pathname)}</code> does not exist.</p>
          <a href="/" style="margin-top:16px;padding:10px 20px;background:#0f4c5c;color:#fff;border-radius:8px;text-decoration:none;">Back to WaitEase Home</a>
        </body>
        </html>
      `);
      return;
    }

    serveFile(filePath, res);
  });
});

function serveFile(filePath, res) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (readErr, content) => {
    if (readErr) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Server error reading file');
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    res.end(content);
  });
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

// Auto-initialize seed data if not present
try {
  seedUsers();
} catch (e) {
  console.warn('Seed initialization notice:', e.message);
}

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(` WaitEase Full-Stack Server Running at http://localhost:${PORT}`);
    console.log(` Environment: Node.js ${process.version}`);
    console.log(` Database: SQLite WAL mode (node:sqlite native)`);
    console.log(`=======================================================`);
  });
}

module.exports = { server, PORT };
