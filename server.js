import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  initDb,
  getStorageMode,
  readDb,
  writeDb,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  hashOtp,
  verifyOtpHash,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_RATE_WINDOW_MS,
  OTP_MAX_REQUESTS_PER_WINDOW,
  sanitizeUser,
  sanitizeElectionForUser,
  getNextDayElevenWindow,
  computeWinner,
  generateReferralCode,
} from './server/store.js';
import { sendOtpEmail } from './server/mailer.js';
import { testRupeoConnection, createRupeoOrder, checkRupeoOrder } from './server/rupeo.js';
import { sendTelegramAlert, detectTelegramChats, escapeHtml } from './server/telegram.js';

function getPublicSettings(settings = {}) {
  const { mail, autoVerify, rupeo, telegram, ...publicSettings } = settings || {};
  const rupeoEnabled = Boolean(rupeo?.enabled && rupeo?.baseUrl && rupeo?.apiKey && rupeo?.apiSecret);
  return { ...publicSettings, rupeoEnabled };
}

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
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Device-Id',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2 * 1024 * 1024) {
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
  const user = db.users.find((u) => u.id === decoded.id) || null;
  if (!user || decoded.role !== user.role) return null;
  return user;
}

function getDeviceId(req, body = {}) {
  return String(req.headers['x-device-id'] || body.deviceId || '').trim();
}

function generateJoinCode() {
  return 'BC' + crypto.randomBytes(2).toString('hex').toUpperCase();
}

function sanitizePhotoUrl(raw) {
  const val = String(raw || '').trim();
  if (!val || val.length > 220000) return '';
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) return val;
  if (/^https:\/\/.+/i.test(val)) return val;
  return '';
}

