import React, { useEffect, useState, useCallback } from 'react';
import {
  Flame,
  Trophy,
  Heart,
  Send,
  Sparkles,
  Trash2,
  Crown,
  Users,
  Share2,
} from 'lucide-react';
import { api } from '../data/api';

const BUZZ_TAGS = ['Crush ❤️', 'Meme 😂', 'Roast 🔥', 'Secret 🤫'];

export function BuzzTab({ user, showToast }) {
  const [view, setView] = useState('confessions'); // 'confessions' | 'leaderboard'
  const [confessions, setConfessions] = useState([]);
  const [leaderboard, setLeaderboard] = useState({ topSavers: [], topReferrers: [], topKings: [] });
  const [loading, setLoading] = useState(true);

  const [tag, setTag] = useState('Crush ❤️');
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);

  const isAdmin = user?.role === 'admin';

  const loadBuzz = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getBuzz();
      setConfessions(data.confessions || []);
      setLeaderboard(data.leaderboard || { topSavers: [], topReferrers: [], topKings: [] });
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadBuzz();
  }, [loadBuzz]);

  async function handlePost(e) {
    e.preventDefault();
    if (text.trim().length < 8) {
      showToast('Kam se kam 8 characters ka confession likhein!');
      return;
    }
    setPosting(true);
    try {
      const res = await api.postConfession({
        tag,
        text,
        college: user?.college || 'Campus Buzz',
      });
      setConfessions((prev) => [res.confession, ...prev]);
      setText('');
      showToast('🔥 Anonymous post live on Campus Buzz!');
    } catch (err) {
      showToast(err.message);
    } finally {
      setPosting(false);
    }
  }

  async function handleLike(id) {
    try {
      const res = await api.toggleBuzzLike(id);
      setConfessions((prev) =>
        prev.map((c) => (c.id === id ? { ...c, likes: res.likes, likedByMe: res.likedByMe } : c))
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleHighlight(id) {
    try {
      const res = await api.highlightBuzz(id);
      setConfessions((prev) =>
        prev.map((c) =>
          c.id === id
            ? { ...c, isHighlighted: res.isHighlighted, highlightPending: res.highlightPending }
            : c
        )
      );
      showToast(
        res.isHighlighted
          ? '✨ Spotlight Pinned!'
          : res.highlightPending
            ? 'Spotlight request sent to Admin ✨'
            : 'Spotlight removed'
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDelete(id) {
    try {
      await api.deleteBuzz(id);
      setConfessions((prev) => prev.filter((c) => c.id !== id));
      showToast('Post deleted by Admin');
    } catch (err) {
      showToast(err.message);
    }
  }

  return (
    <div className="tab-content">
      {/* Segmented Switcher */}
      <div className="vote-mode-switch">
        <button
          type="button"
          className={`vote-mode-btn ${view === 'confessions' ? 'active' : ''}`}
          onClick={() => setView('confessions')}
        >
          <Flame size={15} />
          <span>Campus Buzz</span>
        </button>
        <button
          type="button"
          className={`vote-mode-btn fun ${view === 'leaderboard' ? 'active' : ''}`}
          onClick={() => setView('leaderboard')}
        >
          <Trophy size={15} />
          <span>Leaderboard</span>
        </button>
      </div>

      {view === 'confessions' ? (
        <>
          {/* Anonymous Post Box */}
          <section className="roast-card">
            <div className="section-head" style={{ marginBottom: 10 }}>
              <h3>🤫 Anonymous Confession Wall</h3>
              <span className="muted-tag">100% Anonymous</span>
            </div>

            <div className="roast-modes" style={{ marginBottom: 10 }}>
              {BUZZ_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`mode-chip ${tag === t ? 'active' : ''}`}
                  onClick={() => setTag(t)}
                >
                  {t}
                </button>
              ))}
            </div>

            <form onSubmit={handlePost} className="stack-form">
              <textarea
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Crush shoutout, canteen meme, ya hostel roast likho... (naam hide rahega)"
                className="buzz-textarea"
                maxLength={320}
                required
              />
              <button type="submit" className="primary-cta" disabled={posting}>
                <Send size={15} /> {posting ? 'Posting...' : 'Post Anonymously 🔥'}
              </button>
            </form>
          </section>

          {/* Feed */}
          {loading && confessions.length === 0 ? (
            <div className="empty-card">Loading Campus Buzz...</div>
          ) : (
            <div className="admin-list">
              {confessions.map((c) => (
                <div
                  key={c.id}
                  className={`buzz-card ${c.isHighlighted ? 'spotlight' : ''}`}
                >
                  <div className="buzz-top">
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="group-tag" style={{ margin: 0 }}>{c.tag}</span>
                      {c.isHighlighted && (
                        <span className="deal-badge" style={{ background: 'rgba(251,191,36,0.2)', color: '#fde68a' }}>
                          ✨ SPOTLIGHT
                        </span>
                      )}
                    </div>
                    <span className="muted-tag">{c.college}</span>
                  </div>

                  <p className="buzz-text">“{c.text}”</p>

                  <div className="buzz-footer">
                    <span className="muted-sub">{c.alias}</span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <button
                        type="button"
                        className={`mini-action ${c.likedByMe ? 'wa' : 'copy'}`}
                        onClick={() => handleLike(c.id)}
                      >
                        <Heart size={13} fill={c.likedByMe ? 'currentColor' : 'none'} /> {c.likes}
                      </button>
                      <button
                        type="button"
                        className="mini-action upi"
                        onClick={() => handleHighlight(c.id)}
                        title={isAdmin ? 'Toggle Spotlight' : 'Request Spotlight'}
                      >
                        <Sparkles size={13} />
                      </button>
                      <button
                        type="button"
                        className="mini-action copy"
                        onClick={() => {
                          const msg = `🔥 *Campus Buzz (${c.tag})*\n"${c.text}"\n— ${c.alias} on BroCheck App`;
                          window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noreferrer');
                        }}
                        title="Share on WhatsApp"
                      >
                        <Share2 size={13} />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          className="icon-del-btn"
                          onClick={() => handleDelete(c.id)}
                          aria-label="Delete confession"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {/* #4 Top Savers & XP Leaderboard */}
          <section className="admin-panel-card">
            <div className="section-head" style={{ marginBottom: 10 }}>
              <h3>
                <Flame size={16} className="lime-icon" /> Top Savers (Streak &amp; BroXP)
              </h3>
              <span className="muted-tag">Live Rank</span>
            </div>

            {leaderboard.topSavers.length === 0 ? (
              <div className="empty-card">Abhi rankings build ho rahi hain!</div>
            ) : (
              <div className="admin-list">
                {leaderboard.topSavers.map((u) => (
                  <div key={u.id} className="admin-user-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="rank-medal">
                        {u.rank === 1 ? '🥇' : u.rank === 2 ? '🥈' : u.rank === 3 ? '🥉' : `#${u.rank}`}
                      </span>
                      <div>
                        <strong>
                          {u.name} {u.isPro && '👑'}
                        </strong>
                        <div className="muted-sub">{u.college}</div>
                      </div>
                    </div>
                    <div className="split-amt-box">
                      <strong>{u.streakDays}d Streak</strong>
                      <span>{u.xp} BroXP</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Campus Kings Leaderboard */}
          {leaderboard.topKings.length > 0 && (
            <section className="admin-panel-card">
              <div className="section-head" style={{ marginBottom: 10 }}>
                <h3>
                  <Crown size={16} style={{ color: '#fde68a' }} /> Campus King Leaders
                </h3>
                <span className="muted-tag">Live Fun Contest</span>
              </div>
              <div className="admin-list">
                {leaderboard.topKings.map((k, idx) => (
                  <div key={k.id} className="admin-user-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="rank-medal">{idx === 0 ? '👑' : `#${idx + 1}`}</span>
                      <div>
                        <strong>
                          {k.emoji} {k.name}
                        </strong>
                        <div className="muted-sub">{k.badge}</div>
                      </div>
                    </div>
                    <div className="split-amt-box">
                      <strong>{k.votes} pts</strong>
                      <span>{k.superVotes || 0} Super</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Top Referral Ambassadors */}
          <section className="admin-panel-card">
            <div className="section-head" style={{ marginBottom: 10 }}>
              <h3>
                <Users size={16} style={{ color: '#c4b5fd' }} /> Top Campus Referrers
              </h3>
            </div>
            <div className="admin-list">
              {leaderboard.topReferrers.slice(0, 5).map((r) => (
                <div key={r.id} className="admin-user-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="rank-medal">#{r.rank}</span>
                    <div>
                      <strong>{r.name}</strong>
                      <div className="muted-sub">{r.college}</div>
                    </div>
                  </div>
                  <strong className="lime-text">{r.referralCount} Refs</strong>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
