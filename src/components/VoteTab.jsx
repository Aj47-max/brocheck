import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Vote,
  ShieldCheck,
  Plus,
  Lock,
  Share2,
  Search,
  Crown,
  CheckCircle2,
  Sparkles,
  Power,
} from 'lucide-react';
import { api } from '../data/api';

function SmartHoldVoteButton({ candidateName, disabled, isVotedFor, onConfirm }) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const timerRef = useRef(null);
  const startRef = useRef(0);
  const firedRef = useRef(false);

  const stopHold = useCallback(
    (showHint = false) => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setHolding(false);
      if (!firedRef.current) {
        setProgress(0);
        if (showHint && navigator.vibrate) {
          navigator.vibrate(15);
        }
      }
    },
    []
  );

  useEffect(() => () => stopHold(false), [stopHold]);

  function startHold() {
    if (disabled || holding) return;
    firedRef.current = false;
    setHolding(true);
    startRef.current = Date.now();
    const duration = 700;

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startRef.current;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(pct);
      if (pct >= 100 && !firedRef.current) {
        firedRef.current = true;
        if (navigator.vibrate) navigator.vibrate([30, 20, 40]);
        clearInterval(timerRef.current);
        timerRef.current = null;
        setHolding(false);
        onConfirm();
      }
    }, 25);
  }

  if (isVotedFor) {
    return (
      <div className="smart-voted-badge">
        <CheckCircle2 size={15} />
        <span>Your Locked Vote</span>
      </div>
    );
  }

  if (disabled) {
    return (
      <div className="smart-locked-badge">
        <Lock size={13} />
        <span>Voting Locked</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      className={`smart-vote-btn ${holding ? 'holding' : ''}`}
      onPointerDown={startHold}
      onPointerUp={() => stopHold(true)}
      onPointerLeave={() => stopHold(false)}
      onPointerCancel={() => stopHold(false)}
      aria-label={`Hold to vote for ${candidateName}`}
    >
      <span className="smart-vote-fill" style={{ width: `${progress}%` }} />
      <span className="smart-vote-label">
        <Vote size={15} />
        <span>
          {holding
            ? `Locking Vote... ${progress}%`
            : 'Hold 1s to Vote 🔒'}
        </span>
      </span>
    </button>
  );
}

const CAND_EMOJIS = ['🚀', '🎤', '🏆', '🔥', '🎓', '⚡'];

