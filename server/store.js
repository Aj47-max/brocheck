import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.BROCHECK_DB_PATH || path.join(__dirname, 'db.json');
const SECRET_PATH = process.env.BROCHECK_SECRET_PATH || path.join(__dirname, '.secret');

let memoryDb = null;
let storageMode = 'local-file';
let pgPool = null;
let mysqlPool = null;
let remoteWriteChain = Promise.resolve();

export function getStorageMode() {
  return storageMode;
}

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'gojiyaarjun47@yahoo.com';
const DEFAULT_ADMIN_HASH =
  '613e278b6b208d9738e5c5aaab04cdbc:e71351a99ad3aad287068b80a3d952fabc1bc44252667e769ce71c2be8eba497aac447d75c12eb633f083a69b86fcda635e5f8df112e1846781bafa506652939';

function getInitialAdminHash() {
  if (process.env.ADMIN_PASSWORD) {
    return hashPassword(process.env.ADMIN_PASSWORD);
  }
  return process.env.ADMIN_PASSWORD_HASH || DEFAULT_ADMIN_HASH;
}

function getSecret() {
  if (process.env.BROCHECK_SECRET) return process.env.BROCHECK_SECRET;
  if (fs.existsSync(SECRET_PATH)) {
    return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, secret, 'utf8');
  return secret;
}

const TOKEN_SECRET = getSecret();

export const TOKEN_TTL_MS = Math.max(
  60 * 1000,
  Number(process.env.AUTH_TOKEN_TTL_MS) || 7 * 24 * 60 * 60 * 1000
);
export const OTP_EXPIRY_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_RATE_WINDOW_MS = 15 * 60 * 1000;
export const OTP_MAX_REQUESTS_PER_WINDOW = 5;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const keyBuf = Buffer.from(key, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function signToken(payload, { now = Date.now(), ttlMs = TOKEN_TTL_MS } = {}) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, iat: now, exp: now + ttlMs })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token, { now = Date.now() } = {}) {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded !== 'object') return null;
    if (typeof decoded.id !== 'string' || !decoded.id) return null;
    if (typeof decoded.iat !== 'number' || typeof decoded.exp !== 'number') return null;
    if (!Number.isFinite(decoded.iat) || !Number.isFinite(decoded.exp)) return null;
    if (decoded.iat > now + 5 * 60 * 1000) return null;
    if (now >= decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function hashOtp(email, otp) {
  const salt = crypto.randomBytes(16).toString('hex');
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const otpHash = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${salt}:${normalizedEmail}:${String(otp || '').trim()}`)
    .digest('hex');
  return { salt, otpHash };
}

export function verifyOtpHash(email, otp, record) {
  const cleanOtp = String(otp || '').trim();
  if (!record || typeof record.salt !== 'string' || typeof record.otpHash !== 'string') {
    return false;
  }
  if (!/^\d{6}$/.test(cleanOtp)) return false;
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const expected = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${record.salt}:${normalizedEmail}:${cleanOtp}`)
    .digest('hex');
  const a = Buffer.from(record.otpHash, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateReferralCode(name = 'BRO', seed = '') {
  const clean = String(name || 'BRO')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = crypto
    .createHash('sha256')
    .update(`${name}:${seed}:${Date.now()}:${Math.random()}`)
    .digest('hex')
    .slice(0, 4)
    .toUpperCase();
  return `BRO-${clean}${suffix}`;
}

export function getNextDayElevenWindow(fromDate = new Date()) {
  const closeDate = new Date(fromDate);
  closeDate.setDate(closeDate.getDate() + 1);
  closeDate.setHours(11, 0, 0, 0);

  const announceDate = new Date(closeDate);
  // Automatically declare between 11:00 AM and 11:30 AM next day
  const offsetMinutes = crypto.randomInt(0, 31);
  announceDate.setMinutes(offsetMinutes, 0, 0);

  return {
    closesAt: closeDate.toISOString(),
    winnerAt: announceDate.toISOString(),
  };
}

export function computeWinner(election) {
  const candidates = election.candidates || [];
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0));
  const top = sorted[0];
  const totalVotes = candidates.reduce((s, c) => s + Number(c.votes || 0), 0);
  const pct = totalVotes > 0 ? Math.round((Number(top.votes || 0) / totalVotes) * 100) : 0;
  return {
    candidateId: top.id,
    name: top.name,
    badge: top.badge,
    emoji: top.emoji || '🏆',
    symbolName: top.symbolName || '',
    photoUrl: top.photoUrl || '',
    votes: Number(top.votes || 0),
    totalVotes,
    pct,
    declaredAt: election.winner?.declaredAt || new Date().toISOString(),
  };
}

