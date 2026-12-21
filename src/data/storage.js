export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey() {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  return getTodayKey(dt);
}

export function getTodayWeekdayIndex() {
  // Monday = 0 .. Sunday = 6
  const day = new Date().getDay();
  return day === 0 ? 6 : day - 1;
}

export function createFreshStudentState(name = 'Student') {
  return {
    profile: {
      name,
      monthlyBudget: 5000,
      upiId: '',
      roastMode: 'bestie',
      isPro: false,
      adPreviewUnlocked: false,
      streakDays: 0,
      bestStreak: 0,
      xp: 0,
      lastCheckInDate: null,
      lastSpinDate: null,
      lastSpinReward: '',
      noSpendDays: [false, false, false, false, false, false, false],
    },
    expenses: [],
    splits: [],
    goals: [],
  };
}

export const DEMO_STATE = {
  profile: {
    name: 'Rohan',
    monthlyBudget: 8000,
    upiId: 'rohan@okicici',
    roastMode: 'bestie',
    isPro: false,
    adPreviewUnlocked: false,
    streakDays: 4,
    bestStreak: 4,
    lastCheckInDate: getYesterdayKey(),
    noSpendDays: [true, true, false, true, true, false, false],
  },
  expenses: [
    {
      id: 'exp-1',
      title: 'Iced Vietnamese Coffee',
      amount: 180,
      category: 'chai',
      roast: '₹180 ki coffee? Tapri wala Raju bhaiya ro raha hai kone mein.',
      createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    },
    {
      id: 'exp-2',
      title: 'Tandoori Momos + Coke',
      amount: 140,
      category: 'food',
      roast: '₹140 ka khana? Aaj momos khaye, kal dost ke tiffin pe nazar rakhega.',
      createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
    },
    {
      id: 'exp-3',
      title: 'Metro + Auto to College',
      amount: 95,
      category: 'travel',
      roast: '₹95 cab/auto mein? Thoda jaldi nikalta toh paise bach jaate!',
      createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    },
  ],
  splits: [
    {
      id: 'spl-1',
      group: 'Hostel Gang',
      title: 'Late Night Pizza Party',
      totalAmount: 720,
      friends: ['Aarav', 'Kabir', 'Meera'],
      paidBy: 'You',
      settledFriends: ['Meera'],
      createdAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
    },
  ],
  goals: [
    {
      id: 'goal-1',
      title: 'Goa Trip Fund',
      emoji: '🏝️',
      target: 12000,
      saved: 4200,
    },
    {
      id: 'goal-2',
      title: 'Chunky Sneakers',
      emoji: '👟',
      target: 4500,
      saved: 2150,
    },
  ],
};

export function getStateKeyForUser(user) {
  return user?.id ? `brocheck_user_state_${user.id}` : 'brocheck_user_state_guest';
}

export function getEmailStateKeyForUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  return email ? `brocheck_user_state_email_${email}` : '';
}

export function normalizeStreakOnLoad(profile = {}) {
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  const lastDate = profile.lastCheckInDate || null;
  const active = Boolean(lastDate && (lastDate === today || lastDate === yesterday));
  return {
    ...profile,
    streakDays: active ? Number(profile.streakDays || 0) : 0,
    bestStreak: Math.max(Number(profile.bestStreak || 0), Number(profile.streakDays || 0)),
  };
}

function parseStoredStateJson(raw, fallback) {
  if (!raw) return null;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      ...fallback,
      ...parsed,
      profile: { ...fallback.profile, ...(parsed.profile || {}) },
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : fallback.expenses,
      splits: Array.isArray(parsed.splits) ? parsed.splits : fallback.splits,
      goals: Array.isArray(parsed.goals) ? parsed.goals : fallback.goals,
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return null;
  }
}

function countStateItems(st) {
  if (!st) return 0;
  return (st.expenses?.length || 0) + (st.splits?.length || 0) + (st.goals?.length || 0);
}

