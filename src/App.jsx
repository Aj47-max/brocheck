import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Home, Users, Target, Sparkles, Settings, Crown, ShieldCheck, User, Vote, Flame } from 'lucide-react';
import { BroCheckLogo } from './components/BroCheckLogo';
import { HomeTab } from './components/HomeTab';
import { SplitTab } from './components/SplitTab';
import { GoalsTab } from './components/GoalsTab';
import { VoteTab } from './components/VoteTab';
import { BuzzTab } from './components/BuzzTab';
import { WrappedTab } from './components/WrappedTab';
import { AdminTab } from './components/AdminTab';
import { SettingsModal } from './components/SettingsModal';
import { AuthModal } from './components/AuthModal';
import { ProCheckoutModal } from './components/ProCheckoutModal';
import { generateRoast } from './data/roastEngine';
import {
  DEMO_STATE,
  createFreshStudentState,
  mergeUserState,
  saveStateForUser,
  computeDailyCheckIn,
  getTodayKey,
  formatINR,
} from './data/storage';
import { api, getStoredToken, setStoredToken } from './data/api';

const BASE_TABS = [
  { id: 'home', label: 'Vibe', Icon: Home },
  { id: 'split', label: 'Split', Icon: Users },
  { id: 'vote', label: 'Vote', Icon: Vote },
  { id: 'buzz', label: 'Buzz', Icon: Flame },
  { id: 'goals', label: 'Goals', Icon: Target },
  { id: 'wrapped', label: 'Wrapped', Icon: Sparkles },
];

