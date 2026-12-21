import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Flame,
  Plus,
  Trash2,
  Sparkles,
  Lock,
  Filter,
  CheckCircle2,
  Disc,
  ExternalLink,
  RotateCcw,
  Copy,
  QrCode,
  Zap,
  RefreshCw,
} from 'lucide-react';
import { CATEGORIES, QUICK_PRESETS, ROAST_MODES, getBrokeStatus } from '../data/roastEngine';
import { api } from '../data/api';
import { buildUpiLink, formatINR, getTodayKey, getYesterdayKey } from '../data/storage';

const SPIN_REWARDS = [
  { id: 'xp100', label: '+100 BroXP', emoji: '✨', color: '#C8FF3D', xp: 100 },
  { id: 'streak1', label: '+1 Streak', emoji: '🔥', color: '#F59E0B', streak: 1, xp: 40 },
  { id: 'shark', label: 'Shark Mode', emoji: '🦈', color: '#8B5CF6', unlockShark: true, xp: 60 },
  { id: 'xp50', label: '+50 BroXP', emoji: '☕', color: '#38BDF8', xp: 50 },
  { id: 'xp150', label: '+150 BroXP', emoji: '👑', color: '#22C55E', xp: 150 },
  { id: 'xp75', label: '+75 BroXP', emoji: '💸', color: '#EC4899', xp: 75 },
];

