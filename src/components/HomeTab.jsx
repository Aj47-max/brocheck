import React, { useState, useMemo } from 'react';
import { Flame, Plus, Trash2, Sparkles, Lock, Filter, CheckCircle2 } from 'lucide-react';
import { CATEGORIES, QUICK_PRESETS, ROAST_MODES, getBrokeStatus } from '../data/roastEngine';
import { formatINR, getTodayKey, getYesterdayKey } from '../data/storage';

export function HomeTab({
  profile,
  expenses,
  latestRoast,
  onAddExpense,
  onDeleteExpense,
  onChangeRoastMode,
  onOpenPro,
  onDailyCheckIn,
}) {
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('chai');
  const [activeFilter, setActiveFilter] = useState('all');

  const totalSpent = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [expenses]
  );

  const remaining = Math.max(0, profile.monthlyBudget - totalSpent);
  const status = getBrokeStatus(totalSpent, profile.monthlyBudget);
  const ringPct = Math.min(100, Math.max(0, status.pct));
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (ringPct / 100) * circumference;

  const todayKey = getTodayKey();
  const checkedInToday = profile.lastCheckInDate === todayKey;
  const nextStreakDay =
    profile.lastCheckInDate === getYesterdayKey() ? (profile.streakDays || 0) + 1 : 1;

  const filteredExpenses = useMemo(() => {
    if (activeFilter === 'all') return expenses;
    return expenses.filter((e) => e.category === activeFilter);
  }, [expenses, activeFilter]);

  function handleCustomSubmit(e) {
    e.preventDefault();
    const numeric = Number(amount);
    if (!numeric || numeric <= 0) return;
    const catInfo = CATEGORIES.find((c) => c.id === category);
    onAddExpense({
      title: title.trim() || catInfo?.label || 'Quick Kharcha',
      amount: numeric,
      category,
    });
    setTitle('');
    setAmount('');
    setShowCustomModal(false);
  }

  function handleModeClick(mode) {
    if (mode.pro && !profile.isPro && !profile.adPreviewUnlocked) {
      onOpenPro();
      return;
    }
    onChangeRoastMode(mode.id);
  }

  return (
    <div className="tab-content">
      {/* Hero Broke Meter Card */}
      <section className={`hero-card tone-${status.tone}`}>
        <div className="hero-top-row">
          <div>
            <span className="eyebrow">MONTHLY POCKET CHECK</span>
            <h2 className="hero-greeting">Yo {profile.name} 👋</h2>
          </div>
          <div className={`streak-pill ${checkedInToday ? 'done' : ''}`}>
            <Flame size={15} />
            <span>{profile.streakDays || 0}d Streak</span>
          </div>
        </div>

        <div className="meter-layout">
          <div className="ring-wrap">
            <svg width="132" height="132" viewBox="0 0 132 132">
              <circle cx="66" cy="66" r={radius} className="ring-track" />
              <circle
                cx="66"
                cy="66"
                r={radius}
                className={`ring-progress tone-${status.tone}`}
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="ring-center">
              <span className="ring-pct">{status.pct}%</span>
              <span className="ring-sub">used</span>
            </div>
          </div>

          <div className="meter-stats">
            <div className={`status-badge tone-${status.tone}`}>{status.label}</div>
            <div className="stat-line">
              <span className="stat-label">Remaining Safe</span>
              <strong className="stat-val lime">{formatINR(remaining)}</strong>
            </div>
            <div className="stat-line">
              <span className="stat-label">Total Spent</span>
              <strong className="stat-val">
                {formatINR(totalSpent)} / {formatINR(profile.monthlyBudget)}
              </strong>
            </div>
          </div>
        </div>

        {/* Daily Check-In Bar */}
        {checkedInToday ? (
          <div className="daily-checkin-bar done">
            <CheckCircle2 size={16} />
            <span>
              Day {profile.streakDays} Streak Secured Today! (Best: {profile.bestStreak || profile.streakDays}d) • Kal wapas aana
            </span>
          </div>
        ) : (
          <button type="button" className="daily-checkin-bar claim" onClick={onDailyCheckIn}>
            <Flame size={16} />
            <span>Daily Check-In: Claim Day {nextStreakDay} Streak 🔥</span>
          </button>
        )}
      </section>

      {/* AI Roast Card */}
      <section className="roast-card">
        <div className="roast-header">
          <div className="roast-title-wrap">
            <Sparkles size={16} className="lime-icon" />
            <span>BroCheck Roast Engine</span>
          </div>
          <div className="roast-modes">
            {ROAST_MODES.map((m) => {
              const locked = m.pro && !profile.isPro && !profile.adPreviewUnlocked;
              const active = profile.roastMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`mode-chip ${active ? 'active' : ''}`}
                  onClick={() => handleModeClick(m)}
                >
                  <span>{m.emoji}</span>
                  <span>{m.name.split(' ')[0]}</span>
                  {locked && <Lock size={11} />}
                </button>
              );
            })}
          </div>
        </div>
        <p className="roast-bubble">“{latestRoast}”</p>
      </section>

      {/* 2-Second Quick Kharcha */}
      <section className="section-block">
        <div className="section-head">
          <h3>⚡ 2-Second Quick Kharcha</h3>
          <button type="button" className="text-btn" onClick={() => setShowCustomModal(true)}>
            <Plus size={15} /> Custom
          </button>
        </div>
        <div className="preset-grid">
          {QUICK_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="preset-btn"
              onClick={() =>
                onAddExpense({
                  title: p.title,
                  amount: p.amount,
                  category: p.category,
                })
              }
            >
              <span className="preset-emoji">{p.emoji}</span>
              <span className="preset-title">{p.title}</span>
              <span className="preset-amt">{formatINR(p.amount)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Feed */}
      <section className="section-block">
        <div className="section-head">
          <h3>🧾 Aaj Ka Hisab</h3>
          <div className="filter-row">
            <Filter size={13} />
            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
              className="mini-select"
              aria-label="Filter expenses"
            >
              <option value="all">All</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="empty-card">
            Fresh account! Abhi ₹0 kharcha hai — upar se apna pehla kharcha log karo ya Daily Check-In claim karo 🚀
          </div>
        ) : (
          <div className="expense-list">
            {filteredExpenses.map((item) => {
              const cat = CATEGORIES.find((c) => c.id === item.category) || CATEGORIES[5];
              return (
                <div key={item.id} className="expense-item">
                  <div className="exp-icon" style={{ backgroundColor: `${cat.color}22`, color: cat.color }}>
                    {cat.emoji}
                  </div>
                  <div className="exp-body">
                    <div className="exp-top">
                      <span className="exp-title">{item.title}</span>
                      <span className="exp-amt">-{formatINR(item.amount)}</span>
                    </div>
                    <p className="exp-roast">{item.roast}</p>
                  </div>
                  <button
                    type="button"
                    className="icon-del-btn"
                    onClick={() => onDeleteExpense(item.id)}
                    aria-label="Delete expense"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Custom Expense Modal */}
      {showCustomModal && (
        <div className="modal-backdrop" onClick={() => setShowCustomModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Add Kharcha 💸</h3>
              <button type="button" className="close-x" onClick={() => setShowCustomModal(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleCustomSubmit} className="stack-form">
              <label>
                <span>Kitna kharch hua? (₹)</span>
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  placeholder="e.g. 220"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  autoFocus
                  required
                />
              </label>
              <label>
                <span>Kis cheez pe?</span>
                <input
                  type="text"
                  placeholder="e.g. Midnight Burger, Metro Card..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <div className="cat-picker">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`cat-chip ${category === c.id ? 'active' : ''}`}
                    onClick={() => setCategory(c.id)}
                  >
                    <span>{c.emoji}</span>
                    <span>{c.label.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
              <button type="submit" className="primary-cta">
                Log &amp; Get Roasted 🔥
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