export function loadStateForUser(user) {
  const key = getStateKeyForUser(user);
  const emailKey = getEmailStateKeyForUser(user);
  const fallback = createFreshStudentState(user?.name || 'Student');

  const candidates = [
    parseStoredStateJson(localStorage.getItem(key), fallback),
    emailKey ? parseStoredStateJson(localStorage.getItem(emailKey), fallback) : null,
    emailKey && window.BroNativeBackup?.loadUserState
      ? parseStoredStateJson(window.BroNativeBackup.loadUserState(emailKey), fallback)
      : null,
    window.BroNativeBackup?.loadUserState
      ? parseStoredStateJson(window.BroNativeBackup.loadUserState(key), fallback)
      : null,
  ].filter(Boolean);

  if (candidates.length === 0) return fallback;
  candidates.sort((a, b) => {
    const tA = new Date(a.updatedAt || 0).getTime();
    const tB = new Date(b.updatedAt || 0).getTime();
    if (tA !== tB) return tB - tA;
    return countStateItems(b) - countStateItems(a);
  });
  return candidates[0];
}

export function mergeUserState(user, serverAppState) {
  const fallback = createFreshStudentState(user?.name || 'Student');
  const localState = loadStateForUser(user);
  const serverState = parseStoredStateJson(serverAppState, fallback);

  let chosen = localState;
  if (serverState) {
    const localTime = new Date(localState?.updatedAt || 0).getTime();
    const serverTime = new Date(serverState?.updatedAt || 0).getTime();
    const localItems = countStateItems(localState);
    const serverItems = countStateItems(serverState);
    if (serverTime > localTime || (localItems === 0 && serverItems > 0)) {
      chosen = serverState;
    }
  }

  const normalized = {
    ...chosen,
    profile: normalizeStreakOnLoad({
      ...chosen.profile,
      name: user?.name || chosen.profile?.name || 'Student',
    }),
  };
  saveStateForUser(user, normalized);
  return normalized;
}

export function saveStateForUser(user, state) {
  try {
    const payload = JSON.stringify({
      ...state,
      updatedAt: state?.updatedAt || new Date().toISOString(),
    });
    const key = getStateKeyForUser(user);
    const emailKey = getEmailStateKeyForUser(user);
    localStorage.setItem(key, payload);
    if (emailKey) localStorage.setItem(emailKey, payload);
    if (window.BroNativeBackup?.saveUserState) {
      window.BroNativeBackup.saveUserState(key, payload);
      if (emailKey) window.BroNativeBackup.saveUserState(emailKey, payload);
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function computeDailyCheckIn(profile) {
  const today = getTodayKey();
  const yesterday = getYesterdayKey();
  if (profile.lastCheckInDate === today) {
    return { changed: false, profile };
  }
  const nextStreak = profile.lastCheckInDate === yesterday ? (profile.streakDays || 0) + 1 : 1;
  const nextBest = Math.max(profile.bestStreak || 0, nextStreak);
  const dayIdx = getTodayWeekdayIndex();
  const nextNoSpend = Array.isArray(profile.noSpendDays)
    ? [...profile.noSpendDays]
    : [false, false, false, false, false, false, false];
  nextNoSpend[dayIdx] = true;

  return {
    changed: true,
    profile: {
      ...profile,
      streakDays: nextStreak,
      bestStreak: nextBest,
      lastCheckInDate: today,
      noSpendDays: nextNoSpend,
    },
  };
}

export function formatINR(num) {
  return '₹' + Math.round(Number(num) || 0).toLocaleString('en-IN');
}

export function buildUpiLink(upiId, name, amount, note) {
  const pa = encodeURIComponent(upiId || 'brocheck@upi');
  const pn = encodeURIComponent(name || 'BroCheck User');
  const am = encodeURIComponent(String(Math.round(amount)));
  const tn = encodeURIComponent(note || 'BroCheck Split');
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function buildWhatsAppReminder({ friendName, amount, title, upiId, senderName }) {
  const upiText = upiId ? `\nUPI ID: ${upiId}` : '';
  const msg = `Yo ${friendName} 👋\nBroCheck reminder: "${title}" ka tera hissa ₹${Math.round(amount)} banta hai 💸\nJaldi bhej de warna Interest mein 1 plate momos extra lunga 😭${upiText}\n— ${senderName || 'Your Bro'}`;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}