export function HomeTab({
  profile,
  settings,
  expenses,
  latestRoast,
  sponsorBanner,
  onAddExpense,
  onDeleteExpense,
  onChangeRoastMode,
  onOpenPro,
  onDailyCheckIn,
  onSpinReward,
  onUserUpdated,
  showToast,
}) {
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetUtr, setResetUtr] = useState('');
  const [showResetQr, setShowResetQr] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [pendingResetPay, setPendingResetPay] = useState(null);
  const [rupeoResetOrder, setRupeoResetOrder] = useState(null);
  const [showSpinModal, setShowSpinModal] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinResult, setSpinResult] = useState(null);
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
  const spunToday = profile.lastSpinDate === todayKey;
  const resetFee = settings?.budgetResetPrice || 18;
  const resetUpiLink = buildUpiLink(
    settings?.merchantUpiId || 'ahirarjun47-8@oksbi',
    settings?.merchantName || 'A. J • BroCheck',
    resetFee,
    'BroCheck Reset Used (18)'
  );

  const checkPendingReset = useCallback(async (showStatusMsg = false) => {
    try {
      const res = await api.myPayments();
      const pending = (res.payments || []).find(
        (p) => p.plan === 'budget_reset' && p.status === 'pending'
      );
      setPendingResetPay(pending || null);
      if (res.user && onUserUpdated) {
        onUserUpdated(res.user);
      }
      if (showStatusMsg) {
        if (
          res.lastBudgetResetAt &&
          (!profile.appliedBudgetResetAt ||
            new Date(res.lastBudgetResetAt).getTime() > new Date(profile.appliedBudgetResetAt).getTime())
        ) {
          showToast?.('🎉 Reset Approved! Total Used ₹0 ho gaya!');
          setShowResetModal(false);
        } else if (pending) {
          showToast?.(`Status: Pending Verification (UTR: ${pending.utr}) ⏳`);
        } else {
          showToast?.('Koi pending reset request nahi mila.');
        }
      }
    } catch {
      // ignore
    }
  }, [onUserUpdated, profile.appliedBudgetResetAt, showToast]);

  useEffect(() => {
    checkPendingReset(false);
  }, [checkPendingReset]);

  async function handleSubmitResetUtr(e) {
    e.preventDefault();
    setResetLoading(true);
    try {
      const res = await api.submitPayment({ plan: 'budget_reset', utr: resetUtr });
      setPendingResetPay(res.payment);
      setResetUtr('');
      showToast?.(`₹${resetFee} Reset request submitted! Verify hote hi Total Used ₹0 ho jayega ✅`);
    } catch (err) {
      showToast?.(err.message);
    } finally {
      setResetLoading(false);
    }
  }

  async function handleRupeoResetPay() {
    setResetLoading(true);
    try {
      const res = await api.createRupeoOrder({ kind: 'budget_reset' });
      setRupeoResetOrder({ recordId: res.recordId, order: res.order });
      const url = res.order?.upi_intent || res.order?.payment_url;
      if (url) window.open(url, '_blank', 'noreferrer');
      showToast?.(`Rupeo order ready! Pay ₹${resetFee} karke Verify dabayein ⚡`);
    } catch (err) {
      showToast?.(err.message);
    } finally {
      setResetLoading(false);
    }
  }

  async function handleCheckRupeoReset() {
    if (!rupeoResetOrder?.order?.order_id) return;
    setResetLoading(true);
    try {
      const res = await api.checkRupeoOrder({
        orderId: rupeoResetOrder.order.order_id,
        recordId: rupeoResetOrder.recordId,
      });
      if (res.paid) {
        setRupeoResetOrder(null);
        setPendingResetPay(null);
        setShowResetModal(false);
        if (res.user && onUserUpdated) onUserUpdated(res.user);
        showToast?.('🎉 Payment Verified! Total Used ₹0 par reset ho gaya');
      } else {
        showToast?.(`Status: ${res.order?.status || 'pending'} • Pay karne ke baad check karein`);
      }
    } catch (err) {
      showToast?.(err.message);
    } finally {
      setResetLoading(false);
    }
  }
  const nextStreakDay =
    profile.lastCheckInDate === getYesterdayKey() ? (profile.streakDays || 0) + 1 : 1;

  function triggerSpin() {
    if (spinning || spunToday) return;
    const idx = Math.floor(Math.random() * SPIN_REWARDS.length);
    const reward = SPIN_REWARDS[idx];
    const sliceDeg = 360 / SPIN_REWARDS.length;
    const targetDeg = 360 * 5 + (360 - (idx * sliceDeg + sliceDeg / 2));
    setSpinning(true);
    setSpinResult(null);
    setWheelAngle((prev) => prev + targetDeg);

    setTimeout(() => {
      setSpinning(false);
      setSpinResult(reward);
      onSpinReward(reward);
    }, 2600);
  }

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
            {(totalSpent > 0 || pendingResetPay) && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="mini-action upi"
                  onClick={() => setShowResetModal(true)}
                >
                  <RotateCcw size={12} />
                  <span>
                    {pendingResetPay
                      ? `Reset Pending (${formatINR(resetFee)}) ⏳`
                      : `Reset Used (${formatINR(resetFee)})`}
                  </span>
                </button>
              </div>
            )}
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

        {/* #3 Daily Spin & Save Wheel */}
        <button
          type="button"
          className={`spin-launch-bar ${spunToday ? 'done' : ''}`}
          onClick={() => {
            setSpinResult(null);
            setShowSpinModal(true);
          }}
        >
          <Disc size={15} />
          <span>
            {spunToday
              ? `✅ Today's Spin Reward: ${profile.lastSpinReward || 'Claimed'} • ${profile.xp || 0} BroXP`
              : '🎡 Daily Spin & Save Wheel (Win Streak / Shark / BroXP!)'}
          </span>
        </button>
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

      {/* Campus Sponsor Ad Banner (Shown when enabled by Admin) */}
      {sponsorBanner?.enabled && sponsorBanner?.title && sponsorBanner?.url && (
        <section className="sponsor-banner-card">
          <div className="sponsor-meta">
            <span className="sponsor-tag">{sponsorBanner.tag || 'CAMPUS SPONSOR'}</span>
            <strong>{sponsorBanner.title}</strong>
            {sponsorBanner.subtitle && <p>{sponsorBanner.subtitle}</p>}
          </div>
          <button
            type="button"
            className="primary-cta compact"
            onClick={() => {
              api.trackSponsorClick().catch(() => {});
              window.open(sponsorBanner.url, '_blank', 'noreferrer');
            }}
          >
            {sponsorBanner.ctaText || 'Check Offer'} <ExternalLink size={13} />
          </button>
        </section>
      )}

      {/* Spin & Save Wheel Modal */}
      {showSpinModal && (
        <div className="modal-backdrop" onClick={() => !spinning && setShowSpinModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>🎡 Daily Spin &amp; Save Wheel</h3>
              <button
                type="button"
                className="close-x"
                onClick={() => !spinning && setShowSpinModal(false)}
              >
                ✕
              </button>
            </div>

            <div className="spin-stage">
              <div className="spin-pointer">▼</div>
              <div
                className="spin-wheel-wrap"
                style={{
                  transform: `rotate(${wheelAngle}deg)`,
                  transition: spinning ? 'transform 2.5s cubic-bezier(0.17, 0.67, 0.12, 0.99)' : 'none',
                }}
              >
                <svg viewBox="0 0 200 200" width="220" height="220">
                  {SPIN_REWARDS.map((rw, i) => {
                    const start = (i * 60 - 90) * (Math.PI / 180);
                    const end = ((i + 1) * 60 - 90) * (Math.PI / 180);
                    const x1 = 100 + 96 * Math.cos(start);
                    const y1 = 100 + 96 * Math.sin(start);
                    const x2 = 100 + 96 * Math.cos(end);
                    const y2 = 100 + 96 * Math.sin(end);
                    const mid = ((i * 60 + 30) - 90) * (Math.PI / 180);
                    const tx = 100 + 60 * Math.cos(mid);
                    const ty = 100 + 60 * Math.sin(mid);
                    return (
                      <g key={rw.id}>
                        <path
                          d={`M100,100 L${x1},${y1} A96,96 0 0,1 ${x2},${y2} Z`}
                          fill={rw.color}
                          fillOpacity="0.28"
                          stroke="rgba(255,255,255,0.18)"
                          strokeWidth="1.5"
                        />
                        <text
                          x={tx}
                          y={ty}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize="18"
                        >
                          {rw.emoji}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="100" cy="100" r="22" fill="#0C1019" stroke="#C8FF3D" strokeWidth="3" />
                  <text x="100" y="104" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#C8FF3D">
                    BRO
                  </text>
                </svg>
              </div>
            </div>

            {spinResult ? (
              <div className="vote-receipt-banner" style={{ justifyContent: 'center', marginBottom: 12 }}>
                🎉 Won: <b>{spinResult.emoji} {spinResult.label}</b>!
              </div>
            ) : spunToday ? (
              <div className="empty-card" style={{ marginBottom: 12 }}>
                Aaj ka Spin complete! Won: <b>{profile.lastSpinReward}</b> • Kal dubara spin karna 🔥
              </div>
            ) : null}

            <button
              type="button"
              className="primary-cta"
              onClick={triggerSpin}
              disabled={spinning || spunToday}
            >
              {spinning ? 'Spinning...' : spunToday ? 'Already Spun Today ✅' : 'Spin & Win Reward 🎡'}
            </button>
          </div>
        </div>
      )}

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

      {/* ₹18 Budget Reset Modal */}
      {showResetModal && (
        <div className="modal-backdrop" onClick={() => setShowResetModal(false)}>
          <div className="modal-sheet checkout-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>🔄 Reset Total Used ({formatINR(resetFee)})</h3>
              <button type="button" className="close-x" onClick={() => setShowResetModal(false)}>
                ✕
              </button>
            </div>

            <div className="plus-highlight-box">
              <RotateCcw size={15} />
              <span>
                Abhi aapka used <b>{formatINR(totalSpent)}</b> ({status.pct}%) hai. Sirf{' '}
                <b>{formatINR(resetFee)}</b> pay karke aap apna Total Used wapas <b>₹0</b> par reset kar sakte ho (Streak, Splits &amp; Goals safe rahenge)!
              </span>
            </div>

            {pendingResetPay && (
              <div className="vote-receipt-banner" style={{ justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 10 }}>
                <span>⏳ Reset Pending • UTR: <b>{pendingResetPay.utr}</b></span>
                <button
                  type="button"
                  className="mini-action copy"
                  onClick={() => checkPendingReset(true)}
                >
                  <RefreshCw size={12} /> Check Status
                </button>
              </div>
            )}

            {settings?.rupeoEnabled && (
              <div className="plus-highlight-box" style={{ flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {!rupeoResetOrder ? (
                  <button
                    type="button"
                    className="primary-cta"
                    disabled={resetLoading}
                    onClick={handleRupeoResetPay}
                  >
                    <Zap size={15} /> Instant Pay {formatINR(resetFee)} via Rupeo (Auto-Reset)
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-cta"
                    disabled={resetLoading}
                    onClick={handleCheckRupeoReset}
                  >
                    <RefreshCw size={15} /> Verify Rupeo Payment ({rupeoResetOrder.order?.order_id})
                  </button>
                )}
              </div>
            )}

            <div className="upi-pay-box" style={{ flexDirection: 'column', alignItems: 'stretch', marginBottom: 10 }}>
              <div className="upi-meta">
                <span className="eyebrow">PAY {formatINR(resetFee)} TO RESET BUDGET</span>
                <div className="upi-id-row">
                  <code>{settings?.merchantUpiId || 'ahirarjun47-8@oksbi'}</code>
                  <button
                    type="button"
                    className="mini-action copy"
                    onClick={() => {
                      const upi = settings?.merchantUpiId || 'ahirarjun47-8@oksbi';
                      if (navigator.clipboard) navigator.clipboard.writeText(upi).catch(() => {});
                      showToast?.(`Copied UPI: ${upi}`);
                    }}
                  >
                    <Copy size={13} /> Copy
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <a href={resetUpiLink} className="primary-cta compact" style={{ flex: 1 }}>
                    <ExternalLink size={14} /> Pay {formatINR(resetFee)} via UPI
                  </a>
                  <button
                    type="button"
                    className="mini-action copy"
                    onClick={() => setShowResetQr((v) => !v)}
                  >
                    <QrCode size={14} /> {showResetQr ? 'Hide QR' : 'Show QR'}
                  </button>
                </div>
              </div>

              {showResetQr && (
                <div className="qr-frame" style={{ alignSelf: 'center', marginTop: 6 }}>
                  <img
                    src="/merchant-qr.png"
                    alt="Arjun GPay UPI QR Code"
                    className="qr-img"
                    style={{ width: 170, height: 'auto', borderRadius: 10 }}
                  />
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitResetUtr} className="stack-form">
              <label>
                <span>{formatINR(resetFee)} Payment UTR / Ref ID</span>
                <input
                  type="text"
                  value={resetUtr}
                  onChange={(e) => setResetUtr(e.target.value)}
                  placeholder="e.g. 435219874512"
                  required
                />
              </label>
              <button type="submit" className="primary-cta" disabled={resetLoading}>
                <RotateCcw size={15} /> {resetLoading ? 'Submitting...' : `Submit UTR & Reset (${formatINR(resetFee)})`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
