import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const TEST_TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'brocheck-sec-test-'));
const TEST_DB = path.join(TEST_TMP, 'db.json');
const TEST_SECRET = 'test_brocheck_secret_key_for_hmac_verification_32_bytes_long';

// Configure isolated store env BEFORE importing store.js
process.env.BROCHECK_DB_PATH = TEST_DB;
process.env.BROCHECK_SECRET = TEST_SECRET;

const store = await import('../server/store.js');

// Helper: start an isolated server.js process with a fetch interceptor via --import
async function startIsolatedServer({ mockResendStatus = 200 } = {}) {
  const port = 18000 + Math.floor(Math.random() * 10000);
  const captureFile = path.join(TEST_TMP, `mail-${port}.json`);
  const loaderScript = `
    const fs = require('node:fs');
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (String(url).startsWith('https://api.resend.com/emails')) {
        fs.writeFileSync(${JSON.stringify(captureFile)}, String(init?.body || '{}'));
        const status = Number(process.env.MOCK_RESEND_STATUS || '200');
        return new Response(JSON.stringify({ id: 'mock_email' }), {
          status,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return origFetch(url, init);
    };
  `;
  const preloadPath = path.join(TEST_TMP, `preload-${port}.cjs`);
  fs.writeFileSync(preloadPath, loaderScript);

  const dbPath = path.join(TEST_TMP, `srv-db-${port}.json`);
  const child = spawn(process.execPath, ['--require', preloadPath, 'server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      BROCHECK_DB_PATH: dbPath,
      BROCHECK_SECRET: TEST_SECRET,
      MOCK_RESEND_STATUS: String(mockResendStatus),
      RESEND_API_KEY: mockResendStatus === 0 ? '' : 're_test_mock_key',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server startup timeout')), 8000);
    let out = '';
    child.stdout.on('data', (chunk) => {
      out += chunk.toString();
      if (out.includes('BroCheck server listening')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    child.stderr.on('data', (chunk) => {
      out += chunk.toString();
    });
    child.on('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Server exited prematurely (${code}): ${out}`));
    });
  });

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    dbPath,
    captureFile,
    stop: () => {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    },
  };
}

async function apiJson(baseUrl, pathname, { method = 'GET', token = '', body } = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    // ignore
  }
  return { status: res.status, json };
}

test('Token Security: signToken/verifyToken enforces HMAC signature, exp & rejects legacy/tampered tokens', () => {
  const now = Date.now();
  const validTok = store.signToken({ id: 'usr-123', role: 'customer' }, { now });
  const decoded = store.verifyToken(validTok, { now: now + 1000 });
  assert.equal(decoded?.id, 'usr-123');
  assert.equal(decoded?.role, 'customer');
  assert.equal(decoded?.exp - decoded?.iat, store.TOKEN_TTL_MS);

  // Expired token must be rejected
  const expiredTok = store.signToken({ id: 'usr-123', role: 'customer' }, { now: now - 10_000, ttlMs: 5_000 });
  assert.equal(store.verifyToken(expiredTok, { now }), null);

  // Legacy token without `exp` claim must be rejected
  const legacyData = Buffer.from(JSON.stringify({ id: 'usr-123', role: 'customer', iat: now })).toString('base64url');
  const legacySig = crypto.createHmac('sha256', TEST_SECRET).update(legacyData).digest('base64url');
  assert.equal(store.verifyToken(`${legacyData}.${legacySig}`, { now }), null);

  // Tampered payload or signature must be rejected
  const [payloadB64, sigB64] = validTok.split('.');
  const forgedPayload = Buffer.from(
    JSON.stringify({ id: 'usr-123', role: 'admin', iat: now, exp: now + 60_000 })
  ).toString('base64url');
  assert.equal(store.verifyToken(`${forgedPayload}.${sigB64}`, { now }), null);
  assert.equal(store.verifyToken(`${payloadB64}.tampered_sig`, { now }), null);
  assert.equal(store.verifyToken('', { now }), null);
  assert.equal(store.verifyToken('a.b.c', { now }), null);
});

