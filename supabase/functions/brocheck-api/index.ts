import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ADMIN_EMAIL = (Deno.env.get("ADMIN_EMAIL") || "gojiyaarjun47@yahoo.com").toLowerCase();
const DEFAULT_ADMIN_HASH =
  "pbkdf2:8402b39ceb7ac2897d5d822d6bda2a5c:a2c94b68d6bb48eaa390789e7d61920c8a41ec1dbac2fdddeb4431078acd7b58";
const TOKEN_TTL_MS = Math.max(
  60 * 1000,
  Number(Deno.env.get("AUTH_TOKEN_TTL_MS") || "") || 7 * 24 * 60 * 60 * 1000
);
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_RATE_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_REQUESTS_PER_WINDOW = 5;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Device-Id, X-Api-Key, X-Api-Secret, apikey",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function parseChatIds(raw = ""): string[] {
  const parts = String(raw || "")
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

function shouldSendTelegramEvent(cfg: any, eventType: string) {
  if (!cfg || !cfg.enabled || !String(cfg.botToken || "").trim()) return false;
  if (parseChatIds(cfg.chatIds).length === 0) return false;
  if (eventType === "payment") return cfg.notifyPayments !== false;
  if (eventType === "signup") return cfg.notifySignups !== false;
  if (eventType === "election") return cfg.notifyElections !== false;
  return true;
}

async function sendTelegramAlert(cfg: any, htmlText: string, eventType = "") {
  if (eventType && !shouldSendTelegramEvent(cfg, eventType)) {
    return { sent: 0, total: 0, skipped: true, errors: [] as string[] };
  }
  const token = String(cfg?.botToken || "").trim();
  const chatIds = parseChatIds(cfg?.chatIds || "");
  if (!token || chatIds.length === 0) {
    return { sent: 0, total: 0, errors: ["Bot Token ya Chat ID missing hai."] };
  }
  const results = await Promise.all(
    chatIds.map(async (chatId) => {
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: htmlText,
            parse_mode: "HTML",
            disable_web_page_preview: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.ok === false) {
          return { chatId, ok: false, error: data.description || `HTTP ${res.status}` };
        }
        return { chatId, ok: true };
      } catch (err: any) {
        return { chatId, ok: false, error: err?.message || "Network error" };
      }
    })
  );
  return {
    sent: results.filter((r) => r.ok).length,
    total: chatIds.length,
    errors: results.filter((r) => !r.ok).map((r) => `${r.chatId}: ${r.error}`),
  };
}

async function detectTelegramChats(botToken: string) {
  const token = String(botToken || "").trim();
  if (!token) throw new Error("Pehle BotFather se mila Bot Token daalein.");
  const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=30`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.description || "Telegram Bot Token invalid hai.");
  }
  const seen = new Map<string, { id: string; label: string; type: string }>();
  for (const upd of data.result || []) {
    const chat =
      upd.message?.chat ||
      upd.edited_message?.chat ||
      upd.channel_post?.chat ||
      upd.my_chat_member?.chat;
    if (!chat || chat.id === undefined) continue;
    const id = String(chat.id);
    if (seen.has(id)) continue;
    const label =
      chat.title ||
      [chat.first_name, chat.last_name].filter(Boolean).join(" ") ||
      (chat.username ? `@${chat.username}` : id);
    seen.set(id, { id, label, type: chat.type || "private" });
  }
  const chats = [...seen.values()];
  return { chats, chatIdsCsv: chats.map((c) => c.id).join(", ") };
}

function getPublicSettings(settings: any) {
  const { mail: _m, autoVerify: _a, rupeo, telegram: _tg, ...pub } = settings || {};
  return {
    ...pub,
    rupeoEnabled: Boolean(rupeo?.enabled && rupeo?.baseUrl && rupeo?.apiKey && rupeo?.apiSecret),
  };
}

function sendJson(status: number, data: unknown) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

function hexFromBytes(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesFromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hashPassword(password: string): Promise<string> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations: 100000, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return `pbkdf2:${hexFromBytes(saltBytes)}:${hexFromBytes(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith("pbkdf2:")) {
    const [, saltHex, hashHex] = stored.split(":");
    if (!saltHex || !hashHex) return false;
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: bytesFromHex(saltHex), iterations: 100000, hash: "SHA-256" },
      keyMaterial,
      256
    );
    return timingSafeEqual(new Uint8Array(bits), bytesFromHex(hashHex));
  }
  return false;
}

