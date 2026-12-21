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
  Flame,
  Download,
  Trophy,
  Image,
  Camera,
} from 'lucide-react';
import { api } from '../data/api';
import { buildUpiLink, formatINR } from '../data/storage';

function SmartHoldVoteButton({ candidateName, disabled, isVotedFor, label = 'Hold 1s to Vote 🔒', onConfirm }) {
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
        <span>Free Vote Used</span>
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
        <span>{holding ? `Locking Vote... ${progress}%` : label}</span>
      </span>
    </button>
  );
}

const ELECTION_SYMBOLS = [
  { emoji: '🪷', label: 'Kamal' },
  { emoji: '✋', label: 'Haath' },
  { emoji: '🧹', label: 'Jhadu' },
  { emoji: '🚲', label: 'Cycle' },
  { emoji: '🐘', label: 'Hathi' },
  { emoji: '☀️', label: 'Suraj' },
  { emoji: '🔦', label: 'Mashaal' },
  { emoji: '📖', label: 'Kitaab' },
  { emoji: '🖊️', label: 'Kalam' },
  { emoji: '🔑', label: 'Chaabi' },
  { emoji: '🏏', label: 'Bat' },
  { emoji: '🏆', label: 'Trophy' },
  { emoji: '🦁', label: 'Sher' },
  { emoji: '🦅', label: 'Baaz' },
  { emoji: '⭐', label: 'Sitara' },
  { emoji: '👑', label: 'Taj' },
  { emoji: '🔔', label: 'Ghanti' },
  { emoji: '⛵', label: 'Naav' },
  { emoji: '🚜', label: 'Tractor' },
  { emoji: '🪁', label: 'Patang' },
  { emoji: '🎸', label: 'Guitar' },
  { emoji: '🚀', label: 'Rocket' },
  { emoji: '⏰', label: 'Ghadi' },
  { emoji: '🌳', label: 'Ped' },
  { emoji: '🔥', label: 'Aag' },
  { emoji: '⚖️', label: 'Taraju' },
];

const CAND_EMOJIS = ELECTION_SYMBOLS.map((s) => s.emoji);

function loadCanvasImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCirclePortrait(ctx, img, cx, cy, r, ringColor) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
  ctx.stroke();
}

function compressCandidatePhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('Valid image file (JPG/PNG) select karein.'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Photo read nahi ho paya.'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const size = 220;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function formatClosingCountdown(electionOrClosesAt, nowMs) {
  const election =
    electionOrClosesAt && typeof electionOrClosesAt === 'object' ? electionOrClosesAt : null;
  const closesAt = election ? election.closesAt : electionOrClosesAt;
  if (election && !election.isOpen && !election.winner) {
    return 'Voting Closed at 11:00 AM 🔒 • Auto-Winner 11:00–11:30 AM ⏳';
  }
  if (!closesAt) return '1-Day Poll • Closes 11:00 AM • Winner 11:00–11:30 AM';
  const target = new Date(closesAt);
  const diff = target.getTime() - nowMs;
  if (diff <= 0) return 'Closed at 11:00 AM 🔒 • Winner 11:00–11:30 AM ⏳';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const today = new Date(nowMs);
  const isToday =
    target.getFullYear() === today.getFullYear() &&
    target.getMonth() === today.getMonth() &&
    target.getDate() === today.getDate();
  return `Closes ${isToday ? 'Today' : 'Tomorrow'} 11:00 AM • ${hrs}h ${mins}m left`;
}