test('OTP Hash Security: stores salted HMAC hash and rejects invalid formats', () => {
  const rec = store.hashOtp('student@college.edu', '482910');
  assert.ok(rec.salt && rec.otpHash);
  assert.notEqual(rec.otpHash, '482910');
  assert.equal(store.verifyOtpHash('student@college.edu', '482910', rec), true);
  assert.equal(store.verifyOtpHash('other@college.edu', '482910', rec), false);
  assert.equal(store.verifyOtpHash('student@college.edu', '000000', rec), false);
  assert.equal(store.verifyOtpHash('student@college.edu', 'abc123', rec), false);
});

test('Auth Flow, Expired/Invalid Token Rejection, Rate Limiting & Password Reset Security', async () => {
  const srv = await startIsolatedServer({ mockResendStatus: 200 });
  try {
    const email = `sec_student_${Date.now()}@example.com`;
    // 1. Customer registration + login
    const reg = await apiJson(srv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Sec Student', email, password: 'Password1!' },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.json.token);

    const meOk = await apiJson(srv.baseUrl, '/api/auth/me', { token: reg.json.token });
    assert.equal(meOk.status, 200);
    assert.equal(meOk.json.user.email, email);

    // Invalid token & expired token rejected by HTTP API
    const meInvalid = await apiJson(srv.baseUrl, '/api/auth/me', { token: 'invalid.token' });
    assert.equal(meInvalid.status, 401);

    const expiredToken = store.signToken(
      { id: reg.json.user.id, role: 'customer' },
      { now: Date.now() - 10_000, ttlMs: 1_000 }
    );
    const meExpired = await apiJson(srv.baseUrl, '/api/auth/me', { token: expiredToken });
    assert.equal(meExpired.status, 401);

    // Role elevation attempt via forged role in signed token is rejected
    const mismatchRoleTok = store.signToken({ id: reg.json.user.id, role: 'admin' });
    const adminBlocked = await apiJson(srv.baseUrl, '/api/admin/overview', { token: mismatchRoleTok });
    assert.equal(adminBlocked.status, 403);
    const meRoleMismatch = await apiJson(srv.baseUrl, '/api/auth/me', { token: mismatchRoleTok });
    assert.equal(meRoleMismatch.status, 401);

    // 2. Email enumeration protection & NO demoOtp in response
    const unknownForgot = await apiJson(srv.baseUrl, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'does_not_exist@example.com' },
    });
    const knownForgot = await apiJson(srv.baseUrl, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
    assert.equal(unknownForgot.status, 200);
    assert.equal(knownForgot.status, 200);
    assert.equal(unknownForgot.json.message, knownForgot.json.message);
    assert.equal(knownForgot.json.demoOtp, undefined);

    // 3. Resend rate limiting (60s cooldown)
    const resendTooSoon = await apiJson(srv.baseUrl, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
    assert.equal(resendTooSoon.status, 429);

    // 4. Verify DB stores hashed OTP only (not plaintext) with 10-min expiry
    const capturedMail = JSON.parse(fs.readFileSync(srv.captureFile, 'utf8'));
    const otpMatch = String(capturedMail.text || '').match(/\b(\d{6})\b/);
    assert.ok(otpMatch, 'Mock email should contain 6-digit OTP');
    const realOtp = otpMatch[1];

    const dbSnapshot = JSON.parse(fs.readFileSync(srv.dbPath, 'utf8'));
    const storedRec = dbSnapshot.resetTokens?.[email];
    assert.ok(storedRec?.otpHash && storedRec?.salt);
    assert.equal(storedRec.otp, undefined);
    assert.ok(storedRec.expiresAt > Date.now() + 9 * 60 * 1000);
    assert.ok(storedRec.expiresAt <= Date.now() + 10 * 60 * 1000 + 2000);

    // 5. Wrong OTP attempts trigger 5-attempt lockout & invalidate OTP
    for (let i = 1; i <= 4; i += 1) {
      const wrong = await apiJson(srv.baseUrl, '/api/auth/reset-password', {
        method: 'POST',
        body: { email, otp: '000000', newPassword: 'NewPassword2!' },
      });
      assert.equal(wrong.status, 400);
    }
    const lockout = await apiJson(srv.baseUrl, '/api/auth/reset-password', {
      method: 'POST',
      body: { email, otp: '000000', newPassword: 'NewPassword2!' },
    });
    assert.equal(lockout.status, 429);

    // Real OTP must no longer work after lockout
    const postLockout = await apiJson(srv.baseUrl, '/api/auth/reset-password', {
      method: 'POST',
      body: { email, otp: realOtp, newPassword: 'NewPassword2!' },
    });
    assert.equal(postLockout.status, 400);
  } finally {
    srv.stop();
  }
});

test('Failed Email Delivery Invalidates OTP & Expired OTP Cannot Reset Password', async () => {
  // Part A: Email delivery failure invalidates OTP
  const failSrv = await startIsolatedServer({ mockResendStatus: 500 });
  try {
    const email = `mailfail_${Date.now()}@example.com`;
    await apiJson(failSrv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Mail Fail User', email, password: 'Password1!' },
    });
    const forgotFail = await apiJson(failSrv.baseUrl, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
    assert.equal(forgotFail.status, 503);
    assert.equal(forgotFail.json.demoOtp, undefined);

    const dbData = JSON.parse(fs.readFileSync(failSrv.dbPath, 'utf8'));
    assert.equal(dbData.resetTokens?.[email], undefined, 'OTP must be deleted when email delivery fails');
  } finally {
    failSrv.stop();
  }

  // Part B: Unconfigured email returns 503 and stores no OTP
  const noMailSrv = await startIsolatedServer({ mockResendStatus: 0 });
  try {
    const email = `nomail_${Date.now()}@example.com`;
    await apiJson(noMailSrv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'No Mail User', email, password: 'Password1!' },
    });
    const forgotUnconf = await apiJson(noMailSrv.baseUrl, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
    assert.equal(forgotUnconf.status, 503);
    assert.equal(forgotUnconf.json.demoOtp, undefined);
  } finally {
    noMailSrv.stop();
  }

  // Part C: Valid OTP resets password, expired OTP is rejected
  const okSrv = await startIsolatedServer({ mockResendStatus: 200 });
  try {
    const email = `resetok_${Date.now()}@example.com`;
    await apiJson(okSrv.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Reset Ok', email, password: 'OldPassword1!' },
    });
    const forgot = await apiJson(okSrv.baseUrl, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    });
    assert.equal(forgot.status, 200);
    const mailBody = JSON.parse(fs.readFileSync(okSrv.captureFile, 'utf8'));
    const otp = String(mailBody.text).match(/\b(\d{6})\b/)[1];

    const resetOk = await apiJson(okSrv.baseUrl, '/api/auth/reset-password', {
      method: 'POST',
      body: { email, otp, newPassword: 'NewPassword9!' },
    });
    assert.equal(resetOk.status, 200);

    const oldLogin = await apiJson(okSrv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email, password: 'OldPassword1!' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await apiJson(okSrv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email, password: 'NewPassword9!' },
    });
    assert.equal(newLogin.status, 200);

    // Expired OTP rejection: persist expired OTP record, restart server on same DB, and assert HTTP reset fails with 400
    okSrv.stop();
    const expiredDb = JSON.parse(fs.readFileSync(okSrv.dbPath, 'utf8'));
    const expOtp = '654321';
    const { salt, otpHash } = store.hashOtp(email, expOtp);
    expiredDb.resetTokens = {
      [email]: { salt, otpHash, expiresAt: Date.now() - 1000, attempts: 0 },
    };
    fs.writeFileSync(okSrv.dbPath, JSON.stringify(expiredDb, null, 2));

    const port2 = 18000 + Math.floor(Math.random() * 10000);
    const srv2 = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      env: {
        ...process.env,
        PORT: String(port2),
        HOST: '127.0.0.1',
        BROCHECK_DB_PATH: okSrv.dbPath,
        BROCHECK_SECRET: TEST_SECRET,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('srv2 timeout')), 8000);
      let out = '';
      srv2.stdout.on('data', (d) => {
        out += d.toString();
        if (out.includes('BroCheck server listening')) {
          clearTimeout(t);
          resolve();
        }
      });
    });
    try {
      const expiredReset = await apiJson(`http://127.0.0.1:${port2}`, '/api/auth/reset-password', {
        method: 'POST',
        body: { email, otp: expOtp, newPassword: 'EvenNewerPassword!' },
      });
      assert.equal(expiredReset.status, 400);
    } finally {
      srv2.kill('SIGTERM');
    }
  } finally {
    okSrv.stop();
  }
});

