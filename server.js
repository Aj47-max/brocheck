import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  readDb,
  writeDb,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  sanitizeUser,
} from './server/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 5173);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.apk': 'application/vnd.android.package-archive',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req, db) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const decoded = verifyToken(token);
  if (!decoded) return null;
  return db.users.find((u) => u.id === decoded.id) || null;
}

async function handleApi(req, res, pathname) {
  const db = readDb();

  // Public config (Merchant UPI + Pro pricing)
  if (req.method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, { settings: db.settings });
  }

  // Register Customer
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!name || !email.includes('@') || password.length < 6) {
      return sendJson(res, 400, { error: 'Valid name, email aur kam se kam 6-char password daalein.' });
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return sendJson(res, 409, { error: 'Ye email already registered hai. Login karein!' });
    }

    const newUser = {
      id: `usr-${Date.now()}`,
      name,
      email,
      role: 'customer',
      isPro: false,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    writeDb(db);

    const token = signToken({ id: newUser.id, role: newUser.role });
    return sendJson(res, 201, { token, user: sanitizeUser(newUser), settings: db.settings });
  }

  // Login (Admin or Customer)
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const expectedRole = body.role; // optional 'admin' | 'customer'

    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Email ya password galat hai!' });
    }
    if (expectedRole === 'admin' && user.role !== 'admin') {
      return sendJson(res, 403, { error: 'Ye account Admin nahi hai.' });
    }

    const token = signToken({ id: user.id, role: user.role });
    return sendJson(res, 200, { token, user: sanitizeUser(user), settings: db.settings });
  }

  // Current user session
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
    return sendJson(res, 200, { user: sanitizeUser(user), settings: db.settings });
  }

  // Customer submits UPI subscription payment UTR
  if (req.method === 'POST' && pathname === '/api/payments/submit') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Pehle Customer Login karein.' });

    const body = await readBody(req);
    const utr = String(body.utr || '').trim();
    const plan = body.plan === 'quarterly' ? 'quarterly' : 'monthly';
    const amount = plan === 'quarterly' ? db.settings.proPriceQuarterly : db.settings.proPriceMonthly;

    if (utr.length < 6) {
      return sendJson(res, 400, { error: 'Valid UPI Transaction / UTR ID (min 6 chars) daalein.' });
    }

    const payment = {
      id: `pay-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      plan,
      amount,
      utr,
      paidToUpi: db.settings.merchantUpiId,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.payments.unshift(payment);
    writeDb(db);
    return sendJson(res, 201, { payment });
  }

  // Customer payment history
  if (req.method === 'GET' && pathname === '/api/payments/my') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
    const myPayments = db.payments.filter((p) => p.userId === user.id);
    return sendJson(res, 200, { payments: myPayments, isPro: user.isPro });
  }

  // Admin: Overview
  if (req.method === 'GET' && pathname === '/api/admin/overview') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const customers = db.users.filter((u) => u.role !== 'admin').map(sanitizeUser);
    const totalRevenue = db.payments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    return sendJson(res, 200, {
      settings: db.settings,
      customers,
      payments: db.payments,
      stats: {
        totalCustomers: customers.length,
        proCustomers: customers.filter((c) => c.isPro).length,
        pendingPayments: db.payments.filter((p) => p.status === 'pending').length,
        totalRevenue,
      },
    });
  }

  // Admin: Update Merchant UPI & Subscription Prices
  if (req.method === 'POST' && pathname === '/api/admin/settings') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const body = await readBody(req);
    const merchantUpiId = String(body.merchantUpiId || '').trim();
    const merchantName = String(body.merchantName || '').trim();
    const proPriceMonthly = Math.max(1, Number(body.proPriceMonthly) || db.settings.proPriceMonthly);
    const proPriceQuarterly = Math.max(1, Number(body.proPriceQuarterly) || db.settings.proPriceQuarterly);

    if (!merchantUpiId.includes('@')) {
      return sendJson(res, 400, { error: 'Valid UPI ID daalein (jaise name@okicici ya number@ybl)' });
    }

    db.settings = {
      merchantUpiId,
      merchantName: merchantName || db.settings.merchantName,
      proPriceMonthly,
      proPriceQuarterly,
    };
    writeDb(db);
    return sendJson(res, 200, { settings: db.settings });
  }

  // Admin: Approve / Reject Payment
  const payMatch = pathname.match(/^\/api\/admin\/payments\/([^/]+)$/);
  if (req.method === 'POST' && payMatch) {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const payId = payMatch[1];
    const body = await readBody(req);
    const action = body.action === 'approve' ? 'approved' : 'rejected';

    const payment = db.payments.find((p) => p.id === payId);
    if (!payment) return sendJson(res, 404, { error: 'Payment not found' });

    payment.status = action;
    payment.reviewedAt = new Date().toISOString();

    if (action === 'approved') {
      const targetUser = db.users.find((u) => u.id === payment.userId);
      if (targetUser) targetUser.isPro = true;
    }

    writeDb(db);
    return sendJson(res, 200, { payment });
  }

  // Admin: Toggle Customer Pro manually
  const toggleMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/toggle-pro$/);
  if (req.method === 'POST' && toggleMatch) {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const target = db.users.find((u) => u.id === toggleMatch[1] && u.role !== 'admin');
    if (!target) return sendJson(res, 404, { error: 'Customer not found' });

    target.isPro = !target.isPro;
    writeDb(db);
    return sendJson(res, 200, { user: sanitizeUser(target) });
  }

  return sendJson(res, 404, { error: 'API route not found' });
}

function serveStatic(res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  let filePath = path.join(DIST_DIR, safePath);

  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  };
  if (ext === '.apk') {
    headers['Content-Disposition'] = `attachment; filename="${path.basename(filePath)}"`;
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url.pathname);
    } else {
      serveStatic(res, url.pathname);
    }
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`BroCheck server listening on http://127.0.0.1:${PORT}/`);
});
