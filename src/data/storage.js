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

export function loadStateForUser(user) {
  const key = getStateKeyForUser(user);
  const fallback =
    user?.id === 'usr-cust-demo'
      ? DEMO_STATE
      : createFreshStudentState(user?.name || 'Student');

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      profile: { ...fallback.profile, ...(parsed.profile || {}) },
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : fallback.expenses,
      splits: Array.isArray(parsed.splits) ? parsed.splits : fallback.splits,
      goals: Array.isArray(parsed.goals) ? parsed.goals : fallback.goals,
    };
  } catch {
    return fallback;
  }
}

export function saveStateForUser(user, state) {
  try {
    localStorage.setItem(getStateKeyForUser(user), JSON.stringify(state));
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
