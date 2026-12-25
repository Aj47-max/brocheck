const TOKEN_KEY = 'brocheck_auth_token';
const DEVICE_KEY = 'brocheck_device_id';
const LOCAL_DB_KEY = 'brocheck_standalone_db_v2';
const CLOUD_URL_KEY = 'brocheck_cloud_url';
const DEFAULT_CLOUD_URL = 'https://ycxurwqpezmflhmenvim.supabase.co/functions/v1/brocheck-api';
const ADMIN_EMAIL = 'gojiyaarjun47@yahoo.com';
const ADMIN_SHA256 = '164b2561b9dcf317a3707d004fc53a32a9ea691ab42d12843f092efad131cc07';
const DEMO_SHA256 = 'a61e8c66f244890773b2f6c74a4483d2c79d69bb4ef39e9df16e4fd1d6c5d72a';

export function getCloudUrl() {
  let saved = '';
  try {
    saved = localStorage.getItem(CLOUD_URL_KEY) || '';
    if (!saved && window.BroNativeBackup?.loadCloudUrl) {
      saved = window.BroNativeBackup.loadCloudUrl() || '';
      if (saved) localStorage.setItem(CLOUD_URL_KEY, saved);
    }
  } catch {
    // ignore
  }
  const envUrl = import.meta.env?.VITE_API_BASE || '';
  if (saved) return String(saved).trim().replace(/\/+$/, '');
  if (envUrl) return String(envUrl).trim().replace(/\/+$/, '');
  const isApk =
    window.location.hostname === 'brocheck.local' || window.location.protocol === 'file:';
  return isApk ? DEFAULT_CLOUD_URL : '';
}

