import React, { useState, useMemo } from 'react';
import { Users, Send, CheckCircle2, Plus, Copy, IndianRupee, Trash2 } from 'lucide-react';
import { formatINR, buildWhatsAppReminder, buildUpiLink } from '../data/storage';

export function SplitTab({ profile, splits, onAddSplit, onToggleSettled, onDeleteSplit, showToast }) {
  const [showForm, setShowForm] = useState(false);
  const [group, setGroup] = useState('Hostel Gang');
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [friendsText, setFriendsText] = useState('Rohan, Kabir');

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

  return (
    <div className="tab-content">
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
    </div>
  );
}
