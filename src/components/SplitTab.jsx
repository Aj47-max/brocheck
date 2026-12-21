import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Users,
  Send,
  CheckCircle2,
  Plus,
  Copy,
  IndianRupee,
  Trash2,
  Home,
  Search,
  Share2,
} from 'lucide-react';
import { formatINR, buildWhatsAppReminder, buildUpiLink } from '../data/storage';
import { api } from '../data/api';

export function SplitTab({ profile, splits, onAddSplit, onToggleSettled, onDeleteSplit, showToast }) {
  const [mode, setMode] = useState('quick'); // 'quick' | 'room'

  // Quick Split State
  const [showForm, setShowForm] = useState(false);
  const [group, setGroup] = useState('Hostel Gang');
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [friendsText, setFriendsText] = useState('Rohan, Kabir');

  // Shared Hostel Room Khata State (#2)
  const [rooms, setRooms] = useState([]);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [showRoomExp, setShowRoomExp] = useState(false);
  const [roomExpTitle, setRoomExpTitle] = useState('');
  const [roomExpAmt, setRoomExpAmt] = useState('');

  const loadRooms = useCallback(async () => {
    try {
      const res = await api.getRooms();
      const list = res.rooms || [];
      setRooms(list);
      if (list.length > 0) {
        setSelectedRoomId((prev) => (list.some((r) => r.id === prev) ? prev : list[0].id));
      }
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    if (mode === 'room') loadRooms();
  }, [mode, loadRooms]);

  const activeRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null;

  const roomBalances = useMemo(() => {
    if (!activeRoom) return { total: 0, perHead: 0, rows: [] };
    const members = activeRoom.members || [];
    const exps = activeRoom.expenses || [];
    const total = exps.reduce((s, e) => s + Number(e.amount || 0), 0);
    const perHead = members.length > 0 ? total / members.length : 0;
    const paidMap = {};
    members.forEach((m) => {
      paidMap[m.name] = 0;
    });
    exps.forEach((e) => {
      paidMap[e.paidByName] = (paidMap[e.paidByName] || 0) + Number(e.amount || 0);
    });
    const rows = members.map((m) => ({
      ...m,
      paid: paidMap[m.name] || 0,
      net: (paidMap[m.name] || 0) - perHead,
    }));
    return { total, perHead, rows };
  }, [activeRoom]);

  const pendingToReceive = useMemo(() => {
    return splits.reduce((sum, s) => {
      const share = s.totalAmount / (s.friends.length + 1);
      const unpaidCount = s.friends.filter((f) => !s.settledFriends.includes(f)).length;
      return sum + share * unpaidCount;
    }, 0);
  }, [splits]);

  function handleCreateSplit(e) {
    e.preventDefault();
    const amt = Number(totalAmount);
    const friends = friendsText
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean);
    if (!amt || amt <= 0 || friends.length === 0) return;

    onAddSplit({
      group: group.trim() || 'Friends Gang',
      title: title.trim() || 'Group Bill',
      totalAmount: amt,
      friends,
    });
    setTitle('');
    setTotalAmount('');
    setShowForm(false);
  }

  function handleCopyReminder(friendName, share, splitTitle) {
    const msg = `Yo ${friendName} 👋 BroCheck reminder: "${splitTitle}" ka tera hissa ${formatINR(share)} banta hai 💸 Jaldi bhej de! UPI: ${profile.upiId || 'ask me'}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    showToast(`Reminder copied for ${friendName}!`);
  }

  async function handleJoinRoom(e) {
    e.preventDefault();
    try {
      const res = await api.joinRoom(roomCodeInput.trim().toUpperCase());
      setRooms((prev) => {
        const exists = prev.some((r) => r.id === res.room.id);
        return exists ? prev.map((r) => (r.id === res.room.id ? res.room : r)) : [res.room, ...prev];
      });
      setSelectedRoomId(res.room.id);
      setRoomCodeInput('');
      showToast(`Joined ${res.room.name} 🏠`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleCreateRoom(e) {
    e.preventDefault();
    try {
      const res = await api.createRoom(newRoomName);
      setRooms((prev) => [res.room, ...prev]);
      setSelectedRoomId(res.room.id);
      setNewRoomName('');
      setShowCreateRoom(false);
      showToast(`Room Created! Share Code: ${res.room.code}`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleAddRoomExpense(e) {
    e.preventDefault();
    if (!activeRoom) return;
    try {
      const res = await api.addRoomExpense(activeRoom.id, {
        title: roomExpTitle,
        amount: Number(roomExpAmt),
      });
      setRooms((prev) => prev.map((r) => (r.id === res.room.id ? res.room : r)));
      setRoomExpTitle('');
      setRoomExpAmt('');
      setShowRoomExp(false);
      showToast('Room khata updated ✅');
    } catch (err) {
      showToast(err.message);
    }
  }

  return (
    <div className="tab-content">
      {/* Mode Switcher */}
      <div className="vote-mode-switch">
        <button
          type="button"
          className={`vote-mode-btn ${mode === 'quick' ? 'active' : ''}`}
          onClick={() => setMode('quick')}
        >
          <Users size={15} />
          <span>Quick Split</span>
        </button>
        <button
          type="button"
          className={`vote-mode-btn ${mode === 'room' ? 'active' : ''}`}
          onClick={() => setMode('room')}
        >
          <Home size={15} />
          <span>Hostel Room Khata</span>
        </button>
      </div>

      {mode === 'quick' ? (
        <>
          <section className="split-summary-card">
            <div>
              <span className="eyebrow">DOSTO PE UDHAR</span>
              <h2 className="split-total">{formatINR(pendingToReceive)}</h2>
              <p className="muted-sub">Wapas lena baaki hai (You + friends equal split)</p>
            </div>
            <button type="button" className="primary-cta compact" onClick={() => setShowForm(true)}>
              <Plus size={16} /> New Split
            </button>
          </section>

          {splits.length === 0 ? (
            <div className="empty-card">
              Abhi koi split bill nahi hai. Dosto ke saath cafe ya trip ka bill add karo!
            </div>
          ) : (
            <div className="split-list">
              {splits.map((s) => {
                const perPerson = s.totalAmount / (s.friends.length + 1);
                const allSettled = s.friends.every((f) => s.settledFriends.includes(f));
                return (
                  <div key={s.id} className={`split-card ${allSettled ? 'settled' : ''}`}>
                    <div className="split-card-head">
                      <div>
                        <span className="group-tag">
                          <Users size={12} /> {s.group}
                        </span>
                        <h4>{s.title}</h4>
                      </div>
                      <div className="split-head-right">
                        <div className="split-amt-box">
                          <strong>{formatINR(s.totalAmount)}</strong>
                          <span>{formatINR(perPerson)} / bro</span>
                        </div>
                        <button
                          type="button"
                          className="icon-del-btn"
                          onClick={() => onDeleteSplit(s.id)}
                          aria-label="Delete split"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="friends-ledger">
                      {s.friends.map((friend) => {
                        const isDone = s.settledFriends.includes(friend);
                        const waUrl = buildWhatsAppReminder({
                          friendName: friend,
                          amount: perPerson,
                          title: s.title,
                          upiId: profile.upiId,
                          senderName: profile.name,
                        });
                        const upiUrl = buildUpiLink(profile.upiId, profile.name, perPerson, s.title);

                        return (
                          <div key={friend} className={`friend-row ${isDone ? 'done' : ''}`}>
                            <div className="friend-info">
                              <span className="friend-avatar">{friend[0]?.toUpperCase()}</span>
                              <div>
                                <div className="friend-name">{friend}</div>
                                <div className="friend-share">
                                  {isDone ? 'Paid back ✅' : `Owes ${formatINR(perPerson)}`}
                                </div>
                              </div>
                            </div>

                            <div className="friend-actions">
                              {!isDone && (
                                <>
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mini-action wa"
                                    title="Send funny WhatsApp reminder"
                                  >
                                    <Send size={13} /> Ping
                                  </a>
                                  <a
                                    href={upiUrl}
                                    className="mini-action upi"
                                    title="Open UPI Pay Link"
                                  >
                                    <IndianRupee size={13} />
                                  </a>
                                  <button
                                    type="button"
                                    className="mini-action copy"
                                    onClick={() => handleCopyReminder(friend, perPerson, s.title)}
                                    title="Copy message"
                                  >
                                    <Copy size={13} />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className={`settle-btn ${isDone ? 'active' : ''}`}
                                onClick={() => onToggleSettled(s.id, friend)}
                              >
                                <CheckCircle2 size={14} />
                                <span>{isDone ? 'Done' : 'Settle'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {/* #2 Shared Hostel / Roommate Khata */}
          <section className="vote-hero-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">SHARED HOSTEL / PG LEDGER</span>
                <h2 className="hero-greeting">Roommate Khata 🏠</h2>
              </div>
              <button type="button" className="text-btn" onClick={() => setShowCreateRoom(true)}>
                <Plus size={14} /> New Room
              </button>
            </div>
            <form onSubmit={handleJoinRoom} className="join-code-form">
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter Room Code (friend se code maangein)"
              />
              <button type="submit" className="primary-cta compact">
                <Search size={14} /> Join
              </button>
            </form>
          </section>

          {rooms.length > 1 && (
            <div className="election-chips">
              {rooms.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  className={`mode-chip ${activeRoom?.id === rm.id ? 'active' : ''}`}
                  onClick={() => setSelectedRoomId(rm.id)}
                >
                  🏠 {rm.name}
                </button>
              ))}
            </div>
          )}

          {activeRoom && (
            <>
              <section className="election-meta-card">
                <div className="section-head">
                  <div>
                    <span className="group-tag">Code: {activeRoom.code}</span>
                    <h3 style={{ margin: '4px 0 2px' }}>{activeRoom.name}</h3>
                    <span className="muted-sub">
                      Total: <b>{formatINR(roomBalances.total)}</b> • {formatINR(roomBalances.perHead)} / roommate
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="mini-action wa"
                      onClick={() => {
                        const msg = `🏠 Join our Hostel Room Khata "${activeRoom.name}" on BroCheck!\nRoom Code: *${activeRoom.code}*`;
                        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noreferrer');
                      }}
                    >
                      <Share2 size={13} /> Invite
                    </button>
                    <button
                      type="button"
                      className="primary-cta compact"
                      onClick={() => setShowRoomExp(true)}
                    >
                      <Plus size={14} /> Add
                    </button>
                  </div>
                </div>

                <div className="friends-ledger" style={{ marginTop: 12 }}>
                  {roomBalances.rows.map((row) => (
                    <div key={row.id} className="friend-row">
                      <div className="friend-info">
                        <span className="friend-avatar">{row.name[0]?.toUpperCase()}</span>
                        <div>
                          <div className="friend-name">{row.name}</div>
                          <div className="friend-share">Paid {formatINR(row.paid)}</div>
                        </div>
                      </div>
                      <strong className={row.net >= 0 ? 'lime-text' : ''} style={{ color: row.net < 0 ? '#fda4af' : undefined }}>
                        {row.net >= 0 ? `+${formatINR(row.net)} lena` : `${formatINR(Math.abs(row.net))} dena`}
                      </strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="section-block">
                <div className="section-head">
                  <h3>🧾 Room Expenses ({activeRoom.expenses.length})</h3>
                </div>
                {activeRoom.expenses.length === 0 ? (
                  <div className="empty-card">Abhi room mein koi expense nahi hai — Wi-Fi, dudh, ya snack add karo!</div>
                ) : (
                  <div className="expense-list">
                    {activeRoom.expenses.map((ex) => (
                      <div key={ex.id} className="expense-item">
                        <div className="exp-icon" style={{ backgroundColor: 'rgba(200,255,61,0.14)', color: '#c8ff3d' }}>
                          🏠
                        </div>
                        <div className="exp-body">
                          <div className="exp-top">
                            <span className="exp-title">{ex.title}</span>
                            <span className="exp-amt" style={{ color: '#c8ff3d' }}>{formatINR(ex.amount)}</span>
                          </div>
                          <p className="exp-roast">Paid by {ex.paidByName}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>1-Click Bill Split 🍕</h3>
              <button type="button" className="close-x" onClick={() => setShowForm(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateSplit} className="stack-form">
              <label>
                <span>Group Name</span>
                <input
                  type="text"
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  placeholder="Hostel Gang / Goa Trip"
                />
              </label>
              <label>
                <span>Bill Kis Cheez Ka?</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Momos & Cold Drink"
                  required
                />
              </label>
              <label>
                <span>Total Bill (₹)</span>
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  placeholder="e.g. 600"
                  required
                />
              </label>
              <label>
                <span>Friends (comma separated — aap automatically included ho)</span>
                <input
                  type="text"
                  value={friendsText}
                  onChange={(e) => setFriendsText(e.target.value)}
                  placeholder="Rohan, Kabir, Meera"
                  required
                />
              </label>
              <button type="submit" className="primary-cta">
                Split Karo ⚡
              </button>
            </form>
          </div>
        </div>
      )}

      {showCreateRoom && (
        <div className="modal-backdrop" onClick={() => setShowCreateRoom(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Create Shared Room 🏠</h3>
              <button type="button" className="close-x" onClick={() => setShowCreateRoom(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateRoom} className="stack-form">
              <label>
                <span>Room / Flat Name</span>
                <input
                  type="text"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="e.g. Hostel Room 108 / PG Boys"
                  required
                />
              </label>
              <button type="submit" className="primary-cta">
                Create Room &amp; Get Code
              </button>
            </form>
          </div>
        </div>
      )}

      {showRoomExp && activeRoom && (
        <div className="modal-backdrop" onClick={() => setShowRoomExp(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Add to {activeRoom.name} 🧾</h3>
              <button type="button" className="close-x" onClick={() => setShowRoomExp(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleAddRoomExpense} className="stack-form">
              <label>
                <span>Item / Bill Name</span>
                <input
                  type="text"
                  value={roomExpTitle}
                  onChange={(e) => setRoomExpTitle(e.target.value)}
                  placeholder="e.g. Milk & Bread, Wi-Fi Bill"
                  required
                />
              </label>
              <label>
                <span>Amount Paid by You (₹)</span>
                <input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={roomExpAmt}
                  onChange={(e) => setRoomExpAmt(e.target.value)}
                  placeholder="e.g. 450"
                  required
                />
              </label>
              <button type="submit" className="primary-cta">
                Add to Room Khata ✅
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