test('Offline Mode Security: rejects offline admin login, /api/admin/*, backup role escalation, & offline OTP; keeps offline customer working', async () => {
  const storageMap = new Map();
  const prevWindow = globalThis.window;
  const prevLocalStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  try {
    globalThis.localStorage = {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
      get length() {
        return storageMap.size;
      },
      key: (i) => Array.from(storageMap.keys())[i] || null,
    };
    globalThis.window = {
      location: { hostname: 'brocheck.local', protocol: 'https:' },
      crypto: crypto.webcrypto,
    };
    globalThis.fetch = async () => {
      throw new Error('Network call unexpectedly attempted during offline test');
    };

    const apiMod = await import(`../src/data/api.js?t=${Date.now()}`);
    const { api, importBackupPayload, setStoredToken, setCloudUrl } = apiMod;
    setCloudUrl('');

    // 1. Offline customer register & login work normally
    const custEmail = 'offline_student@college.edu';
    const reg = await api.register({ name: 'Offline Bro', email: custEmail, password: 'StudentPass1!' });
    assert.equal(reg.user.role, 'customer');

    setStoredToken('');
    const login = await api.login({ email: custEmail, password: 'StudentPass1!', role: 'customer' });
    assert.equal(login.user.role, 'customer');

    // 2. Offline admin login must be rejected
    await assert.rejects(
      () => api.login({ email: 'gojiyaarjun47@yahoo.com', password: 'anything', role: 'admin' }),
      /Offline mode mein Admin login allowed nahi/
    );

    // 3. Offline admin routes must be rejected even if backup or localStorage attempts admin injection
    importBackupPayload({
      app: 'BroCheck',
      version: 1,
      db: {
        users: [
          {
            id: 'usr-evil-admin',
            name: 'Evil',
            email: 'evil@local.test',
            role: 'admin',
            passHash: 'fake',
          },
        ],
      },
    });
    const rawDb = JSON.parse(storageMap.get('brocheck_standalone_db_v2'));
    assert.equal(rawDb.users.some((u) => u.role === 'admin'), false, 'Backup import must never store admin user');

    await assert.rejects(() => api.adminOverview(), /Offline mode mein Admin access allowed nahi/);
    await assert.rejects(
      () => api.updateAdminSettings({ merchantUpiId: 'attacker@upi' }),
      /Offline mode mein Admin access allowed nahi/
    );
    await assert.rejects(() => api.forgotPassword(custEmail), /Offline mode mein password reset OTP unavailable/);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocalStorage;
  }
});