export default function App() {
  const [authUser, setAuthUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getStoredToken()));
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const [state, setState] = useState(() => createFreshStudentState());
  const [activeTab, setActiveTab] = useState('home');
  const [showSettings, setShowSettings] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState('pro_plus');
  const [toast, setToast] = useState('');
  const [affiliateDeals, setAffiliateDeals] = useState([]);
  const hydratedUserRef = useRef('');

  const [settings, setSettings] = useState({
    merchantUpiId: 'ahirarjun47-8@oksbi',
    merchantName: 'A. J • BroCheck',
    proPriceMonthly: 29,
    proPriceQuarterly: 79,
    proPlusPrice: 499,
    superVotePrice: 10,
    budgetResetPrice: 18,
    sponsorBanner: { enabled: false },
  });

  // Persist user data locally & sync to server/account whenever authenticated
  useEffect(() => {
    if (!authUser || hydratedUserRef.current !== authUser.id) return;
    const stamped = { ...state, updatedAt: new Date().toISOString() };
    saveStateForUser(authUser, stamped);
    const timer = setTimeout(() => {
      api.saveUserState(stamped).catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [authUser, state]);

  // Automatically clear Total Used when Admin/Rupeo approves a ₹18 Budget Reset payment
  useEffect(() => {
    const serverReset = authUser?.lastBudgetResetAt;
    if (!authUser || !serverReset) return;
    const applied = state?.profile?.appliedBudgetResetAt;
    if (!applied || new Date(serverReset).getTime() > new Date(applied).getTime()) {
      setState((prev) => ({
        ...prev,
        expenses: [],
        profile: { ...prev.profile, appliedBudgetResetAt: serverReset },
      }));
      showToast('🔄 Total Used ₹0 par Reset ho gaya! Fresh tracking shuru 🚀');
    }
  }, [authUser?.lastBudgetResetAt, authUser, state?.profile?.appliedBudgetResetAt, showToast]);

  const showToast = useCallback((msg) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => setShowLaunchSplash(false), 1850);
    return () => clearTimeout(t);
  }, []);

  // Load merchant UPI config & restore login session if token exists
  useEffect(() => {
    api
      .getConfig()
      .then((res) => {
        if (res.settings) setSettings(res.settings);
        if (Array.isArray(res.affiliateDeals)) setAffiliateDeals(res.affiliateDeals);
      })
      .catch(() => {});

    const urlVoteCode = new URLSearchParams(window.location.search).get('vote');

    if (getStoredToken()) {
      api
        .me()
        .then((res) => {
          const merged = mergeUserState(res.user, res.appState);
          hydratedUserRef.current = res.user.id;
          setAuthUser(res.user);
          setState(merged);
          if (res.settings) setSettings(res.settings);
          if (urlVoteCode) {
            setActiveTab('vote');
          } else if (res.user?.role === 'admin') {
            setActiveTab('admin');
          }
        })
        .catch(() => {
          setStoredToken('');
        })
        .finally(() => {
          setAuthChecking(false);
        });
    }
  }, []);

  function handleAuthSuccess(data) {
    setStoredToken(data.token);
    const merged = mergeUserState(data.user, data.appState);
    hydratedUserRef.current = data.user.id;
    setAuthUser(data.user);
    setState(merged);
    if (data.settings) setSettings(data.settings);
    const urlVoteCode = new URLSearchParams(window.location.search).get('vote');
    if (urlVoteCode) {
      setActiveTab('vote');
      showToast(`Welcome ${data.user.name}! Vote tab ready 🗳️`);
    } else if (data.user.role === 'admin') {
      setActiveTab('admin');
      showToast(`Welcome Admin ${data.user.name} 👑`);
    } else {
      setActiveTab('home');
      showToast(`Welcome ${data.user.name}! 🚀`);
    }
  }

  function handleLogout() {
    if (authUser) {
      const stamped = { ...state, updatedAt: new Date().toISOString() };
      saveStateForUser(authUser, stamped);
      api.saveUserState(stamped).catch(() => {});
    }
    hydratedUserRef.current = '';
    setStoredToken('');
    setAuthUser(null);
    setState(createFreshStudentState());
    setActiveTab('home');
    setShowSettings(false);
    setShowCheckout(false);
    showToast('Logged out successfully');
  }

  function openCheckoutWithPlan(plan = 'pro_plus') {
    setCheckoutPlan(plan);
    setShowCheckout(true);
  }

  if (showLaunchSplash || authChecking) {
    return (
      <div className="app-shell">
        <div className="ambient-glow glow-1" />
        <div className="ambient-glow glow-2" />
        <div className="splash-screen">
          <BroCheckLogo
            size={118}
            showText={true}
            animateClap={true}
            stacked={true}
            isPro={Boolean(authUser?.isPro)}
          />
          <p className="muted-sub splash-tagline">Track Smart • Split Fair • Vote Real</p>
          <div className="splash-loader-track">
            <div className="splash-loader-bar" />
          </div>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="app-shell">
        <div className="ambient-glow glow-1" />
        <div className="ambient-glow glow-2" />
        <AuthModal onSuccess={handleAuthSuccess} allowClose={false} />
        {toast && <div className="toast-pill">{toast}</div>}
      </div>
    );
  }

  const effectiveProfile = {
    ...state.profile,
    name: authUser.name || state.profile.name,
    isPro: Boolean(authUser.isPro),
    isProPlus: Boolean(authUser.isProPlus || authUser.role === 'admin'),
  };

  const tabs =
    authUser.role === 'admin'
      ? [...BASE_TABS, { id: 'admin', label: 'Admin', Icon: ShieldCheck }]
      : BASE_TABS;

  const latestRoast =
    state.expenses[0]?.roast ||
    'Fresh start! Pehla kharcha log karo ya Daily Check-In claim karke streak shuru karo 🔥';

  function handleAddExpense({ title, amount, category }) {
    const totalSpent = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0) + Number(amount);
    const budgetRatio = effectiveProfile.monthlyBudget > 0 ? totalSpent / effectiveProfile.monthlyBudget : 0;
    const roast = generateRoast({
      amount,
      category,
      mode: effectiveProfile.roastMode,
      budgetRatio,
    });

    const newItem = {
      id: `exp-${Date.now()}`,
      title,
      amount: Number(amount),
      category,
      roast,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      const check = computeDailyCheckIn(prev.profile);
      return {
        ...prev,
        profile: check.profile,
        expenses: [newItem, ...prev.expenses],
      };
    });
    showToast(`Logged ${formatINR(amount)} • Roasted 🔥`);
  }

  function handleDeleteExpense(id) {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    showToast('Expense removed');
  }

  function handleChangeRoastMode(modeId) {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, roastMode: modeId },
    }));
    showToast(`Switched to ${modeId.toUpperCase()} roast mode!`);
  }

  function handleDailyCheckIn() {
    setState((prev) => {
      const check = computeDailyCheckIn(prev.profile);
      if (!check.changed) {
        showToast('✅ Aaj ka check-in already done hai! Kal wapas aana');
        return prev;
      }
      const nextXp = Number(check.profile.xp || 0) + 25;
      const updatedProfile = { ...check.profile, xp: nextXp };
      api.updateProfile({ streakDays: updatedProfile.streakDays, xp: nextXp }).catch(() => {});
      showToast(`🔥 Day ${updatedProfile.streakDays} Streak Claimed (+25 BroXP)!`);
      return { ...prev, profile: updatedProfile };
    });
  }

  function handleSpinReward(reward) {
    const todayKey = getTodayKey();
    setState((prev) => {
      const nextStreak = Number(prev.profile.streakDays || 0) + Number(reward.streak || 0);
      const nextXp = Number(prev.profile.xp || 0) + Number(reward.xp || 0);
      const updatedProfile = {
        ...prev.profile,
        streakDays: nextStreak,
        bestStreak: Math.max(prev.profile.bestStreak || 0, nextStreak),
        xp: nextXp,
        adPreviewUnlocked: prev.profile.adPreviewUnlocked || Boolean(reward.unlockShark),
        roastMode: reward.unlockShark ? 'shark' : prev.profile.roastMode,
        lastSpinDate: todayKey,
        lastSpinReward: `${reward.emoji} ${reward.label}`,
      };
      api.updateProfile({ streakDays: nextStreak, xp: nextXp }).catch(() => {});
      showToast(`🎡 Won ${reward.emoji} ${reward.label}!`);
      return { ...prev, profile: updatedProfile };
    });
  }

  function handleAddSplit({ group, title, totalAmount, friends }) {
    const newSplit = {
      id: `spl-${Date.now()}`,
      group,
      title,
      totalAmount: Number(totalAmount),
      friends,
      paidBy: 'You',
      settledFriends: [],
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      splits: [newSplit, ...prev.splits],
    }));
    showToast('Split created! Ping your bros 💸');
  }

  function handleToggleSettled(splitId, friendName) {
    setState((prev) => ({
      ...prev,
      splits: prev.splits.map((s) => {
        if (s.id !== splitId) return s;
        const exists = s.settledFriends.includes(friendName);
        return {
          ...s,
          settledFriends: exists
            ? s.settledFriends.filter((f) => f !== friendName)
            : [...s.settledFriends, friendName],
        };
      }),
    }));
  }

  function handleDeleteSplit(id) {
    setState((prev) => ({
      ...prev,
      splits: prev.splits.filter((s) => s.id !== id),
    }));
    showToast('Split deleted');
  }

  function handleSaveToGoal(goalId, addAmount) {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === goalId ? { ...g, saved: g.saved + Number(addAmount) } : g
      ),
    }));
    showToast(`+${formatINR(addAmount)} added to goal 🎯`);
  }

  function handleAddGoal({ title, target, emoji }) {
    const newGoal = {
      id: `goal-${Date.now()}`,
      title,
      target: Number(target),
      saved: 0,
      emoji,
    };
    setState((prev) => ({
      ...prev,
      goals: [newGoal, ...prev.goals],
    }));
    showToast('New goal created!');
  }

  function handleDeleteGoal(id) {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== id),
    }));
  }

  function handleToggleNoSpendDay(index) {
    setState((prev) => {
      const nextDays = [...(prev.profile.noSpendDays || [false, false, false, false, false, false, false])];
      nextDays[index] = !nextDays[index];
      return {
        ...prev,
        profile: { ...prev.profile, noSpendDays: nextDays },
      };
    });
  }

  function handleUnlockAdPreview() {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, adPreviewUnlocked: true, roastMode: 'shark' },
    }));
    showToast('🎬 Rewarded Ad Watched! Shark Tank Mode Unlocked');
  }

  function handleSaveSettings(updates) {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...updates },
    }));
    showToast('Settings saved ✅');
  }

  function handleResetFresh() {
    setState(createFreshStudentState(authUser.name || 'Student'));
    setShowSettings(false);
    showToast('Account cleared to fresh 0% start! ✨');
  }

  function handleLoadDemo() {
    setState({
      ...DEMO_STATE,
      profile: {
        ...DEMO_STATE.profile,
        name: authUser.name || DEMO_STATE.profile.name,
      },
    });
    setShowSettings(false);
    showToast('Sample demo data loaded!');
  }

  return (
    <div className="app-shell">
      <div className="ambient-glow glow-1" />
      <div className="ambient-glow glow-2" />

      {/* Top Header */}
      <header className="top-bar">
        <BroCheckLogo size={38} showText={true} isPro={effectiveProfile.isPro} />
        <div className="top-actions">
          <button
            type="button"
            className="auth-pill-btn signed-in"
            onClick={() => setShowSettings(true)}
            title={`Open Profile (${authUser.email})`}
          >
            {authUser.role === 'admin' ? (
              <ShieldCheck size={14} />
            ) : effectiveProfile.isProPlus ? (
              <Crown size={14} />
            ) : (
              <User size={14} />
            )}
            <span>
              {authUser.role === 'admin'
                ? 'Admin'
                : effectiveProfile.isProPlus
                  ? `${authUser.name.split(' ')[0]} • Pro+`
                  : authUser.name.split(' ')[0]}
            </span>
          </button>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => setShowSettings(true)}
            aria-label="Settings"
          >
            <Settings size={18} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-scroll">
        {activeTab === 'home' && (
          <HomeTab
            profile={effectiveProfile}
            settings={settings}
            expenses={state.expenses}
            latestRoast={latestRoast}
            sponsorBanner={settings.sponsorBanner}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            onChangeRoastMode={handleChangeRoastMode}
            onOpenPro={() => openCheckoutWithPlan('monthly')}
            onDailyCheckIn={handleDailyCheckIn}
            onSpinReward={handleSpinReward}
            onUserUpdated={(updated) => setAuthUser(updated)}
            showToast={showToast}
          />
        )}
        {activeTab === 'split' && (
          <SplitTab
            profile={effectiveProfile}
            splits={state.splits}
            onAddSplit={handleAddSplit}
            onToggleSettled={handleToggleSettled}
            onDeleteSplit={handleDeleteSplit}
            showToast={showToast}
          />
        )}
        {activeTab === 'vote' && (
          <VoteTab
            user={authUser}
            settings={settings}
            onOpenPremiumPlus={() => openCheckoutWithPlan('pro_plus')}
            showToast={showToast}
          />
        )}
        {activeTab === 'buzz' && (
          <BuzzTab user={authUser} showToast={showToast} />
        )}
        {activeTab === 'goals' && (
          <GoalsTab
            profile={effectiveProfile}
            goals={state.goals}
            affiliateDeals={affiliateDeals}
            onSaveToGoal={handleSaveToGoal}
            onAddGoal={handleAddGoal}
            onDeleteGoal={handleDeleteGoal}
            onToggleNoSpendDay={handleToggleNoSpendDay}
          />
        )}
        {activeTab === 'wrapped' && (
          <WrappedTab
            authUser={authUser}
            profile={effectiveProfile}
            settings={settings}
            affiliateDeals={affiliateDeals}
            expenses={state.expenses}
            onOpenCheckout={openCheckoutWithPlan}
            onUnlockAdPreview={handleUnlockAdPreview}
            showToast={showToast}
          />
        )}
        {activeTab === 'admin' && authUser.role === 'admin' && (
          <AdminTab
            onSettingsUpdated={(next) => setSettings(next)}
            onDealsUpdated={(next) => setAffiliateDeals(next)}
            showToast={showToast}
          />
        )}
      </main>

      {/* Toast */}
      {toast && <div className="toast-pill">{toast}</div>}

      {/* Bottom Dock Navigation */}
      <nav
        className="bottom-nav"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}
        aria-label="Main navigation"
      >
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              className={`nav-item ${active ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {showSettings && (
        <SettingsModal
          authUser={authUser}
          profile={effectiveProfile}
          expensesCount={state.expenses.length}
          onSave={handleSaveSettings}
          onUpdateAuthUser={(updated) => setAuthUser(updated)}
          onResetFresh={handleResetFresh}
          onLoadDemo={handleLoadDemo}
          onLogout={handleLogout}
          onClose={() => setShowSettings(false)}
          showToast={showToast}
        />
      )}

      {showCheckout && (
        <ProCheckoutModal
          user={authUser}
          settings={settings}
          initialPlan={checkoutPlan}
          onClose={() => setShowCheckout(false)}
          onRequireAuth={() => setShowCheckout(false)}
          onPaymentSubmitted={() => {}}
          onUserUpdated={(updated) => setAuthUser(updated)}
          showToast={showToast}
        />
      )}
    </div>
  );
}
