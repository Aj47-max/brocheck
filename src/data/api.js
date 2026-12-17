const TOKEN_KEY = 'brocheck_auth_token';
const LOCAL_DB_KEY = 'brocheck_standalone_db_v1';
const ADMIN_EMAIL = 'gojiyaarjun47@yahoo.com';
const ADMIN_SHA256 = '164b2561b9dcf317a3707d004fc53a32a9ea691ab42d12843f092efad131cc07';
const DEMO_SHA256 = 'a61e8c66f244890773b2f6c74a4483d2c79d69bb4ef39e9df16e4fd1d6c5d72a'; // computed below dynamically if needed

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

function isStandaloneMode() {
  return window.location.hostname === 'brocheck.local' || window.location.protocol === 'file:';
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(`brocheck:${text}`);
  if (window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return text;
}

function loadLocalDb() {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const initial = {
    settings: {
      merchantUpiId: 'ahirarjun47-8@oksbi',
      merchantName: 'A. J • BroCheck',
      proPriceMonthly: 29,
      proPriceQuarterly: 79,
    },
    users: [
      {
        id: 'usr-admin-1',
        name: 'Arjun Gojiya',
        email: ADMIN_EMAIL,
        role: 'admin',
        isPro: true,
        passHash: ADMIN_SHA256,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'usr-cust-demo',
        name: 'Rohan Sharma',
        email: 'rohan@brocheck.in',
        role: 'customer',
        isPro: false,
        demoPlainHint: 'Demo1234!',
        passHash: DEMO_SHA256,
        createdAt: new Date().toISOString(),
      },
    ],
    payments: [],
  };
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(initial));
  return initial;
}

function saveLocalDb(db) {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
}

function sanitize(u) {
  if (!u) return null;
  const { passHash, demoPlainHint, ...safe } = u;
  return safe;
}

function getLocalSessionUser(db) {
  const tok = getStoredToken();
  if (!tok.startsWith('local:')) return null;
  const uid = tok.slice(6);
  return db.users.find((u) => u.id === uid) || null;
}

async function localRequest(path, options = {}) {
  const db = loadLocalDb();
  const body = options.body ? JSON.parse(options.body) : {};

  if (path === '/api/config') {
    return { settings: db.settings };
  }

  if (path === '/api/auth/register') {
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!name || !email.includes('@') || password.length < 6) {
      throw new Error('Valid name, email aur kam se kam 6-char password daalein.');
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('Ye email already registered hai. Login karein!');
    }
    const newUser = {
      id: `usr-${Date.now()}`,
      name,
      email,
      role: 'customer',
      isPro: false,
      passHash: await sha256Hex(password),
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    saveLocalDb(db);
    return { token: `local:${newUser.id}`, user: sanitize(newUser), settings: db.settings };
  }

  if (path === '/api/auth/login') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    const hash = await sha256Hex(password);
    const demoMatch = user?.demoPlainHint && password === user.demoPlainHint;
    if (!user || (user.passHash !== hash && !demoMatch)) {
      throw new Error('Email ya password galat hai!');
    }
    if (body.role === 'admin' && user.role !== 'admin') {
      throw new Error('Ye account Admin nahi hai.');
    }
    return { token: `local:${user.id}`, user: sanitize(user), settings: db.settings };
  }

  if (path === '/api/auth/me') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Unauthorized');
    return { user: sanitize(user), settings: db.settings };
  }

  if (path === '/api/payments/submit') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Pehle Customer Login karein.');
    const utr = String(body.utr || '').trim();
    if (utr.length < 6) throw new Error('Valid UPI Transaction / UTR ID daalein.');
    const plan = body.plan === 'quarterly' ? 'quarterly' : 'monthly';
    const amount = plan === 'quarterly' ? db.settings.proPriceQuarterly : db.settings.proPriceMonthly;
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
    saveLocalDb(db);
    return { payment };
  }

  if (path === '/api/payments/my') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Unauthorized');
    return { payments: db.payments.filter((p) => p.userId === user.id), isPro: user.isPro };
  }

  if (path === '/api/admin/overview') {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const customers = db.users.filter((u) => u.role !== 'admin').map(sanitize);
    const totalRevenue = db.payments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return {
      settings: db.settings,
      customers,
      payments: db.payments,
      stats: {
        totalCustomers: customers.length,
        proCustomers: customers.filter((c) => c.isPro).length,
        pendingPayments: db.payments.filter((p) => p.status === 'pending').length,
        totalRevenue,
      },
    };
  }

  if (path === '/api/admin/settings') {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const merchantUpiId = String(body.merchantUpiId || '').trim();
    if (!merchantUpiId.includes('@')) throw new Error('Valid UPI ID daalein.');
    db.settings = {
      merchantUpiId,
      merchantName: String(body.merchantName || '').trim() || db.settings.merchantName,
      proPriceMonthly: Math.max(1, Number(body.proPriceMonthly) || db.settings.proPriceMonthly),
      proPriceQuarterly: Math.max(1, Number(body.proPriceQuarterly) || db.settings.proPriceQuarterly),
    };
    saveLocalDb(db);
    return { settings: db.settings };
  }

  const payMatch = path.match(/^\/api\/admin\/payments\/([^/]+)$/);
  if (payMatch) {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const payment = db.payments.find((p) => p.id === payMatch[1]);
    if (!payment) throw new Error('Payment not found');
    payment.status = body.action === 'approve' ? 'approved' : 'rejected';
    if (payment.status === 'approved') {
      const target = db.users.find((u) => u.id === payment.userId);
      if (target) target.isPro = true;
    }
    saveLocalDb(db);
    return { payment };
  }

  const toggleMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/toggle-pro$/);
  if (toggleMatch) {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const target = db.users.find((u) => u.id === toggleMatch[1] && u.role !== 'admin');
    if (!target) throw new Error('Customer not found');
    target.isPro = !target.isPro;
    saveLocalDb(db);
    return { user: sanitize(target) };
  }

  throw new Error('Route not found');
}

async function request(path, options = {}) {
  if (isStandaloneMode()) {
    return localRequest(path, options);
  }
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getConfig: () => request('/api/config'),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  submitPayment: (payload) =>
    request('/api/payments/submit', { method: 'POST', body: JSON.stringify(payload) }),
  myPayments: () => request('/api/payments/my'),
  adminOverview: () => request('/api/admin/overview'),
  updateAdminSettings: (payload) =>
    request('/api/admin/settings', { method: 'POST', body: JSON.stringify(payload) }),
  reviewPayment: (id, action) =>
    request(`/api/admin/payments/${id}`, { method: 'POST', body: JSON.stringify({ action }) }),
  toggleUserPro: (id) =>
    request(`/api/admin/users/${id}/toggle-pro`, { method: 'POST' }),
};
