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

function createInitialDb() {
  return {
    settings: {
      merchantUpiId: process.env.MERCHANT_UPI_ID || 'ahirarjun47-8@oksbi',
      merchantName: process.env.MERCHANT_NAME || 'A. J • BroCheck',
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
        passwordHash: getInitialAdminHash(),
        createdAt: new Date().toISOString(),
      },
      {
        id: 'usr-cust-demo',
        name: 'Rohan Sharma',
        email: 'rohan@brocheck.in',
        role: 'customer',
        isPro: false,
        passwordHash: hashPassword('Demo1234!'),
        createdAt: new Date().toISOString(),
      },
    ],
    payments: [],
  };
}

export function readDb() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  // Ensure pre-configured admin exists
  const hasAdmin = db.users?.some((u) => u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
  if (!hasAdmin) {
    db.users = db.users || [];
    db.users.unshift({
      id: 'usr-admin-1',
      name: 'Arjun Gojiya',
      email: ADMIN_EMAIL,
      role: 'admin',
      isPro: true,
      passwordHash: getInitialAdminHash(),
      createdAt: new Date().toISOString(),
    });
    writeDb(db);
  }
  return db;
}

export function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}