function parseUpiNotification(title = '', text = '') {
  const combined = `${title} ${text}`;
  const amtMatch = combined.match(/(?:₹|rs\.?|inr)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  const amount = amtMatch ? Math.round(Number(amtMatch[1].replace(/,/g, ''))) : 0;
  const utrMatch = combined.match(/\b(\d{12})\b/);
  const utr = utrMatch ? utrMatch[1] : '';
  return { amount, utr, combined: combined.slice(0, 240) };
}

function applyApprovedPayment(targetUser, payment) {
  if (!targetUser || !payment) return;
  if (payment.plan === 'budget_reset') {
    const nowIso = new Date().toISOString();
    targetUser.lastBudgetResetAt = nowIso;
    if (targetUser.appState && typeof targetUser.appState === 'object') {
      targetUser.appState.expenses = [];
      targetUser.appState.updatedAt = nowIso;
    }
    return;
  }
  targetUser.isPro = true;
  if (payment.plan === 'pro_plus') {
    targetUser.isProPlus = true;
    targetUser.tier = 'pro_plus';
  } else if (targetUser.tier !== 'pro_plus') {
    targetUser.tier = 'pro';
  }
}

function autoMatchAndApprove(db, { amount, utr, rawText }) {
  const now = Date.now();
  const maxAgeMs = 45 * 60 * 1000;

  const isRecent = (iso) => now - new Date(iso || 0).getTime() <= maxAgeMs;

  // 1. Exact UTR match first across payments, nominations, and superVotes
  if (utr) {
    const pay = (db.payments || []).find((p) => p.status === 'pending' && p.utr === utr);
    if (pay) {
      pay.status = 'approved';
      pay.autoVerified = true;
      pay.reviewedAt = new Date().toISOString();
      const target = db.users.find((u) => u.id === pay.userId);
      applyApprovedPayment(target, pay);
      return { matched: true, kind: pay.plan === 'budget_reset' ? 'budget_reset' : 'subscription', id: pay.id, amount: pay.amount, label: `${pay.userName} (${pay.plan})` };
    }

    const nom = (db.nominations || []).find((n) => n.status === 'pending' && n.utr === utr);
    if (nom) {
      nom.status = 'approved';
      nom.autoVerified = true;
      nom.reviewedAt = new Date().toISOString();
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
      return { matched: true, kind: 'nomination', id: nom.id, amount: nom.amount, label: `${nom.candidateName} (Candidate)` };
    }

    const sv = (db.superVotes || []).find((s) => s.status === 'pending' && s.utr === utr);
    if (sv) {
      sv.status = 'approved';
      sv.autoVerified = true;
      sv.reviewedAt = new Date().toISOString();
      const elec = (db.elections || []).find((e) => e.id === sv.electionId);
      const cand = elec?.candidates?.find((c) => c.id === sv.candidateId);
      if (cand) {
        cand.votes = Number(cand.votes || 0) + Number(sv.boostVotes || 5);
        cand.superVotes = Number(cand.superVotes || 0) + 1;
      }
      return { matched: true, kind: 'super_vote', id: sv.id, amount: sv.amount, label: `+5 Votes to ${sv.candidateName}` };
    }
  }

  // 2. Fallback: exact amount match on single/latest recent pending order (e.g. GPay notification without UTR)
  if (amount > 0) {
    const recentPay = (db.payments || []).find(
      (p) => p.status === 'pending' && Number(p.amount) === amount && isRecent(p.createdAt)
    );
    if (recentPay) {
      recentPay.status = 'approved';
      recentPay.autoVerified = true;
      recentPay.reviewedAt = new Date().toISOString();
      const target = db.users.find((u) => u.id === recentPay.userId);
      applyApprovedPayment(target, recentPay);
      return { matched: true, kind: recentPay.plan === 'budget_reset' ? 'budget_reset' : 'subscription', id: recentPay.id, amount, label: `${recentPay.userName} (${recentPay.plan})` };
    }

    const recentNom = (db.nominations || []).find(
      (n) => n.status === 'pending' && Number(n.amount) === amount && isRecent(n.createdAt)
    );
    if (recentNom) {
      recentNom.status = 'approved';
      recentNom.autoVerified = true;
      recentNom.reviewedAt = new Date().toISOString();
      const elec = (db.elections || []).find((e) => e.id === recentNom.electionId);
      if (elec && !elec.candidates.some((c) => c.nominationId === recentNom.id)) {
        elec.candidates.push({
          id: `cand-${Date.now()}`,
          nominationId: recentNom.id,
          name: recentNom.candidateName,
          badge: recentNom.badge,
          tagline: recentNom.tagline,
          emoji: recentNom.emoji || '🎓',
          symbolName: recentNom.symbolName || '',
          photoUrl: recentNom.photoUrl || '',
          votes: 0,
        });
      }
      return { matched: true, kind: 'nomination', id: recentNom.id, amount, label: `${recentNom.candidateName} (Candidate)` };
    }

    const recentSv = (db.superVotes || []).find(
      (s) => s.status === 'pending' && Number(s.amount) === amount && isRecent(s.createdAt)
    );
    if (recentSv) {
      recentSv.status = 'approved';
      recentSv.autoVerified = true;
      recentSv.reviewedAt = new Date().toISOString();
      const elec = (db.elections || []).find((e) => e.id === recentSv.electionId);
      const cand = elec?.candidates?.find((c) => c.id === recentSv.candidateId);
      if (cand) {
        cand.votes = Number(cand.votes || 0) + Number(recentSv.boostVotes || 5);
        cand.superVotes = Number(cand.superVotes || 0) + 1;
      }
      return { matched: true, kind: 'super_vote', id: recentSv.id, amount, label: `+5 Votes to ${recentSv.candidateName}` };
    }
  }

  return { matched: false, amount, utr, rawText };
}

async function handleApi(req, res, pathname) {
  const db = readDb();

  // #1 & #4: Campus Buzz (Anonymous Confessions) + College Leaderboard
  if (req.method === 'GET' && pathname === '/api/buzz') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });

    const confessions = (db.confessions || []).map((c) => ({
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
    }));

    // Sort highlighted first, then newest
    confessions.sort((a, b) => {
      if (a.isHighlighted !== b.isHighlighted) return a.isHighlighted ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const customers = (db.users || []).filter((u) => u.role !== 'admin').map(sanitizeUser);
    const topSavers = [...customers]
      .sort((a, b) => (b.streakDays * 100 + b.xp) - (a.streakDays * 100 + a.xp))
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

    return sendJson(res, 200, {
      confessions,
      leaderboard: { topSavers, topReferrers, topKings },
    });
  }

  if (req.method === 'POST' && pathname === '/api/buzz/confess') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const body = await readBody(req);
    const text = String(body.text || '').trim();
    const tag = String(body.tag || 'Secret 🤫').trim();
    const college = String(body.college || user.college || 'Campus Buzz').trim();
    if (text.length < 8) {
      return sendJson(res, 400, { error: 'Confession kam se kam 8 characters ka likhein.' });
    }
    const animals = ['Panda', 'Tiger', 'Owl', 'Fox', 'Wolf', 'Falcon'];
    const alias = `Anonymous ${animals[Math.floor(Math.random() * animals.length)]} #${Math.floor(10 + Math.random() * 89)}`;
    const item = {
      id: `conf-${Date.now()}`,
      college,
      tag,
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
    writeDb(db);
    return sendJson(res, 201, {
      confession: {
        id: item.id,
        college: item.college,
        tag: item.tag,
        text: item.text,
        alias: item.alias,
        isHighlighted: false,
        likes: 0,
        likedByMe: false,
        createdAt: item.createdAt,
      },
    });
  }

  const buzzLikeMatch = pathname.match(/^\/api\/buzz\/([^/]+)\/like$/);
  if (req.method === 'POST' && buzzLikeMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const item = (db.confessions || []).find((c) => c.id === buzzLikeMatch[1]);
    if (!item) return sendJson(res, 404, { error: 'Confession not found' });
    item.likedByUserIds = item.likedByUserIds || [];
    if (item.likedByUserIds.includes(user.id)) {
      item.likedByUserIds = item.likedByUserIds.filter((id) => id !== user.id);
      item.likes = Math.max(0, Number(item.likes || 0) - 1);
    } else {
      item.likedByUserIds.push(user.id);
      item.likes = Number(item.likes || 0) + 1;
    }
    writeDb(db);
    return sendJson(res, 200, { likes: item.likes, likedByMe: item.likedByUserIds.includes(user.id) });
  }

  const buzzHighlightMatch = pathname.match(/^\/api\/buzz\/([^/]+)\/highlight$/);
  if (req.method === 'POST' && buzzHighlightMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const item = (db.confessions || []).find((c) => c.id === buzzHighlightMatch[1]);
    if (!item) return sendJson(res, 404, { error: 'Confession not found' });
    if (user.role === 'admin') {
      item.isHighlighted = !item.isHighlighted;
      item.highlightPending = false;
    } else {
      item.highlightPending = true;
    }
    writeDb(db);
    return sendJson(res, 200, {
      isHighlighted: Boolean(item.isHighlighted),
      highlightPending: Boolean(item.highlightPending),
    });
  }

  const adminBuzzDelMatch = pathname.match(/^\/api\/admin\/buzz\/([^/]+)$/);
  if (req.method === 'DELETE' && adminBuzzDelMatch) {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    db.confessions = (db.confessions || []).filter((c) => c.id !== adminBuzzDelMatch[1]);
    writeDb(db);
    return sendJson(res, 200, { ok: true });
  }

  // #2: Shared Hostel / Roommate Khata Rooms (Only rooms user created or joined)
  if (req.method === 'GET' && pathname === '/api/rooms') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const myRooms = (db.rooms || []).filter((r) => r.members?.some((m) => m.id === user.id));
    return sendJson(res, 200, { rooms: myRooms });
  }

  if (req.method === 'POST' && pathname === '/api/rooms') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    if (!name) return sendJson(res, 400, { error: 'Room / Group naam daalein!' });
    const code = 'ROOM' + crypto.randomBytes(2).toString('hex').toUpperCase();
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
    writeDb(db);
    return sendJson(res, 201, { room });
  }

  if (req.method === 'POST' && pathname === '/api/rooms/join') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const body = await readBody(req);
    const code = String(body.code || '').trim().toUpperCase();
    const room = (db.rooms || []).find((r) => r.code.toUpperCase() === code);
    if (!room) return sendJson(res, 404, { error: `Room code "${code}" nahi mila!` });
    room.members = room.members || [];
    if (!room.members.some((m) => m.id === user.id)) {
      room.members.push({ id: user.id, name: user.name });
      writeDb(db);
    }
    return sendJson(res, 200, { room });
  }

  const roomExpMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/expenses$/);
  if (req.method === 'POST' && roomExpMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const room = (db.rooms || []).find((r) => r.id === roomExpMatch[1]);
    if (!room) return sendJson(res, 404, { error: 'Room not found' });
    const body = await readBody(req);
    const title = String(body.title || '').trim();
    const amount = Number(body.amount);
    if (!title || !amount || amount <= 0) {
      return sendJson(res, 400, { error: 'Expense title aur valid amount daalein!' });
    }
    room.members = room.members || [];
    if (!room.members.some((m) => m.id === user.id)) {
      room.members.push({ id: user.id, name: user.name });
    }
    room.expenses = room.expenses || [];
    room.expenses.unshift({
      id: `rexp-${Date.now()}`,
      title,
      amount: Math.round(amount),
      paidById: user.id,
      paidByName: user.name,
      createdAt: new Date().toISOString(),
    });
    writeDb(db);
    return sendJson(res, 201, { room });
  }

  // Health check for Render / Railway / UptimeRobot
  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'brocheck',
      storage: getStorageMode(),
      time: new Date().toISOString(),
    });
  }

  // Rupeo Auto-Verify Compatible Endpoints (/api/v1/accounts & /api/v1/notify-payment)
  if (req.method === 'GET' && pathname === '/api/v1/accounts') {
    const key = String(req.headers['x-api-key'] || '');
    const sec = String(req.headers['x-api-secret'] || '');
    const av = db.settings?.autoVerify || {};
    if (!av.enabled || key !== av.apiKey || sec !== av.apiSecret) {
      return sendJson(res, 401, { error: 'Invalid Auto-Verify API Key or Secret' });
    }
    return sendJson(res, 200, {
      data: [{ id: 'bc-upi-1', upi_id: db.settings.merchantUpiId, name: db.settings.merchantName }],
    });
  }

  if (req.method === 'POST' && pathname === '/api/v1/notify-payment') {
    const key = String(req.headers['x-api-key'] || '');
    const sec = String(req.headers['x-api-secret'] || '');
    const av = db.settings?.autoVerify || {};
    if (!av.enabled || key !== av.apiKey || sec !== av.apiSecret) {
      return sendJson(res, 401, { error: 'Invalid Auto-Verify API Key or Secret' });
    }
    const body = await readBody(req);
    const parsed = parseUpiNotification(body.title, body.text);
    const result = autoMatchAndApprove(db, {
      amount: Number(body.amount) || parsed.amount,
      utr: String(body.utr || parsed.utr || ''),
      rawText: parsed.combined,
    });
    db.autoVerifyLogs = db.autoVerifyLogs || [];
    db.autoVerifyLogs.unshift({
      id: `av-${Date.now()}`,
      amount: result.amount || parsed.amount,
      utr: parsed.utr || body.utr || '',
      matched: result.matched,
      summary: result.matched ? `Auto-Approved: ${result.label}` : `Logged (No matching pending order)`,
      createdAt: new Date().toISOString(),
    });
    db.autoVerifyLogs = db.autoVerifyLogs.slice(0, 15);
    writeDb(db);
    if (result.matched) {
      sendTelegramAlert(
        db.settings?.telegram,
        `⚡ <b>Auto-Verified UPI Payment!</b>\nType: <b>${escapeHtml(result.kind)}</b>\nDetails: ${escapeHtml(result.label)}\nAmount: <b>₹${result.amount}</b>\nUTR: <code>${escapeHtml(parsed.utr || body.utr || 'auto')}</code>`,
        { eventType: 'payment' }
      ).catch(() => {});
    }
    return sendJson(res, 200, { ok: true, ...result });
  }

  // Public config (Merchant UPI + Pro & Premium+ pricing, never exposes SMTP/API secrets)
  if (req.method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, {
      settings: getPublicSettings(db.settings),
      affiliateDeals: db.affiliateDeals || [],
    });
  }

  // Affiliate Deals: Public list & click tracking
  if (req.method === 'GET' && pathname === '/api/deals') {
    return sendJson(res, 200, {
      deals: db.affiliateDeals || [],
      sponsorBanner: db.settings?.sponsorBanner || { enabled: false },
    });
  }

  const dealClickMatch = pathname.match(/^\/api\/deals\/([^/]+)\/click$/);
  if (req.method === 'POST' && dealClickMatch) {
    const deal = (db.affiliateDeals || []).find((d) => d.id === dealClickMatch[1]);
    if (!deal) return sendJson(res, 404, { error: 'Deal not found' });
    deal.clicks = Number(deal.clicks || 0) + 1;
    writeDb(db);
    return sendJson(res, 200, { clicks: deal.clicks, url: deal.url });
  }

  if (req.method === 'POST' && pathname === '/api/sponsor/click') {
    if (db.settings?.sponsorBanner) {
      db.settings.sponsorBanner.clicks = Number(db.settings.sponsorBanner.clicks || 0) + 1;
      writeDb(db);
    }
    return sendJson(res, 200, { clicks: Number(db.settings?.sponsorBanner?.clicks || 0) });
  }

  // Admin: Add / Delete Affiliate Deals
  if (req.method === 'POST' && pathname === '/api/admin/deals') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    const body = await readBody(req);
    const brand = String(body.brand || '').trim();
    const offer = String(body.offer || '').trim();
    const url = String(body.url || '').trim();
    const code = String(body.code || '').trim().toUpperCase();
    const badge = String(body.badge || 'Affiliate').trim();
    if (!brand || !offer || !/^https?:\/\//i.test(url)) {
      return sendJson(res, 400, { error: 'Brand, Offer aur valid https:// Affiliate Link daalein.' });
    }
    db.affiliateDeals = db.affiliateDeals || [];
    const deal = {
      id: `deal-${Date.now()}`,
      brand,
      offer,
      code,
      badge,
      url,
      clicks: 0,
      createdAt: new Date().toISOString(),
    };
    db.affiliateDeals.unshift(deal);
    writeDb(db);
    return sendJson(res, 201, { deal, deals: db.affiliateDeals });
  }

  const adminDealDelMatch = pathname.match(/^\/api\/admin\/deals\/([^/]+)$/);
  if (req.method === 'DELETE' && adminDealDelMatch) {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    db.affiliateDeals = (db.affiliateDeals || []).filter((d) => d.id !== adminDealDelMatch[1]);
    writeDb(db);
    return sendJson(res, 200, { ok: true, deals: db.affiliateDeals });
  }

  // Rupeo Gateway: Create Live Order (Subscription, Candidate Nomination, or Super-Vote)
  if (req.method === 'POST' && pathname === '/api/rupeo/create-order') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const rupeo = db.settings?.rupeo;
    if (!rupeo?.enabled || !rupeo?.baseUrl || !rupeo?.apiKey || !rupeo?.apiSecret) {
      return sendJson(res, 400, { error: 'Rupeo Gateway abhi Admin panel mein link nahi hai.' });
    }

    const body = await readBody(req);
    const kind = body.kind || 'subscription';
    const clientOrderId = `BC_${Date.now()}`;
    let amount = db.settings.proPriceMonthly || 29;
    let note = 'BroCheck Pro';
    let localRecord = null;

    if (kind === 'subscription' || kind === 'budget_reset') {
      const plan =
        kind === 'budget_reset'
          ? 'budget_reset'
          : body.plan === 'pro_plus'
            ? 'pro_plus'
            : body.plan === 'quarterly'
              ? 'quarterly'
              : 'monthly';
      amount =
        plan === 'budget_reset'
          ? db.settings.budgetResetPrice || 18
          : plan === 'pro_plus'
            ? db.settings.proPlusPrice || 499
            : plan === 'quarterly'
              ? db.settings.proPriceQuarterly
              : db.settings.proPriceMonthly;
      note = plan === 'budget_reset' ? 'BroCheck Reset Used' : `BroCheck ${plan}`;
      localRecord = {
        id: `pay-${Date.now()}`,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        plan,
        amount,
        utr: clientOrderId,
        rupeoOrderId: '',
        paidToUpi: db.settings.merchantUpiId,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
    } else if (kind === 'nomination') {
      const election = (db.elections || []).find((e) => e.id === body.electionId);
      if (!election || !election.isOpen) return sendJson(res, 400, { error: 'Election available nahi hai.' });
      amount = db.settings.proPlusPrice || 499;
      note = `Candidate ${election.joinCode}`;
      localRecord = {
        id: `nom-${Date.now()}`,
        electionId: election.id,
        electionTitle: election.title,
        userId: user.id,
        userEmail: user.email,
        candidateName: String(body.name || user.name).trim(),
        badge: String(body.badge || 'Candidate').trim(),
        tagline: String(body.tagline || 'Vote for positive campus change!').trim(),
        emoji: String(body.emoji || '🎓').trim(),
        symbolName: String(body.symbolName || '').trim(),
        photoUrl: sanitizePhotoUrl(body.photoUrl),
        amount,
        utr: clientOrderId,
        rupeoOrderId: '',
        paidToUpi: db.settings.merchantUpiId,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
    } else if (kind === 'super_vote') {
      const election = (db.elections || []).find((e) => e.id === body.electionId);
      const cand = election?.candidates?.find((c) => c.id === body.candidateId);
      if (!election || !cand || !election.isOpen) {
        return sendJson(res, 400, { error: 'Contest ya contender available nahi hai.' });
      }
      amount = db.settings.superVotePrice || 10;
      note = `SuperVote ${cand.name.slice(0, 15)}`;
      localRecord = {
        id: `sv-${Date.now()}`,
        electionId: election.id,
        electionTitle: election.title,
        candidateId: cand.id,
        candidateName: cand.name,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        amount,
        boostVotes: 5,
        utr: clientOrderId,
        rupeoOrderId: '',
        paidToUpi: db.settings.merchantUpiId,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
    }

    const order = await createRupeoOrder(rupeo, {
      amount,
      client_order_id: clientOrderId,
      customer_name: user.name,
      customer_email: user.email,
      note: note.slice(0, 50),
    });

    localRecord.rupeoOrderId = order.order_id || clientOrderId;
    if (order.utr) localRecord.utr = order.utr;

    if (kind === 'subscription') {
      db.payments.unshift(localRecord);
    } else if (kind === 'nomination') {
      db.nominations = db.nominations || [];
      db.nominations.unshift(localRecord);
    } else if (kind === 'super_vote') {
      db.superVotes = db.superVotes || [];
      db.superVotes.unshift(localRecord);
    }
    writeDb(db);

    return sendJson(res, 201, {
      kind,
      recordId: localRecord.id,
      order,
    });
  }

  // Rupeo Gateway: Check Order Status & Auto-Unlock on 'paid'
  if (req.method === 'POST' && pathname === '/api/rupeo/check-order') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const rupeo = db.settings?.rupeo;
    if (!rupeo?.enabled) return sendJson(res, 400, { error: 'Rupeo not enabled' });

    const body = await readBody(req);
    const orderId = String(body.orderId || '');
    const order = await checkRupeoOrder(rupeo, orderId);

    const status = String(order.status || '').toLowerCase();
    let unlocked = false;
    if (status === 'paid' || status === 'success' || status === 'completed') {
      const pay = (db.payments || []).find((p) => p.rupeoOrderId === order.order_id || p.id === body.recordId);
      if (pay && pay.status !== 'approved') {
        pay.status = 'approved';
        pay.utr = order.utr || pay.utr;
        pay.autoVerified = true;
        pay.reviewedAt = new Date().toISOString();
        const target = db.users.find((u) => u.id === pay.userId);
        applyApprovedPayment(target, pay);
        unlocked = true;
      }

      const nom = (db.nominations || []).find((n) => n.rupeoOrderId === order.order_id || n.id === body.recordId);
      if (nom && nom.status !== 'approved') {
        nom.status = 'approved';
        nom.utr = order.utr || nom.utr;
        nom.autoVerified = true;
        nom.reviewedAt = new Date().toISOString();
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
        unlocked = true;
      }

      const sv = (db.superVotes || []).find((s) => s.rupeoOrderId === order.order_id || s.id === body.recordId);
      if (sv && sv.status !== 'approved') {
        sv.status = 'approved';
        sv.utr = order.utr || sv.utr;
        sv.autoVerified = true;
        sv.reviewedAt = new Date().toISOString();
        const elec = (db.elections || []).find((e) => e.id === sv.electionId);
        const cand = elec?.candidates?.find((c) => c.id === sv.candidateId);
        if (cand) {
          cand.votes = Number(cand.votes || 0) + Number(sv.boostVotes || 5);
          cand.superVotes = Number(cand.superVotes || 0) + 1;
        }
        unlocked = true;
      }
      if (unlocked) {
        writeDb(db);
        sendTelegramAlert(
          db.settings?.telegram,
          `⚡ <b>Rupeo Payment Verified!</b>\nUser: ${escapeHtml(user.name)} (${escapeHtml(user.email)})\nOrder: <code>${escapeHtml(orderId)}</code>\nAmount: <b>₹${Number(order.amount || 0)}</b>`,
          { eventType: 'payment' }
        ).catch(() => {});
      }
    }

    const freshUser = db.users.find((u) => u.id === user.id);
    return sendJson(res, 200, {
      order,
      paid: status === 'paid' || status === 'success' || status === 'completed',
      unlocked,
      user: sanitizeUser(freshUser),
    });
  }

  // Register Customer (supports optional referralCode)
  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const refInput = String(body.referralCode || '').trim().toUpperCase();
    const deviceId = getDeviceId(req, body);

    if (!name || !email.includes('@') || password.length < 6) {
      return sendJson(res, 400, { error: 'Valid name, email aur kam se kam 6-char password daalein.' });
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      return sendJson(res, 409, { error: 'Ye email already registered hai. Login karein!' });
    }

    let referrer = null;
    if (refInput) {
      referrer = db.users.find((u) => (u.referralCode || '').toUpperCase() === refInput) || null;
    }

    const newUser = {
      id: `usr-${Date.now()}`,
      name,
      email,
      role: 'customer',
      tier: 'free',
      isPro: false,
      isProPlus: false,
      deviceId: deviceId || null,
      referralCode: generateReferralCode(name, email),
      referralCount: 0,
      referredBy: referrer ? referrer.id : null,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    let referralRewarded = false;
    if (referrer && (!deviceId || referrer.deviceId !== deviceId)) {
      referrer.referralCount = Number(referrer.referralCount || 0) + 1;
      if (referrer.referralCount >= 3 && referrer.referralCount % 3 === 0) {
        const baseMs =
          referrer.proExpiresAt && new Date(referrer.proExpiresAt).getTime() > Date.now()
            ? new Date(referrer.proExpiresAt).getTime()
            : Date.now();
        referrer.proExpiresAt = new Date(baseMs + 7 * 24 * 60 * 60 * 1000).toISOString();
      }
      referralRewarded = true;
    }

    db.users.push(newUser);
    writeDb(db);

    sendTelegramAlert(
      db.settings?.telegram,
      `👤 <b>New Student Signup!</b>\nName: <b>${escapeHtml(name)}</b>\nEmail: <code>${escapeHtml(email)}</code>${referrer ? `\nReferred by: ${escapeHtml(referrer.name)}` : ''}`,
      { eventType: 'signup' }
    ).catch(() => {});

    const token = signToken({ id: newUser.id, role: newUser.role });
    return sendJson(res, 201, {
      token,
      user: sanitizeUser(newUser),
      appState: newUser.appState || null,
      settings: getPublicSettings(db.settings),
      referralRewarded,
    });
  }

  // Login (Admin or Customer)
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const expectedRole = body.role;

    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Email ya password galat hai!' });
    }
    if (expectedRole === 'admin' && user.role !== 'admin') {
      return sendJson(res, 403, { error: 'Ye account Admin nahi hai.' });
    }
    const deviceId = getDeviceId(req);
    if (deviceId && !user.deviceId) {
      user.deviceId = deviceId;
      writeDb(db);
    }

    const token = signToken({ id: user.id, role: user.role });
    return sendJson(res, 200, {
      token,
      user: sanitizeUser(user),
      appState: user.appState || null,
      settings: getPublicSettings(db.settings),
    });
  }

  // Current user session
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
    return sendJson(res, 200, {
      user: sanitizeUser(user),
      appState: user.appState || null,
      settings: getPublicSettings(db.settings),
    });
  }

  // Forgot Password: Request 6-digit Reset Code (Real Email via SMTP/Resend, salted hash, rate-limited)
  if (req.method === 'POST' && pathname === '/api/auth/forgot-password') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return sendJson(res, 400, { error: 'Valid registered email address daalein.' });
    }

    const now = Date.now();
    db.resetRateLimits = db.resetRateLimits || {};
    const rate = db.resetRateLimits[email] || { windowStart: now, count: 0, lastSentAt: 0 };

    if (rate.lastSentAt && now - rate.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - rate.lastSentAt)) / 1000);
      return sendJson(res, 429, {
        error: `Please ${waitSec} second baad naya reset code request karein.`,
      });
    }
    if (now - rate.windowStart >= OTP_RATE_WINDOW_MS) {
      rate.windowStart = now;
      rate.count = 0;
    }
    if (rate.count >= OTP_MAX_REQUESTS_PER_WINDOW) {
      return sendJson(res, 429, {
        error: 'Bahut zyada OTP requests ho gayi hain. 15 minute baad dobara try karein.',
      });
    }

    rate.count += 1;
    rate.lastSentAt = now;
    db.resetRateLimits[email] = rate;

    const mailCfg = db.settings?.mail || {};
    const hasEmailProvider = Boolean(
      process.env.RESEND_API_KEY ||
        mailCfg.resendApiKey ||
        ((process.env.SMTP_HOST || mailCfg.smtpHost) &&
          (process.env.SMTP_USER || mailCfg.smtpUser) &&
          (process.env.SMTP_PASS || mailCfg.smtpPass))
    );
    if (!hasEmailProvider) {
      writeDb(db);
      return sendJson(res, 503, {
        error: 'Password reset email service configured nahi hai. Admin se contact karein.',
      });
    }

    const genericOkMsg =
      'Agar ye email registered hai, to 6-digit reset code bhej diya gaya hai. Inbox ya Spam check karein.';
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      writeDb(db);
      return sendJson(res, 200, { message: genericOkMsg, emailSent: true });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const { salt, otpHash } = hashOtp(email, otp);
    db.resetTokens = db.resetTokens || {};
    db.resetTokens[email] = {
      salt,
      otpHash,
      expiresAt: now + OTP_EXPIRY_MS,
      attempts: 0,
      createdAt: now,
    };
    writeDb(db);

    let mailRes = { sent: false };
    try {
      mailRes = await sendOtpEmail({ to: email, otp, mailConfig: mailCfg });
    } catch {
      mailRes = { sent: false };
    }

    if (!mailRes.sent) {
      delete db.resetTokens[email];
      writeDb(db);
      return sendJson(res, 503, {
        error: 'Reset email deliver nahi ho saka. Kripya kuch der baad try karein.',
      });
    }

    return sendJson(res, 200, {
      message: genericOkMsg,
      emailSent: true,
    });
  }

  // Forgot Password: Verify Hashed OTP & Set New Password (with attempt limit & expiry check)
  if (req.method === 'POST' && pathname === '/api/auth/reset-password') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const otp = String(body.otp || '').trim();
    const newPassword = String(body.newPassword || '');
    const genericErr = 'Reset code galat ya expire ho chuka hai.';

    if (newPassword.length < 6) {
      return sendJson(res, 400, { error: 'Naya password kam se kam 6 characters ka rakhein.' });
    }

    db.resetTokens = db.resetTokens || {};
    const record = db.resetTokens[email];
    if (!record || !record.otpHash || !record.salt) {
      return sendJson(res, 400, { error: genericErr });
    }

    if (Date.now() > Number(record.expiresAt || 0)) {
      delete db.resetTokens[email];
      writeDb(db);
      return sendJson(res, 400, { error: genericErr });
    }

    const attempts = Number(record.attempts || 0);
    if (attempts >= OTP_MAX_ATTEMPTS) {
      delete db.resetTokens[email];
      writeDb(db);
      return sendJson(res, 429, {
        error: 'Bahut zyada galat attempts! Naya reset code request karein.',
      });
    }

    if (!verifyOtpHash(email, otp, record)) {
      record.attempts = attempts + 1;
      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        delete db.resetTokens[email];
        writeDb(db);
        return sendJson(res, 429, {
          error: 'Bahut zyada galat attempts! Naya reset code request karein.',
        });
      }
      writeDb(db);
      return sendJson(res, 400, { error: genericErr });
    }

    const user = db.users.find((u) => u.email.toLowerCase() === email);
    delete db.resetTokens[email];
    if (!user) {
      writeDb(db);
      return sendJson(res, 400, { error: genericErr });
    }

    user.passwordHash = hashPassword(newPassword);
    writeDb(db);
    return sendJson(res, 200, { message: 'Password reset ho gaya! Ab login karein.' });
  }

  // Logged-in Change Password
  if (req.method === 'POST' && pathname === '/api/auth/change-password') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });

    const body = await readBody(req);
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      return sendJson(res, 401, { error: 'Purana (current) password galat hai!' });
    }
    if (newPassword.length < 6) {
      return sendJson(res, 400, { error: 'Naya password kam se kam 6 characters ka rakhein.' });
    }
    user.passwordHash = hashPassword(newPassword);
    writeDb(db);
    return sendJson(res, 200, { message: 'New password updated successfully ✅' });
  }

  // Update Student / User Profile & Notification Preferences
  if (req.method === 'POST' && pathname === '/api/auth/profile') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });

    const body = await readBody(req);
    if (typeof body.name === 'string' && body.name.trim()) {
      user.name = body.name.trim();
    }
    if (typeof body.college === 'string') {
      user.college = body.college.trim();
    }
    if (typeof body.course === 'string') {
      user.course = body.course.trim();
    }
    if (typeof body.rollNo === 'string') {
      user.rollNo = body.rollNo.trim().toUpperCase().replace(/\s+/g, '');
    }
    if (typeof body.streakDays === 'number') {
      user.streakDays = Math.max(0, Math.round(body.streakDays));
    }
    if (typeof body.xp === 'number') {
      user.xp = Math.max(0, Math.round(body.xp));
    }
    if (body.notifications && typeof body.notifications === 'object') {
      user.notifications = {
        ...(user.notifications || {}),
        ...body.notifications,
      };
    }
    writeDb(db);
    return sendJson(res, 200, { user: sanitizeUser(user) });
  }

  // Save/Sync user's expenses, splits, goals & profile state to account
  if (req.method === 'POST' && pathname === '/api/auth/state') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });

    const body = await readBody(req);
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
    writeDb(db);
    return sendJson(res, 200, { ok: true, appState: user.appState });
  }

  // Customer submits UPI subscription payment (UTR optional when using Auto-Verify)
  if (req.method === 'POST' && pathname === '/api/payments/submit') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Pehle Customer Login karein.' });

    const body = await readBody(req);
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
    writeDb(db);
    const planLabel =
      plan === 'budget_reset'
        ? '🔄 Reset Total Used'
        : plan === 'pro_plus'
          ? '👑 Premium+ Election'
          : plan === 'quarterly'
            ? '⚡ Pro Quarterly'
            : '⚡ Pro Monthly';
    sendTelegramAlert(
      db.settings?.telegram,
      `💸 <b>New Payment / UTR Submitted</b>\nPlan: <b>${planLabel}</b>\nAmount: <b>₹${amount}</b>\nStudent: ${escapeHtml(user.name)} (<code>${escapeHtml(user.email)}</code>)\nUTR: <code>${escapeHtml(utr)}</code>`,
      { eventType: 'payment' }
    ).catch(() => {});
    return sendJson(res, 201, { payment });
  }

  // Customer payment history
  if (req.method === 'GET' && pathname === '/api/payments/my') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
    const myPayments = db.payments.filter((p) => p.userId === user.id);
    return sendJson(res, 200, {
      payments: myPayments,
      isPro: user.isPro,
      isProPlus: Boolean(user.isProPlus || user.tier === 'pro_plus'),
      lastBudgetResetAt: user.lastBudgetResetAt || null,
      user: sanitizeUser(user),
    });
  }

  // Elections: List active elections (created or joined) + past winners + user's own nominations & super-votes
  if (req.method === 'GET' && pathname === '/api/elections') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const deviceId = getDeviceId(req);
    const visibleRaw = (db.elections || []).filter(
      (e) =>
        user.role === 'admin' ||
        e.createdById === user.id ||
        e.joinedByUserIds?.includes(user.id) ||
        e.votedUserIds?.includes(user.id)
    );
    const beforeSnapshot = JSON.stringify(
      visibleRaw.map((e) => ({ id: e.id, isOpen: e.isOpen, winner: Boolean(e.winner) }))
    );
    const sanitizedList = visibleRaw.map((e) => sanitizeElectionForUser(e, user.id, deviceId));
    const afterSnapshot = JSON.stringify(
      visibleRaw.map((e) => ({ id: e.id, isOpen: e.isOpen, winner: Boolean(e.winner) }))
    );
    if (beforeSnapshot !== afterSnapshot) {
      writeDb(db);
    }
    const elections = sanitizedList.filter((e) => !e.winner);
    const pastWinners = sanitizedList.filter((e) => Boolean(e.winner));
    const myNominations = (db.nominations || []).filter((n) => n.userId === user.id);
    const mySuperVotes = (db.superVotes || []).filter((sv) => sv.userId === user.id);
    return sendJson(res, 200, { elections, pastWinners, myNominations, mySuperVotes });
  }

  // Fun Contests: Submit ₹10 Super-Vote / Fan Support (+5 Points once approved)
  const svMatch = pathname.match(/^\/api\/elections\/([^/]+)\/super-vote$/);
  if (req.method === 'POST' && svMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Super Vote ke liye login zaroori hai.' });

    const election = (db.elections || []).find((e) => e.id === svMatch[1]);
    if (!election) return sendJson(res, 404, { error: 'Contest not found' });
    if ((election.kind || 'official') !== 'fun') {
      return sendJson(res, 400, { error: 'Super Vote sirf Fun Contests mein allowed hai!' });
    }
    if (!election.isOpen) return sendJson(res, 400, { error: 'Ye contest close ho chuka hai.' });

    const body = await readBody(req);
    const candidateId = String(body.candidateId || '');
    const rawUtr = String(body.utr || '').trim();
    const amount = db.settings.superVotePrice || 10;
    const utr = rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`;

    const candidate = (election.candidates || []).find((c) => c.id === candidateId);
    if (!candidate) return sendJson(res, 404, { error: 'Contender not found' });

    db.superVotes = db.superVotes || [];
    const superVote = {
      id: `sv-${Date.now()}`,
      electionId: election.id,
      electionTitle: election.title,
      candidateId: candidate.id,
      candidateName: candidate.name,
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
    writeDb(db);
    sendTelegramAlert(
      db.settings?.telegram,
      `👑 <b>New Fun Super-Vote (+5)</b>\nAmount: <b>₹${amount}</b>\nContender: <b>${escapeHtml(candidate.name)}</b>\nContest: ${escapeHtml(election.title)}\nBy: ${escapeHtml(user.name)}\nUTR: <code>${escapeHtml(utr)}</code>`,
      { eventType: 'payment' }
    ).catch(() => {});
    return sendJson(res, 201, { superVote });
  }

  // Elections: Submit Candidate Nomination Form (₹499 Fee)
  const nomMatch = pathname.match(/^\/api\/elections\/([^/]+)\/nominate$/);
  if (req.method === 'POST' && nomMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Nomination bharne ke liye login zaroori hai.' });

    const election = (db.elections || []).find((e) => e.id === nomMatch[1]);
    if (!election) return sendJson(res, 404, { error: 'Election not found' });
    if (!election.isOpen) return sendJson(res, 400, { error: 'Ye election close ho chuka hai.' });

    const body = await readBody(req);
    const candidateName = String(body.name || user.name || '').trim();
    const badge = String(body.badge || '').trim();
    const tagline = String(body.tagline || '').trim();
    const emoji = String(body.emoji || '🎓').trim();
    const symbolName = String(body.symbolName || '').trim();
    const photoUrl = sanitizePhotoUrl(body.photoUrl);
    const rawUtr = String(body.utr || '').trim();
    const fee = db.settings.proPlusPrice || 499;
    const utr = rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`;

    if (!candidateName || !badge) {
      return sendJson(res, 400, { error: 'Candidate Name aur Class/Branch/Party daalein.' });
    }

    db.nominations = db.nominations || [];
    const nomination = {
      id: `nom-${Date.now()}`,
      electionId: election.id,
      electionTitle: election.title,
      userId: user.id,
      userEmail: user.email,
      candidateName,
      badge,
      tagline: tagline || 'Vote for positive campus change!',
      emoji,
      symbolName,
      photoUrl,
      amount: fee,
      utr,
      paidToUpi: db.settings.merchantUpiId,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    db.nominations.unshift(nomination);
    writeDb(db);
    sendTelegramAlert(
      db.settings?.telegram,
      `🏛️ <b>Candidate Nomination Fee</b>\nAmount: <b>₹${fee}</b>\nCandidate: <b>${escapeHtml(candidateName)}</b> (${escapeHtml(badge)})\nElection: ${escapeHtml(election.title)}\nUTR: <code>${escapeHtml(utr)}</code>`,
      { eventType: 'payment' }
    ).catch(() => {});
    return sendJson(res, 201, { nomination });
  }

  // Elections: Find by Join Code (auto-adds customer to joinedByUserIds)
  const codeMatch = pathname.match(/^\/api\/elections\/code\/([^/]+)$/);
  if (req.method === 'GET' && codeMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const code = decodeURIComponent(codeMatch[1]).trim().toUpperCase();
    const deviceId = getDeviceId(req);
    const election = (db.elections || []).find((e) => e.joinCode.toUpperCase() === code);
    if (!election) return sendJson(res, 404, { error: `Election code "${code}" nahi mila!` });
    election.joinedByUserIds = election.joinedByUserIds || [];
    if (!election.joinedByUserIds.includes(user.id)) {
      election.joinedByUserIds.push(user.id);
    }
    const sanitized = sanitizeElectionForUser(election, user.id, deviceId);
    writeDb(db);
    return sendJson(res, 200, { election: sanitized, announced: Boolean(sanitized.winner) });
  }

  // Elections: Create new College/School Election (Requires Premium+ ₹499 or Admin)
  if (req.method === 'POST' && pathname === '/api/elections') {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Login required' });
    const safe = sanitizeUser(user);
    if (!safe.isProPlus && safe.role !== 'admin') {
      return sendJson(res, 403, { error: 'Election host karne ke liye Premium+ (₹499) chahiye!' });
    }

    const body = await readBody(req);
    const title = String(body.title || '').trim();
    const kind = body.kind === 'fun' ? 'fun' : 'official';
    const requireRollNo = body.requireRollNo !== undefined ? Boolean(body.requireRollNo) : kind === 'official';
    const orgName = String(body.orgName || '').trim();
    const position = String(body.position || '').trim();
    const rawCandidates = Array.isArray(body.candidates) ? body.candidates : [];

    const candidates = rawCandidates
      .map((c, idx) => ({
        id: `cand-${Date.now()}-${idx}`,
        name: String(c.name || '').trim(),
        badge: String(c.badge || 'Independent').trim(),
        tagline: String(c.tagline || 'Vote for positive campus change!').trim(),
        emoji: String(c.emoji || '🎓').trim(),
        symbolName: String(c.symbolName || '').trim(),
        photoUrl: sanitizePhotoUrl(c.photoUrl),
        votes: 0,
        superVotes: 0,
      }))
      .filter((c) => c.name.length > 0);

    if (!title || candidates.length < 2) {
      return sendJson(res, 400, { error: 'Title aur kam se kam 2 contenders daalein.' });
    }

    let joinCode = generateJoinCode();
    while (db.elections.some((e) => e.joinCode === joinCode)) {
      joinCode = generateJoinCode();
    }

    const schedule = getNextDayElevenWindow();
    const election = {
      id: `elec-${Date.now()}`,
      kind,
      requireRollNo,
      joinCode,
      title,
      orgName: orgName || 'Campus Election',
      position: position || 'Representative',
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

    db.elections.unshift(election);
    writeDb(db);
    sendTelegramAlert(
      db.settings?.telegram,
      `🗳️ <b>New Election Hosted!</b>\nTitle: <b>${escapeHtml(title)}</b> (${escapeHtml(kind)})\nCode: <code>${escapeHtml(joinCode)}</code>\nHost: ${escapeHtml(user.name)}`,
      { eventType: 'election' }
    ).catch(() => {});
    const deviceId = getDeviceId(req, body);
    return sendJson(res, 201, { election: sanitizeElectionForUser(election, user.id, deviceId) });
  }

  // Elections: Cast Vote (3-Layer Anti-Fake Lock: 1 Account + 1 Device + 1 College Roll No.)
  const voteMatch = pathname.match(/^\/api\/elections\/([^/]+)\/vote$/);
  if (req.method === 'POST' && voteMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Vote karne ke liye login zaroori hai.' });

    const body = await readBody(req);
    const deviceId = getDeviceId(req, body);
    const candidateId = String(body.candidateId || '');
    const rollNo = String(body.rollNo || user.rollNo || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');

    if (!deviceId) {
      return sendJson(res, 400, { error: 'Device verification missing.' });
    }

    const election = (db.elections || []).find((e) => e.id === voteMatch[1]);
    if (!election) return sendJson(res, 404, { error: 'Election not found' });
    if (!election.isOpen) return sendJson(res, 400, { error: 'Voting band ho chuki hai.' });

    election.votedUserIds = election.votedUserIds || [];
    election.votedDeviceIds = election.votedDeviceIds || [];
    election.votedRollNos = election.votedRollNos || [];
    election.receiptsByUser = election.receiptsByUser || {};

    if (election.votedUserIds.includes(user.id)) {
      return sendJson(res, 409, { error: 'Aapka account pehle hi is election mein vote kar chuka hai!' });
    }
    if (election.votedDeviceIds.includes(deviceId)) {
      return sendJson(res, 409, {
        error: 'Anti-Fake Vote Guard: Is mobile device se pehle hi 1 vote pad chuka hai!',
      });
    }
    if (election.requireRollNo) {
      if (rollNo.length < 3) {
        return sendJson(res, 400, { error: 'Vote karne ke liye apna College Roll No. / ID daalein!' });
      }
      if (election.votedRollNos.includes(rollNo)) {
        return sendJson(res, 409, {
          error: `Roll No. "${rollNo}" se pehle hi vote pad chuka hai!`,
        });
      }
    }

    const candidate = election.candidates.find((c) => c.id === candidateId);
    if (!candidate) return sendJson(res, 404, { error: 'Candidate not found' });

    candidate.votes = Number(candidate.votes || 0) + 1;
    election.votedUserIds.push(user.id);
    election.votedDeviceIds.push(deviceId);
    if (election.requireRollNo && rollNo) {
      election.votedRollNos.push(rollNo);
      if (!user.rollNo) user.rollNo = rollNo;
    }

    const receiptCode = 'BC-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    election.receiptsByUser[user.id] = {
      candidateId: candidate.id,
      receiptCode,
      rollNo: election.requireRollNo ? rollNo : null,
      votedAt: new Date().toISOString(),
    };

    writeDb(db);
    return sendJson(res, 200, {
      election: sanitizeElectionForUser(election, user.id, deviceId),
      receiptCode,
    });
  }

  // Elections: Open/Close voting (Admin or Creator)
  const toggleElecMatch = pathname.match(/^\/api\/elections\/([^/]+)\/toggle$/);
  if (req.method === 'POST' && toggleElecMatch) {
    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
    const election = (db.elections || []).find((e) => e.id === toggleElecMatch[1]);
    if (!election) return sendJson(res, 404, { error: 'Election not found' });
    if (user.role !== 'admin' && election.createdById !== user.id) {
      return sendJson(res, 403, { error: 'Sirf Admin ya Election Creator ise change kar sakta hai.' });
    }
    election.isOpen = !election.isOpen;
    if (!election.isOpen) {
      election.winner = computeWinner(election);
    } else {
      delete election.winner;
      const schedule = getNextDayElevenWindow();
      election.closesAt = schedule.closesAt;
      election.winnerAt = schedule.winnerAt;
    }
    writeDb(db);
    const deviceId = getDeviceId(req);
    return sendJson(res, 200, { election: sanitizeElectionForUser(election, user.id, deviceId) });
  }

  // Admin: Overview
  if (req.method === 'GET' && pathname === '/api/admin/overview') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const customers = db.users.filter((u) => u.role !== 'admin').map(sanitizeUser);
    const paymentRev = db.payments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const nominationRev = (db.nominations || [])
      .filter((n) => n.status === 'approved')
      .reduce((sum, n) => sum + Number(n.amount || 0), 0);
    const superVoteRev = (db.superVotes || [])
      .filter((sv) => sv.status === 'approved')
      .reduce((sum, sv) => sum + Number(sv.amount || 0), 0);

    const { mail, autoVerify, rupeo, telegram, ...publicSettings } = db.settings || {};
    const maskedMail = {
      smtpHost: mail?.smtpHost || '',
      smtpPort: mail?.smtpPort || 465,
      smtpUser: mail?.smtpUser || '',
      smtpPass: mail?.smtpPass ? '••••••••' : '',
      fromEmail: mail?.fromEmail || '',
      resendApiKey: mail?.resendApiKey ? '••••••••' : '',
    };
    const maskedRupeo = {
      enabled: Boolean(rupeo?.enabled),
      baseUrl: rupeo?.baseUrl || 'https://rupeo.onrender.com',
      apiKey: rupeo?.apiKey || '',
      apiSecret: rupeo?.apiSecret ? '••••••••' : '',
    };
    const maskedTelegram = {
      enabled: Boolean(telegram?.enabled),
      botToken: telegram?.botToken ? '••••••••' : '',
      chatIds: telegram?.chatIds || '',
      notifyPayments: telegram?.notifyPayments !== false,
      notifySignups: telegram?.notifySignups !== false,
      notifyElections: telegram?.notifyElections !== false,
    };

    return sendJson(res, 200, {
      settings: {
        ...publicSettings,
        mail: maskedMail,
        autoVerify: autoVerify || {},
        rupeo: maskedRupeo,
        telegram: maskedTelegram,
      },
      autoVerifyLogs: db.autoVerifyLogs || [],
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
    });
  }

  // Admin: Approve / Reject ₹10 Super-Vote Fan Support
  const adminSvMatch = pathname.match(/^\/api\/admin\/super-votes\/([^/]+)$/);
  if (req.method === 'POST' && adminSvMatch) {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const sv = (db.superVotes || []).find((s) => s.id === adminSvMatch[1]);
    if (!sv) return sendJson(res, 404, { error: 'Super vote not found' });

    const body = await readBody(req);
    const action = body.action === 'approve' ? 'approved' : 'rejected';
    sv.status = action;
    sv.reviewedAt = new Date().toISOString();

    if (action === 'approved') {
      const election = (db.elections || []).find((e) => e.id === sv.electionId);
      const cand = election?.candidates?.find((c) => c.id === sv.candidateId);
      if (cand) {
        cand.votes = Number(cand.votes || 0) + Number(sv.boostVotes || 5);
        cand.superVotes = Number(cand.superVotes || 0) + 1;
      }
    }

    writeDb(db);
    return sendJson(res, 200, { superVote: sv });
  }

  // Admin: Approve / Reject Candidate Nomination (₹499)
  const adminNomMatch = pathname.match(/^\/api\/admin\/nominations\/([^/]+)$/);
  if (req.method === 'POST' && adminNomMatch) {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const nom = (db.nominations || []).find((n) => n.id === adminNomMatch[1]);
    if (!nom) return sendJson(res, 404, { error: 'Nomination not found' });

    const body = await readBody(req);
    const action = body.action === 'approve' ? 'approved' : 'rejected';
    nom.status = action;
    nom.reviewedAt = new Date().toISOString();

    if (action === 'approved') {
      const election = (db.elections || []).find((e) => e.id === nom.electionId);
      if (election) {
        election.candidates = election.candidates || [];
        const alreadyAdded = election.candidates.some((c) => c.nominationId === nom.id);
        if (!alreadyAdded) {
          election.candidates.push({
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
    }

    writeDb(db);
    return sendJson(res, 200, { nomination: nom });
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
    const proPlusPrice = Math.max(1, Number(body.proPlusPrice) || db.settings.proPlusPrice || 499);
    const superVotePrice = Math.max(1, Number(body.superVotePrice) || db.settings.superVotePrice || 10);
    const budgetResetPrice = Math.max(1, Number(body.budgetResetPrice) || db.settings.budgetResetPrice || 18);

    if (!merchantUpiId.includes('@')) {
      return sendJson(res, 400, { error: 'Valid UPI ID daalein (jaise name@okicici ya number@ybl)' });
    }

    db.settings = {
      ...(db.settings || {}),
      merchantUpiId,
      merchantName: merchantName || db.settings.merchantName,
      proPriceMonthly,
      proPriceQuarterly,
      proPlusPrice,
      superVotePrice,
      budgetResetPrice,
      mail: body.mail
        ? {
            ...(db.settings?.mail || {}),
            smtpHost: String(body.mail.smtpHost || '').trim(),
            smtpPort: Number(body.mail.smtpPort) || 465,
            smtpUser: String(body.mail.smtpUser || '').trim(),
            smtpPass:
              body.mail.smtpPass === '••••••••'
                ? db.settings?.mail?.smtpPass || ''
                : String(body.mail.smtpPass || '').trim(),
            fromEmail: String(body.mail.fromEmail || '').trim(),
            resendApiKey:
              body.mail.resendApiKey === '••••••••'
                ? db.settings?.mail?.resendApiKey || ''
                : String(body.mail.resendApiKey || '').trim(),
          }
        : db.settings?.mail || {},
      rupeo: body.rupeo
        ? {
            enabled: Boolean(body.rupeo.enabled),
            baseUrl: String(body.rupeo.baseUrl || '').trim().replace(/\/+$/, ''),
            apiKey: String(body.rupeo.apiKey || '').trim(),
            apiSecret:
              body.rupeo.apiSecret === '••••••••'
                ? db.settings?.rupeo?.apiSecret || ''
                : String(body.rupeo.apiSecret || '').trim(),
          }
        : db.settings?.rupeo || {},
      telegram: body.telegram
        ? {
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
    writeDb(db);
    return sendJson(res, 200, { settings: getPublicSettings(db.settings) });
  }

  // Admin: Auto-Detect Telegram Chat IDs from recent bot messages
  if (req.method === 'POST' && pathname === '/api/admin/telegram/detect') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    const body = await readBody(req);
    const token =
      !body.botToken || body.botToken === '••••••••'
        ? db.settings?.telegram?.botToken || ''
        : String(body.botToken).trim();
    try {
      const detected = await detectTelegramChats(token);
      if (detected.chats.length === 0) {
        return sendJson(res, 400, {
          error: 'Koi chat nahi mila! Pehle dono Telegram accounts/groups se naye bot ko /start message bhejein, phir Detect dabayein.',
        });
      }
      return sendJson(res, 200, {
        ...detected,
        message: `${detected.chats.length} Telegram chat(s) detected ✅`,
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // Admin: Send Test Telegram Notification (to 1, 2, or all configured Chat IDs)
  if (req.method === 'POST' && pathname === '/api/admin/telegram/test') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    const body = await readBody(req);
    const cfg = {
      enabled: true,
      botToken:
        !body.botToken || body.botToken === '••••••••'
          ? db.settings?.telegram?.botToken || ''
          : String(body.botToken).trim(),
      chatIds: body.chatIds !== undefined ? String(body.chatIds) : db.settings?.telegram?.chatIds || '',
    };
    const result = await sendTelegramAlert(
      cfg,
      `✅ <b>BroCheck Telegram Bot Connected!</b>\nAdmin alerts ab is chat par live aayenge.\nTime: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`
    );
    if (result.total === 0) {
      return sendJson(res, 400, { error: 'Pehle Bot Token aur kam se kam 1 Chat ID daalein!' });
    }
    if (result.sent === 0) {
      return sendJson(res, 400, { error: `Alert fail hua: ${result.errors.join(' | ')}` });
    }
    return sendJson(res, 200, {
      ...result,
      message: `Test alert ${result.sent}/${result.total} Telegram chat(s) par bhej diya gaya ✅`,
    });
  }

  // Admin: Test Rupeo Gateway Connection
  if (req.method === 'POST' && pathname === '/api/admin/test-rupeo') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    const body = await readBody(req);
    const cfg = {
      baseUrl: String(body.baseUrl || db.settings?.rupeo?.baseUrl || '').trim(),
      apiKey: String(body.apiKey || db.settings?.rupeo?.apiKey || '').trim(),
      apiSecret:
        !body.apiSecret || body.apiSecret === '••••••••'
          ? db.settings?.rupeo?.apiSecret || ''
          : String(body.apiSecret).trim(),
    };
    const resRupeo = await testRupeoConnection(cfg);
    return sendJson(res, 200, {
      message: `Connected to Rupeo! ${resRupeo.accountsCount} UPI account(s) active ✅`,
      accounts: resRupeo.accounts,
    });
  }

  // Admin: Simulate Auto-Verify Notification Test
  if (req.method === 'POST' && pathname === '/api/admin/test-autoverify') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    const body = await readBody(req);
    const parsed = parseUpiNotification(body.title || 'Google Pay for Business', body.text || '');
    const result = autoMatchAndApprove(db, {
      amount: Number(body.amount) || parsed.amount,
      utr: String(body.utr || parsed.utr || ''),
      rawText: parsed.combined,
    });
    db.autoVerifyLogs = db.autoVerifyLogs || [];
    db.autoVerifyLogs.unshift({
      id: `av-${Date.now()}`,
      amount: result.amount || parsed.amount,
      utr: parsed.utr || body.utr || '',
      matched: result.matched,
      summary: result.matched ? `Auto-Approved: ${result.label}` : `Test Received (No pending match)`,
      createdAt: new Date().toISOString(),
    });
    db.autoVerifyLogs = db.autoVerifyLogs.slice(0, 15);
    writeDb(db);
    return sendJson(res, 200, { ok: true, ...result });
  }

  // Admin: Send Test OTP Email
  if (req.method === 'POST' && pathname === '/api/admin/test-email') {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });
    const body = await readBody(req);
    const to = String(body.to || user.email).trim();
    const resMail = await sendOtpEmail({ to, otp: '482910', mailConfig: db.settings?.mail || {} });
    if (!resMail.sent) {
      return sendJson(res, 400, { error: 'SMTP ya Resend API Key set nahi hai.' });
    }
    return sendJson(res, 200, { message: `Test email sent to ${to} via ${resMail.provider} ✅` });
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
      applyApprovedPayment(targetUser, payment);
    }

    writeDb(db);
    return sendJson(res, 200, { payment });
  }

  // Admin: Set Customer Tier (free | pro | pro_plus)
  const tierMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/tier$/);
  if (req.method === 'POST' && tierMatch) {
    const user = getAuthUser(req, db);
    if (!user || user.role !== 'admin') return sendJson(res, 403, { error: 'Admin access required' });

    const target = db.users.find((u) => u.id === tierMatch[1] && u.role !== 'admin');
    if (!target) return sendJson(res, 404, { error: 'Customer not found' });

    const body = await readBody(req);
    const tier = ['free', 'pro', 'pro_plus'].includes(body.tier) ? body.tier : 'free';
    target.tier = tier;
    target.isPro = tier === 'pro' || tier === 'pro_plus';
    target.isProPlus = tier === 'pro_plus';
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

const HOST = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Device-Id',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      });
      res.end();
      return;
    }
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

initDb()
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`BroCheck server listening on http://${HOST}:${PORT}/`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize BroCheck DB:', err);
    process.exit(1);
  });