async function getTokenKey(): Promise<CryptoKey> {
  const secretSeed = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`brocheck-token-v1:${SUPABASE_SERVICE_ROLE_KEY}`)
  );
  return crypto.subtle.importKey(
    "raw",
    secretSeed,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function signToken(
  payload: Record<string, unknown>,
  now = Date.now(),
  ttlMs = TOKEN_TTL_MS
): Promise<string> {
  const data = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ ...payload, iat: now, exp: now + ttlMs }))
  );
  const key = await getTokenKey();
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyToken(
  token: string,
  now = Date.now()
): Promise<Record<string, unknown> | null> {
  if (typeof token !== "string" || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;
  try {
    const key = await getTokenKey();
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(sig),
      new TextEncoder().encode(data)
    );
    if (!ok) return null;
    const decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(data)));
    if (!decoded || typeof decoded !== "object") return null;
    if (typeof decoded.id !== "string" || !decoded.id) return null;
    if (typeof decoded.iat !== "number" || typeof decoded.exp !== "number") return null;
    if (!Number.isFinite(decoded.iat) || !Number.isFinite(decoded.exp)) return null;
    if (decoded.iat > now + 5 * 60 * 1000) return null;
    if (now >= decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function hashOtp(email: string, otp: string) {
  const salt = randomHex(16);
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const key = await getTokenKey();
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${salt}:${normalizedEmail}:${String(otp || "").trim()}`)
  );
  return { salt, otpHash: hexFromBytes(new Uint8Array(sig)) };
}

async function verifyOtpHash(email: string, otp: string, record: any): Promise<boolean> {
  const cleanOtp = String(otp || "").trim();
  if (!record || typeof record.salt !== "string" || typeof record.otpHash !== "string") return false;
  if (!/^\d{6}$/.test(cleanOtp)) return false;
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const key = await getTokenKey();
  try {
    return await crypto.subtle.verify(
      "HMAC",
      key,
      bytesFromHex(record.otpHash),
      new TextEncoder().encode(`${record.salt}:${normalizedEmail}:${cleanOtp}`)
    );
  } catch {
    return false;
  }
}

function randomHex(bytesLen: number): string {
  return hexFromBytes(crypto.getRandomValues(new Uint8Array(bytesLen)));
}

function generateJoinCode(): string {
  return "BC" + randomHex(2).toUpperCase();
}

function generateReferralCode(name = "BRO"): string {
  const clean = String(name || "BRO")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, "X");
  return `BRO-${clean}${randomHex(2).toUpperCase()}`;
}

function sanitizePhotoUrl(raw: unknown): string {
  const val = String(raw || "").trim();
  if (!val || val.length > 220000) return "";
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) return val;
  if (/^https:\/\/.+/i.test(val)) return val;
  return "";
}

function getNextDayElevenWindow(fromDate = new Date()) {
  const closeDate = new Date(fromDate);
  closeDate.setDate(closeDate.getDate() + 1);
  closeDate.setHours(11, 0, 0, 0);
  const announceDate = new Date(closeDate);
  const offsetMinutes = crypto.getRandomValues(new Uint8Array(1))[0] % 31;
  announceDate.setMinutes(offsetMinutes, 0, 0);
  return {
    closesAt: closeDate.toISOString(),
    winnerAt: announceDate.toISOString(),
  };
}

function computeWinner(election: any) {
  const candidates = election.candidates || [];
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0));
  const top = sorted[0];
  const totalVotes = candidates.reduce((s: number, c: any) => s + Number(c.votes || 0), 0);
  const pct = totalVotes > 0 ? Math.round((Number(top.votes || 0) / totalVotes) * 100) : 0;
  return {
    candidateId: top.id,
    name: top.name,
    badge: top.badge,
    emoji: top.emoji || "🏆",
    symbolName: top.symbolName || "",
    photoUrl: top.photoUrl || "",
    votes: Number(top.votes || 0),
    totalVotes,
    pct,
    declaredAt: election.winner?.declaredAt || new Date().toISOString(),
  };
}

function syncElectionSchedule(election: any) {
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

function sanitizeUser(user: any) {
  if (!user) return null;
  const { passwordHash: _ph, appState: _as, ...safe } = user;
  const tier = safe.tier || (safe.isProPlus ? "pro_plus" : safe.isPro ? "pro" : "free");
  const tempProActive = Boolean(
    safe.proExpiresAt && new Date(safe.proExpiresAt).getTime() > Date.now()
  );
  return {
    ...safe,
    college: safe.college || "",
    course: safe.course || "",
    rollNo: safe.rollNo || "",
    referralCode: safe.referralCode || "BRO-USER",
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
      safe.isPro || tier === "pro" || tier === "pro_plus" || safe.role === "admin" || tempProActive
    ),
    isProPlus: Boolean(safe.isProPlus || tier === "pro_plus" || safe.role === "admin"),
  };
}

function sanitizeElectionForUser(election: any, userId: string, deviceId: string) {
  syncElectionSchedule(election);
  const userReceipt = userId ? election.receiptsByUser?.[userId] : null;
  const votedByUser = Boolean(userId && election.votedUserIds?.includes(userId));
  const votedByDevice = Boolean(deviceId && election.votedDeviceIds?.includes(deviceId));
  const totalVotes = (election.candidates || []).reduce((s: number, c: any) => s + Number(c.votes || 0), 0);
  return {
    id: election.id,
    kind: election.kind || "official",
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
    receiptCode: userReceipt?.receiptCode || (votedByDevice ? "DEVICE-LOCKED" : null),
  };
}

async function getStoreValue<T>(key: string, fallback: T): Promise<T> {
  const { data } = await supabase.from("brocheck_store").select("data").eq("key", key).maybeSingle();
  if (data && data.data !== undefined && data.data !== null) {
    return data.data as T;
  }
  await setStoreValue(key, fallback);
  return fallback;
}

async function setStoreValue(key: string, val: unknown): Promise<void> {
  await supabase
    .from("brocheck_store")
    .upsert({ key, data: val, updated_at: new Date().toISOString() }, { onConflict: "key" });
}

function defaultSettings() {
  return {
    merchantUpiId: "ahirarjun47-8@oksbi",
    merchantName: "A. J • BroCheck",
    proPriceMonthly: 29,
    proPriceQuarterly: 79,
    proPlusPrice: 499,
    superVotePrice: 10,
    budgetResetPrice: 18,
    mail: {
      smtpHost: "smtp.gmail.com",
      smtpPort: 465,
      smtpUser: "",
      smtpPass: "",
      fromEmail: "",
      resendApiKey: "",
    },
    autoVerify: {
      enabled: true,
      apiKey: "bc_key_" + randomHex(10),
      apiSecret: "bc_sec_" + randomHex(18),
    },
    rupeo: {
      enabled: false,
      baseUrl: "https://rupeo.onrender.com",
      apiKey: "",
      apiSecret: "",
    },
    telegram: {
      enabled: false,
      botToken: "",
      chatIds: "",
      notifyPayments: true,
      notifySignups: true,
      notifyElections: true,
    },
    sponsorBanner: {
      enabled: false,
      tag: "CAMPUS SPONSOR",
      title: "",
      subtitle: "",
      ctaText: "Check Offer",
      url: "",
      clicks: 0,
    },
  };
}

async function getSettings() {
  const s = await getStoreValue<any>("settings", defaultSettings());
  return { ...defaultSettings(), ...s };
}

async function ensureAdminUser() {
  const { data } = await supabase
    .from("brocheck_users")
    .select("id, data")
    .ilike("email", ADMIN_EMAIL)
    .maybeSingle();
  if (!data) {
    const adminUser = {
      id: "usr-admin-1",
      name: "Arjun Gojiya",
      email: ADMIN_EMAIL,
      role: "admin",
      tier: "pro_plus",
      isPro: true,
      isProPlus: true,
      referralCode: "BRO-ARJUN",
      referralCount: 0,
      passwordHash: DEFAULT_ADMIN_HASH,
      createdAt: new Date().toISOString(),
    };
    await supabase.from("brocheck_users").upsert({
      id: adminUser.id,
      email: adminUser.email,
      role: "admin",
      data: adminUser,
      created_at: adminUser.createdAt,
      updated_at: adminUser.createdAt,
    });
  }
}

async function getUserById(id: string) {
  const { data } = await supabase.from("brocheck_users").select("data").eq("id", id).maybeSingle();
  return data?.data || null;
}

async function getUserByEmail(email: string) {
  const { data } = await supabase
    .from("brocheck_users")
    .select("data")
    .ilike("email", email.trim().toLowerCase())
    .maybeSingle();
  return data?.data || null;
}

async function saveUser(user: any) {
  await supabase.from("brocheck_users").upsert(
    {
      id: user.id,
      email: String(user.email).toLowerCase(),
      role: user.role || "customer",
      data: user,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
}

async function getAllUsers() {
  const { data } = await supabase.from("brocheck_users").select("data");
  return (data || []).map((r: any) => r.data);
}

async function getAuthUser(req: Request) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const decoded = await verifyToken(token);
  if (!decoded || typeof decoded.id !== "string") return null;
  const user = await getUserById(decoded.id);
  if (!user || decoded.role !== user.role) return null;
  return user;
}

function getDeviceId(req: Request, body: any = {}) {
  return String(req.headers.get("x-device-id") || body.deviceId || "").trim();
}

async function sendOtpEmail({ to, otp, mailConfig }: { to: string; otp: string; mailConfig: any }) {
  const resendKey = Deno.env.get("RESEND_API_KEY") || mailConfig?.resendApiKey || "";
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: Deno.env.get("MAIL_FROM") || mailConfig?.fromEmail || "BroCheck <onboarding@resend.dev>",
          to: [to],
          subject: "BroCheck Password Reset Code",
          html: `<p>Your 6-digit BroCheck reset code is <strong>${otp}</strong> (valid 10 minutes).</p>`,
        }),
      });
      if (res.ok) return { sent: true, provider: "resend" };
    } catch {
      return { sent: false };
    }
  }
  return { sent: false };
}

async function rupeoSignHeaders(apiKey: string, apiSecret: string, method: string, pathStr: string, bodyStr: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const payload = `${timestamp}${method.toUpperCase()}${pathStr}${bodyStr}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return {
    "Content-Type": "application/json",
    "X-Api-Key": apiKey,
    "X-Timestamp": timestamp,
    "X-Signature": hexFromBytes(new Uint8Array(sig)),
  };
}

function parseUpiNotification(title = "", text = "") {
  const combined = `${title} ${text}`;
  const amtMatch = combined.match(/(?:₹|rs\.?|inr)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i);
  const amount = amtMatch ? Math.round(Number(amtMatch[1].replace(/,/g, ""))) : 0;
  const utrMatch = combined.match(/\b(\d{12})\b/);
  return { amount, utr: utrMatch ? utrMatch[1] : "", combined: combined.slice(0, 240) };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    await ensureAdminUser();
    const rawPath = new URL(req.url).pathname;
    const apiIdx = rawPath.indexOf("/api/");
    const pathname = apiIdx >= 0 ? rawPath.slice(apiIdx) : rawPath;
    const method = req.method.toUpperCase();
    const readJson = async () => {
      try {
        return await req.json();
      } catch {
        return {};
      }
    };

    if (method === "GET" && pathname === "/api/health") {
      return sendJson(200, {
        ok: true,
        service: "brocheck",
        storage: "supabase-postgres",
        time: new Date().toISOString(),
      });
    }

    if (method === "GET" && pathname === "/api/config") {
      const settings = await getSettings();
      const affiliateDeals = await getStoreValue<any[]>("affiliateDeals", []);
      return sendJson(200, { settings: getPublicSettings(settings), affiliateDeals });
    }

    if (method === "GET" && pathname === "/api/deals") {
      const deals = await getStoreValue<any[]>("affiliateDeals", []);
      const settings = await getSettings();
      return sendJson(200, { deals, sponsorBanner: settings.sponsorBanner || { enabled: false } });
    }

    const dealClickMatch = pathname.match(/^\/api\/deals\/([^/]+)\/click$/);
    if (method === "POST" && dealClickMatch) {
      const deals = await getStoreValue<any[]>("affiliateDeals", []);
      const deal = deals.find((d) => d.id === dealClickMatch[1]);
      if (!deal) return sendJson(404, { error: "Deal not found" });
      deal.clicks = Number(deal.clicks || 0) + 1;
      await setStoreValue("affiliateDeals", deals);
      return sendJson(200, { clicks: deal.clicks, url: deal.url });
    }

    if (method === "POST" && pathname === "/api/sponsor/click") {
      const settings = await getSettings();
      settings.sponsorBanner = settings.sponsorBanner || { enabled: false, clicks: 0 };
      settings.sponsorBanner.clicks = Number(settings.sponsorBanner.clicks || 0) + 1;
      await setStoreValue("settings", settings);
      return sendJson(200, { clicks: settings.sponsorBanner.clicks });
    }

    if (method === "POST" && pathname === "/api/admin/deals") {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const brand = String(body.brand || "").trim();
      const offer = String(body.offer || "").trim();
      const url = String(body.url || "").trim();
      if (!brand || !offer || !/^https?:\/\//i.test(url)) {
        return sendJson(400, { error: "Brand, Offer aur valid https:// Affiliate Link daalein." });
      }
      const deals = await getStoreValue<any[]>("affiliateDeals", []);
      const deal = {
        id: `deal-${Date.now()}`,
        brand,
        offer,
        code: String(body.code || "").trim().toUpperCase(),
        badge: String(body.badge || "Affiliate").trim(),
        url,
        clicks: 0,
        createdAt: new Date().toISOString(),
      };
      deals.unshift(deal);
      await setStoreValue("affiliateDeals", deals);
      return sendJson(201, { deal, deals });
    }

    const adminDealDelMatch = pathname.match(/^\/api\/admin\/deals\/([^/]+)$/);
    if (method === "DELETE" && adminDealDelMatch) {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const deals = (await getStoreValue<any[]>("affiliateDeals", [])).filter((d) => d.id !== adminDealDelMatch[1]);
      await setStoreValue("affiliateDeals", deals);
      return sendJson(200, { ok: true, deals });
    }

    // Auth: Register
    if (method === "POST" && pathname === "/api/auth/register") {
      const body = await readJson();
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const refInput = String(body.referralCode || "").trim().toUpperCase();
      const deviceId = getDeviceId(req, body);

      if (!name || !email.includes("@") || password.length < 6) {
        return sendJson(400, { error: "Valid naam, email aur kam se kam 6 characters ka password daalein." });
      }
      if (await getUserByEmail(email)) {
        return sendJson(409, { error: "Ye email already registered hai. Login karein!" });
      }

      let referredBy: string | null = null;
      let referralRewarded = false;
      if (refInput) {
        const allUsers = await getAllUsers();
        const referrer = allUsers.find((u) => (u.referralCode || "").toUpperCase() === refInput);
        if (referrer) {
          referredBy = referrer.id;
          if (!deviceId || referrer.deviceId !== deviceId) {
            referrer.referralCount = Number(referrer.referralCount || 0) + 1;
            if (referrer.referralCount >= 3 && referrer.referralCount % 3 === 0) {
              const baseMs =
                referrer.proExpiresAt && new Date(referrer.proExpiresAt).getTime() > Date.now()
                  ? new Date(referrer.proExpiresAt).getTime()
                  : Date.now();
              referrer.proExpiresAt = new Date(baseMs + 7 * 24 * 60 * 60 * 1000).toISOString();
            }
            await saveUser(referrer);
            referralRewarded = true;
          }
        }
      }

      const newUser = {
        id: `usr-${Date.now()}`,
        name,
        email,
        role: "customer",
        tier: "free",
        isPro: false,
        isProPlus: false,
        deviceId: deviceId || null,
        referralCode: generateReferralCode(name),
        referralCount: 0,
        referredBy,
        streakDays: 0,
        xp: 0,
        passwordHash: await hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      await saveUser(newUser);
      const token = await signToken({ id: newUser.id, role: newUser.role });
      const settings = await getSettings();
      await sendTelegramAlert(
        settings.telegram,
        `👤 <b>New Student Signup!</b>\nName: <b>${escapeHtml(name)}</b>\nEmail: <code>${escapeHtml(email)}</code>`,
        "signup"
      ).catch(() => {});
      return sendJson(201, {
        token,
        user: sanitizeUser(newUser),
        appState: null,
        settings: getPublicSettings(settings),
        referralRewarded,
      });
    }

    // Auth: Login
    if (method === "POST" && pathname === "/api/auth/login") {
      const body = await readJson();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const user = await getUserByEmail(email);
      if (!user || !(await verifyPassword(password, user.passwordHash))) {
        return sendJson(401, { error: "Email ya password galat hai!" });
      }
      if (body.role === "admin" && user.role !== "admin") {
        return sendJson(403, { error: "Ye account Admin nahi hai." });
      }
      const deviceId = getDeviceId(req, body);
      if (deviceId && !user.deviceId) {
        user.deviceId = deviceId;
        await saveUser(user);
      }
      const token = await signToken({ id: user.id, role: user.role });
      const settings = await getSettings();
      return sendJson(200, {
        token,
        user: sanitizeUser(user),
        appState: user.appState || null,
        settings: getPublicSettings(settings),
      });
    }

    // Auth: Me
    if (method === "GET" && pathname === "/api/auth/me") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Unauthorized" });
      const settings = await getSettings();
      return sendJson(200, {
        user: sanitizeUser(user),
        appState: user.appState || null,
        settings: getPublicSettings(settings),
      });
    }

    // Auth: Forgot Password (salted HMAC OTP hash, 10-min expiry, rate-limited, no demoOtp, invalidate on mail failure)
    if (method === "POST" && pathname === "/api/auth/forgot-password") {
      const body = await readJson();
      const email = String(body.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) {
        return sendJson(400, { error: "Valid registered email address daalein." });
      }

      const now = Date.now();
      const rateLimits = await getStoreValue<Record<string, any>>("resetRateLimits", {});
      const rate = rateLimits[email] || { windowStart: now, count: 0, lastSentAt: 0 };

      if (rate.lastSentAt && now - rate.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - rate.lastSentAt)) / 1000);
        return sendJson(429, { error: `Please ${waitSec} second baad naya reset code request karein.` });
      }
      if (now - rate.windowStart >= OTP_RATE_WINDOW_MS) {
        rate.windowStart = now;
        rate.count = 0;
      }
      if (rate.count >= OTP_MAX_REQUESTS_PER_WINDOW) {
        return sendJson(429, { error: "Bahut zyada OTP requests ho gayi hain. 15 minute baad dobara try karein." });
      }

      rate.count += 1;
      rate.lastSentAt = now;
      rateLimits[email] = rate;
      await setStoreValue("resetRateLimits", rateLimits);

      const settings = await getSettings();
      const hasEmailProvider = Boolean(Deno.env.get("RESEND_API_KEY") || settings.mail?.resendApiKey);
      if (!hasEmailProvider) {
        return sendJson(503, { error: "Password reset email service configured nahi hai. Admin se contact karein." });
      }

      const genericOkMsg =
        "Agar ye email registered hai, to 6-digit reset code bhej diya gaya hai. Inbox ya Spam check karein.";
      const user = await getUserByEmail(email);
      if (!user) {
        return sendJson(200, { message: genericOkMsg, emailSent: true });
      }

      const otpNum = crypto.getRandomValues(new Uint32Array(1))[0] % 900000;
      const otp = String(100000 + otpNum);
      const { salt, otpHash } = await hashOtp(email, otp);
      const tokens = await getStoreValue<Record<string, any>>("resetTokens", {});
      tokens[email] = {
        salt,
        otpHash,
        expiresAt: now + OTP_EXPIRY_MS,
        attempts: 0,
        createdAt: now,
      };
      await setStoreValue("resetTokens", tokens);

      const mailRes = await sendOtpEmail({ to: email, otp, mailConfig: settings.mail });
      if (!mailRes.sent) {
        delete tokens[email];
        await setStoreValue("resetTokens", tokens);
        return sendJson(503, { error: "Reset email deliver nahi ho saka. Kripya kuch der baad try karein." });
      }

      return sendJson(200, { message: genericOkMsg, emailSent: true });
    }

    // Auth: Reset Password (hashed OTP check, attempt lockout, 10-min expiry, generic messages)
    if (method === "POST" && pathname === "/api/auth/reset-password") {
      const body = await readJson();
      const email = String(body.email || "").trim().toLowerCase();
      const otp = String(body.otp || "").trim();
      const newPassword = String(body.newPassword || "");
      const genericErr = "Reset code galat ya expire ho chuka hai.";

      if (newPassword.length < 6) {
        return sendJson(400, { error: "Naya password kam se kam 6 characters ka rakhein." });
      }

      const tokens = await getStoreValue<Record<string, any>>("resetTokens", {});
      const record = tokens[email];
      if (!record || !record.otpHash || !record.salt) {
        return sendJson(400, { error: genericErr });
      }

      if (Date.now() > Number(record.expiresAt || 0)) {
        delete tokens[email];
        await setStoreValue("resetTokens", tokens);
        return sendJson(400, { error: genericErr });
      }

      const attempts = Number(record.attempts || 0);
      if (attempts >= OTP_MAX_ATTEMPTS) {
        delete tokens[email];
        await setStoreValue("resetTokens", tokens);
        return sendJson(429, { error: "Bahut zyada galat attempts! Naya reset code request karein." });
      }

      const validOtp = await verifyOtpHash(email, otp, record);
      if (!validOtp) {
        record.attempts = attempts + 1;
        if (record.attempts >= OTP_MAX_ATTEMPTS) {
          delete tokens[email];
          await setStoreValue("resetTokens", tokens);
          return sendJson(429, { error: "Bahut zyada galat attempts! Naya reset code request karein." });
        }
        await setStoreValue("resetTokens", tokens);
        return sendJson(400, { error: genericErr });
      }

      const user = await getUserByEmail(email);
      delete tokens[email];
      await setStoreValue("resetTokens", tokens);
      if (!user) {
        return sendJson(400, { error: genericErr });
      }
      user.passwordHash = await hashPassword(newPassword);
      await saveUser(user);
      return sendJson(200, { message: "Password reset ho gaya! Ab naye password se login karein." });
    }

    // Auth: Change Password
    if (method === "POST" && pathname === "/api/auth/change-password") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Unauthorized" });
      const body = await readJson();
      if (!(await verifyPassword(String(body.currentPassword || ""), user.passwordHash))) {
        return sendJson(400, { error: "Purana (current) password galat hai!" });
      }
      if (String(body.newPassword || "").length < 6) {
        return sendJson(400, { error: "Naya password kam se kam 6 characters ka rakhein." });
      }
      user.passwordHash = await hashPassword(String(body.newPassword));
      await saveUser(user);
      return sendJson(200, { message: "New password updated successfully ✅" });
    }

    // Auth: Update Profile
    if (method === "POST" && pathname === "/api/auth/profile") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Unauthorized" });
      const body = await readJson();
      if (typeof body.name === "string" && body.name.trim()) user.name = body.name.trim();
      if (typeof body.college === "string") user.college = body.college.trim();
      if (typeof body.course === "string") user.course = body.course.trim();
      if (typeof body.rollNo === "string") user.rollNo = body.rollNo.trim().toUpperCase().replace(/\s+/g, "");
      if (typeof body.streakDays === "number") user.streakDays = Math.max(0, Math.round(body.streakDays));
      if (typeof body.xp === "number") user.xp = Math.max(0, Math.round(body.xp));
      if (body.notifications && typeof body.notifications === "object") {
        user.notifications = { ...(user.notifications || {}), ...body.notifications };
      }
      await saveUser(user);
      return sendJson(200, { user: sanitizeUser(user) });
    }

    // Auth: Sync User App State (expenses, splits, goals, profile)
    if (method === "POST" && pathname === "/api/auth/state") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Unauthorized" });
      const body = await readJson();
      const prevState = user.appState || {};
      const nextProfile = body.profile && typeof body.profile === "object" ? body.profile : prevState.profile || {};
      user.appState = {
        profile: nextProfile,
        expenses: Array.isArray(body.expenses) ? body.expenses : prevState.expenses || [],
        splits: Array.isArray(body.splits) ? body.splits : prevState.splits || [],
        goals: Array.isArray(body.goals) ? body.goals : prevState.goals || [],
        updatedAt: String(body.updatedAt || new Date().toISOString()),
      };
      if (typeof nextProfile.streakDays === "number") user.streakDays = Math.max(0, Math.round(nextProfile.streakDays));
      if (typeof nextProfile.xp === "number") user.xp = Math.max(0, Math.round(nextProfile.xp));
      await saveUser(user);
      return sendJson(200, { ok: true, appState: user.appState });
    }

    // Payments
    if (method === "POST" && pathname === "/api/payments/submit") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Pehle Customer Login karein." });
      const body = await readJson();
      const settings = await getSettings();
      const rawUtr = String(body.utr || "").trim();
      const utr = rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`;
      const plan =
        body.plan === "budget_reset"
          ? "budget_reset"
          : body.plan === "pro_plus"
            ? "pro_plus"
            : body.plan === "quarterly"
              ? "quarterly"
              : "monthly";
      const amount =
        plan === "budget_reset"
          ? settings.budgetResetPrice || 18
          : plan === "pro_plus"
            ? settings.proPlusPrice || 499
            : plan === "quarterly"
              ? settings.proPriceQuarterly
              : settings.proPriceMonthly;
      const payment = {
        id: `pay-${Date.now()}`,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        plan,
        amount,
        utr,
        paidToUpi: settings.merchantUpiId,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      const payments = await getStoreValue<any[]>("payments", []);
      payments.unshift(payment);
      await setStoreValue("payments", payments);
      const planLabel =
        plan === "budget_reset"
          ? "🔄 Reset Total Used"
          : plan === "pro_plus"
            ? "👑 Premium+ Election"
            : plan === "quarterly"
              ? "⚡ Pro Quarterly"
              : "⚡ Pro Monthly";
      await sendTelegramAlert(
        settings.telegram,
        `💸 <b>New Payment / UTR Submitted</b>\nPlan: <b>${planLabel}</b>\nAmount: <b>₹${amount}</b>\nStudent: ${escapeHtml(user.name)} (<code>${escapeHtml(user.email)}</code>)\nUTR: <code>${escapeHtml(utr)}</code>`,
        "payment"
      ).catch(() => {});
      return sendJson(201, { payment });
    }

    if (method === "GET" && pathname === "/api/payments/my") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Unauthorized" });
      const payments = (await getStoreValue<any[]>("payments", [])).filter((p) => p.userId === user.id);
      const safe = sanitizeUser(user);
      return sendJson(200, {
        payments,
        isPro: safe.isPro,
        isProPlus: safe.isProPlus,
        lastBudgetResetAt: safe.lastBudgetResetAt || null,
        user: safe,
      });
    }

    // Elections: List active & pastWinners
    if (method === "GET" && pathname === "/api/elections") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const deviceId = getDeviceId(req);
      const allElec = await getStoreValue<any[]>("elections", []);
      const visible = allElec.filter(
        (e) =>
          user.role === "admin" ||
          e.createdById === user.id ||
          e.joinedByUserIds?.includes(user.id) ||
          e.votedUserIds?.includes(user.id)
      );
      const before = JSON.stringify(visible.map((e) => ({ id: e.id, isOpen: e.isOpen, winner: Boolean(e.winner) })));
      const sanitized = visible.map((e) => sanitizeElectionForUser(e, user.id, deviceId));
      const after = JSON.stringify(visible.map((e) => ({ id: e.id, isOpen: e.isOpen, winner: Boolean(e.winner) })));
      if (before !== after) await setStoreValue("elections", allElec);

      const nominations = (await getStoreValue<any[]>("nominations", [])).filter((n) => n.userId === user.id);
      const superVotes = (await getStoreValue<any[]>("superVotes", [])).filter((sv) => sv.userId === user.id);
      return sendJson(200, {
        elections: sanitized.filter((e) => !e.winner),
        pastWinners: sanitized.filter((e) => Boolean(e.winner)),
        myNominations: nominations,
        mySuperVotes: superVotes,
      });
    }

    const codeMatch = pathname.match(/^\/api\/elections\/code\/([^/]+)$/);
    if (method === "GET" && codeMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const code = decodeURIComponent(codeMatch[1]).trim().toUpperCase();
      const deviceId = getDeviceId(req);
      const allElec = await getStoreValue<any[]>("elections", []);
      const election = allElec.find((e) => e.joinCode.toUpperCase() === code);
      if (!election) return sendJson(404, { error: `Election code "${code}" nahi mila!` });
      election.joinedByUserIds = election.joinedByUserIds || [];
      if (!election.joinedByUserIds.includes(user.id)) election.joinedByUserIds.push(user.id);
      const sanitized = sanitizeElectionForUser(election, user.id, deviceId);
      await setStoreValue("elections", allElec);
      return sendJson(200, { election: sanitized, announced: Boolean(sanitized.winner) });
    }

    if (method === "POST" && pathname === "/api/elections") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const safe = sanitizeUser(user);
      if (!safe.isProPlus && safe.role !== "admin") {
        return sendJson(403, { error: "Election host karne ke liye Premium+ (₹499) chahiye!" });
      }
      const body = await readJson();
      const title = String(body.title || "").trim();
      const kind = body.kind === "fun" ? "fun" : "official";
      const requireRollNo = body.requireRollNo !== undefined ? Boolean(body.requireRollNo) : kind === "official";
      const candidates = (Array.isArray(body.candidates) ? body.candidates : [])
        .map((c: any, idx: number) => ({
          id: `cand-${Date.now()}-${idx}`,
          name: String(c.name || "").trim(),
          badge: String(c.badge || "Independent").trim(),
          tagline: String(c.tagline || "Vote for positive campus change!").trim(),
          emoji: String(c.emoji || "🎓").trim(),
          symbolName: String(c.symbolName || "").trim(),
          photoUrl: sanitizePhotoUrl(c.photoUrl),
          votes: 0,
          superVotes: 0,
        }))
        .filter((c: any) => c.name.length > 0);
      if (!title || candidates.length < 2) {
        return sendJson(400, { error: "Title aur kam se kam 2 contenders daalein." });
      }
      const allElec = await getStoreValue<any[]>("elections", []);
      let joinCode = generateJoinCode();
      while (allElec.some((e) => e.joinCode === joinCode)) joinCode = generateJoinCode();
      const schedule = getNextDayElevenWindow();
      const election = {
        id: `elec-${Date.now()}`,
        kind,
        requireRollNo,
        joinCode,
        title,
        orgName: String(body.orgName || "Campus Election").trim(),
        position: String(body.position || "Representative").trim(),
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
      allElec.unshift(election);
      await setStoreValue("elections", allElec);
      const settings = await getSettings();
      await sendTelegramAlert(
        settings.telegram,
        `🗳️ <b>New Election Hosted!</b>\nTitle: <b>${escapeHtml(title)}</b> (${escapeHtml(kind)})\nCode: <code>${escapeHtml(joinCode)}</code>\nHost: ${escapeHtml(user.name)}`,
        "election"
      ).catch(() => {});
      return sendJson(201, { election: sanitizeElectionForUser(election, user.id, getDeviceId(req, body)) });
    }

    const nomMatch = pathname.match(/^\/api\/elections\/([^/]+)\/nominate$/);
    if (method === "POST" && nomMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Nomination bharne ke liye login zaroori hai." });
      const allElec = await getStoreValue<any[]>("elections", []);
      const election = allElec.find((e) => e.id === nomMatch[1]);
      if (!election) return sendJson(404, { error: "Election not found" });
      if (!election.isOpen) return sendJson(400, { error: "Ye election close ho chuka hai." });
      const body = await readJson();
      const settings = await getSettings();
      const candidateName = String(body.name || user.name || "").trim();
      const badge = String(body.badge || "").trim();
      if (!candidateName || !badge) return sendJson(400, { error: "Candidate Name aur Class/Branch daalein." });
      const rawUtr = String(body.utr || "").trim();
      const nomination = {
        id: `nom-${Date.now()}`,
        electionId: election.id,
        electionTitle: election.title,
        userId: user.id,
        userEmail: user.email,
        candidateName,
        badge,
        tagline: String(body.tagline || "Vote for positive campus change!").trim(),
        emoji: String(body.emoji || "🎓").trim(),
        symbolName: String(body.symbolName || "").trim(),
        photoUrl: sanitizePhotoUrl(body.photoUrl),
        amount: settings.proPlusPrice || 499,
        utr: rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`,
        paidToUpi: settings.merchantUpiId,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      const nominations = await getStoreValue<any[]>("nominations", []);
      nominations.unshift(nomination);
      await setStoreValue("nominations", nominations);
      await sendTelegramAlert(
        settings.telegram,
        `🏛️ <b>Candidate Nomination Fee</b>\nAmount: <b>₹${nomination.amount}</b>\nCandidate: <b>${escapeHtml(candidateName)}</b> (${escapeHtml(badge)})\nElection: ${escapeHtml(election.title)}\nUTR: <code>${escapeHtml(nomination.utr)}</code>`,
        "payment"
      ).catch(() => {});
      return sendJson(201, { nomination });
    }

    const svMatch = pathname.match(/^\/api\/elections\/([^/]+)\/super-vote$/);
    if (method === "POST" && svMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Super Vote ke liye login zaroori hai." });
      const allElec = await getStoreValue<any[]>("elections", []);
      const election = allElec.find((e) => e.id === svMatch[1]);
      if (!election) return sendJson(404, { error: "Contest not found" });
      if ((election.kind || "official") !== "fun") return sendJson(400, { error: "Super Vote sirf Fun Contests mein allowed hai!" });
      if (!election.isOpen) return sendJson(400, { error: "Ye contest close ho chuka hai." });
      const body = await readJson();
      const cand = (election.candidates || []).find((c: any) => c.id === String(body.candidateId || ""));
      if (!cand) return sendJson(404, { error: "Contender not found" });
      const settings = await getSettings();
      const rawUtr = String(body.utr || "").trim();
      const superVote = {
        id: `sv-${Date.now()}`,
        electionId: election.id,
        electionTitle: election.title,
        candidateId: cand.id,
        candidateName: cand.name,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        amount: settings.superVotePrice || 10,
        boostVotes: 5,
        utr: rawUtr.length >= 6 ? rawUtr : `AUTO-${Date.now().toString().slice(-6)}`,
        paidToUpi: settings.merchantUpiId,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      const superVotes = await getStoreValue<any[]>("superVotes", []);
      superVotes.unshift(superVote);
      await setStoreValue("superVotes", superVotes);
      await sendTelegramAlert(
        settings.telegram,
        `👑 <b>New Fun Super-Vote (+5)</b>\nAmount: <b>₹${superVote.amount}</b>\nContender: <b>${escapeHtml(cand.name)}</b>\nContest: ${escapeHtml(election.title)}\nBy: ${escapeHtml(user.name)}\nUTR: <code>${escapeHtml(superVote.utr)}</code>`,
        "payment"
      ).catch(() => {});
      return sendJson(201, { superVote });
    }

    const voteMatch = pathname.match(/^\/api\/elections\/([^/]+)\/vote$/);
    if (method === "POST" && voteMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Vote karne ke liye login zaroori hai." });
      const body = await readJson();
      const deviceId = getDeviceId(req, body);
      const rollNo = String(body.rollNo || user.rollNo || "").trim().toUpperCase().replace(/\s+/g, "");
      if (!deviceId) return sendJson(400, { error: "Device verification missing." });
      const allElec = await getStoreValue<any[]>("elections", []);
      const election = allElec.find((e) => e.id === voteMatch[1]);
      if (!election) return sendJson(404, { error: "Election not found" });
      if (!election.isOpen) return sendJson(400, { error: "Voting band ho chuki hai." });

      election.votedUserIds = election.votedUserIds || [];
      election.votedDeviceIds = election.votedDeviceIds || [];
      election.votedRollNos = election.votedRollNos || [];
      election.receiptsByUser = election.receiptsByUser || {};
      if (election.votedUserIds.includes(user.id)) return sendJson(409, { error: "Aapka account pehle hi vote kar chuka hai!" });
      if (election.votedDeviceIds.includes(deviceId)) return sendJson(409, { error: "Is mobile device se pehle hi 1 vote pad chuka hai!" });
      if (election.requireRollNo) {
        if (rollNo.length < 3) return sendJson(400, { error: "Vote karne ke liye College Roll No. daalein!" });
        if (election.votedRollNos.includes(rollNo)) return sendJson(409, { error: `Roll No. "${rollNo}" se pehle hi vote pad chuka hai!` });
      }
      const cand = election.candidates.find((c: any) => c.id === String(body.candidateId || ""));
      if (!cand) return sendJson(404, { error: "Candidate not found" });
      cand.votes = Number(cand.votes || 0) + 1;
      election.votedUserIds.push(user.id);
      election.votedDeviceIds.push(deviceId);
      if (election.requireRollNo && rollNo) {
        election.votedRollNos.push(rollNo);
        if (!user.rollNo) {
          user.rollNo = rollNo;
          await saveUser(user);
        }
      }
      const receiptCode = "BC-" + randomHex(2).toUpperCase();
      election.receiptsByUser[user.id] = {
        candidateId: cand.id,
        receiptCode,
        rollNo: election.requireRollNo ? rollNo : null,
        votedAt: new Date().toISOString(),
      };
      await setStoreValue("elections", allElec);
      return sendJson(200, { election: sanitizeElectionForUser(election, user.id, deviceId), receiptCode });
    }

    const toggleElecMatch = pathname.match(/^\/api\/elections\/([^/]+)\/toggle$/);
    if (method === "POST" && toggleElecMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Unauthorized" });
      const allElec = await getStoreValue<any[]>("elections", []);
      const election = allElec.find((e) => e.id === toggleElecMatch[1]);
      if (!election) return sendJson(404, { error: "Election not found" });
      if (user.role !== "admin" && election.createdById !== user.id) {
        return sendJson(403, { error: "Sirf Admin ya Election Creator ise change kar sakta hai." });
      }
      election.isOpen = !election.isOpen;
      if (!election.isOpen) {
        election.winner = computeWinner(election);
      } else {
        delete election.winner;
        const sch = getNextDayElevenWindow();
        election.closesAt = sch.closesAt;
        election.winnerAt = sch.winnerAt;
      }
      await setStoreValue("elections", allElec);
      return sendJson(200, { election: sanitizeElectionForUser(election, user.id, getDeviceId(req)) });
    }

    // Buzz & Rooms
    if (method === "GET" && pathname === "/api/buzz") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const rawConf = await getStoreValue<any[]>("confessions", []);
      const confessions = rawConf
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
      const customers = (await getAllUsers()).filter((u) => u.role !== "admin").map(sanitizeUser);
      const topSavers = [...customers]
        .sort((a, b) => b.streakDays * 100 + b.xp - (a.streakDays * 100 + a.xp))
        .slice(0, 10)
        .map((u, i) => ({
          rank: i + 1,
          id: u.id,
          name: u.name,
          college: u.college || "Campus Bro",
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
          college: u.college || "Campus Bro",
          referralCount: u.referralCount || 0,
        }));
      const allElec = await getStoreValue<any[]>("elections", []);
      const funContest = allElec.find(
        (e) =>
          e.kind === "fun" &&
          !e.winner &&
          (user.role === "admin" ||
            e.createdById === user.id ||
            e.joinedByUserIds?.includes(user.id) ||
            e.votedUserIds?.includes(user.id))
      );
      const topKings = (funContest?.candidates || [])
        .slice()
        .sort((a: any, b: any) => Number(b.votes || 0) - Number(a.votes || 0))
        .slice(0, 5);
      return sendJson(200, { confessions, leaderboard: { topSavers, topReferrers, topKings } });
    }

    if (method === "POST" && pathname === "/api/buzz/confess") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const body = await readJson();
      const text = String(body.text || "").trim();
      if (text.length < 8) return sendJson(400, { error: "Confession kam se kam 8 characters ka likhein." });
      const animals = ["Panda", "Tiger", "Owl", "Fox", "Wolf", "Falcon"];
      const alias = `Anonymous ${animals[Math.floor(Math.random() * animals.length)]} #${Math.floor(10 + Math.random() * 89)}`;
      const item = {
        id: `conf-${Date.now()}`,
        college: String(body.college || user.college || "Campus Buzz").trim(),
        tag: String(body.tag || "Secret 🤫").trim(),
        text: text.slice(0, 320),
        alias,
        authorId: user.id,
        isHighlighted: false,
        highlightPending: false,
        likes: 0,
        likedByUserIds: [],
        createdAt: new Date().toISOString(),
      };
      const rawConf = await getStoreValue<any[]>("confessions", []);
      rawConf.unshift(item);
      await setStoreValue("confessions", rawConf);
      return sendJson(201, {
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
    if (method === "POST" && buzzLikeMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const rawConf = await getStoreValue<any[]>("confessions", []);
      const item = rawConf.find((c) => c.id === buzzLikeMatch[1]);
      if (!item) return sendJson(404, { error: "Confession not found" });
      item.likedByUserIds = item.likedByUserIds || [];
      const idx = item.likedByUserIds.indexOf(user.id);
      if (idx >= 0) {
        item.likedByUserIds.splice(idx, 1);
        item.likes = Math.max(0, Number(item.likes || 0) - 1);
      } else {
        item.likedByUserIds.push(user.id);
        item.likes = Number(item.likes || 0) + 1;
      }
      await setStoreValue("confessions", rawConf);
      return sendJson(200, { likes: item.likes, likedByMe: item.likedByUserIds.includes(user.id) });
    }

    const buzzHighlightMatch = pathname.match(/^\/api\/buzz\/([^/]+)\/highlight$/);
    if (method === "POST" && buzzHighlightMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const rawConf = await getStoreValue<any[]>("confessions", []);
      const item = rawConf.find((c) => c.id === buzzHighlightMatch[1]);
      if (!item) return sendJson(404, { error: "Confession not found" });
      if (user.role === "admin") {
        item.isHighlighted = !item.isHighlighted;
        item.highlightPending = false;
      } else {
        item.highlightPending = true;
      }
      await setStoreValue("confessions", rawConf);
      return sendJson(200, { isHighlighted: Boolean(item.isHighlighted), highlightPending: Boolean(item.highlightPending) });
    }

    const adminBuzzDelMatch = pathname.match(/^\/api\/admin\/buzz\/([^/]+)$/);
    if (method === "DELETE" && adminBuzzDelMatch) {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const rawConf = (await getStoreValue<any[]>("confessions", [])).filter((c) => c.id !== adminBuzzDelMatch[1]);
      await setStoreValue("confessions", rawConf);
      return sendJson(200, { ok: true });
    }

    if (method === "GET" && pathname === "/api/rooms") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const rooms = (await getStoreValue<any[]>("rooms", [])).filter((r) =>
        r.members?.some((m: any) => m.id === user.id)
      );
      return sendJson(200, { rooms });
    }

    if (method === "POST" && pathname === "/api/rooms") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const body = await readJson();
      const name = String(body.name || "").trim();
      if (!name) return sendJson(400, { error: "Room / Group naam daalein!" });
      const rooms = await getStoreValue<any[]>("rooms", []);
      let code = "ROOM" + randomHex(2).toUpperCase();
      while (rooms.some((r) => r.code === code)) code = "ROOM" + randomHex(2).toUpperCase();
      const room = {
        id: `room-${Date.now()}`,
        code,
        name,
        members: [{ id: user.id, name: user.name }],
        expenses: [],
        createdAt: new Date().toISOString(),
      };
      rooms.unshift(room);
      await setStoreValue("rooms", rooms);
      return sendJson(201, { room });
    }

    if (method === "POST" && pathname === "/api/rooms/join") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const body = await readJson();
      const code = String(body.code || "").trim().toUpperCase();
      const rooms = await getStoreValue<any[]>("rooms", []);
      const room = rooms.find((r) => r.code.toUpperCase() === code);
      if (!room) return sendJson(404, { error: `Room code "${code}" nahi mila!` });
      room.members = room.members || [];
      if (!room.members.some((m: any) => m.id === user.id)) {
        room.members.push({ id: user.id, name: user.name });
        await setStoreValue("rooms", rooms);
      }
      return sendJson(200, { room });
    }

    const roomExpMatch = pathname.match(/^\/api\/rooms\/([^/]+)\/expenses$/);
    if (method === "POST" && roomExpMatch) {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const rooms = await getStoreValue<any[]>("rooms", []);
      const room = rooms.find((r) => r.id === roomExpMatch[1]);
      if (!room) return sendJson(404, { error: "Room not found" });
      const body = await readJson();
      const title = String(body.title || "").trim();
      const amount = Number(body.amount);
      if (!title || !amount || amount <= 0) return sendJson(400, { error: "Expense title aur valid amount daalein!" });
      room.members = room.members || [];
      if (!room.members.some((m: any) => m.id === user.id)) room.members.push({ id: user.id, name: user.name });
      room.expenses = room.expenses || [];
      room.expenses.unshift({
        id: `rexp-${Date.now()}`,
        title,
        amount: Math.round(amount),
        paidById: user.id,
        paidByName: user.name,
        createdAt: new Date().toISOString(),
      });
      await setStoreValue("rooms", rooms);
      return sendJson(201, { room });
    }

    // Admin Overview & Management
    if (method === "GET" && pathname === "/api/admin/overview") {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const customers = (await getAllUsers()).filter((u) => u.role !== "admin").map(sanitizeUser);
      const payments = await getStoreValue<any[]>("payments", []);
      const nominations = await getStoreValue<any[]>("nominations", []);
      const superVotes = await getStoreValue<any[]>("superVotes", []);
      const affiliateDeals = await getStoreValue<any[]>("affiliateDeals", []);
      const elections = await getStoreValue<any[]>("elections", []);
      const autoVerifyLogs = await getStoreValue<any[]>("autoVerifyLogs", []);
      const settings = await getSettings();

      const rev = (arr: any[]) => arr.filter((x) => x.status === "approved").reduce((s, x) => s + Number(x.amount || 0), 0);
      const { mail, autoVerify, rupeo, telegram, ...publicSettings } = settings;
      return sendJson(200, {
        settings: {
          ...publicSettings,
          mail: {
            smtpHost: mail?.smtpHost || "",
            smtpPort: mail?.smtpPort || 465,
            smtpUser: mail?.smtpUser || "",
            smtpPass: mail?.smtpPass ? "••••••••" : "",
            fromEmail: mail?.fromEmail || "",
            resendApiKey: mail?.resendApiKey ? "••••••••" : "",
          },
          autoVerify: autoVerify || {},
          rupeo: {
            enabled: Boolean(rupeo?.enabled),
            baseUrl: rupeo?.baseUrl || "https://rupeo.onrender.com",
            apiKey: rupeo?.apiKey || "",
            apiSecret: rupeo?.apiSecret ? "••••••••" : "",
          },
          telegram: {
            enabled: Boolean(telegram?.enabled),
            botToken: telegram?.botToken ? "••••••••" : "",
            chatIds: telegram?.chatIds || "",
            notifyPayments: telegram?.notifyPayments !== false,
            notifySignups: telegram?.notifySignups !== false,
            notifyElections: telegram?.notifyElections !== false,
          },
        },
        autoVerifyLogs,
        customers,
        payments,
        nominations,
        superVotes,
        affiliateDeals,
        electionsCount: elections.length,
        stats: {
          totalCustomers: customers.length,
          proCustomers: customers.filter((c) => c.isPro).length,
          proPlusCustomers: customers.filter((c) => c.isProPlus).length,
          affiliateClicks:
            affiliateDeals.reduce((s, d) => s + Number(d.clicks || 0), 0) +
            Number(settings.sponsorBanner?.clicks || 0),
          pendingPayments:
            payments.filter((p) => p.status === "pending").length +
            nominations.filter((n) => n.status === "pending").length +
            superVotes.filter((sv) => sv.status === "pending").length,
          totalRevenue: rev(payments) + rev(nominations) + rev(superVotes),
        },
      });
    }

    if (method === "POST" && pathname === "/api/admin/settings") {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const settings = await getSettings();
      const merchantUpiId = String(body.merchantUpiId || settings.merchantUpiId).trim();
      if (!merchantUpiId.includes("@")) return sendJson(400, { error: "Valid UPI ID daalein." });

      const nextSettings = {
        ...settings,
        merchantUpiId,
        merchantName: String(body.merchantName || settings.merchantName).trim(),
        proPriceMonthly: Math.max(1, Number(body.proPriceMonthly) || settings.proPriceMonthly),
        proPriceQuarterly: Math.max(1, Number(body.proPriceQuarterly) || settings.proPriceQuarterly),
        proPlusPrice: Math.max(1, Number(body.proPlusPrice) || settings.proPlusPrice),
        superVotePrice: Math.max(1, Number(body.superVotePrice) || settings.superVotePrice),
        budgetResetPrice: Math.max(1, Number(body.budgetResetPrice) || settings.budgetResetPrice || 18),
        mail: body.mail
          ? {
              ...settings.mail,
              smtpHost: String(body.mail.smtpHost || "").trim(),
              smtpPort: Number(body.mail.smtpPort) || 465,
              smtpUser: String(body.mail.smtpUser || "").trim(),
              smtpPass: body.mail.smtpPass === "••••••••" ? settings.mail.smtpPass : String(body.mail.smtpPass || "").trim(),
              fromEmail: String(body.mail.fromEmail || "").trim(),
              resendApiKey:
                body.mail.resendApiKey === "••••••••" ? settings.mail.resendApiKey : String(body.mail.resendApiKey || "").trim(),
            }
          : settings.mail,
        rupeo: body.rupeo
          ? {
              enabled: Boolean(body.rupeo.enabled),
              baseUrl: String(body.rupeo.baseUrl || "").trim().replace(/\/+$/, ""),
              apiKey: String(body.rupeo.apiKey || "").trim(),
              apiSecret:
                body.rupeo.apiSecret === "••••••••" ? settings.rupeo.apiSecret : String(body.rupeo.apiSecret || "").trim(),
            }
          : settings.rupeo,
        telegram: body.telegram
          ? {
              enabled: Boolean(body.telegram.enabled),
              botToken:
                body.telegram.botToken === "••••••••"
                  ? settings.telegram?.botToken || ""
                  : String(body.telegram.botToken || "").trim(),
              chatIds: String(body.telegram.chatIds || "").trim(),
              notifyPayments: body.telegram.notifyPayments !== false,
              notifySignups: body.telegram.notifySignups !== false,
              notifyElections: body.telegram.notifyElections !== false,
            }
          : settings.telegram || {},
        sponsorBanner: body.sponsorBanner
          ? {
              enabled: Boolean(body.sponsorBanner.enabled),
              tag: String(body.sponsorBanner.tag || "CAMPUS SPONSOR").trim(),
              title: String(body.sponsorBanner.title || "").trim(),
              subtitle: String(body.sponsorBanner.subtitle || "").trim(),
              ctaText: String(body.sponsorBanner.ctaText || "Check Offer").trim(),
              url: String(body.sponsorBanner.url || "").trim(),
              clicks: Number(settings.sponsorBanner?.clicks || 0),
            }
          : settings.sponsorBanner,
      };
      await setStoreValue("settings", nextSettings);
      return sendJson(200, { settings: getPublicSettings(nextSettings) });
    }

    if (method === "POST" && pathname === "/api/admin/telegram/detect") {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const settings = await getSettings();
      const token =
        !body.botToken || body.botToken === "••••••••"
          ? settings.telegram?.botToken || ""
          : String(body.botToken).trim();
      try {
        const detected = await detectTelegramChats(token);
        if (detected.chats.length === 0) {
          return sendJson(400, {
            error: "Koi chat nahi mila! Pehle dono Telegram accounts/groups se naye bot ko /start bhejein, phir Detect dabayein.",
          });
        }
        return sendJson(200, {
          ...detected,
          message: `${detected.chats.length} Telegram chat(s) detected ✅`,
        });
      } catch (err: any) {
        return sendJson(400, { error: err?.message || "Telegram Chat detect fail hua." });
      }
    }

    if (method === "POST" && pathname === "/api/admin/telegram/test") {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const settings = await getSettings();
      const cfg = {
        enabled: true,
        botToken:
          !body.botToken || body.botToken === "••••••••"
            ? settings.telegram?.botToken || ""
            : String(body.botToken).trim(),
        chatIds: body.chatIds !== undefined ? String(body.chatIds) : settings.telegram?.chatIds || "",
      };
      const result = await sendTelegramAlert(
        cfg,
        `✅ <b>BroCheck Telegram Bot Connected!</b>\nAdmin alerts ab is chat par live aayenge.\nTime: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
      );
      if (result.total === 0) return sendJson(400, { error: "Pehle Bot Token aur kam se kam 1 Chat ID daalein!" });
      if (result.sent === 0) return sendJson(400, { error: `Alert fail hua: ${result.errors.join(" | ")}` });
      return sendJson(200, {
        ...result,
        message: `Test alert ${result.sent}/${result.total} Telegram chat(s) par bhej diya gaya ✅`,
      });
    }

    const payMatch = pathname.match(/^\/api\/admin\/payments\/([^/]+)$/);
    if (method === "POST" && payMatch) {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const action = body.action === "approve" ? "approved" : "rejected";
      const payments = await getStoreValue<any[]>("payments", []);
      const payment = payments.find((p) => p.id === payMatch[1]);
      if (!payment) return sendJson(404, { error: "Payment not found" });
      payment.status = action;
      payment.reviewedAt = new Date().toISOString();
      await setStoreValue("payments", payments);
      if (action === "approved") {
        const target = await getUserById(payment.userId);
        if (target) {
          if (payment.plan === "budget_reset") {
            const nowIso = new Date().toISOString();
            target.lastBudgetResetAt = nowIso;
            if (target.appState && typeof target.appState === "object") {
              target.appState.expenses = [];
              target.appState.updatedAt = nowIso;
            }
          } else {
            target.isPro = true;
            if (payment.plan === "pro_plus") {
              target.isProPlus = true;
              target.tier = "pro_plus";
            } else if (target.tier !== "pro_plus") {
              target.tier = "pro";
            }
          }
          await saveUser(target);
        }
      }
      return sendJson(200, { payment });
    }

    const adminNomMatch = pathname.match(/^\/api\/admin\/nominations\/([^/]+)$/);
    if (method === "POST" && adminNomMatch) {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const action = body.action === "approve" ? "approved" : "rejected";
      const nominations = await getStoreValue<any[]>("nominations", []);
      const nom = nominations.find((n) => n.id === adminNomMatch[1]);
      if (!nom) return sendJson(404, { error: "Nomination not found" });
      nom.status = action;
      nom.reviewedAt = new Date().toISOString();
      await setStoreValue("nominations", nominations);
      if (action === "approved") {
        const elections = await getStoreValue<any[]>("elections", []);
        const elec = elections.find((e) => e.id === nom.electionId);
        if (elec && !elec.candidates.some((c: any) => c.nominationId === nom.id)) {
          elec.candidates.push({
            id: `cand-${Date.now()}`,
            nominationId: nom.id,
            name: nom.candidateName,
            badge: nom.badge,
            tagline: nom.tagline,
            emoji: nom.emoji || "🎓",
            symbolName: nom.symbolName || "",
            photoUrl: nom.photoUrl || "",
            votes: 0,
          });
          await setStoreValue("elections", elections);
        }
      }
      return sendJson(200, { nomination: nom });
    }

    const adminSvMatch = pathname.match(/^\/api\/admin\/super-votes\/([^/]+)$/);
    if (method === "POST" && adminSvMatch) {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const action = body.action === "approve" ? "approved" : "rejected";
      const superVotes = await getStoreValue<any[]>("superVotes", []);
      const sv = superVotes.find((s) => s.id === adminSvMatch[1]);
      if (!sv) return sendJson(404, { error: "Super vote not found" });
      sv.status = action;
      sv.reviewedAt = new Date().toISOString();
      await setStoreValue("superVotes", superVotes);
      if (action === "approved") {
        const elections = await getStoreValue<any[]>("elections", []);
        const cand = elections.find((e) => e.id === sv.electionId)?.candidates?.find((c: any) => c.id === sv.candidateId);
        if (cand) {
          cand.votes = Number(cand.votes || 0) + Number(sv.boostVotes || 5);
          cand.superVotes = Number(cand.superVotes || 0) + 1;
          await setStoreValue("elections", elections);
        }
      }
      return sendJson(200, { superVote: sv });
    }

    const tierMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/tier$/);
    if (method === "POST" && tierMatch) {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const target = await getUserById(tierMatch[1]);
      if (!target || target.role === "admin") return sendJson(404, { error: "Customer not found" });
      const body = await readJson();
      const tier = ["free", "pro", "pro_plus"].includes(body.tier) ? body.tier : "free";
      target.tier = tier;
      target.isPro = tier === "pro" || tier === "pro_plus";
      target.isProPlus = tier === "pro_plus";
      await saveUser(target);
      return sendJson(200, { user: sanitizeUser(target) });
    }

    // Rupeo Auto-Verify Webhook & Gateway
    if (method === "GET" && pathname === "/api/v1/accounts") {
      const settings = await getSettings();
      const av = settings.autoVerify || {};
      if (!av.enabled || req.headers.get("x-api-key") !== av.apiKey || req.headers.get("x-api-secret") !== av.apiSecret) {
        return sendJson(401, { error: "Invalid Auto-Verify credentials" });
      }
      return sendJson(200, { data: [{ id: "bc-upi-1", upi_id: settings.merchantUpiId, name: settings.merchantName }] });
    }

    if (method === "POST" && pathname === "/api/v1/notify-payment") {
      const settings = await getSettings();
      const av = settings.autoVerify || {};
      if (!av.enabled || req.headers.get("x-api-key") !== av.apiKey || req.headers.get("x-api-secret") !== av.apiSecret) {
        return sendJson(401, { error: "Invalid Auto-Verify credentials" });
      }
      const body = await readJson();
      const parsed = parseUpiNotification(body.title, body.text);
      const utr = String(body.utr || parsed.utr || "");
      let matched = false;
      let label = "";
      if (utr) {
        const payments = await getStoreValue<any[]>("payments", []);
        const pay = payments.find((p) => p.status === "pending" && p.utr === utr);
        if (pay) {
          pay.status = "approved";
          pay.autoVerified = true;
          pay.reviewedAt = new Date().toISOString();
          await setStoreValue("payments", payments);
          const t = await getUserById(pay.userId);
          if (t) {
            if (pay.plan === "budget_reset") {
              const nowIso = new Date().toISOString();
              t.lastBudgetResetAt = nowIso;
              if (t.appState && typeof t.appState === "object") {
                t.appState.expenses = [];
                t.appState.updatedAt = nowIso;
              }
            } else {
              t.isPro = true;
              if (pay.plan === "pro_plus") {
                t.isProPlus = true;
                t.tier = "pro_plus";
              } else if (t.tier !== "pro_plus") t.tier = "pro";
            }
            await saveUser(t);
          }
          matched = true;
          label = `${pay.userName} (${pay.plan})`;
        }
      }
      const logs = await getStoreValue<any[]>("autoVerifyLogs", []);
      logs.unshift({
        id: `av-${Date.now()}`,
        amount: Number(body.amount) || parsed.amount,
        utr,
        matched,
        summary: matched ? `Auto-Approved: ${label}` : "Logged",
        createdAt: new Date().toISOString(),
      });
      await setStoreValue("autoVerifyLogs", logs.slice(0, 15));
      if (matched) {
        await sendTelegramAlert(
          settings.telegram,
          `⚡ <b>Auto-Verified UPI Payment!</b>\nDetails: ${escapeHtml(label)}\nAmount: <b>₹${Number(body.amount) || parsed.amount}</b>\nUTR: <code>${escapeHtml(utr)}</code>`,
          "payment"
        ).catch(() => {});
      }
      return sendJson(200, { ok: true, matched, label });
    }

    if (method === "POST" && pathname === "/api/admin/test-rupeo") {
      const user = await getAuthUser(req);
      if (!user || user.role !== "admin") return sendJson(403, { error: "Admin access required" });
      const body = await readJson();
      const settings = await getSettings();
      const base = String(body.baseUrl || settings.rupeo.baseUrl).trim().replace(/\/+$/, "");
      const key = String(body.apiKey || settings.rupeo.apiKey).trim();
      const sec = !body.apiSecret || body.apiSecret === "••••••••" ? settings.rupeo.apiSecret : String(body.apiSecret).trim();
      const headers = await rupeoSignHeaders(key, sec, "GET", "/api/v1/accounts", "");
      const r = await fetch(`${base}/api/v1/accounts`, { headers });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return sendJson(400, { error: d.message || d.error || "Rupeo connection failed" });
      return sendJson(200, { message: `Connected to Rupeo! ${(d.data || []).length} UPI account(s) active ✅` });
    }

    if (method === "POST" && pathname === "/api/rupeo/create-order") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const settings = await getSettings();
      const rupeo = settings.rupeo;
      if (!rupeo?.enabled || !rupeo?.baseUrl || !rupeo?.apiKey || !rupeo?.apiSecret) {
        return sendJson(400, { error: "Rupeo Gateway abhi Admin panel mein link nahi hai." });
      }
      const body = await readJson();
      const kind = body.kind || "subscription";
      const clientOrderId = `BC_${Date.now()}`;
      let amount = settings.proPriceMonthly || 29;
      let note = "BroCheck Pro";
      let localRecordId = `pay-${Date.now()}`;
      if (kind === "subscription" || kind === "budget_reset") {
        const plan =
          kind === "budget_reset"
            ? "budget_reset"
            : body.plan === "pro_plus"
              ? "pro_plus"
              : body.plan === "quarterly"
                ? "quarterly"
                : "monthly";
        amount =
          plan === "budget_reset"
            ? settings.budgetResetPrice || 18
            : plan === "pro_plus"
              ? settings.proPlusPrice || 499
              : plan === "quarterly"
                ? settings.proPriceQuarterly
                : settings.proPriceMonthly;
        note = plan === "budget_reset" ? "BroCheck Reset Used" : `BroCheck ${plan}`;
        const payments = await getStoreValue<any[]>("payments", []);
        payments.unshift({
          id: localRecordId,
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          plan,
          amount,
          utr: clientOrderId,
          paidToUpi: settings.merchantUpiId,
          status: "pending",
          createdAt: new Date().toISOString(),
        });
        await setStoreValue("payments", payments);
      } else if (kind === "nomination") {
        amount = settings.proPlusPrice || 499;
        note = "Candidate Nomination";
      } else if (kind === "super_vote") {
        amount = settings.superVotePrice || 10;
        note = "SuperVote Boost";
      }
      const bodyJson = JSON.stringify({
        amount,
        client_order_id: clientOrderId,
        customer_name: user.name,
        customer_email: user.email,
        note,
      });
      const headers = await rupeoSignHeaders(rupeo.apiKey, rupeo.apiSecret, "POST", "/api/v1/orders", bodyJson);
      const r = await fetch(`${rupeo.baseUrl.replace(/\/+$/, "")}/api/v1/orders`, { method: "POST", headers, body: bodyJson });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return sendJson(400, { error: d.message || d.error || "Rupeo order failed" });
      const order = d.data || d;
      return sendJson(201, { kind, recordId: localRecordId, order });
    }

    if (method === "POST" && pathname === "/api/rupeo/check-order") {
      const user = await getAuthUser(req);
      if (!user) return sendJson(401, { error: "Login required" });
      const settings = await getSettings();
      const rupeo = settings.rupeo;
      if (!rupeo?.enabled) return sendJson(400, { error: "Rupeo not enabled" });
      const body = await readJson();
      const orderId = String(body.orderId || "");
      const p = `/api/v1/orders/${encodeURIComponent(orderId)}`;
      const headers = await rupeoSignHeaders(rupeo.apiKey, rupeo.apiSecret, "GET", p, "");
      const r = await fetch(`${rupeo.baseUrl.replace(/\/+$/, "")}${p}`, { headers });
      const d = await r.json().catch(() => ({}));
      const order = d.data || d;
      const st = String(order.status || "").toLowerCase();
      const paid = st === "paid" || st === "success" || st === "completed";
      if (paid && body.recordId) {
        const payments = await getStoreValue<any[]>("payments", []);
        const pay = payments.find((x) => x.id === body.recordId);
        if (pay && pay.status !== "approved") {
          pay.status = "approved";
          pay.autoVerified = true;
          pay.reviewedAt = new Date().toISOString();
          await setStoreValue("payments", payments);
          if (pay.plan === "budget_reset") {
            const nowIso = new Date().toISOString();
            user.lastBudgetResetAt = nowIso;
            if (user.appState && typeof user.appState === "object") {
              user.appState.expenses = [];
              user.appState.updatedAt = nowIso;
            }
          } else {
            user.isPro = true;
            if (pay.plan === "pro_plus") {
              user.isProPlus = true;
              user.tier = "pro_plus";
            } else if (user.tier !== "pro_plus") user.tier = "pro";
          }
          await saveUser(user);
          await sendTelegramAlert(
            settings.telegram,
            `⚡ <b>Rupeo Payment Verified!</b>\nPlan: <b>${escapeHtml(pay.plan)}</b> (₹${pay.amount})\nStudent: ${escapeHtml(user.name)} (<code>${escapeHtml(user.email)}</code>)\nOrder: <code>${escapeHtml(orderId)}</code>`,
            "payment"
          ).catch(() => {});
        }
      }
      return sendJson(200, { order, paid, user: sanitizeUser(user) });
    }

    return sendJson(404, { error: "API route not found" });
  } catch (err: any) {
    return sendJson(500, { error: err?.message || "Internal server error" });
  }
});
