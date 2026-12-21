import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'db.json');
const SECRET_PATH = path.join(__dirname, '.secret');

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

export function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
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

export function getNextSevenPmIso(fromDate = new Date()) {
  const target = new Date(fromDate);
  target.setHours(19, 0, 0, 0); // 7:00 PM local time
  if (target.getTime() <= fromDate.getTime() + 5 * 60 * 1000) {
    target.setDate(target.getDate() + 1);
  }
  return target.toISOString();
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
    votes: Number(top.votes || 0),
    totalVotes,
    pct,
    declaredAt: election.winner?.declaredAt || new Date().toISOString(),
  };
}

export function syncElectionSchedule(election) {
  if (!election.closesAt) {
    election.closesAt = getNextSevenPmIso(new Date(election.createdAt || Date.now()));
  }
  if (election.isOpen && Date.now() >= new Date(election.closesAt).getTime()) {
    election.isOpen = false;
  }
  if (!election.isOpen && !election.winner) {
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
    },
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
    confessions: [
      {
        id: 'conf-1',
        college: 'Campus Buzz',
        tag: 'Crush ❤️',
        text: 'Library ke 2nd floor par jo hamesha iced coffee aur hoodie mein baithta hai — bhai tu DSA se zyada distracting hai 👀',
        alias: 'Anonymous Panda #14',
        authorId: 'usr-cust-demo',
        isHighlighted: true,
        likes: 19,
        likedByUserIds: [],
        createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
      },
      {
        id: 'conf-2',
        college: 'Campus Buzz',
        tag: 'Meme 😂',
        text: 'Canteen ke samosa wale bhaiya ne aaj UPI scanner pe likha: "Udhar bandh, BroCheck pe split karo!" 💀',
        alias: 'Anonymous Tiger #88',
        authorId: 'usr-cust-demo',
        isHighlighted: false,
        likes: 12,
        likedByUserIds: [],
        createdAt: new Date(Date.now() - 7 * 3600 * 1000).toISOString(),
      },
    ],
    rooms: [
      {
        id: 'room-demo-204',
        code: 'ROOM204',
        name: 'Hostel Room 204',
        members: [
          { id: 'usr-cust-demo', name: 'Rohan' },
          { id: 'mem-kabir', name: 'Kabir' },
          { id: 'mem-aarav', name: 'Aarav' },
        ],
        expenses: [
          {
            id: 'rexp-1',
            title: 'Monthly Hostel Wi-Fi',
            amount: 900,
            paidById: 'usr-cust-demo',
            paidByName: 'Rohan',
            createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
          },
          {
            id: 'rexp-2',
            title: 'Midnight Maggi & Cold Drink',
            amount: 300,
            paidById: 'mem-kabir',
            paidByName: 'Kabir',
            createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
      },
    ],
    elections: [createSampleElection(), createSampleFunContest()],
  };
}

export function readDb() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  let dirty = false;

  if (!db.settings) db.settings = {};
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
  if (!Array.isArray(db.autoVerifyLogs)) {
    db.autoVerifyLogs = [];
    dirty = true;
  }
  if (!Array.isArray(db.confessions)) {
    db.confessions = createInitialDb().confessions;
    dirty = true;
  }
  if (!Array.isArray(db.rooms)) {
    db.rooms = createInitialDb().rooms;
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
  if (!Array.isArray(db.nominations)) {
    db.nominations = [];
    dirty = true;
  }
  if (!Array.isArray(db.superVotes)) {
    db.superVotes = [];
    dirty = true;
  }
  if (!db.resetTokens) {
    db.resetTokens = {};
    dirty = true;
  }
  if (!Array.isArray(db.elections) || db.elections.length === 0) {
    db.elections = [createSampleElection(), createSampleFunContest()];
    dirty = true;
  } else {
    if (!db.elections.some((e) => e.kind === 'fun')) {
      db.elections.push(createSampleFunContest());
      dirty = true;
    }
    db.elections.forEach((e) => {
      const prevOpen = e.isOpen;
      const hadCloses = Boolean(e.closesAt);
      syncElectionSchedule(e);
      if (e.isOpen !== prevOpen || !hadCloses) dirty = true;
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
      passwordHash: getInitialAdminHash(),
      createdAt: new Date().toISOString(),
    });
    dirty = true;
  }
  if (dirty) writeDb(db);
  (db.users || []).forEach((u) => {
    if (!u.referralCode) {
      u.referralCode = generateReferralCode(u.name, u.id);
      if (typeof u.referralCount !== 'number') u.referralCount = 0;
      dirty = true;
    }
  });
  if (dirty) writeDb(db);
  return db;
}

export function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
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
    winner: election.winner || null,
    createdAt: election.createdAt,
    candidates: election.candidates,
    totalVotes,
    hasVoted: votedByUser || votedByDevice,
    votedCandidateId: userReceipt?.candidateId || null,
    receiptCode: userReceipt?.receiptCode || (votedByDevice ? 'DEVICE-LOCKED' : null),
  };
}