export function VoteTab({ user, onOpenPremiumPlus, showToast }) {
  const [elections, setElections] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Create Election Form
  const [title, setTitle] = useState('');
  const [orgName, setOrgName] = useState('');
  const [position, setPosition] = useState('Class Representative');
  const [candidates, setCandidates] = useState([
    { name: '', badge: '', tagline: '', emoji: '🚀' },
    { name: '', badge: '', tagline: '', emoji: '🎤' },
  ]);

  const canHost = Boolean(user?.isProPlus || user?.role === 'admin');

  const loadElections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getElections();
      const list = res.elections || [];
      setElections(list);
      const urlCode = new URLSearchParams(window.location.search).get('vote');
      if (urlCode) {
        const found = list.find((e) => e.joinCode.toUpperCase() === urlCode.toUpperCase());
        if (found) setSelectedId(found.id);
      } else if (list.length > 0) {
        setSelectedId((prev) => (list.some((e) => e.id === prev) ? prev : list[0].id));
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadElections();
  }, [loadElections]);

  const activeElection = elections.find((e) => e.id === selectedId) || elections[0] || null;

  async function handleJoinCode(e) {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await api.findElectionByCode(code);
      if (res.election) {
        setElections((prev) => {
          const exists = prev.some((x) => x.id === res.election.id);
          return exists ? prev.map((x) => (x.id === res.election.id ? res.election : x)) : [res.election, ...prev];
        });
        setSelectedId(res.election.id);
        setJoinCodeInput('');
        showToast(`Joined: ${res.election.title} 🗳️`);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleCastVote(candidateId) {
    if (!activeElection) return;
    try {
      const res = await api.castVote(activeElection.id, candidateId);
      setElections((prev) => prev.map((e) => (e.id === res.election.id ? res.election : e)));
      showToast(`✅ Vote Recorded! Receipt: ${res.receiptCode}`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleToggleOpen(electionId) {
    try {
      const res = await api.toggleElection(electionId);
      setElections((prev) => prev.map((e) => (e.id === res.election.id ? res.election : e)));
      showToast(res.election.isOpen ? 'Voting Re-opened ✅' : 'Voting Closed 🔒');
    } catch (err) {
      showToast(err.message);
    }
  }

  function handleShareElection(elec) {
    const shareUrl = `${window.location.origin}/?vote=${elec.joinCode}`;
    const msg = `🗳️ *${elec.title}* (${elec.orgName})\nPosition: ${elec.position}\n\nApna vote dene ke liye BroCheck app open karein aur Join Code daalein:\n👉 Code: *${elec.joinCode}*\nLink: ${shareUrl}\n\n🔒 1 Mobile = 1 Vote (Zero Fake Votes)`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noreferrer');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(elec.joinCode).catch(() => {});
    }
    showToast(`Code "${elec.joinCode}" copied & WhatsApp ready!`);
  }

  function handleOpenCreate() {
    if (!canHost) {
      showToast('Election host karne ke liye Premium+ (₹499) chahiye 👑');
      onOpenPremiumPlus();
      return;
    }
    setShowCreate(true);
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    try {
      const res = await api.createElection({
        title,
        orgName,
        position,
        candidates,
      });
      setElections((prev) => [res.election, ...prev]);
      setSelectedId(res.election.id);
      setShowCreate(false);
      setTitle('');
      setOrgName('');
      setCandidates([
        { name: '', badge: '', tagline: '', emoji: '🚀' },
        { name: '', badge: '', tagline: '', emoji: '🎤' },
      ]);
      showToast(`🎉 Election Live! Share Code: ${res.election.joinCode}`);
    } catch (err) {
      showToast(err.message);
    }
  }

  return (
    <div className="tab-content">
      {/* Anti-Fake Vote Hero Banner */}
      <section className="vote-hero-card">
        <div className="section-head">
          <div>
            <span className="eyebrow">CAMPUS &amp; SCHOOL VOTING</span>
            <h2 className="hero-greeting">BroCheck Ballot 🗳️</h2>
          </div>
          <button type="button" className="text-btn" onClick={handleOpenCreate}>
            {canHost ? <Plus size={14} /> : <Crown size={14} />}
            <span>{canHost ? 'Host Election' : 'Premium+ ₹499'}</span>
          </button>
        </div>

        <div className="anti-fake-pill">
          <ShieldCheck size={14} />
          <span>1 Mobile + 1 Login = Strictly 1 Vote (Anti-Fake Guard Active)</span>
        </div>

        {/* Join Election by Code */}
        <form onSubmit={handleJoinCode} className="join-code-form">
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
            placeholder="Enter Election Code (e.g. CAMPUS1)"
          />
          <button type="submit" className="primary-cta compact">
            <Search size={14} /> Join
          </button>
        </form>
      </section>

      {/* Election Selector Chips */}
      {elections.length > 1 && (
        <div className="election-chips">
          {elections.map((el) => (
            <button
              key={el.id}
              type="button"
              className={`mode-chip ${activeElection?.id === el.id ? 'active' : ''}`}
              onClick={() => setSelectedId(el.id)}
            >
              <span>{el.isOpen ? '🟢' : '🔒'}</span>
              <span>{el.title}</span>
            </button>
          ))}
        </div>
      )}

      {loading && elections.length === 0 ? (
        <div className="empty-card">Loading active elections...</div>
      ) : !activeElection ? (
        <div className="empty-card">
          Abhi koi election active nahi hai. Upar code daalein ya Premium+ se apna school/college election banayein!
        </div>
      ) : (
        <section className="election-board">
          <div className="election-meta-card">
            <div className="section-head">
              <div>
                <span className="group-tag">{activeElection.orgName}</span>
                <h3 style={{ margin: '4px 0 2px' }}>{activeElection.title}</h3>
                <span className="muted-sub">
                  Post: <b>{activeElection.position}</b> • {activeElection.totalVotes} Total Votes
                </span>
              </div>
              <span className={`pay-status ${activeElection.isOpen ? 'approved' : 'rejected'}`}>
                {activeElection.isOpen ? 'LIVE' : 'CLOSED'}
              </span>
            </div>

            <div className="election-share-row">
              <div className="join-code-badge">
                Code: <code>{activeElection.joinCode}</code>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="mini-action wa"
                  onClick={() => handleShareElection(activeElection)}
                >
                  <Share2 size={13} /> Invite Group
                </button>
                {(user?.role === 'admin' || activeElection.createdById === user?.id) && (
                  <button
                    type="button"
                    className="mini-action copy"
                    onClick={() => handleToggleOpen(activeElection.id)}
                  >
                    <Power size={13} /> {activeElection.isOpen ? 'Close' : 'Reopen'}
                  </button>
                )}
              </div>
            </div>

            {activeElection.hasVoted && (
              <div className="vote-receipt-banner">
                <Sparkles size={15} />
                <span>
                  Aapka vote lock ho chuka hai! Receipt: <b>{activeElection.receiptCode}</b>
                </span>
              </div>
            )}
          </div>

          {/* Candidates List */}
          <div className="candidates-list">
            {activeElection.candidates.map((cand) => {
              const pct =
                activeElection.totalVotes > 0
                  ? Math.round((cand.votes / activeElection.totalVotes) * 100)
                  : 0;
              const isVotedFor = activeElection.votedCandidateId === cand.id;
              const showResults = activeElection.hasVoted || !activeElection.isOpen || canHost;

              return (
                <div key={cand.id} className={`candidate-card ${isVotedFor ? 'voted' : ''}`}>
                  <div className="cand-top">
                    <div className="cand-avatar">{cand.emoji}</div>
                    <div className="cand-info">
                      <div className="cand-name-row">
                        <h4>{cand.name}</h4>
                        <span className="cand-badge">{cand.badge}</span>
                      </div>
                      <p className="cand-tagline">{cand.tagline}</p>
                    </div>
                  </div>

                  {showResults && (
                    <div className="cand-progress-wrap">
                      <div className="progress-track" style={{ marginBottom: 4 }}>
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="cand-stats-row">
                        <span>{cand.votes} votes</span>
                        <strong>{pct}%</strong>
                      </div>
                    </div>
                  )}

                  <SmartHoldVoteButton
                    candidateName={cand.name}
                    disabled={activeElection.hasVoted || !activeElection.isOpen}
                    isVotedFor={isVotedFor}
                    onConfirm={() => handleCastVote(cand.id)}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Create Election Modal (Premium+ ₹499) */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="modal-sheet checkout-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Host College / School Election 🗳️</h3>
              <button type="button" className="close-x" onClick={() => setShowCreate(false)}>
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="stack-form">
              <label>
                <span>Election Title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. BCA Sem 4 CR Election"
                  required
                />
              </label>
              <div className="two-col-inputs">
                <label>
                  <span>College / School</span>
                  <input
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. St. Xavier's"
                    required
                  />
                </label>
                <label>
                  <span>Post / Position</span>
                  <input
                    type="text"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    placeholder="CR / Head Boy"
                    required
                  />
                </label>
              </div>

              <div className="section-head" style={{ marginTop: 4 }}>
                <span className="eyebrow" style={{ margin: 0 }}>CANDIDATES ({candidates.length})</span>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() =>
                    setCandidates((prev) => [
                      ...prev,
                      {
                        name: '',
                        badge: '',
                        tagline: '',
                        emoji: CAND_EMOJIS[prev.length % CAND_EMOJIS.length],
                      },
                    ])
                  }
                >
                  <Plus size={13} /> Add Candidate
                </button>
              </div>

              {candidates.map((c, idx) => (
                <div key={idx} className="cand-form-box">
                  <div className="two-col-inputs">
                    <input
                      type="text"
                      value={c.name}
                      onChange={(e) => {
                        const next = [...candidates];
                        next[idx].name = e.target.value;
                        setCandidates(next);
                      }}
                      placeholder={`Candidate ${idx + 1} Name`}
                      required
                    />
                    <input
                      type="text"
                      value={c.badge}
                      onChange={(e) => {
                        const next = [...candidates];
                        next[idx].badge = e.target.value;
                        setCandidates(next);
                      }}
                      placeholder="Class / Party"
                    />
                  </div>
                  <input
                    type="text"
                    value={c.tagline}
                    onChange={(e) => {
                      const next = [...candidates];
                      next[idx].tagline = e.target.value;
                      setCandidates(next);
                    }}
                    placeholder="Promise / Slogan (optional)"
                  />
                </div>
              ))}

              <button type="submit" className="primary-cta">
                Launch Live Election 🚀
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