export function syncElectionSchedule(election) {
  if (!election.closesAt || !election.winnerAt) {
    const win = getNextDayElevenWindow(new Date(election.createdAt || Date.now()));
    if (!election.closesAt) election.closesAt = win.closesAt;
    if (!election.winnerAt) election.winnerAt = win.winnerAt;
  }
  const now = Date.now();
  if (election.isOpen && now >= new Date(election.closesAt).getTime()) {
    election.isOpen = false;
  }
  if (!election.isOpen && !election.winner && now >= new Date(election.winnerAt).getTime()) {
    election.winner = computeWinner(election);
  }
  if (election.isOpen && election.winner) {
    delete election.winner;
  }
  return election;
}

function createSampleElection() {
  return {
    id: 'elec-campus-demo',
    kind: 'official',
    requireRollNo: true,
    joinCode: 'CAMPUS1',
    title: 'College Tech Fest & CR Election',
    orgName: 'National Campus Demo',
    position: 'Student Council President',
    createdById: 'usr-admin-1',
    createdByName: 'Arjun Gojiya',
    isOpen: true,
    closesAt: getNextSevenPmIso(),
    createdAt: new Date().toISOString(),
    votedUserIds: [],
    votedDeviceIds: [],
    votedRollNos: [],
    receiptsByUser: {},
    candidates: [
      {
        id: 'cand-1',
        name: 'Kabir Mehta',
        badge: 'TY BCA • Tech',
        tagline: 'Free Wi-Fi upgrade, coding hackathons & night canteen!',
        emoji: '🚀',
        votes: 14,
      },
      {
        id: 'cand-2',
        name: 'Ananya Patel',
        badge: 'SY BCom • Cultural',
        tagline: 'Biggest Annual Fest, DJ Night & Sports League!',
        emoji: '🎤',
        votes: 18,
      },
      {
        id: 'cand-3',
        name: 'Devansh Joshi',
        badge: 'TY BSc • Sports',
        tagline: 'New cricket turf slots & exam break lounge!',
        emoji: '🏆',
        votes: 9,
      },
    ],
  };
}

function createSampleFunContest() {
  return {
    id: 'fun-campus-king',
    kind: 'fun',
    joinCode: 'KING26',
    title: 'Who Will Be Campus King? 👑',
    orgName: 'Campus Fun Battle',
    position: 'Campus King 2026',
    createdById: 'usr-admin-1',
    createdByName: 'Arjun Gojiya',
    isOpen: true,
    closesAt: getNextSevenPmIso(),
    createdAt: new Date().toISOString(),
    votedUserIds: [],
    votedDeviceIds: [],
    votedRollNos: [],
    receiptsByUser: {},
    candidates: [
      {
        id: 'king-1',
        name: 'Aryan Verma',
        badge: 'Mr. Vibe • TY BBA',
        tagline: 'Full swag, fest hype & hostel legend!',
        emoji: '👑',
        votes: 22,
        superVotes: 3,
      },
      {
        id: 'king-2',
        name: 'Siddharth Rao',
        badge: 'DJ & Gamer • SY BCA',
        tagline: 'BGMI champion + campus night DJ!',
        emoji: '🎧',
        votes: 19,
        superVotes: 2,
      },
      {
        id: 'king-3',
        name: 'Zoya Khan',
        badge: 'Stage Queen • TY BA',
        tagline: 'Best host, fashion icon & drama club lead!',
        emoji: '✨',
        votes: 25,
        superVotes: 4,
      },
    ],
  };
}

function createInitialDb() {
  return {
    settings: {
      merchantUpiId: process.env.MERCHANT_UPI_ID || 'ahirarjun47-8@oksbi',
      merchantName: process.env.MERCHANT_NAME || 'A. J • BroCheck',
      proPriceMonthly: 29,
      proPriceQuarterly: 79,
      proPlusPrice: 499,
      superVotePrice: 10,
      budgetResetPrice: 18,
      mail: {
        smtpHost: '',
        smtpPort: 465,
        smtpUser: '',
        smtpPass: '',
        fromEmail: '',
        resendApiKey: '',
      },
      autoVerify: {
        enabled: true,
        apiKey: 'bc_key_' + crypto.randomBytes(10).toString('hex'),
        apiSecret: 'bc_sec_' + crypto.randomBytes(18).toString('hex'),
      },
      rupeo: {
        enabled: false,
        baseUrl: 'https://rupeo.onrender.com',
        apiKey: '',
        apiSecret: '',
      },
      telegram: {
        enabled: false,
        botToken: '',
        chatIds: '',
        notifyPayments: true,
        notifySignups: true,
        notifyElections: true,
      },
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
        passwordHash: getInitialAdminHash(),
        createdAt: new Date().toISOString(),
      },
      {
        id: 'usr-cust-demo',
        name: 'Rohan Sharma',
        email: 'rohan@brocheck.in',
        role: 'customer',
        tier: 'free',
        isPro: false,
        isProPlus: false,
        referralCode: 'BRO-ROHAN',
        referralCount: 0,
        passwordHash: hashPassword('Demo1234!'),
        createdAt: new Date().toISOString(),
      },
    ],
    payments: [],
    nominations: [],
    superVotes: [],
    autoVerifyLogs: [],
    resetTokens: {},
    resetRateLimits: {},
    confessions: [],
    rooms: [],
    elections: [],
  };
}

