import React, { useState } from 'react';
import { Target, Plus, Sparkles, Check, Trash2, Gift, ExternalLink } from 'lucide-react';
import { api } from '../data/api';
import { formatINR } from '../data/storage';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const GOAL_EMOJIS = ['🏝️', '👟', '📱', '🎧', '🏍️', '💻'];

const STARTER_GOALS = [
  { title: 'Goa Trip Fund', emoji: '🏝️', target: 10000 },
  { title: 'New Sneakers', emoji: '👟', target: 4000 },
  { title: 'Gadget / Headphones', emoji: '🎧', target: 2500 },
];

export function GoalsTab({
  profile,
  goals,
  affiliateDeals = [],
  onSaveToGoal,
  onAddGoal,
  onDeleteGoal,
  onToggleNoSpendDay,
}) {
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [emoji, setEmoji] = useState('🏝️');

  function handleCreateGoal(e) {
    e.preventDefault();
    const t = Number(target);
    if (!title.trim() || !t || t <= 0) return;
    onAddGoal({ title: title.trim(), target: t, emoji });
    setTitle('');
    setTarget('');
    setShowGoalModal(false);
  }

  const noSpendCount = (profile.noSpendDays || []).filter(Boolean).length;

  return (
    <div className="tab-content">
      {/* 7-Day No-Spend Challenge */}
      <section className="challenge-card">
        <div className="section-head">
          <div>
            <span className="eyebrow">DAILY HABIT</span>
            <h3>7-Day No-Spend Challenge</h3>
          </div>
          <span className="streak-badge">{noSpendCount}/7 Days</span>
        </div>
        <p className="muted-sub">
          Daily Check-In karne par aaj ka din tick hota hai, ya jis din faltu kharcha na ho manually tap karein!
        </p>
        <div className="days-grid">
          {DAY_LABELS.map((day, idx) => {
            const checked = Boolean(profile.noSpendDays?.[idx]);
            return (
              <button
                key={idx}
                type="button"
                className={`day-pill ${checked ? 'checked' : ''}`}
                onClick={() => onToggleNoSpendDay(idx)}
              >
                <span className="day-letter">{day}</span>
                <span className="day-check">{checked ? <Check size={14} /> : '·'}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Goals Header */}
      <section className="section-block">
        <div className="section-head">
          <h3>🎯 Savings Goals</h3>
          <button type="button" className="text-btn" onClick={() => setShowGoalModal(true)}>
            <Plus size={15} /> New Goal
          </button>
        </div>

        {goals.length === 0 ? (
          <div className="empty-card">
            <p style={{ margin: '0 0 12px' }}>
              Abhi koi goal set nahi hai! 1-tap se student goal start karo:
            </p>
            <div className="starter-goals-grid">
              {STARTER_GOALS.map((sg) => (
                <button
                  key={sg.title}
                  type="button"
                  className="save-chip accent"
                  onClick={() => onAddGoal(sg)}
                >
                  {sg.emoji} {sg.title} ({formatINR(sg.target)})
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="goals-list">
            {goals.map((g) => {
              const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
              const completed = g.saved >= g.target;
              return (
                <div key={g.id} className={`goal-card ${completed ? 'completed' : ''}`}>
                  <div className="goal-top">
                    <div className="goal-title-wrap">
                      <span className="goal-emoji">{g.emoji}</span>
                      <div>
                        <h4>{g.title}</h4>
                        <span className="goal-sub">
                          {formatINR(g.saved)} saved of {formatINR(g.target)}
                        </span>
                      </div>
                    </div>
                    <div className="goal-right">
                      <span className="goal-pct">{pct}%</span>
                      <button
                        type="button"
                        className="icon-del-btn"
                        onClick={() => onDeleteGoal(g.id)}
                        aria-label="Delete goal"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>

                  {completed ? (
                    <div className="goal-done-banner">
                      <Sparkles size={15} /> Goal Unlocked! Party time bro 🎉
                    </div>
                  ) : (
                    <div className="goal-actions">
                      <button type="button" className="save-chip" onClick={() => onSaveToGoal(g.id, 50)}>
                        + ₹50
                      </button>
                      <button type="button" className="save-chip" onClick={() => onSaveToGoal(g.id, 100)}>
                        + ₹100
                      </button>
                      <button type="button" className="save-chip accent" onClick={() => onSaveToGoal(g.id, 500)}>
                        + ₹500
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {affiliateDeals.length > 0 && (
        <section className="section-block">
          <div className="section-head">
            <h3>
              <Gift size={15} className="lime-icon" /> Best Deals for Your Goals
            </h3>
          </div>
          <div className="deals-list">
            {affiliateDeals.slice(0, 2).map((d) => (
              <div key={d.id} className="deal-card">
                <div style={{ flex: 1 }}>
                  <div className="deal-top">
                    <strong>{d.brand}</strong>
                    <span className="deal-badge">{d.badge}</span>
                  </div>
                  <p className="deal-offer">{d.offer}</p>
                </div>
                <button
                  type="button"
                  className="grab-deal-btn"
                  onClick={() => {
                    api.trackDealClick(d.id).catch(() => {});
                    window.open(d.url, '_blank', 'noreferrer');
                  }}
                >
                  Shop Deal <ExternalLink size={12} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {showGoalModal && (
        <div className="modal-backdrop" onClick={() => setShowGoalModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Naya Goal Set Karo 🎯</h3>
              <button type="button" className="close-x" onClick={() => setShowGoalModal(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateGoal} className="stack-form">
              <div className="emoji-picker">
                {GOAL_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className={`emoji-opt ${emoji === em ? 'active' : ''}`}
                    onClick={() => setEmoji(em)}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <label>
                <span>Goal Name</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. AirPods / Manali Trip"
                  required
                />
              </label>
              <label>
                <span>Target Amount (₹)</span>
                <input
                  type="number"
                  min="100"
                  inputMode="numeric"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder="e.g. 5000"
                  required
                />
              </label>
              <button type="submit" className="primary-cta">
                <Target size={16} /> Start Saving
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