async function downloadWinnerStoryCard(election, showToast) {
  const winner = election.winner;
  if (!winner) return;

  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');

  // Obsidian + Royal Gold/Lime Gradient
  const grad = ctx.createLinearGradient(0, 0, 900, 1200);
  grad.addColorStop(0, '#181E30');
  grad.addColorStop(0.5, '#090C14');
  grad.addColorStop(1, '#26183E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 1200);

  // Ambient glows
  ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
  ctx.beginPath();
  ctx.arc(450, 390, 290, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(200, 255, 61, 0.14)';
  ctx.beginPath();
  ctx.arc(170, 1020, 220, 0, Math.PI * 2);
  ctx.fill();

  // Header Badge
  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('🏆 BROCHECK OFFICIAL WINNER', 72, 110);

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`${election.orgName} • ${election.position}`, 72, 165);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(election.title.slice(0, 34), 72, 225);

  // Winner Spotlight Card
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(72, 285, 756, 520);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(72, 285, 756, 520);

  const winnerPhoto = await loadCanvasImage(winner.photoUrl);
  if (winnerPhoto) {
    drawCirclePortrait(ctx, winnerPhoto, 450, 395, 84, '#FDE68A');
    ctx.textAlign = 'center';
    ctx.font = '50px sans-serif';
    ctx.fillText(winner.emoji || '👑', 525, 468);
  } else {
    ctx.textAlign = 'center';
    ctx.font = '120px sans-serif';
    ctx.fillText(winner.emoji || '👑', 450, 435);
  }

  ctx.fillStyle = '#C8FF3D';
  ctx.font = 'bold 62px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(winner.name, 450, 550);

  ctx.fillStyle = '#DDD6FE';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(
    winner.symbolName
      ? `${winner.badge || 'Campus Winner'} • Chinh: ${winner.emoji || ''} ${winner.symbolName}`
      : winner.badge || 'Campus Winner',
    450,
    608
  );

  ctx.fillStyle = '#FDE68A';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`${winner.votes} Votes (${winner.pct}%)`, 450, 700);
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '28px sans-serif';
  ctx.fillText(`Total Votes Polled: ${winner.totalVotes} • 1 Device = 1 Vote`, 72, 910);

  ctx.fillStyle = '#C8FF3D';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('Share your win on Instagram & WhatsApp Status! 🔥', 72, 1020);

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '24px sans-serif';
  ctx.fillText(`Verified by BroCheck • Code: ${election.joinCode}`, 72, 1130);

  const link = document.createElement('a');
  link.download = `brocheck-winner-${winner.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('🏆 Winner Story Card downloaded! Share on Status 🚀');
}

async function downloadCampaignPoster({ election, candidate, isFun }, showToast) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 900, 1200);
  if (isFun) {
    grad.addColorStop(0, '#1F1635');
    grad.addColorStop(0.5, '#090C14');
    grad.addColorStop(1, '#2B1F0E');
  } else {
    grad.addColorStop(0, '#121A2E');
    grad.addColorStop(0.5, '#07090E');
    grad.addColorStop(1, '#1A1130');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 1200);

  // Glow orbs
  ctx.fillStyle = isFun ? 'rgba(251, 191, 36, 0.18)' : 'rgba(200, 255, 61, 0.15)';
  ctx.beginPath();
  ctx.arc(450, 380, 290, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(139, 92, 246, 0.18)';
  ctx.beginPath();
  ctx.arc(720, 980, 240, 0, Math.PI * 2);
  ctx.fill();

  // Top Header
  ctx.fillStyle = isFun ? '#FDE68A' : '#C8FF3D';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(isFun ? '👑 SUPPORT ME • CAMPUS KING' : '🗳️ VOTE FOR ME • ELECTION 2026', 72, 108);

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`${election.orgName} • ${election.position}`, 72, 162);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(election.title.slice(0, 34), 72, 220);

  // Candidate Main Card
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(72, 275, 756, 470);
  ctx.strokeStyle = isFun ? 'rgba(251, 191, 36, 0.5)' : 'rgba(200, 255, 61, 0.5)';
  ctx.lineWidth = 4;
  ctx.strokeRect(72, 275, 756, 470);

  const candPhoto = await loadCanvasImage(candidate.photoUrl);
  if (candPhoto) {
    drawCirclePortrait(ctx, candPhoto, 450, 382, 82, isFun ? '#FDE68A' : '#C8FF3D');
    ctx.textAlign = 'center';
    ctx.font = '50px sans-serif';
    ctx.fillText(candidate.emoji || '🎓', 525, 456);
  } else {
    ctx.textAlign = 'center';
    ctx.font = '112px sans-serif';
    ctx.fillText(candidate.emoji || '🎓', 450, 415);
  }

  ctx.fillStyle = isFun ? '#FEF08A' : '#C8FF3D';
  ctx.font = 'bold 60px sans-serif';
  ctx.fillText(candidate.name, 450, 520);

  ctx.fillStyle = '#DDD6FE';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(
    candidate.symbolName
      ? `${candidate.badge || 'Official Candidate'} • Nishan: ${candidate.emoji || ''} ${candidate.symbolName}`
      : candidate.badge || 'Official Candidate',
    450,
    576
  );

  const slogan = (candidate.tagline || 'Vote for positive campus change!').slice(0, 54);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '26px sans-serif';
  ctx.fillText(`“${slogan}”`, 450, 650);

  // Join Code CTA Box
  ctx.fillStyle = isFun ? 'rgba(251, 191, 36, 0.14)' : 'rgba(200, 255, 61, 0.14)';
  ctx.fillRect(72, 795, 756, 210);
  ctx.strokeStyle = isFun ? '#FBBF24' : '#C8FF3D';
  ctx.lineWidth = 3;
  ctx.strokeRect(72, 795, 756, 210);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('OPEN BROCHECK APP → VOTE TAB', 450, 855);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(`JOIN CODE: ${election.joinCode}`, 450, 925);

  ctx.fillStyle = isFun ? '#FDE68A' : '#86EFAC';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(
    isFun ? 'Free Cheer Vote + Super-Vote • Winner 11:00–11:30 AM' : '1 Mobile = 1 Vote • Closes 11:00 AM Next Day',
    450,
    975
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '24px sans-serif';
  ctx.fillText('Made with BroCheck App • Track Smart, Vote Fair', 72, 1130);

  const link = document.createElement('a');
  link.download = `brocheck-vote-${candidate.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast(`🎨 "Vote For ${candidate.name}" poster downloaded! Share on Story 🚀`);
}

export function VoteTab({ user, settings, onOpenPremiumPlus, showToast }) {
  const [elections, setElections] = useState([]);
  const [pastWinners, setPastWinners] = useState([]);
  const [myNominations, setMyNominations] = useState([]);
  const [mySuperVotes, setMySuperVotes] = useState([]);
  const [section, setSection] = useState('official'); // 'official' | 'fun'
  const [selectedId, setSelectedId] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showNominate, setShowNominate] = useState(false);
  const [showWinners, setShowWinners] = useState(false);
  const [superVoteTarget, setSuperVoteTarget] = useState(null);
  const [voterRollNo, setVoterRollNo] = useState(user?.rollNo || '');
  const [nowMs, setNowMs] = useState(Date.now());

  // Candidate Nomination Form (₹499)
  const [nomName, setNomName] = useState(user?.name || '');
  const [nomBadge, setNomBadge] = useState('');
  const [nomTagline, setNomTagline] = useState('');
  const [nomEmoji, setNomEmoji] = useState(ELECTION_SYMBOLS[0].emoji);
  const [nomSymbolName, setNomSymbolName] = useState(ELECTION_SYMBOLS[0].label);
  const [nomPhotoUrl, setNomPhotoUrl] = useState('');
  const [nomUtr, setNomUtr] = useState('');
  const [showNomQr, setShowNomQr] = useState(false);
  const [nomLoading, setNomLoading] = useState(false);

  // ₹10 Super Vote Modal
  const [svUtr, setSvUtr] = useState('');
  const [showSvQr, setShowSvQr] = useState(false);
  const [svLoading, setSvLoading] = useState(false);
  const [rupeoVoteOrder, setRupeoVoteOrder] = useState(null);

  // Create Election / Contest Form
  const [createKind, setCreateKind] = useState('official');
  const [requireRollNo, setRequireRollNo] = useState(true);
  const [title, setTitle] = useState('');
  const [orgName, setOrgName] = useState('');
  const [position, setPosition] = useState('Class Representative');
  const [candidates, setCandidates] = useState([
    {
      name: '',
      badge: '',
      tagline: '',
      emoji: ELECTION_SYMBOLS[0].emoji,
      symbolName: ELECTION_SYMBOLS[0].label,
      photoUrl: '',
    },
    {
      name: '',
      badge: '',
      tagline: '',
      emoji: ELECTION_SYMBOLS[1].emoji,
      symbolName: ELECTION_SYMBOLS[1].label,
      photoUrl: '',
    },
  ]);

  const canHost = Boolean(user?.isProPlus || user?.role === 'admin');
  const candidateFee = settings?.proPlusPrice || 499;
  const superVoteFee = settings?.superVotePrice || 10;

  const loadElections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getElections();
      const list = res.elections || [];
      const winners = res.pastWinners || [];
      setElections(list);
      setPastWinners(winners);
      setMyNominations(res.myNominations || []);
      setMySuperVotes(res.mySuperVotes || []);

      const urlCode = new URLSearchParams(window.location.search).get('vote');
      if (urlCode) {
        const found = list.find((e) => e.joinCode.toUpperCase() === urlCode.toUpperCase());
        const foundPast = winners.find((e) => e.joinCode.toUpperCase() === urlCode.toUpperCase());
        if (found) {
          setSection(found.kind === 'fun' ? 'fun' : 'official');
          setSelectedId(found.id);
        } else if (foundPast) {
          setShowWinners(true);
        } else {
          try {
            const joined = await api.findElectionByCode(urlCode);
            if (joined.election) {
              if (joined.election.winner || joined.announced) {
                setPastWinners((prev) => [joined.election, ...prev.filter((x) => x.id !== joined.election.id)]);
                setShowWinners(true);
              } else {
                setElections((prev) => [joined.election, ...prev.filter((x) => x.id !== joined.election.id)]);
                setSection(joined.election.kind === 'fun' ? 'fun' : 'official');
                setSelectedId(joined.election.id);
              }
            }
          } catch {
            // ignore unknown code in URL
          }
        }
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

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const sectionElections = elections.filter((e) => (e.kind || 'official') === section);
  const activeElection =
    sectionElections.find((e) => e.id === selectedId) || sectionElections[0] || null;
  const isFunSection = section === 'fun';

  const activeNom = myNominations.find((n) => n.electionId === activeElection?.id);
  const leaderId = activeElection?.candidates?.length
    ? [...activeElection.candidates].sort((a, b) => b.votes - a.votes)[0]?.id
    : null;

  const nomUpiLink = buildUpiLink(
    settings?.merchantUpiId || 'ahirarjun47-8@oksbi',
    settings?.merchantName || 'A. J • BroCheck',
    candidateFee,
    `Candidate Form (${activeElection?.joinCode || 'Election'})`
  );

  const svUpiLink = buildUpiLink(
    settings?.merchantUpiId || 'ahirarjun47-8@oksbi',
    settings?.merchantName || 'A. J • BroCheck',
    superVoteFee,
    `SuperVote ${superVoteTarget?.name || ''}`
  );

  async function handleJoinCode(e) {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await api.findElectionByCode(code);
      if (res.election) {
        setJoinCodeInput('');
        if (res.election.winner || res.announced) {
          setPastWinners((prev) => {
            const exists = prev.some((x) => x.id === res.election.id);
            return exists
              ? prev.map((x) => (x.id === res.election.id ? res.election : x))
              : [res.election, ...prev];
          });
          setShowWinners(true);
          showToast(`🏆 "${res.election.title}" ka winner declare ho chuka hai! Past Winners mein dekhein.`);
        } else {
          setElections((prev) => {
            const exists = prev.some((x) => x.id === res.election.id);
            return exists
              ? prev.map((x) => (x.id === res.election.id ? res.election : x))
              : [res.election, ...prev];
          });
          setSection(res.election.kind === 'fun' ? 'fun' : 'official');
          setSelectedId(res.election.id);
          showToast(`Joined: ${res.election.title} 🗳️`);
        }
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleCastVote(candidateId) {
    if (!activeElection) return;
    if (activeElection.requireRollNo && voterRollNo.trim().length < 3) {
      showToast('Vote karne se pehle apna College Roll No. / ID daalein 🎓');
      return;
    }
    try {
      const res = await api.castVote(activeElection.id, candidateId, voterRollNo);
      setElections((prev) => prev.map((e) => (e.id === res.election.id ? res.election : e)));
      showToast(`✅ Vote Recorded! Receipt: ${res.receiptCode}`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleToggleOpen(electionId) {
    try {
      const res = await api.toggleElection(electionId);
      if (res.election.winner) {
        setElections((prev) => prev.filter((e) => e.id !== res.election.id));
        setPastWinners((prev) => [
          res.election,
          ...prev.filter((e) => e.id !== res.election.id),
        ]);
        showToast('Voting Closed & Winner Declared 🏆 (Moved to Past Winners)');
      } else {
        setElections((prev) => prev.map((e) => (e.id === res.election.id ? res.election : e)));
        showToast(res.election.isOpen ? 'Voting Re-opened ✅' : 'Voting Closed 🔒');
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  function handleShareElection(elec) {
    const shareUrl = `${window.location.origin}/?vote=${elec.joinCode}`;
    const msg =
      elec.kind === 'fun'
        ? `👑 *${elec.title}* (${elec.orgName})\nApne favourite ko King/Star banane ke liye Free Vote ya ₹${superVoteFee} Super-Vote (+5 Points) bhejo!\n👉 Code: *${elec.joinCode}*\nLink: ${shareUrl}`
        : `🗳️ *${elec.title}* (${elec.orgName})\nPosition: ${elec.position}\n\nVote dene ya Candidate form bharne ke liye BroCheck open karein:\n👉 Code: *${elec.joinCode}*\nLink: ${shareUrl}\n\n🔒 1 Mobile = 1 Vote (Zero Fake Votes)`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noreferrer');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(elec.joinCode).catch(() => {});
    }
    showToast(`Code "${elec.joinCode}" copied & WhatsApp ready!`);
  }

  function handleOpenCreate() {
    if (!canHost) {
      showToast(`Host karne ke liye Premium+ (${formatINR(candidateFee)}) ya Admin chahiye 👑`);
      onOpenPremiumPlus();
      return;
    }
    setCreateKind(section);
    setRequireRollNo(section === 'official');
    setPosition(section === 'fun' ? 'Campus King 2026' : 'Class Representative');
    setShowCreate(true);
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    try {
      const res = await api.createElection({
        kind: createKind,
        requireRollNo,
        title,
        orgName,
        position,
        candidates,
      });
      setElections((prev) => [res.election, ...prev]);
      setSection(res.election.kind === 'fun' ? 'fun' : 'official');
      setSelectedId(res.election.id);
      setShowCreate(false);
      setTitle('');
      setOrgName('');
      setCandidates([
        {
          name: '',
          badge: '',
          tagline: '',
          emoji: ELECTION_SYMBOLS[0].emoji,
          symbolName: ELECTION_SYMBOLS[0].label,
          photoUrl: '',
        },
        {
          name: '',
          badge: '',
          tagline: '',
          emoji: ELECTION_SYMBOLS[1].emoji,
          symbolName: ELECTION_SYMBOLS[1].label,
          photoUrl: '',
        },
      ]);
      showToast(`🎉 Live! Share Code: ${res.election.joinCode}`);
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
        symbolName: nomSymbolName,
        photoUrl: nomPhotoUrl,
        utr: nomUtr,
      });
      setMyNominations((prev) => [res.nomination, ...prev]);
      setShowNominate(false);
      setNomUtr('');
      setNomPhotoUrl('');
      showToast('Candidate Form submitted! Admin approval ke baad ballot pe naam aayega ✅');
    } catch (err) {
      showToast(err.message);
    } finally {
      setNomLoading(false);
    }
  }

  async function handleSuperVoteSubmit(e) {
    e.preventDefault();
    if (!activeElection || !superVoteTarget) return;
    setSvLoading(true);
    try {
      const res = await api.submitSuperVote(activeElection.id, {
        candidateId: superVoteTarget.id,
        utr: svUtr,
      });
      setMySuperVotes((prev) => [res.superVote, ...prev]);
      setSuperVoteTarget(null);
      setSvUtr('');
      showToast(`👑 Super-Vote (${formatINR(superVoteFee)}) submitted! Admin verify hote hi +5 Votes add honge`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setSvLoading(false);
    }
  }

  async function handleRupeoQuickPay(kind, extra = {}) {
    try {
      const res = await api.createRupeoOrder({ kind, ...extra });
      setRupeoVoteOrder({ kind, recordId: res.recordId, order: res.order });
      const url = res.order?.upi_intent || res.order?.payment_url;
      if (url) window.open(url, '_blank', 'noreferrer');
      showToast('Rupeo order ready! Pay karke "Verify Rupeo Payment" dabayein ⚡');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleRupeoQuickVerify() {
    if (!rupeoVoteOrder?.order?.order_id) return;
    try {
      const res = await api.checkRupeoOrder({
        orderId: rupeoVoteOrder.order.order_id,
        recordId: rupeoVoteOrder.recordId,
      });
      if (res.paid) {
        setRupeoVoteOrder(null);
        setShowNominate(false);
        setSuperVoteTarget(null);
        loadElections();
        showToast('🎉 Rupeo Payment Verified! Ballot updated automatically');
      } else {
        showToast(`Status: ${res.order?.status || 'pending'} • Pay karne ke baad check karein`);
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  return (
    <div className="tab-content">
      {/* Mode Switcher: Official Elections vs Fun Contests */}
      <div className="vote-mode-switch">
        <button
          type="button"
          className={`vote-mode-btn ${section === 'official' ? 'active' : ''}`}
          onClick={() => setSection('official')}
        >
          <Vote size={15} />
          <span>CR / Union Elections</span>
        </button>
        <button
          type="button"
          className={`vote-mode-btn fun ${section === 'fun' ? 'active' : ''}`}
          onClick={() => setSection('fun')}
        >
          <Crown size={15} />
          <span>Fun King Battle ({formatINR(superVoteFee)})</span>
        </button>
      </div>

      {/* Hero Banner */}
      <section className={`vote-hero-card ${isFunSection ? 'fun-hero' : ''}`}>
        <div className="section-head">
          <div>
            <span className="eyebrow">
              {isFunSection ? 'CAMPUS STAR & KING BATTLE' : 'OFFICIAL CAMPUS ELECTIONS'}
            </span>
            <h2 className="hero-greeting">
              {isFunSection ? 'King / Star Support 👑' : 'BroCheck Ballot 🗳️'}
            </h2>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {pastWinners.length > 0 && (
              <button
                type="button"
                className="text-btn"
                onClick={() => setShowWinners(true)}
              >
                <Trophy size={14} />
                <span>Winners ({pastWinners.length})</span>
              </button>
            )}
            <button type="button" className="text-btn" onClick={handleOpenCreate}>
              <Plus size={14} />
              <span>{isFunSection ? 'Host Contest' : 'Host Election'}</span>
            </button>
          </div>
        </div>

        <div className={`anti-fake-pill ${isFunSection ? 'fun' : ''}`}>
          {isFunSection ? <Flame size={14} /> : <ShieldCheck size={14} />}
          <span>
            {isFunSection
              ? `1-Day Poll (Closes 11 AM) • Winner Next Day 11:00–11:30 AM • ${formatINR(superVoteFee)} Super-Vote`
              : `1-Day Poll (Closes 11 AM) • Winner 11:00–11:30 AM • Candidate ${formatINR(candidateFee)}`}
          </span>
        </div>

        {/* Join by Code */}
        <form onSubmit={handleJoinCode} className="join-code-form">
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
            placeholder={isFunSection ? 'Enter Invite Code' : 'Enter Election Invite Code'}
          />
          <button type="submit" className="primary-cta compact">
            <Search size={14} /> Join
          </button>
        </form>
      </section>

      {/* Selector Chips */}
      {sectionElections.length > 1 && (
        <div className="election-chips">
          {sectionElections.map((el) => (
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

      {loading && sectionElections.length === 0 ? (
        <div className="empty-card">Loading...</div>
      ) : !activeElection ? (
        <div className="empty-card">
          Abhi aapne koi {isFunSection ? 'Fun Contest' : 'Election'} join ya host nahi kiya hai. Apne friends ya college ka Invite Code upar daalein ya <b>{isFunSection ? 'Host Contest' : 'Host Election'}</b> karein! 🎓
        </div>
      ) : (
        <section className="election-board">
          <div className="election-meta-card">
            <div className="section-head">
              <div>
                <span className="group-tag">{activeElection.orgName}</span>
                <h3 style={{ margin: '4px 0 2px' }}>{activeElection.title}</h3>
                <span className="muted-sub">
                  Title: <b>{activeElection.position}</b> • {activeElection.totalVotes} Total{' '}
                  {isFunSection ? 'Points' : 'Votes'}
                </span>
              </div>
              <span className={`pay-status ${activeElection.isOpen ? 'approved' : 'rejected'}`}>
                {activeElection.isOpen ? 'LIVE' : 'CLOSED'}
              </span>
            </div>

            <div className="countdown-pill">
              <Clock size={13} />
              <span>{formatClosingCountdown(activeElection, nowMs)}</span>
            </div>

            {activeElection.winner && (
              <div className="winner-spotlight-card">
                <div className="winner-top">
                  <span className="winner-trophy">
                    <Trophy size={16} /> OFFICIAL WINNER DECLARED
                  </span>
                </div>
                <div className="winner-main">
                  <span className="winner-emoji">{activeElection.winner.emoji}</span>
                  <div>
                    <strong>{activeElection.winner.name}</strong>
                    <div className="muted-sub">
                      {activeElection.winner.badge} • {activeElection.winner.votes} votes ({activeElection.winner.pct}%)
                    </div>
                  </div>
                </div>
                <div className="winner-actions">
                  <button
                    type="button"
                    className="primary-cta compact"
                    style={{ flex: 1 }}
                    onClick={() => downloadWinnerStoryCard(activeElection, showToast)}
                  >
                    <Download size={14} /> Winner Story Card (PNG)
                  </button>
                  <button
                    type="button"
                    className="mini-action wa"
                    onClick={() => {
                      const w = activeElection.winner;
                      const txt = `🏆 *OFFICIAL WINNER: ${w.name}* (${w.emoji})\n${activeElection.title} — ${activeElection.orgName}\nWon with *${w.votes} votes (${w.pct}%)* on BroCheck! 🎉`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noreferrer');
                    }}
                  >
                    <Share2 size={13} /> Share
                  </button>
                </div>
              </div>
            )}

            <div className="election-share-row">
              <div className="join-code-badge">
                Code: <code>{activeElection.joinCode}</code>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {!isFunSection && activeElection.isOpen && (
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

            {!isFunSection && activeNom && (
              <div className="vote-receipt-banner" style={{ marginTop: 10, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
                        Candidate Form ({formatINR(activeNom.amount)}) pending • UTR: <b>{activeNom.utr}</b>
                      </span>
                    </>
                  )}
                </div>
                {activeNom.status !== 'rejected' && (
                  <button
                    type="button"
                    className="poster-mini-btn"
                    onClick={() =>
                      downloadCampaignPoster(
                        {
                          election: activeElection,
                          candidate: {
                            name: activeNom.candidateName,
                            badge: activeNom.badge,
                            tagline: activeNom.tagline,
                            emoji: activeNom.emoji,
                            symbolName: activeNom.symbolName,
                            photoUrl: activeNom.photoUrl,
                          },
                          isFun: false,
                        },
                        showToast
                      )
                    }
                  >
                    <Image size={13} /> My Vote Poster
                  </button>
                )}
              </div>
            )}

            {activeElection.hasVoted && (
              <div className="vote-receipt-banner">
                <Sparkles size={15} />
                <span>
                  {isFunSection
                    ? `Free vote locked (${activeElection.receiptCode})! Ab ${formatINR(superVoteFee)} Super-Vote se boost kar sakte ho 👑`
                    : `Aapka vote lock ho chuka hai! Receipt: ${activeElection.receiptCode}`}
                </span>
              </div>
            )}

            {activeElection.requireRollNo && activeElection.isOpen && !activeElection.hasVoted && (
              <div className="roll-verify-box">
                <label>
                  <span>🎓 College Roll No. / Student ID (1 Roll No. = 1 Vote)</span>
                  <input
                    type="text"
                    value={voterRollNo}
                    onChange={(e) => setVoterRollNo(e.target.value.toUpperCase())}
                    placeholder="e.g. BCA24-042"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Contenders / Candidates List */}
          <div className="candidates-list">
            {activeElection.candidates.map((cand) => {
              const pct =
                activeElection.totalVotes > 0
                  ? Math.round((cand.votes / activeElection.totalVotes) * 100)
                  : 0;
              const isVotedFor = activeElection.votedCandidateId === cand.id;
              const isLeader = isFunSection && leaderId === cand.id;
              const showResults =
                isFunSection || activeElection.hasVoted || !activeElection.isOpen || canHost;
              const pendingSv = mySuperVotes.find(
                (sv) =>
                  sv.electionId === activeElection.id &&
                  sv.candidateId === cand.id &&
                  sv.status === 'pending'
              );

              return (
                <div
                  key={cand.id}
                  className={`candidate-card ${isVotedFor ? 'voted' : ''} ${isLeader ? 'king-leader' : ''}`}
                >
                  <div className="cand-top">
                    {cand.photoUrl ? (
                      <div className="cand-avatar-wrap">
                        <img src={cand.photoUrl} alt={cand.name} className="cand-photo-img" />
                        <span
                          className="cand-symbol-pip"
                          title={cand.symbolName ? `Nishan: ${cand.symbolName}` : 'Election Chinh'}
                        >
                          {cand.emoji}
                        </span>
                      </div>
                    ) : (
                      <div className="cand-avatar">{cand.emoji}</div>
                    )}
                    <div className="cand-info">
                      <div className="cand-name-row">
                        <h4>
                          {cand.name} {isLeader && <span title="Current King Leader">👑</span>}
                        </h4>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                          {cand.symbolName && (
                            <span className="chinh-pill">
                              {cand.emoji} {cand.symbolName}
                            </span>
                          )}
                          <span className="cand-badge">{cand.badge}</span>
                        </div>
                      </div>
                      <p className="cand-tagline">{cand.tagline}</p>
                      {isFunSection && Number(cand.superVotes || 0) > 0 && (
                        <div className="super-count-tag">
                          <Crown size={11} /> {cand.superVotes} Super-Votes Received
                        </div>
                      )}
                    </div>
                  </div>

                  {showResults && (
                    <div className="cand-progress-wrap">
                      <div className="progress-track" style={{ marginBottom: 4 }}>
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="cand-stats-row">
                        <span>
                          {cand.votes} {isFunSection ? 'points' : 'votes'}
                        </span>
                        <strong>{pct}%</strong>
                      </div>
                    </div>
                  )}

                  <SmartHoldVoteButton
                    candidateName={cand.name}
                    disabled={activeElection.hasVoted || !activeElection.isOpen}
                    isVotedFor={isVotedFor}
                    label={isFunSection ? 'Hold 1s Free Cheer Vote 🔒' : 'Hold 1s to Vote 🔒'}
                    onConfirm={() => handleCastVote(cand.id)}
                  />

                  {isFunSection && activeElection.isOpen && (
                    <button
                      type="button"
                      className="super-vote-btn"
                      onClick={() => {
                        setSvUtr('');
                        setShowSvQr(false);
                        setSuperVoteTarget(cand);
                      }}
                    >
                      <Crown size={15} />
                      <span>
                        {pendingSv
                          ? `Super-Vote Pending (UTR: ${pendingSv.utr})`
                          : `Super-Vote Fan Support • ${formatINR(superVoteFee)} (+5 Votes)`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="poster-card-btn"
                    onClick={() =>
                      downloadCampaignPoster(
                        { election: activeElection, candidate: cand, isFun: isFunSection },
                        showToast
                      )
                    }
                  >
                    <Image size={13} />
                    <span>
                      {isFunSection ? `Download "Support ${cand.name}" Poster` : `Download "Vote For ${cand.name}" Poster`}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ₹10 Super-Vote Modal (Fun Contests) */}
      {superVoteTarget && activeElection && (
        <div className="modal-backdrop" onClick={() => setSuperVoteTarget(null)}>
          <div className="modal-sheet checkout-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Super-Vote Support ({formatINR(superVoteFee)}) 👑</h3>
              <button type="button" className="close-x" onClick={() => setSuperVoteTarget(null)}>
                ✕
              </button>
            </div>

            <div className="plus-highlight-box">
              <Crown size={15} />
              <span>
                Aap <b>{superVoteTarget.emoji} {superVoteTarget.name}</b> ko King/Star banane ke liye{' '}
                <b>{formatINR(superVoteFee)} Super-Vote (+5 Points)</b> bhej rahe hain!
              </span>
            </div>

            {settings?.rupeoEnabled && (
              <div className="plus-highlight-box" style={{ flexDirection: 'column', gap: 6 }}>
                {!rupeoVoteOrder || rupeoVoteOrder.kind !== 'super_vote' ? (
                  <button
                    type="button"
                    className="primary-cta"
                    onClick={() =>
                      handleRupeoQuickPay('super_vote', {
                        electionId: activeElection.id,
                        candidateId: superVoteTarget.id,
                      })
                    }
                  >
                    ⚡ Instant Pay {formatINR(superVoteFee)} via Rupeo (Auto-Verify)
                  </button>
                ) : (
                  <button type="button" className="primary-cta" onClick={handleRupeoQuickVerify}>
                    🔄 Verify Rupeo Payment ({rupeoVoteOrder.order.order_id})
                  </button>
                )}
              </div>
            )}

            <div className="upi-pay-box" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="upi-meta">
                <span className="eyebrow">PAY {formatINR(superVoteFee)} VIA UPI</span>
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
                  <a href={svUpiLink} className="primary-cta compact" style={{ flex: 1 }}>
                    <ExternalLink size={14} /> Pay {formatINR(superVoteFee)} via UPI
                  </a>
                  <button
                    type="button"
                    className="mini-action copy"
                    onClick={() => setShowSvQr((v) => !v)}
                  >
                    <QrCode size={14} /> {showSvQr ? 'Hide QR' : 'Show QR'}
                  </button>
                </div>
              </div>

              {showSvQr && (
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

            <form onSubmit={handleSuperVoteSubmit} className="stack-form">
              <label>
                <span>{formatINR(superVoteFee)} Payment UTR / Ref ID</span>
                <input
                  type="text"
                  value={svUtr}
                  onChange={(e) => setSvUtr(e.target.value)}
                  placeholder="e.g. 435219874512"
                  required
                />
              </label>
              <button type="submit" className="primary-cta" disabled={svLoading}>
                {svLoading ? 'Submitting...' : 'Send +5 Super-Vote Boost 👑'}
              </button>
            </form>
          </div>
        </div>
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
              <div className="photo-upload-row">
                {nomPhotoUrl ? (
                  <img src={nomPhotoUrl} alt="Candidate" className="photo-preview-thumb" />
                ) : (
                  <div className="cand-avatar">{nomEmoji}</div>
                )}
                <label className="photo-upload-btn">
                  <Camera size={14} />
                  <span>{nomPhotoUrl ? 'Change Photo' : 'Candidate Photo Lagayein'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const dataUrl = await compressCandidatePhoto(file);
                        setNomPhotoUrl(dataUrl);
                        showToast('Candidate photo ready 📸');
                      } catch (err) {
                        showToast(err.message);
                      }
                    }}
                  />
                </label>
                {nomPhotoUrl && (
                  <button
                    type="button"
                    className="mini-action"
                    onClick={() => setNomPhotoUrl('')}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div>
                <span className="eyebrow" style={{ display: 'block', marginBottom: 6 }}>
                  ELECTION NISHAN / CHINH CHUNEIN ({ELECTION_SYMBOLS.length} SYMBOLS): {nomEmoji} {nomSymbolName}
                </span>
                <div className="symbol-picker-grid">
                  {ELECTION_SYMBOLS.map((sym) => (
                    <button
                      key={sym.label}
                      type="button"
                      className={`symbol-chip ${nomEmoji === sym.emoji ? 'active' : ''}`}
                      onClick={() => {
                        setNomEmoji(sym.emoji);
                        setNomSymbolName(sym.label);
                      }}
                    >
                      <span>{sym.emoji}</span>
                      <span>{sym.label}</span>
                    </button>
                  ))}
                </div>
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

              {settings?.rupeoEnabled && (
                <div className="plus-highlight-box" style={{ flexDirection: 'column', gap: 6, marginTop: 4 }}>
                  {!rupeoVoteOrder || rupeoVoteOrder.kind !== 'nomination' ? (
                    <button
                      type="button"
                      className="secondary-cta"
                      onClick={() =>
                        handleRupeoQuickPay('nomination', {
                          electionId: activeElection.id,
                          name: nomName,
                          badge: nomBadge,
                          tagline: nomTagline,
                          emoji: nomEmoji,
                          symbolName: nomSymbolName,
                          photoUrl: nomPhotoUrl,
                        })
                      }
                    >
                      ⚡ Or Pay {formatINR(candidateFee)} via Rupeo (Auto-Verify)
                    </button>
                  ) : (
                    <button type="button" className="primary-cta" onClick={handleRupeoQuickVerify}>
                      🔄 Verify Rupeo Payment ({rupeoVoteOrder.order.order_id})
                    </button>
                  )}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Create Election / Fun Contest Modal */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="modal-sheet checkout-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {createKind === 'fun' ? 'Host Fun King / Star Contest 👑' : 'Host CR / Union Election 🗳️'}
              </h3>
              <button type="button" className="close-x" onClick={() => setShowCreate(false)}>
                ✕
              </button>
            </div>

              <div className="auth-subtoggle">
              <button
                type="button"
                className={createKind === 'official' ? 'active' : ''}
                onClick={() => {
                  setCreateKind('official');
                  setRequireRollNo(true);
                }}
              >
                Official Election
              </button>
              <button
                type="button"
                className={createKind === 'fun' ? 'active' : ''}
                onClick={() => {
                  setCreateKind('fun');
                  setRequireRollNo(false);
                }}
              >
                Fun King Contest ({formatINR(superVoteFee)})
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="stack-form">
              <label className="roll-toggle-row">
                <input
                  type="checkbox"
                  checked={requireRollNo}
                  onChange={(e) => setRequireRollNo(e.target.checked)}
                />
                <span>Require College Roll No. / ID to Vote (Anti-Fake Lock)</span>
              </label>
              <label>
                <span>{createKind === 'fun' ? 'Contest Title' : 'Election Title'}</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={createKind === 'fun' ? 'e.g. Who Will Be Campus King?' : 'e.g. BCA Sem 4 CR Election'}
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
                  <span>Title / Post</span>
                  <input
                    type="text"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    placeholder={createKind === 'fun' ? 'Campus King' : 'CR / President'}
                    required
                  />
                </label>
              </div>

              <div className="section-head" style={{ marginTop: 4 }}>
                <span className="eyebrow" style={{ margin: 0 }}>
                  CONTENDERS ({candidates.length})
                </span>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() =>
                    setCandidates((prev) => {
                      const sym = ELECTION_SYMBOLS[prev.length % ELECTION_SYMBOLS.length];
                      return [
                        ...prev,
                        {
                          name: '',
                          badge: '',
                          tagline: '',
                          emoji: sym.emoji,
                          symbolName: sym.label,
                          photoUrl: '',
                        },
                      ];
                    })
                  }
                >
                  <Plus size={13} /> Add
                </button>
              </div>

              {candidates.map((c, idx) => (
                <div key={idx} className="cand-form-box">
                  <div className="photo-upload-row" style={{ marginBottom: 4 }}>
                    {c.photoUrl ? (
                      <img src={c.photoUrl} alt={`Contender ${idx + 1}`} className="photo-preview-thumb" />
                    ) : (
                      <div className="cand-avatar" style={{ width: 40, height: 40, fontSize: '1.25rem' }}>
                        {c.emoji}
                      </div>
                    )}
                    <label className="photo-upload-btn" style={{ padding: '5px 10px' }}>
                      <Camera size={13} />
                      <span>{c.photoUrl ? 'Change Photo' : 'Photo Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await compressCandidatePhoto(file);
                            setCandidates((prev) => {
                              const next = [...prev];
                              next[idx] = { ...next[idx], photoUrl: dataUrl };
                              return next;
                            });
                          } catch (err) {
                            showToast(err.message);
                          }
                        }}
                      />
                    </label>
                    <span className="chinh-pill">
                      Chinh: {c.emoji} {c.symbolName || 'Symbol'}
                    </span>
                  </div>
                  <div className="symbol-picker-grid compact" style={{ marginBottom: 6 }}>
                    {ELECTION_SYMBOLS.map((sym) => (
                      <button
                        key={sym.label}
                        type="button"
                        className={`symbol-chip ${c.emoji === sym.emoji ? 'active' : ''}`}
                        onClick={() => {
                          setCandidates((prev) => {
                            const next = [...prev];
                            next[idx] = {
                              ...next[idx],
                              emoji: sym.emoji,
                              symbolName: sym.label,
                            };
                            return next;
                          });
                        }}
                      >
                        <span>{sym.emoji}</span>
                        <span>{sym.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="two-col-inputs">
                    <input
                      type="text"
                      value={c.name}
                      onChange={(e) => {
                        const next = [...candidates];
                        next[idx].name = e.target.value;
                        setCandidates(next);
                      }}
                      placeholder={`Contender ${idx + 1} Name`}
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
                      placeholder="Class / Tag"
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
                    placeholder="Bio / Slogan (optional)"
                  />
                </div>
              ))}

              <button type="submit" className="primary-cta">
                Launch Now 🚀
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Past Announced Winners Modal */}
      {showWinners && (
        <div className="modal-backdrop" onClick={() => setShowWinners(false)}>
          <div className="modal-sheet checkout-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>🏆 Announced Winners ({pastWinners.length})</h3>
              <button type="button" className="close-x" onClick={() => setShowWinners(false)}>
                ✕
              </button>
            </div>
            <p className="muted-sub" style={{ marginTop: 0 }}>
              Winner announce hone ke baad elections active list se hatt kar yaha archive ho jaate hain.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {pastWinners.map((el) => (
                <div key={el.id} className="winner-spotlight-card" style={{ margin: 0 }}>
                  <div className="winner-top" style={{ justifyContent: 'space-between' }}>
                    <span className="winner-trophy">
                      <Trophy size={15} /> {el.title}
                    </span>
                    <span className="muted-sub">{el.orgName}</span>
                  </div>
                  {el.winner && (
                    <div className="winner-main">
                      {el.winner.photoUrl ? (
                        <div className="cand-avatar-wrap">
                          <img src={el.winner.photoUrl} alt={el.winner.name} className="cand-photo-img" />
                          <span className="cand-symbol-pip">{el.winner.emoji}</span>
                        </div>
                      ) : (
                        <span className="winner-emoji">{el.winner.emoji}</span>
                      )}
                      <div>
                        <strong>{el.winner.name}</strong>
                        <div className="muted-sub">
                          {el.winner.badge} {el.winner.symbolName ? `• ${el.winner.emoji} ${el.winner.symbolName}` : ''} •{' '}
                          {el.winner.votes} votes ({el.winner.pct}%)
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="winner-actions">
                    <button
                      type="button"
                      className="primary-cta compact"
                      style={{ flex: 1 }}
                      onClick={() => downloadWinnerStoryCard(el, showToast)}
                    >
                      <Download size={14} /> Winner Story Card (PNG)
                    </button>
                    <button
                      type="button"
                      className="mini-action wa"
                      onClick={() => {
                        const w = el.winner;
                        const txt = `🏆 *OFFICIAL WINNER: ${w.name}* (${w.emoji})\n${el.title} — ${el.orgName}\nWon with *${w.votes} votes (${w.pct}%)* on BroCheck! 🎉`;
                        window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noreferrer');
                      }}
                    >
                      <Share2 size={13} /> Share
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
