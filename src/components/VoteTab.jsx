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
  UserPlus,
  Copy,
  ExternalLink,
  QrCode,
  Clock,
} from 'lucide-react';
import { api } from '../data/api';
import { buildUpiLink, formatINR } from '../data/storage';

function SmartHoldVoteButton({ candidateName, disabled, isVotedFor, onConfirm }) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const timerRef = useRef(null);
  const startRef = useRef(0);
  const firedRef = useRef(false);

  const stopHold = useCallback((showHint = false) => {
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
  }, []);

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
        <span>{holding ? `Locking Vote... ${progress}%` : 'Hold 1s to Vote 🔒'}</span>
      </span>
    </button>
  );
}

const CAND_EMOJIS = ['🚀', '🎤', '🏆', '🔥', '🎓', '⚡'];

export function VoteTab({ user, settings, onOpenPremiumPlus, showToast }) {
  const [elections, setElections] = useState([]);
  const [myNominations, setMyNominations] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showNominate, setShowNominate] = useState(false);

  // Candidate Nomination Form (₹499)
  const [nomName, setNomName] = useState(user?.name || '');
  const [nomBadge, setNomBadge] = useState('');
  const [nomTagline, setNomTagline] = useState('');
  const [nomEmoji, setNomEmoji] = useState('🎓');
  const [nomUtr, setNomUtr] = useState('');
  const [showNomQr, setShowNomQr] = useState(false);
  const [nomLoading, setNomLoading] = useState(false);

  // Create Election Form
  const [title, setTitle] = useState('');
  const [orgName, setOrgName] = useState('');
  const [position, setPosition] = useState('Class Representative');
  const [candidates, setCandidates] = useState([
    { name: '', badge: '', tagline: '', emoji: '🚀' },
    { name: '', badge: '', tagline: '', emoji: '🎤' },
  ]);

  const canHost = Boolean(user?.isProPlus || user?.role === 'admin');
  const candidateFee = settings?.proPlusPrice || 499;

  const loadElections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getElections();
      const list = res.elections || [];
      setElections(list);
      setMyNominations(res.myNominations || []);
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
  const activeNom = myNominations.find((n) => n.electionId === activeElection?.id);

  const nomUpiLink = buildUpiLink(
    settings?.merchantUpiId || 'ahirarjun47-8@oksbi',
    settings?.merchantName || 'A. J • BroCheck',
    candidateFee,
    `Candidate Form (${activeElection?.joinCode || 'Election'})`
  );

  async function handleJoinCode(e) {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await api.findElectionByCode(code);
      if (res.election) {
        setElections((prev) => {
          const exists = prev.some((x) => x.id === res.election.id);
          return exists
            ? prev.map((x) => (x.id === res.election.id ? res.election : x))
            : [res.election, ...prev];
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
    const msg = `🗳️ *${elec.title}* (${elec.orgName})\nPosition: ${elec.position}\n\nVote dene ya Candidate form bharne ke liye BroCheck open karein:\n👉 Code: *${elec.joinCode}*\nLink: ${shareUrl}\n\n🔒 1 Mobile = 1 Vote (Zero Fake Votes)`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noreferrer');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(elec.joinCode).catch(() => {});
    }
    showToast(`Code "${elec.joinCode}" copied & WhatsApp ready!`);
  }

  function handleOpenCreate() {
    if (!canHost) {
      showToast(`Election host karne ke liye Premium+ (${formatINR(candidateFee)}) chahiye 👑`);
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

  async function handleNominationSubmit(e) {
    e.preventDefault();
    if (!activeElection) return;
    setNomLoading(true);
    try {
      const res = await api.submitNomination(activeElection.id, {
        name: nomName,
        badge: nomBadge,
        tagline: nomTagline,
        emoji: nomEmoji,
        utr: nomUtr,
      });
      setMyNominations((prev) => [res.nomination, ...prev]);
      setShowNominate(false);
      setNomUtr('');
      showToast('Candidate Form submitted! Admin approval ke baad ballot pe naam aayega ✅');
    } catch (err) {
      showToast(err.message);
    } finally {
      setNomLoading(false);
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
            <span>{canHost ? 'Host Election' : `Premium+ ${formatINR(candidateFee)}`}</span>
          </button>
        </div>

        <div className="anti-fake-pill">
          <ShieldCheck size={14} />
          <span>1 Mobile + 1 Login = Strictly 1 Vote • Voters Free • Candidates {formatINR(candidateFee)}</span>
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
          Abhi koi election active nahi hai. Upar code daalein ya Admin se election create karwayein!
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
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {activeElection.isOpen && (
                  <button
                    type="button"
                    className="mini-action upi"
                    onClick={() => {
                      setNomName(user?.name || '');
                      setShowNominate(true);
                    }}
                  >
                    <UserPlus size={13} /> Stand in Election ({formatINR(candidateFee)})
                  </button>
                )}
                <button
                  type="button"
                  className="mini-action wa"
                  onClick={() => handleShareElection(activeElection)}
                >
                  <Share2 size={13} /> Invite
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

            {activeNom && (
              <div className="vote-receipt-banner" style={{ marginTop: 10 }}>
                {activeNom.status === 'approved' ? (
                  <>
                    <CheckCircle2 size={15} />
                    <span>Aapka Candidate Form approved hai — aap ballot par live ho! 🎉</span>
                  </>
                ) : activeNom.status === 'rejected' ? (
                  <span>Aapka nomination reject hua (UTR: {activeNom.utr})</span>
                ) : (
                  <>
                    <Clock size={15} />
                    <span>
                      Candidate Form ({formatINR(activeNom.amount)}) pending approval • UTR: <b>{activeNom.utr}</b>
                    </span>
                  </>
                )}
              </div>
            )}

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

      {/* Candidate Nomination Form Modal (₹499 Fee) */}
      {showNominate && activeElection && (
        <div className="modal-backdrop" onClick={() => setShowNominate(false)}>
          <div className="modal-sheet checkout-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Candidate Nomination ({formatINR(candidateFee)}) 🎓</h3>
              <button type="button" className="close-x" onClick={() => setShowNominate(false)}>
                ✕
              </button>
            </div>

            <div className="plus-highlight-box">
              <Vote size={15} />
              <span>
                Election: <b>{activeElection.title}</b>. Khade hone ke liye form bharein aur{' '}
                <b>{formatINR(candidateFee)}</b> nomination fee pay karein.
              </span>
            </div>

            <form onSubmit={handleNominationSubmit} className="stack-form">
              <div className="emoji-picker">
                {CAND_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className={`emoji-opt ${nomEmoji === em ? 'active' : ''}`}
                    onClick={() => setNomEmoji(em)}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <label>
                <span>Candidate Name</span>
                <input
                  type="text"
                  value={nomName}
                  onChange={(e) => setNomName(e.target.value)}
                  placeholder="Your Full Name"
                  required
                />
              </label>
              <label>
                <span>Class / Branch / Party</span>
                <input
                  type="text"
                  value={nomBadge}
                  onChange={(e) => setNomBadge(e.target.value)}
                  placeholder="e.g. TY BCA • Team Innovate"
                  required
                />
              </label>
              <label>
                <span>Your Manifesto / Slogan</span>
                <input
                  type="text"
                  value={nomTagline}
                  onChange={(e) => setNomTagline(e.target.value)}
                  placeholder="e.g. Better Wi-Fi, Fest & Student Support!"
                />
              </label>

              {/* Pay ₹499 via UPI */}
              <div className="upi-pay-box" style={{ flexDirection: 'column', alignItems: 'stretch', marginBottom: 4 }}>
                <div className="upi-meta">
                  <span className="eyebrow">NOMINATION FEE ({formatINR(candidateFee)})</span>
                  <div className="upi-id-row">
                    <code>{settings?.merchantUpiId || 'ahirarjun47-8@oksbi'}</code>
                    <button
                      type="button"
                      className="mini-action copy"
                      onClick={() => {
                        const upi = settings?.merchantUpiId || 'ahirarjun47-8@oksbi';
                        if (navigator.clipboard) navigator.clipboard.writeText(upi).catch(() => {});
                        showToast(`Copied UPI: ${upi}`);
                      }}
                    >
                      <Copy size={13} /> Copy
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <a href={nomUpiLink} className="primary-cta compact" style={{ flex: 1 }}>
                      <ExternalLink size={14} /> Pay {formatINR(candidateFee)} via UPI
                    </a>
                    <button
                      type="button"
                      className="mini-action copy"
                      onClick={() => setShowNomQr((v) => !v)}
                    >
                      <QrCode size={14} /> {showNomQr ? 'Hide QR' : 'Show QR'}
                    </button>
                  </div>
                </div>

                {showNomQr && (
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

              <label>
                <span>{formatINR(candidateFee)} Payment UTR / Ref ID</span>
                <input
                  type="text"
                  value={nomUtr}
                  onChange={(e) => setNomUtr(e.target.value)}
                  placeholder="e.g. 435219874512"
                  required
                />
              </label>

              <button type="submit" className="primary-cta" disabled={nomLoading}>
                {nomLoading ? 'Submitting...' : `Submit Candidate Form (${formatINR(candidateFee)}) 🚀`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Election Modal (Admin / Premium+ Host) */}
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
                <span className="eyebrow" style={{ margin: 0 }}>
                  INITIAL CANDIDATES ({candidates.length})
                </span>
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