test('Frontend & Edge Function Static Security Verification', () => {
  const authModalSrc = fs.readFileSync(path.join(ROOT, 'src/components/AuthModal.jsx'), 'utf8');
  assert.equal(authModalSrc.includes('demoOtp'), false);
  assert.equal(authModalSrc.includes('demoOtpHint'), false);
  assert.equal(authModalSrc.includes('otp-hint-box'), false);

  const apiSrc = fs.readFileSync(path.join(ROOT, 'src/data/api.js'), 'utf8');
  assert.equal(apiSrc.includes('ADMIN_SHA256'), false);
  assert.equal(apiSrc.includes('DEMO_SHA256'), false);
  assert.equal(apiSrc.includes('demoOtp'), false);

  const supaSrc = fs.readFileSync(path.join(ROOT, 'supabase/functions/brocheck-api/index.ts'), 'utf8');
  assert.equal(supaSrc.includes('demoOtp:'), false);
  assert.ok(supaSrc.includes('OTP_EXPIRY_MS = 10 * 60 * 1000'));
  assert.ok(supaSrc.includes('OTP_MAX_ATTEMPTS = 5'));
  assert.ok(supaSrc.includes('typeof decoded.exp !== "number"'));
  assert.ok(supaSrc.includes('verifyOtpHash'));

  // Parse TypeScript cleanly with local esbuild
  execFileSync(path.join(ROOT, 'node_modules/.bin/esbuild'), [
    'supabase/functions/brocheck-api/index.ts',
    '--outfile=' + path.join(TEST_TMP, 'edge-check.js'),
  ], { cwd: ROOT });
});