export function setCloudUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (clean && !/^https?:\/\//i.test(clean)) {
    throw new Error('Valid https:// server URL daalein (e.g. https://ycxurwqpezmflhmenvim.supabase.co/functions/v1/brocheck-api)');
  }
  if (clean) {
    localStorage.setItem(CLOUD_URL_KEY, clean);
  } else {
    localStorage.removeItem(CLOUD_URL_KEY);
  }
  try {
    window.BroNativeBackup?.saveCloudUrl?.(clean);
  } catch {
    // ignore
  }
  return clean || DEFAULT_CLOUD_URL;
}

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

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    const rand =
      window.crypto?.randomUUID?.() ||
      `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    id = rand;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

function isStandaloneMode() {
  if (getCloudUrl()) return false;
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

function generateLocalReferralCode(name = 'BRO') {
  const clean = String(name || 'BRO')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = Math.random().toString(16).slice(2, 6).toUpperCase();
  return `BRO-${clean}${suffix}`;
}

function getNextDayElevenWindow(fromDate = new Date()) {
  const closes = new Date(fromDate);
  closes.setDate(closes.getDate() + 1);
  closes.setHours(11, 0, 0, 0);
  const winner = new Date(closes);
  winner.setMinutes(Math.floor(Math.random() * 31));
  return {
    closesAt: closes.toISOString(),
    winnerAt: winner.toISOString(),
  };
}

function computeLocalWinner(election) {
  const candidates = election.candidates || [];
  if (!candidates.length) return null;
  const sorted = [...candidates].sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0));
  const top = sorted[0];
  const totalVotes = candidates.reduce((s, c) => s + Number(c.votes || 0), 0);
  return {
    candidateId: top.id,
    name: top.name,
    badge: top.badge,
    emoji: top.emoji || '🏆',
    symbolName: top.symbolName || '',
    photoUrl: top.photoUrl || '',
    votes: Number(top.votes || 0),
    totalVotes,
    pct: totalVotes > 0 ? Math.round((Number(top.votes || 0) / totalVotes) * 100) : 0,
    declaredAt: election.winner?.declaredAt || new Date().toISOString(),
  };
}

function syncLocalElectionSchedule(election) {
  if (!election.closesAt || !election.winnerAt) {
    const win = getNextDayElevenWindow(new Date(election.createdAt || Date.now()));
    if (!election.closesAt) election.closesAt = win.closesAt;
    if (!election.winnerAt) election.winnerAt = win.winnerAt;
  }
  const now = Date.now();
  const closesTime = new Date(election.closesAt).getTime();
  const winnerTime = new Date(election.winnerAt).getTime();
  if (election.isOpen && now >= closesTime) {
    election.isOpen = false;
  }
  if (!election.isOpen && !election.winner && now >= winnerTime) {
    election.winner = computeLocalWinner(election);
  }
  if (election.isOpen && election.winner) {
    delete election.winner;
  }
  return election;
}

function loadLocalDb() {
  try {
    let raw = localStorage.getItem(LOCAL_DB_KEY);
    if (!raw && window.BroNativeBackup?.loadDb) {
      const nativeRaw = window.BroNativeBackup.loadDb();
      if (nativeRaw) {
        raw = nativeRaw;
        localStorage.setItem(LOCAL_DB_KEY, raw);
      }
    }
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!parsed.settings?.superVotePrice) {
        parsed.settings = { ...(parsed.settings || {}), superVotePrice: 10 };
      }
      if (!parsed.settings?.budgetResetPrice) {
        parsed.settings = { ...(parsed.settings || {}), budgetResetPrice: 18 };
      }
      if (!Array.isArray(parsed.superVotes)) parsed.superVotes = [];
      if (!Array.isArray(parsed.confessions)) parsed.confessions = [];
      if (!Array.isArray(parsed.rooms)) parsed.rooms = [];
      if (!Array.isArray(parsed.elections)) parsed.elections = [];
      if (!Array.isArray(parsed.affiliateDeals)) parsed.affiliateDeals = [];
      if (!parsed.settings?.sponsorBanner) {
        parsed.settings = {
          ...(parsed.settings || {}),
          sponsorBanner: { enabled: false, tag: 'CAMPUS SPONSOR', title: '', subtitle: '', ctaText: 'Check Offer', url: '', clicks: 0 },
        };
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  const initial = {
    settings: {
      merchantUpiId: 'ahirarjun47-8@oksbi',
      merchantName: 'A. J • BroCheck',
      proPriceMonthly: 29,
      proPriceQuarterly: 79,
      proPlusPrice: 499,
      superVotePrice: 10,
      budgetResetPrice: 18,
      sponsorBanner: {
        enabled: false,
        tag: 'CAMPUS SPONSOR',
        title: '',
        subtitle: '',
        ctaText: 'Check Offer',
        url: '',
        clicks: 0,
      },
    },
    affiliateDeals: [],
    users: [
      {
        id: 'usr-admin-1',
        name: 'Arjun Gojiya',
        email: ADMIN_EMAIL,
        role: 'admin',
        tier: 'pro_plus',
        isPro: true,
        isProPlus: true,
        referralCode: 'BRO-ARJUN',
        referralCount: 0,
        passHash: ADMIN_SHA256,
        createdAt: new Date().toISOString(),
      },
    ],
    payments: [],
    nominations: [],
    superVotes: [],
    confessions: [],
    rooms: [],
    elections: [],
  };
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(initial));
  return initial;
}

let autoBackupTimer = null;

export function exportBackupPayload() {
  const db = loadLocalDb();
  const userStates = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (k && k.startsWith('brocheck_user_state_')) {
      try {
        userStates[k] = JSON.parse(localStorage.getItem(k) || 'null');
      } catch {
        // ignore
      }
    }
  }
  return {
    app: 'BroCheck',
    version: 1,
    exportedAt: new Date().toISOString(),
    db,
    userStates,
  };
}

export function importBackupPayload(rawOrObj) {
  const data = typeof rawOrObj === 'string' ? JSON.parse(rawOrObj) : rawOrObj;
  if (!data || data.app !== 'BroCheck' || !data.db || !Array.isArray(data.db.users)) {
    throw new Error('Valid BroCheck backup (.json) file select karein.');
  }
  const current = loadLocalDb();
  const mergedUsers = [...(current.users || [])];
  data.db.users.forEach((incoming) => {
    const idx = mergedUsers.findIndex(
      (u) => u.email?.toLowerCase() === incoming.email?.toLowerCase()
    );
    if (idx >= 0) {
      mergedUsers[idx] = { ...mergedUsers[idx], ...incoming };
    } else {
      mergedUsers.push(incoming);
    }
  });

  const mergeById = (a = [], b = []) => {
    const map = new Map();
    [...a, ...b].forEach((item) => {
      if (item?.id) map.set(item.id, item);
    });
    return Array.from(map.values());
  };

  const mergedDb = {
    ...current,
    ...data.db,
    users: mergedUsers,
    payments: mergeById(current.payments, data.db.payments),
    nominations: mergeById(current.nominations, data.db.nominations),
    superVotes: mergeById(current.superVotes, data.db.superVotes),
    confessions: mergeById(current.confessions, data.db.confessions),
    rooms: mergeById(current.rooms, data.db.rooms),
    elections: mergeById(current.elections, data.db.elections),
    affiliateDeals: mergeById(current.affiliateDeals, data.db.affiliateDeals),
  };

  const serializedDb = JSON.stringify(mergedDb);
  localStorage.setItem(LOCAL_DB_KEY, serializedDb);
  try {
    window.BroNativeBackup?.saveDb?.(serializedDb);
  } catch {
    // ignore
  }

  if (data.userStates && typeof data.userStates === 'object') {
    Object.entries(data.userStates).forEach(([k, val]) => {
      if (k.startsWith('brocheck_user_state_') && val) {
        const s = JSON.stringify(val);
        localStorage.setItem(k, s);
        try {
          window.BroNativeBackup?.saveUserState?.(k, s);
        } catch {
          // ignore
        }
      }
    });
  }
  return { usersRestored: mergedUsers.length };
}

export function saveBackupToDevice(showDownloadToast = false) {
  const payload = JSON.stringify(exportBackupPayload(), null, 2);
  if (window.BroNativeBackup?.saveDownloadsBackup) {
    window.BroNativeBackup.saveDownloadsBackup(payload);
    return true;
  }
  if (showDownloadToast) {
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'BroCheck-Backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  return false;
}

function scheduleDownloadsBackup() {
  if (!window.BroNativeBackup?.saveDownloadsBackup) return;
  clearTimeout(autoBackupTimer);
  autoBackupTimer = setTimeout(() => {
    try {
      saveBackupToDevice(false);
    } catch {
      // ignore
    }
  }, 1200);
}

function saveLocalDb(db) {
  const serialized = JSON.stringify(db);
  localStorage.setItem(LOCAL_DB_KEY, serialized);
  try {
    if (window.BroNativeBackup?.saveDb) {
      window.BroNativeBackup.saveDb(serialized);
    }
    scheduleDownloadsBackup();
  } catch {
    // ignore native backup errors
  }
}

function sanitize(u) {
  if (!u) return null;
  const { passHash, demoPlainHint, appState, ...safe } = u;
  const tier = safe.tier || (safe.isProPlus ? 'pro_plus' : safe.isPro ? 'pro' : 'free');
  const tempProActive = Boolean(
    safe.proExpiresAt && new Date(safe.proExpiresAt).getTime() > Date.now()
  );
  return {
    ...safe,
    college: safe.college || '',
    course: safe.course || '',
    rollNo: safe.rollNo || '',
    referralCode: safe.referralCode || 'BRO-USER',
    referralCount: Number(safe.referralCount || 0),
    streakDays: Number(safe.streakDays || 0),
    xp: Number(safe.xp || 0),
    lastBudgetResetAt: safe.lastBudgetResetAt || null,
    proExpiresAt: safe.proExpiresAt || null,
    tempProActive,
    notifications: {
      dailyStreak: true,
      electionResult: true,
      splitReminder: true,
      roastAlerts: true,
      ...(safe.notifications || {}),
    },
    tier,
    isPro: Boolean(
      safe.isPro || tier === 'pro' || tier === 'pro_plus' || safe.role === 'admin' || tempProActive
    ),
    isProPlus: Boolean(safe.isProPlus || tier === 'pro_plus' || safe.role === 'admin'),
  };
}

function sanitizeElection(election, userId, deviceId) {
  syncLocalElectionSchedule(election);
  const userReceipt = userId ? election.receiptsByUser?.[userId] : null;
  const votedByUser = Boolean(userId && election.votedUserIds?.includes(userId));
  const votedByDevice = Boolean(deviceId && election.votedDeviceIds?.includes(deviceId));
  const totalVotes = (election.candidates || []).reduce((s, c) => s + Number(c.votes || 0), 0);
  return {
    id: election.id,
    kind: election.kind || 'official',
    requireRollNo: Boolean(election.requireRollNo),
    joinCode: election.joinCode,
    title: election.title,
    orgName: election.orgName,
    position: election.position,
    createdById: election.createdById,
    createdByName: election.createdByName,
    isOpen: election.isOpen,
    closesAt: election.closesAt,
    winnerAt: election.winnerAt || null,
    winner: election.winner || null,
    createdAt: election.createdAt,
    candidates: election.candidates,
    totalVotes,
    hasVoted: votedByUser || votedByDevice,
    votedCandidateId: userReceipt?.candidateId || null,
    receiptCode: userReceipt?.receiptCode || (votedByDevice ? 'DEVICE-LOCKED' : null),
  };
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
  const deviceId = getDeviceId();

  if (path === '/api/config') {
    return { settings: db.settings, affiliateDeals: db.affiliateDeals || [] };
  }

  if (path === '/api/deals') {
    return {
      deals: db.affiliateDeals || [],
      sponsorBanner: db.settings?.sponsorBanner || { enabled: false },
    };
  }

  const dealClickMatch = path.match(/^\/api\/deals\/([^/]+)\/click$/);
  if (dealClickMatch) {
    const deal = (db.affiliateDeals || []).find((d) => d.id === dealClickMatch[1]);
    if (!deal) throw new Error('Deal not found');
    deal.clicks = Number(deal.clicks || 0) + 1;
    saveLocalDb(db);
    return { clicks: deal.clicks, url: deal.url };
  }

  if (path === '/api/sponsor/click') {
    if (db.settings?.sponsorBanner) {
      db.settings.sponsorBanner.clicks = Number(db.settings.sponsorBanner.clicks || 0) + 1;
      saveLocalDb(db);
    }
    return { clicks: Number(db.settings?.sponsorBanner?.clicks || 0) };
  }

  if (path === '/api/admin/deals' && options.method === 'POST') {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const brand = String(body.brand || '').trim();
    const offer = String(body.offer || '').trim();
    const url = String(body.url || '').trim();
    if (!brand || !offer || !/^https?:\/\//i.test(url)) {
      throw new Error('Brand, Offer aur valid https:// Affiliate Link daalein.');
    }
    db.affiliateDeals = db.affiliateDeals || [];
    const deal = {
      id: `deal-${Date.now()}`,
      brand,
      offer,
      code: String(body.code || '').trim().toUpperCase(),
      badge: String(body.badge || 'Affiliate').trim(),
      url,
      clicks: 0,
      createdAt: new Date().toISOString(),
    };
    db.affiliateDeals.unshift(deal);
    saveLocalDb(db);
    return { deal, deals: db.affiliateDeals };
  }

  const adminDealDelMatch = path.match(/^\/api\/admin\/deals\/([^/]+)$/);
  if (adminDealDelMatch && options.method === 'DELETE') {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    db.affiliateDeals = (db.affiliateDeals || []).filter((d) => d.id !== adminDealDelMatch[1]);
    saveLocalDb(db);
    return { ok: true, deals: db.affiliateDeals };
  }

  if (path === '/api/auth/register') {
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const refInput = String(body.referralCode || '').trim().toUpperCase();
    if (!name || !email.includes('@') || password.length < 6) {
      throw new Error('Valid name, email aur kam se kam 6-char password daalein.');
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('Ye email already registered hai. Login karein!');
    }
    const referrer = refInput
      ? db.users.find((u) => (u.referralCode || '').toUpperCase() === refInput) || null
      : null;
    const newUser = {
      id: `usr-${Date.now()}`,
      name,
      email,
      role: 'customer',
      tier: 'free',
      isPro: false,
      isProPlus: false,
      deviceId,
      referralCode: generateLocalReferralCode(name),
      referralCount: 0,
      referredBy: referrer ? referrer.id : null,
      passHash: await sha256Hex(password),
      createdAt: new Date().toISOString(),
    };
    if (referrer && referrer.deviceId !== deviceId) {
      referrer.referralCount = Number(referrer.referralCount || 0) + 1;
      if (referrer.referralCount >= 3 && referrer.referralCount % 3 === 0) {
        const baseMs =
          referrer.proExpiresAt && new Date(referrer.proExpiresAt).getTime() > Date.now()
            ? new Date(referrer.proExpiresAt).getTime()
            : Date.now();
        referrer.proExpiresAt = new Date(baseMs + 7 * 24 * 60 * 60 * 1000).toISOString();
      }
    }
    db.users.push(newUser);
    saveLocalDb(db);
    return {
      token: `local:${newUser.id}`,
      user: sanitize(newUser),
      appState: newUser.appState || null,
      settings: db.settings,
    };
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
    return {
      token: `local:${user.id}`,
      user: sanitize(user),
      appState: user.appState || null,
      settings: db.settings,
    };
  }

  if (path === '/api/auth/me') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Unauthorized');
    return { user: sanitize(user), appState: user.appState || null, settings: db.settings };
  }

  if (path === '/api/auth/forgot-password') {
    const email = String(body.email || '').trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) throw new Error('Is email se koi account nahi mila!');
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    db.resetTokens = db.resetTokens || {};
    db.resetTokens[email] = { otp, expiresAt: Date.now() + 10 * 60 * 1000 };
    saveLocalDb(db);
    return { message: '6-digit reset code generated!', demoOtp: otp };
  }

  if (path === '/api/auth/reset-password') {
    const email = String(body.email || '').trim().toLowerCase();
    const otp = String(body.otp || '').trim();
    const newPassword = String(body.newPassword || '');
    const record = db.resetTokens?.[email];
    if (!record || record.otp !== otp || Date.now() > record.expiresAt) {
      throw new Error('Reset code galat ya expire ho chuka hai.');
    }
    if (newPassword.length < 6) throw new Error('Naya password kam se kam 6 characters ka rakhein.');
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) throw new Error('Account not found');
    user.passHash = await sha256Hex(newPassword);
    delete user.demoPlainHint;
    delete db.resetTokens[email];
    saveLocalDb(db);
    return { message: 'Password reset ho gaya! Ab login karein.' };
  }

  if (path === '/api/auth/change-password') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Unauthorized');
    const curHash = await sha256Hex(String(body.currentPassword || ''));
    const demoOk = user.demoPlainHint && body.currentPassword === user.demoPlainHint;
    if (user.passHash !== curHash && !demoOk) throw new Error('Purana (current) password galat hai!');
    if (String(body.newPassword || '').length < 6) {
      throw new Error('Naya password kam se kam 6 characters ka rakhein.');
    }
    user.passHash = await sha256Hex(String(body.newPassword));
    delete user.demoPlainHint;
    saveLocalDb(db);
    return { message: 'New password updated successfully ✅' };
  }

  if (path === '/api/auth/profile') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Unauthorized');
    if (typeof body.name === 'string' && body.name.trim()) user.name = body.name.trim();
    if (typeof body.college === 'string') user.college = body.college.trim();
    if (typeof body.course === 'string') user.course = body.course.trim();
    if (typeof body.rollNo === 'string') {
      user.rollNo = body.rollNo.trim().toUpperCase().replace(/\s+/g, '');
    }
    if (typeof body.streakDays === 'number') user.streakDays = Math.max(0, Math.round(body.streakDays));
    if (typeof body.xp === 'number') user.xp = Math.max(0, Math.round(body.xp));
    if (body.notifications && typeof body.notifications === 'object') {
      user.notifications = { ...(user.notifications || {}), ...body.notifications };
    }
    saveLocalDb(db);
    return { user: sanitize(user) };
  }

  if (path === '/api/auth/state') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Unauthorized');
    const prevState = user.appState || {};
    const nextProfile =
      body.profile && typeof body.profile === 'object' ? body.profile : prevState.profile || {};
    user.appState = {
      profile: nextProfile,
      expenses: Array.isArray(body.expenses) ? body.expenses : prevState.expenses || [],
      splits: Array.isArray(body.splits) ? body.splits : prevState.splits || [],
      goals: Array.isArray(body.goals) ? body.goals : prevState.goals || [],
      updatedAt: String(body.updatedAt || new Date().toISOString()),
    };
    if (typeof nextProfile.streakDays === 'number') {
      user.streakDays = Math.max(0, Math.round(nextProfile.streakDays));
    }
    if (typeof nextProfile.xp === 'number') {
      user.xp = Math.max(0, Math.round(nextProfile.xp));
    }
    saveLocalDb(db);
    return { ok: true, appState: user.appState };
  }

  if (path === '/api/payments/submit') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Pehle Customer Login karein.');
    const rawUtr = String(body.utr || '').trim();
    const utr = rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`;
    const plan =
      body.plan === 'budget_reset'
        ? 'budget_reset'
        : body.plan === 'pro_plus'
          ? 'pro_plus'
          : body.plan === 'quarterly'
            ? 'quarterly'
            : 'monthly';
    const amount =
      plan === 'budget_reset'
        ? db.settings.budgetResetPrice || 18
        : plan === 'pro_plus'
          ? db.settings.proPlusPrice || 499
          : plan === 'quarterly'
            ? db.settings.proPriceQuarterly
            : db.settings.proPriceMonthly;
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
    const safe = sanitize(user);
    return {
      payments: db.payments.filter((p) => p.userId === user.id),
      isPro: safe.isPro,
      isProPlus: safe.isProPlus,
      lastBudgetResetAt: safe.lastBudgetResetAt || null,
      user: safe,
    };
  }

  if (path === '/api/elections' && (!options.method || options.method === 'GET')) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const visibleRaw = (db.elections || []).filter(
      (e) =>
        user.role === 'admin' ||
        e.createdById === user.id ||
        e.joinedByUserIds?.includes(user.id) ||
        e.votedUserIds?.includes(user.id)
    );
    const sanitizedList = visibleRaw.map((e) => sanitizeElection(e, user.id, deviceId));
    saveLocalDb(db);
    return {
      elections: sanitizedList.filter((e) => !e.winner),
      pastWinners: sanitizedList.filter((e) => Boolean(e.winner)),
      myNominations: (db.nominations || []).filter((n) => n.userId === user.id),
      mySuperVotes: (db.superVotes || []).filter((sv) => sv.userId === user.id),
    };
  }

  const svMatch = path.match(/^\/api\/elections\/([^/]+)\/super-vote$/);
  if (svMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Super Vote ke liye login zaroori hai.');
    const elec = (db.elections || []).find((e) => e.id === svMatch[1]);
    if (!elec) throw new Error('Contest not found');
    if ((elec.kind || 'official') !== 'fun') throw new Error('Super Vote sirf Fun Contests mein allowed hai!');
    if (!elec.isOpen) throw new Error('Ye contest close ho chuka hai.');
    const cand = elec.candidates.find((c) => c.id === body.candidateId);
    if (!cand) throw new Error('Contender not found');
    const amount = db.settings.superVotePrice || 10;
    const rawUtr = String(body.utr || '').trim();
    const utr = rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`;
    db.superVotes = db.superVotes || [];
    const superVote = {
      id: `sv-${Date.now()}`,
      electionId: elec.id,
      electionTitle: elec.title,
      candidateId: cand.id,
      candidateName: cand.name,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      amount,
      boostVotes: 5,
      utr,
      paidToUpi: db.settings.merchantUpiId,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.superVotes.unshift(superVote);
    saveLocalDb(db);
    return { superVote };
  }

  const nomMatch = path.match(/^\/api\/elections\/([^/]+)\/nominate$/);
  if (nomMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Nomination bharne ke liye login zaroori hai.');
    const elec = (db.elections || []).find((e) => e.id === nomMatch[1]);
    if (!elec) throw new Error('Election not found');
    if (!elec.isOpen) throw new Error('Ye election close ho chuka hai.');
    const fee = db.settings.proPlusPrice || 499;
    const candidateName = String(body.name || user.name || '').trim();
    const badge = String(body.badge || '').trim();
    const rawUtr = String(body.utr || '').trim();
    const utr = rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`;
    if (!candidateName || !badge) throw new Error('Candidate Name aur Class/Branch daalein.');
    db.nominations = db.nominations || [];
    const nomination = {
      id: `nom-${Date.now()}`,
      electionId: elec.id,
      electionTitle: elec.title,
      userId: user.id,
      userEmail: user.email,
      candidateName,
      badge,
      tagline: String(body.tagline || '').trim() || 'Vote for positive campus change!',
      emoji: String(body.emoji || '🎓').trim(),
      symbolName: String(body.symbolName || '').trim(),
      photoUrl: String(body.photoUrl || '').trim().slice(0, 220000),
      amount: fee,
      utr,
      paidToUpi: db.settings.merchantUpiId,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.nominations.unshift(nomination);
    saveLocalDb(db);
    return { nomination };
  }

  const codeMatch = path.match(/^\/api\/elections\/code\/([^/]+)$/);
  if (codeMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const code = decodeURIComponent(codeMatch[1]).trim().toUpperCase();
    const elec = (db.elections || []).find((e) => e.joinCode.toUpperCase() === code);
    if (!elec) throw new Error(`Election code "${code}" nahi mila!`);
    elec.joinedByUserIds = elec.joinedByUserIds || [];
    if (!elec.joinedByUserIds.includes(user.id)) {
      elec.joinedByUserIds.push(user.id);
    }
    const sanitized = sanitizeElection(elec, user.id, deviceId);
    saveLocalDb(db);
    return { election: sanitized, announced: Boolean(sanitized.winner) };
  }

  if (path === '/api/elections' && options.method === 'POST') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const safe = sanitize(user);
    if (!safe.isProPlus && safe.role !== 'admin') {
      throw new Error('Election host karne ke liye Premium+ (₹499) chahiye!');
    }
    const candidates = (body.candidates || [])
      .map((c, idx) => ({
        id: `cand-${Date.now()}-${idx}`,
        name: String(c.name || '').trim(),
        badge: String(c.badge || 'Independent').trim(),
        tagline: String(c.tagline || 'Vote for positive campus change!').trim(),
        emoji: String(c.emoji || '🎓').trim(),
        symbolName: String(c.symbolName || '').trim(),
        photoUrl: String(c.photoUrl || '').trim().slice(0, 220000),
        votes: 0,
      }))
      .filter((c) => c.name.length > 0);
    if (!body.title || candidates.length < 2) {
      throw new Error('Election title aur kam se kam 2 candidates daalein.');
    }
    const joinCode = 'BC' + Math.random().toString(16).slice(2, 6).toUpperCase();
    const schedule = getNextDayElevenWindow();
    const elec = {
      id: `elec-${Date.now()}`,
      kind: body.kind === 'fun' ? 'fun' : 'official',
      requireRollNo: body.requireRollNo !== undefined ? Boolean(body.requireRollNo) : body.kind !== 'fun',
      joinCode,
      title: String(body.title).trim(),
      orgName: String(body.orgName || 'Campus Election').trim(),
      position: String(body.position || 'Representative').trim(),
      createdById: user.id,
      createdByName: user.name,
      isOpen: true,
      closesAt: schedule.closesAt,
      winnerAt: schedule.winnerAt,
      createdAt: new Date().toISOString(),
      joinedByUserIds: [user.id],
      votedUserIds: [],
      votedDeviceIds: [],
      votedRollNos: [],
      receiptsByUser: {},
      candidates,
    };
    db.elections = db.elections || [];
    db.elections.unshift(elec);
    saveLocalDb(db);
    return { election: sanitizeElection(elec, user.id, deviceId) };
  }

  const voteMatch = path.match(/^\/api\/elections\/([^/]+)\/vote$/);
  if (voteMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Vote karne ke liye login zaroori hai.');
    const elec = (db.elections || []).find((e) => e.id === voteMatch[1]);
    if (!elec) throw new Error('Election not found');
    if (!elec.isOpen) throw new Error('Voting band ho chuki hai.');
    elec.votedRollNos = elec.votedRollNos || [];
    const rollNo = String(body.rollNo || user.rollNo || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');
    if (elec.votedUserIds.includes(user.id)) {
      throw new Error('Aapka account pehle hi is election mein vote kar chuka hai!');
    }
    if (elec.votedDeviceIds.includes(deviceId)) {
      throw new Error('Anti-Fake Vote Guard: Is mobile device se pehle hi 1 vote pad chuka hai!');
    }
    if (elec.requireRollNo) {
      if (rollNo.length < 3) throw new Error('Vote karne ke liye apna College Roll No. / ID daalein!');
      if (elec.votedRollNos.includes(rollNo)) {
        throw new Error(`Roll No. "${rollNo}" se pehle hi vote pad chuka hai!`);
      }
    }
    const cand = elec.candidates.find((c) => c.id === body.candidateId);
    if (!cand) throw new Error('Candidate not found');
    cand.votes += 1;
    elec.votedUserIds.push(user.id);
    elec.votedDeviceIds.push(deviceId);
    if (elec.requireRollNo && rollNo) {
      elec.votedRollNos.push(rollNo);
      if (!user.rollNo) user.rollNo = rollNo;
    }
    const receiptCode = 'BC-' + Math.random().toString(16).slice(2, 6).toUpperCase();
    elec.receiptsByUser[user.id] = {
      candidateId: cand.id,
      receiptCode,
      rollNo: elec.requireRollNo ? rollNo : null,
      votedAt: new Date().toISOString(),
    };
    saveLocalDb(db);
    return { election: sanitizeElection(elec, user.id, deviceId), receiptCode };
  }

  const toggleElecMatch = path.match(/^\/api\/elections\/([^/]+)\/toggle$/);
  if (toggleElecMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Unauthorized');
    const elec = (db.elections || []).find((e) => e.id === toggleElecMatch[1]);
    if (!elec) throw new Error('Election not found');
    if (user.role !== 'admin' && elec.createdById !== user.id) {
      throw new Error('Sirf Admin ya Creator ise change kar sakta hai.');
    }
    elec.isOpen = !elec.isOpen;
    if (!elec.isOpen) {
      elec.winner = computeLocalWinner(elec);
    } else {
      delete elec.winner;
      const schedule = getNextDayElevenWindow();
      elec.closesAt = schedule.closesAt;
      elec.winnerAt = schedule.winnerAt;
    }
    saveLocalDb(db);
    return { election: sanitizeElection(elec, user.id, deviceId) };
  }

  if (path === '/api/admin/overview') {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const customers = db.users.filter((u) => u.role !== 'admin').map(sanitize);
    const paymentRev = db.payments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const nominationRev = (db.nominations || [])
      .filter((n) => n.status === 'approved')
      .reduce((sum, n) => sum + Number(n.amount || 0), 0);
    const superVoteRev = (db.superVotes || [])
      .filter((sv) => sv.status === 'approved')
      .reduce((sum, sv) => sum + Number(sv.amount || 0), 0);
    return {
      settings: db.settings,
      customers,
      payments: db.payments,
      nominations: db.nominations || [],
      superVotes: db.superVotes || [],
      affiliateDeals: db.affiliateDeals || [],
      electionsCount: (db.elections || []).length,
      stats: {
        totalCustomers: customers.length,
        proCustomers: customers.filter((c) => c.isPro).length,
        proPlusCustomers: customers.filter((c) => c.isProPlus).length,
        affiliateClicks:
          (db.affiliateDeals || []).reduce((s, d) => s + Number(d.clicks || 0), 0) +
          Number(db.settings?.sponsorBanner?.clicks || 0),
        pendingPayments:
          db.payments.filter((p) => p.status === 'pending').length +
          (db.nominations || []).filter((n) => n.status === 'pending').length +
          (db.superVotes || []).filter((sv) => sv.status === 'pending').length,
        totalRevenue: paymentRev + nominationRev + superVoteRev,
      },
    };
  }

  const adminSvMatch = path.match(/^\/api\/admin\/super-votes\/([^/]+)$/);
  if (adminSvMatch) {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const sv = (db.superVotes || []).find((s) => s.id === adminSvMatch[1]);
    if (!sv) throw new Error('Super vote not found');
    sv.status = body.action === 'approve' ? 'approved' : 'rejected';
    if (sv.status === 'approved') {
      const elec = (db.elections || []).find((e) => e.id === sv.electionId);
      const cand = elec?.candidates?.find((c) => c.id === sv.candidateId);
      if (cand) {
        cand.votes = Number(cand.votes || 0) + Number(sv.boostVotes || 5);
        cand.superVotes = Number(cand.superVotes || 0) + 1;
      }
    }
    saveLocalDb(db);
    return { superVote: sv };
  }

  const adminNomMatch = path.match(/^\/api\/admin\/nominations\/([^/]+)$/);
  if (adminNomMatch) {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const nom = (db.nominations || []).find((n) => n.id === adminNomMatch[1]);
    if (!nom) throw new Error('Nomination not found');
    nom.status = body.action === 'approve' ? 'approved' : 'rejected';
    if (nom.status === 'approved') {
      const elec = (db.elections || []).find((e) => e.id === nom.electionId);
      if (elec && !elec.candidates.some((c) => c.nominationId === nom.id)) {
        elec.candidates.push({
          id: `cand-${Date.now()}`,
          nominationId: nom.id,
          name: nom.candidateName,
          badge: nom.badge,
          tagline: nom.tagline,
          emoji: nom.emoji || '🎓',
          symbolName: nom.symbolName || '',
          photoUrl: nom.photoUrl || '',
          votes: 0,
        });
      }
    }
    saveLocalDb(db);
    return { nomination: nom };
  }

  if (path === '/api/admin/settings') {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const merchantUpiId = String(body.merchantUpiId || '').trim();
    if (!merchantUpiId.includes('@')) throw new Error('Valid UPI ID daalein.');
    db.settings = {
      ...db.settings,
      merchantUpiId,
      merchantName: String(body.merchantName || '').trim() || db.settings.merchantName,
      proPriceMonthly: Math.max(1, Number(body.proPriceMonthly) || db.settings.proPriceMonthly),
      proPriceQuarterly: Math.max(1, Number(body.proPriceQuarterly) || db.settings.proPriceQuarterly),
      proPlusPrice: Math.max(1, Number(body.proPlusPrice) || db.settings.proPlusPrice || 499),
      superVotePrice: Math.max(1, Number(body.superVotePrice) || db.settings.superVotePrice || 10),
      budgetResetPrice: Math.max(1, Number(body.budgetResetPrice) || db.settings.budgetResetPrice || 18),
      telegram: body.telegram
        ? {
            ...(db.settings?.telegram || {}),
            enabled: Boolean(body.telegram.enabled),
            botToken:
              body.telegram.botToken === '••••••••'
                ? db.settings?.telegram?.botToken || ''
                : String(body.telegram.botToken || '').trim(),
            chatIds: String(body.telegram.chatIds || '').trim(),
            notifyPayments: body.telegram.notifyPayments !== false,
            notifySignups: body.telegram.notifySignups !== false,
            notifyElections: body.telegram.notifyElections !== false,
          }
        : db.settings?.telegram || {},
      sponsorBanner: body.sponsorBanner
        ? {
            enabled: Boolean(body.sponsorBanner.enabled),
            tag: String(body.sponsorBanner.tag || 'CAMPUS SPONSOR').trim(),
            title: String(body.sponsorBanner.title || '').trim(),
            subtitle: String(body.sponsorBanner.subtitle || '').trim(),
            ctaText: String(body.sponsorBanner.ctaText || 'Check Offer').trim(),
            url: String(body.sponsorBanner.url || '').trim(),
            clicks: Number(db.settings?.sponsorBanner?.clicks || 0),
          }
        : db.settings?.sponsorBanner || { enabled: false, clicks: 0 },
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
      if (target) {
        if (payment.plan === 'budget_reset') {
          const nowIso = new Date().toISOString();
          target.lastBudgetResetAt = nowIso;
          if (target.appState && typeof target.appState === 'object') {
            target.appState.expenses = [];
            target.appState.updatedAt = nowIso;
          }
        } else {
          target.isPro = true;
          if (payment.plan === 'pro_plus') {
            target.isProPlus = true;
            target.tier = 'pro_plus';
          } else if (target.tier !== 'pro_plus') {
            target.tier = 'pro';
          }
        }
      }
    }
    saveLocalDb(db);
    return { payment };
  }

  const tierMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/tier$/);
  if (tierMatch) {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    const target = db.users.find((u) => u.id === tierMatch[1] && u.role !== 'admin');
    if (!target) throw new Error('Customer not found');
    const tier = ['free', 'pro', 'pro_plus'].includes(body.tier) ? body.tier : 'free';
    target.tier = tier;
    target.isPro = tier === 'pro' || tier === 'pro_plus';
    target.isProPlus = tier === 'pro_plus';
    saveLocalDb(db);
    return { user: sanitize(target) };
  }

  if (path === '/api/buzz') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const confessions = (db.confessions || [])
      .map((c) => ({
        id: c.id,
        college: c.college,
        tag: c.tag,
        text: c.text,
        alias: c.alias,
        isHighlighted: Boolean(c.isHighlighted),
        highlightPending: Boolean(c.highlightPending),
        likes: Number(c.likes || 0),
        likedByMe: Boolean(c.likedByUserIds?.includes(user.id)),
        createdAt: c.createdAt,
      }))
      .sort((a, b) =>
        a.isHighlighted !== b.isHighlighted
          ? a.isHighlighted
            ? -1
            : 1
          : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    const customers = (db.users || []).filter((u) => u.role !== 'admin').map(sanitize);
    const topSavers = [...customers]
      .sort((a, b) => b.streakDays * 100 + b.xp - (a.streakDays * 100 + a.xp))
      .slice(0, 10)
      .map((u, i) => ({
        rank: i + 1,
        id: u.id,
        name: u.name,
        college: u.college || 'Campus Bro',
        streakDays: u.streakDays || 0,
        xp: u.xp || 0,
        isPro: u.isPro,
      }));
    const topReferrers = [...customers]
      .sort((a, b) => (b.referralCount || 0) - (a.referralCount || 0))
      .slice(0, 10)
      .map((u, i) => ({
        rank: i + 1,
        id: u.id,
        name: u.name,
        college: u.college || 'Campus Bro',
        referralCount: u.referralCount || 0,
      }));
    const funContest = (db.elections || []).find(
      (e) =>
        e.kind === 'fun' &&
        !e.winner &&
        (user.role === 'admin' ||
          e.createdById === user.id ||
          e.joinedByUserIds?.includes(user.id) ||
          e.votedUserIds?.includes(user.id))
    );
    const topKings = (funContest?.candidates || [])
      .slice()
      .sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0))
      .slice(0, 5);
    return { confessions, leaderboard: { topSavers, topReferrers, topKings } };
  }

  if (path === '/api/buzz/confess') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const text = String(body.text || '').trim();
    if (text.length < 8) throw new Error('Confession kam se kam 8 characters ka likhein.');
    const animals = ['Panda', 'Tiger', 'Owl', 'Fox', 'Wolf', 'Falcon'];
    const alias = `Anonymous ${animals[Math.floor(Math.random() * animals.length)]} #${Math.floor(10 + Math.random() * 89)}`;
    const item = {
      id: `conf-${Date.now()}`,
      college: String(body.college || user.college || 'Campus Buzz').trim(),
      tag: String(body.tag || 'Secret 🤫').trim(),
      text: text.slice(0, 320),
      alias,
      authorId: user.id,
      isHighlighted: false,
      highlightPending: false,
      likes: 0,
      likedByUserIds: [],
      createdAt: new Date().toISOString(),
    };
    db.confessions = db.confessions || [];
    db.confessions.unshift(item);
    saveLocalDb(db);
    return { confession: { ...item, likedByMe: false } };
  }

  const buzzLikeMatch = path.match(/^\/api\/buzz\/([^/]+)\/like$/);
  if (buzzLikeMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const item = (db.confessions || []).find((c) => c.id === buzzLikeMatch[1]);
    if (!item) throw new Error('Confession not found');
    item.likedByUserIds = item.likedByUserIds || [];
    if (item.likedByUserIds.includes(user.id)) {
      item.likedByUserIds = item.likedByUserIds.filter((id) => id !== user.id);
      item.likes = Math.max(0, Number(item.likes || 0) - 1);
    } else {
      item.likedByUserIds.push(user.id);
      item.likes = Number(item.likes || 0) + 1;
    }
    saveLocalDb(db);
    return { likes: item.likes, likedByMe: item.likedByUserIds.includes(user.id) };
  }

  const buzzHighlightMatch = path.match(/^\/api\/buzz\/([^/]+)\/highlight$/);
  if (buzzHighlightMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const item = (db.confessions || []).find((c) => c.id === buzzHighlightMatch[1]);
    if (!item) throw new Error('Confession not found');
    if (user.role === 'admin') {
      item.isHighlighted = !item.isHighlighted;
      item.highlightPending = false;
    } else {
      item.highlightPending = true;
    }
    saveLocalDb(db);
    return { isHighlighted: Boolean(item.isHighlighted), highlightPending: Boolean(item.highlightPending) };
  }

  const adminBuzzDelMatch = path.match(/^\/api\/admin\/buzz\/([^/]+)$/);
  if (adminBuzzDelMatch) {
    const user = getLocalSessionUser(db);
    if (!user || user.role !== 'admin') throw new Error('Admin access required');
    db.confessions = (db.confessions || []).filter((c) => c.id !== adminBuzzDelMatch[1]);
    saveLocalDb(db);
    return { ok: true };
  }

  if (path === '/api/rooms' && (!options.method || options.method === 'GET')) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const myRooms = (db.rooms || []).filter((r) => r.members?.some((m) => m.id === user.id));
    return { rooms: myRooms };
  }

  if (path === '/api/rooms' && options.method === 'POST') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const name = String(body.name || '').trim();
    if (!name) throw new Error('Room / Group naam daalein!');
    const code = 'ROOM' + Math.random().toString(16).slice(2, 6).toUpperCase();
    const room = {
      id: `room-${Date.now()}`,
      code,
      name,
      members: [{ id: user.id, name: user.name }],
      expenses: [],
      createdAt: new Date().toISOString(),
    };
    db.rooms = db.rooms || [];
    db.rooms.unshift(room);
    saveLocalDb(db);
    return { room };
  }

  if (path === '/api/rooms/join') {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const code = String(body.code || '').trim().toUpperCase();
    const room = (db.rooms || []).find((r) => r.code.toUpperCase() === code);
    if (!room) throw new Error(`Room code "${code}" nahi mila!`);
    if (!room.members.some((m) => m.id === user.id)) {
      room.members.push({ id: user.id, name: user.name });
      saveLocalDb(db);
    }
    return { room };
  }

  const roomExpMatch = path.match(/^\/api\/rooms\/([^/]+)\/expenses$/);
  if (roomExpMatch) {
    const user = getLocalSessionUser(db);
    if (!user) throw new Error('Login required');
    const room = (db.rooms || []).find((r) => r.id === roomExpMatch[1]);
    if (!room) throw new Error('Room not found');
    const title = String(body.title || '').trim();
    const amount = Number(body.amount);
    if (!title || !amount || amount <= 0) throw new Error('Expense title aur valid amount daalein!');
    if (!room.members.some((m) => m.id === user.id)) {
      room.members.push({ id: user.id, name: user.name });
    }
    room.expenses.unshift({
      id: `rexp-${Date.now()}`,
      title,
      amount: Math.round(amount),
      paidById: user.id,
      paidByName: user.name,
      createdAt: new Date().toISOString(),
    });
    saveLocalDb(db);
    return { room };
  }

  if (path === '/api/rupeo/create-order' || path === '/api/rupeo/check-order' || path === '/api/admin/test-rupeo') {
    throw new Error('Rupeo live gateway link ke liye live Node server URL zaroori hai.');
  }

  if (path === '/api/admin/telegram/test' || path === '/api/admin/telegram/detect') {
    throw new Error('Telegram alerts test/detect karne ke liye live server ya Supabase cloud connected hona chahiye.');
  }

  throw new Error('Route not found');
}