function normalizeLoadedDb(db) {
  let dirty = false;
  if (!db.settings) {
    db.settings = {};
    dirty = true;
  }
  if (!db.settings.merchantUpiId) {
    db.settings.merchantUpiId = 'ahirarjun47-8@oksbi';
    db.settings.merchantName = db.settings.merchantName || 'A. J • BroCheck';
    db.settings.proPriceMonthly = db.settings.proPriceMonthly || 29;
    db.settings.proPriceQuarterly = db.settings.proPriceQuarterly || 79;
    dirty = true;
  }
  if (!db.settings.autoVerify) {
    db.settings.autoVerify = {
      enabled: true,
      apiKey: 'bc_key_' + crypto.randomBytes(10).toString('hex'),
      apiSecret: 'bc_sec_' + crypto.randomBytes(18).toString('hex'),
    };
    dirty = true;
  }
  if (!db.settings.rupeo) {
    db.settings.rupeo = {
      enabled: false,
      baseUrl: 'https://rupeo.onrender.com',
      apiKey: '',
      apiSecret: '',
    };
    dirty = true;
  }
  if (!db.settings.telegram) {
    db.settings.telegram = {
      enabled: false,
      botToken: '',
      chatIds: '',
      notifyPayments: true,
      notifySignups: true,
      notifyElections: true,
    };
    dirty = true;
  }
  if (!db.settings.sponsorBanner) {
    db.settings.sponsorBanner = {
      enabled: false,
      tag: 'CAMPUS SPONSOR',
      title: '',
      subtitle: '',
      ctaText: 'Check Offer',
      url: '',
      clicks: 0,
    };
    dirty = true;
  }
  if (!Array.isArray(db.affiliateDeals)) {
    db.affiliateDeals = [];
    dirty = true;
  }
  if (!Array.isArray(db.autoVerifyLogs)) {
    db.autoVerifyLogs = [];
    dirty = true;
  }
  if (!Array.isArray(db.payments)) {
    db.payments = [];
    dirty = true;
  }
  if (!Array.isArray(db.confessions)) {
    db.confessions = [];
    dirty = true;
  }
  if (!Array.isArray(db.rooms)) {
    db.rooms = [];
    dirty = true;
  }
  if (!db.settings.proPlusPrice) {
    db.settings.proPlusPrice = 499;
    dirty = true;
  }
  if (!db.settings.superVotePrice) {
    db.settings.superVotePrice = 10;
    dirty = true;
  }
  if (!db.settings.budgetResetPrice) {
    db.settings.budgetResetPrice = 18;
    dirty = true;
  }
  if (!Array.isArray(db.nominations)) {
    db.nominations = [];
    dirty = true;
  }
  if (!Array.isArray(db.superVotes)) {
    db.superVotes = [];
    dirty = true;
  }
  if (!db.resetTokens || typeof db.resetTokens !== 'object') {
    db.resetTokens = {};
    dirty = true;
  } else {
    const nowMs = Date.now();
    for (const [k, rec] of Object.entries(db.resetTokens)) {
      // Remove expired or legacy plaintext OTP records
      if (!rec || !rec.otpHash || !rec.salt || nowMs > Number(rec.expiresAt || 0) || 'otp' in rec) {
        delete db.resetTokens[k];
        dirty = true;
      }
    }
  }
  if (!db.resetRateLimits || typeof db.resetRateLimits !== 'object') {
    db.resetRateLimits = {};
    dirty = true;
  }
  if (!Array.isArray(db.elections)) {
    db.elections = [];
    dirty = true;
  } else {
    db.elections.forEach((e) => {
      const prevOpen = e.isOpen;
      const hadCloses = Boolean(e.closesAt && e.winnerAt);
      const prevWin = Boolean(e.winner);
      syncElectionSchedule(e);
      if (e.isOpen !== prevOpen || !hadCloses || Boolean(e.winner) !== prevWin) dirty = true;
    });
  }

  const hasAdmin = db.users?.some((u) => u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  if (!hasAdmin) {
    db.users = db.users || [];
    db.users.unshift({
      id: 'usr-admin-1',
      name: 'Arjun Gojiya',
      email: ADMIN_EMAIL,
      role: 'admin',
      tier: 'pro_plus',
      isPro: true,
      isProPlus: true,
      referralCode: 'BRO-ARJUN',
      referralCount: 0,
      passwordHash: getInitialAdminHash(),
      createdAt: new Date().toISOString(),
    });
    dirty = true;
  }
  (db.users || []).forEach((u) => {
    if (!u.referralCode) {
      u.referralCode = generateReferralCode(u.name, u.id);
      if (typeof u.referralCount !== 'number') u.referralCount = 0;
      dirty = true;
    }
  });
  return { db, dirty };
}

export async function initDb() {
  let loaded = null;
  const pgUrl = process.env.DATABASE_URL || '';
  const mysqlUrl = process.env.MYSQL_URL || '';
  const mysqlHost = process.env.DB_HOST || '';

  if (pgUrl) {
    try {
      const useSsl = !/localhost|127\.0\.0\.1/.test(pgUrl);
      pgPool = new pg.Pool({
        connectionString: pgUrl,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
      });
      await pgPool.query(
        'CREATE TABLE IF NOT EXISTS brocheck_store (id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())'
      );
      const res = await pgPool.query('SELECT data FROM brocheck_store WHERE id = $1', ['main']);
      if (res.rows[0]?.data) {
        loaded = res.rows[0].data;
      }
      storageMode = 'postgres';
    } catch (err) {
      console.error('Postgres init failed, falling back:', err.message);
      pgPool = null;
    }
  } else if (mysqlUrl || mysqlHost) {
    try {
      mysqlPool = mysqlUrl
        ? mysql.createPool(mysqlUrl)
        : mysql.createPool({
            host: mysqlHost,
            port: Number(process.env.DB_PORT || 4000),
            user: process.env.DB_USERNAME || process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_DATABASE || 'test',
            ssl: { rejectUnauthorized: true },
          });
      await mysqlPool.query(
        'CREATE TABLE IF NOT EXISTS brocheck_store (id VARCHAR(64) PRIMARY KEY, data LONGTEXT NOT NULL, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)'
      );
      const [rows] = await mysqlPool.query('SELECT data FROM brocheck_store WHERE id = ?', ['main']);
      if (rows[0]?.data) {
        loaded = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
      }
      storageMode = 'mysql';
    } catch (err) {
      console.error('MySQL/TiDB init failed, falling back:', err.message);
      mysqlPool = null;
    }
  }

  if (!loaded && fs.existsSync(DB_PATH)) {
    loaded = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  }
  if (!loaded) {
    loaded = createInitialDb();
  }

  const { db, dirty } = normalizeLoadedDb(loaded);
  memoryDb = db;
  if (dirty || storageMode !== 'local-file') {
    writeDb(db);
    await remoteWriteChain;
  }
  console.log(`BroCheck storage ready: ${storageMode} (${(db.users || []).length} users)`);
  return memoryDb;
}

export function readDb() {
  if (memoryDb) {
    const { db, dirty } = normalizeLoadedDb(memoryDb);
    if (dirty) writeDb(db);
    return db;
  }
  let loaded;
  if (!fs.existsSync(DB_PATH)) {
    loaded = createInitialDb();
  } else {
    loaded = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  }
  const { db, dirty } = normalizeLoadedDb(loaded);
  memoryDb = db;
  if (dirty) writeDb(db);
  return memoryDb;
}

export function writeDb(db) {
  memoryDb = db;
  const serialized = JSON.stringify(db, null, 2);
  try {
    fs.writeFileSync(DB_PATH, serialized, 'utf8');
  } catch {
    // ignore read-only local fs if cloud storage active
  }
  if (pgPool) {
    const snapshot = JSON.stringify(db);
    remoteWriteChain = remoteWriteChain
      .then(() =>
        pgPool.query(
          'INSERT INTO brocheck_store (id, data, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()',
          ['main', snapshot]
        )
      )
      .catch((err) => console.error('Postgres write error:', err.message));
  } else if (mysqlPool) {
    const snapshot = JSON.stringify(db);
    remoteWriteChain = remoteWriteChain
      .then(() =>
        mysqlPool.query(
          'INSERT INTO brocheck_store (id, data, updated_at) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = NOW()',
          ['main', snapshot]
        )
      )
      .catch((err) => console.error('MySQL write error:', err.message));
  }
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, appState, ...safe } = user;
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

export function sanitizeElectionForUser(election, userId, deviceId) {
  syncElectionSchedule(election);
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
    winnerAt: election.winnerAt,
    winner: election.winner || null,
    createdAt: election.createdAt,
    candidates: election.candidates,
    totalVotes,
    hasVoted: votedByUser || votedByDevice,
    votedCandidateId: userReceipt?.candidateId || null,
    receiptCode: userReceipt?.receiptCode || (votedByDevice ? 'DEVICE-LOCKED' : null),
  };
}