async function request(path, options = {}) {
  if (isStandaloneMode()) {
    return localRequest(path, options);
  }
  const baseUrl = getCloudUrl();
  const fullUrl = baseUrl ? `${baseUrl}${path}` : path;
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    'X-Device-Id': getDeviceId(),
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let res;
  try {
    res = await fetch(fullUrl, {
      ...options,
      headers,
      signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
    });
  } catch {
    throw new Error('Internet check karein — BroCheck Cloud Server se connect nahi ho paya.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getConfig: () => request('/api/config'),
  getDeals: () => request('/api/deals'),
  trackDealClick: (id) => request(`/api/deals/${id}/click`, { method: 'POST' }),
  trackSponsorClick: () => request('/api/sponsor/click', { method: 'POST' }),
  addAdminDeal: (payload) =>
    request('/api/admin/deals', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAdminDeal: (id) => request(`/api/admin/deals/${id}`, { method: 'DELETE' }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  forgotPassword: (email) =>
    request('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (payload) =>
    request('/api/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  changePassword: (payload) =>
    request('/api/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),
  updateProfile: (payload) =>
    request('/api/auth/profile', { method: 'POST', body: JSON.stringify(payload) }),
  saveUserState: (payload) =>
    request('/api/auth/state', { method: 'POST', body: JSON.stringify(payload) }),
  submitPayment: (payload) =>
    request('/api/payments/submit', { method: 'POST', body: JSON.stringify(payload) }),
  myPayments: () => request('/api/payments/my'),
  getElections: () => request('/api/elections'),
  findElectionByCode: (code) => request(`/api/elections/code/${encodeURIComponent(code)}`),
  createElection: (payload) =>
    request('/api/elections', { method: 'POST', body: JSON.stringify(payload) }),
  submitNomination: (electionId, payload) =>
    request(`/api/elections/${electionId}/nominate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitSuperVote: (electionId, payload) =>
    request(`/api/elections/${electionId}/super-vote`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  castVote: (electionId, candidateId, rollNo = '') =>
    request(`/api/elections/${electionId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ candidateId, rollNo, deviceId: getDeviceId() }),
    }),
  toggleElection: (electionId) =>
    request(`/api/elections/${electionId}/toggle`, { method: 'POST' }),
  adminOverview: () => request('/api/admin/overview'),
  updateAdminSettings: (payload) =>
    request('/api/admin/settings', { method: 'POST', body: JSON.stringify(payload) }),
  testAdminEmail: (to) =>
    request('/api/admin/test-email', { method: 'POST', body: JSON.stringify({ to }) }),
  testAutoVerify: (payload) =>
    request('/api/admin/test-autoverify', { method: 'POST', body: JSON.stringify(payload) }),
  testRupeoConnection: (payload) =>
    request('/api/admin/test-rupeo', { method: 'POST', body: JSON.stringify(payload) }),
  testTelegramAlert: (payload) =>
    request('/api/admin/telegram/test', { method: 'POST', body: JSON.stringify(payload || {}) }),
  detectTelegramChats: (payload) =>
    request('/api/admin/telegram/detect', { method: 'POST', body: JSON.stringify(payload || {}) }),
  createRupeoOrder: (payload) =>
    request('/api/rupeo/create-order', { method: 'POST', body: JSON.stringify(payload) }),
  checkRupeoOrder: (payload) =>
    request('/api/rupeo/check-order', { method: 'POST', body: JSON.stringify(payload) }),
  reviewPayment: (id, action) =>
    request(`/api/admin/payments/${id}`, { method: 'POST', body: JSON.stringify({ action }) }),
  reviewNomination: (id, action) =>
    request(`/api/admin/nominations/${id}`, { method: 'POST', body: JSON.stringify({ action }) }),
  reviewSuperVote: (id, action) =>
    request(`/api/admin/super-votes/${id}`, { method: 'POST', body: JSON.stringify({ action }) }),
  setUserTier: (id, tier) =>
    request(`/api/admin/users/${id}/tier`, { method: 'POST', body: JSON.stringify({ tier }) }),
  getBuzz: () => request('/api/buzz'),
  postConfession: (payload) =>
    request('/api/buzz/confess', { method: 'POST', body: JSON.stringify(payload) }),
  toggleBuzzLike: (id) => request(`/api/buzz/${id}/like`, { method: 'POST' }),
  highlightBuzz: (id) => request(`/api/buzz/${id}/highlight`, { method: 'POST' }),
  deleteBuzz: (id) => request(`/api/admin/buzz/${id}`, { method: 'DELETE' }),
  getRooms: () => request('/api/rooms'),
  createRoom: (name) => request('/api/rooms', { method: 'POST', body: JSON.stringify({ name }) }),
  joinRoom: (code) => request('/api/rooms/join', { method: 'POST', body: JSON.stringify({ code }) }),
  addRoomExpense: (roomId, payload) =>
    request(`/api/rooms/${roomId}/expenses`, { method: 'POST', body: JSON.stringify(payload) }),
};
