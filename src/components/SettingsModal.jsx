import React, { useState } from 'react';
import {
  User,
  Bell,
  Lock,
  RotateCcw,
  Sparkles,
  LogOut,
  Crown,
  Flame,
  KeyRound,
  Download,
  Upload,
  Cloud,
} from 'lucide-react';
import { api, getCloudUrl, setCloudUrl, saveBackupToDevice, importBackupPayload } from '../data/api';

export function SettingsModal({
  authUser,
  profile,
  expensesCount,
  onSave,
  onUpdateAuthUser,
  onResetFresh,
  onLoadDemo,
  onLogout,
  onClose,
  showToast,
}) {
  const [section, setSection] = useState('profile'); // 'profile' | 'alerts' | 'security'

  // Profile fields
  const [name, setName] = useState(authUser?.name || profile.name || '');
  const [college, setCollege] = useState(authUser?.college || '');
  const [course, setCourse] = useState(authUser?.course || '');
  const [rollNo, setRollNo] = useState(authUser?.rollNo || '');
  const [monthlyBudget, setMonthlyBudget] = useState(String(profile.monthlyBudget));
  const [upiId, setUpiId] = useState(profile.upiId || '');

  // Notification toggles
  const [notifs, setNotifs] = useState({
    dailyStreak: authUser?.notifications?.dailyStreak ?? true,
    electionResult: authUser?.notifications?.electionResult ?? true,
    splitReminder: authUser?.notifications?.splitReminder ?? true,
    roastAlerts: authUser?.notifications?.roastAlerts ?? true,
  });

  // Change password & Backup/Cloud fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [cloudUrlInput, setCloudUrlInput] = useState(() => getCloudUrl());
  const [saving, setSaving] = useState(false);

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const budgetNum = Math.max(500, Number(monthlyBudget) || 5000);
      onSave({
        name: name.trim() || 'Student',
        monthlyBudget: budgetNum,
        upiId: upiId.trim(),
      });
      const res = await api.updateProfile({
        name: name.trim() || 'Student',
        college: college.trim(),
        course: course.trim(),
        rollNo: rollNo.trim().toUpperCase(),
      });
      if (res.user) onUpdateAuthUser(res.user);
      showToast('Profile & Budget saved ✅');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleNotif(key) {
    const next = { ...notifs, [key]: !notifs[key] };
    setNotifs(next);
    try {
      const res = await api.updateProfile({ notifications: next });
      if (res.user) onUpdateAuthUser(res.user);
      showToast('Notification setting updated 🔔');
    } catch (err) {
      showToast(err.message);
    }
  }

  function handleTestNotification() {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then((perm) => {
        if (perm === 'granted') {
          new Notification('BroCheck Reminder 🔥', {
            body: 'Daily streak & 11 AM election results active hain!',
          });
        }
      });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('BroCheck Reminder 🔥', {
        body: 'Daily streak & 11 AM election results active hain!',
      });
    }
    showToast('🔔 Test Alert: Daily Streak & 11:00–11:30 AM Winner Alert active!');
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast(res.message || 'New password updated ✅');
    } catch (err) {
      showToast(err.message);
    } finally {
      setSaving(false);
    }
  }

  const initials = (authUser?.name || profile.name || 'S')[0].toUpperCase();
  const planLabel =
    authUser?.role === 'admin'
      ? 'ADMIN'
      : authUser?.isProPlus
        ? 'PREMIUM+'
        : authUser?.isPro
          ? 'PRO'
          : 'STUDENT FREE';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Profile &amp; Settings ⚙️</h3>
          <button type="button" className="close-x" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Sub Tabs */}
        <div className="auth-subtoggle" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={section === 'profile' ? 'active' : ''}
            onClick={() => setSection('profile')}
          >
            <User size={13} /> Profile
          </button>
          <button
            type="button"
            className={section === 'alerts' ? 'active' : ''}
            onClick={() => setSection('alerts')}
          >
            <Bell size={13} /> Alerts
          </button>
          <button
            type="button"
            className={section === 'security' ? 'active' : ''}
            onClick={() => setSection('security')}
          >
            <Lock size={13} /> Password
          </button>
        </div>

        {section === 'profile' && (
          <>
            <div className="profile-header-card">
              <div className="profile-big-avatar">{initials}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="profile-name-row">
                  <strong>{authUser?.name || profile.name}</strong>
                  <span className="bc-pro-pill">{planLabel}</span>
                </div>
                <div className="muted-sub" style={{ wordBreak: 'break-all' }}>
                  {authUser?.email}
                </div>
                <div className="profile-stats-mini">
                  <span>
                    <Flame size={12} /> {profile.streakDays || 0}d Streak
                  </span>
                  <span>
                    <Crown size={12} /> {expensesCount} Logs
                  </span>
                  <span>Refs: {authUser?.referralCount || 0}</span>
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="stack-form">
              <label>
                <span>Full Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name"
                  required
                />
              </label>
              <div className="two-col-inputs">
                <label>
                  <span>College / School</span>
                  <input
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="e.g. St. Xavier's"
                  />
                </label>
                <label>
                  <span>Class / Course</span>
                  <input
                    type="text"
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    placeholder="e.g. SY BCA"
                  />
                </label>
              </div>
              <label>
                <span>College Roll No. / Student ID</span>
                <input
                  type="text"
                  value={rollNo}
                  onChange={(e) => setRollNo(e.target.value.toUpperCase())}
                  placeholder="e.g. BCA24-042"
                />
              </label>
              <div className="two-col-inputs">
                <label>
                  <span>Monthly Budget (₹)</span>
                  <input
                    type="number"
                    min="500"
                    inputMode="numeric"
                    value={monthlyBudget}
                    onChange={(e) => setMonthlyBudget(e.target.value)}
                  />
                </label>
                <label>
                  <span>Your UPI ID (Splits)</span>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okaxis"
                  />
                </label>
              </div>
              <button type="submit" className="primary-cta" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile ✅'}
              </button>
            </form>

            <button type="button" className="danger-outline-btn" onClick={onLogout}>
              <LogOut size={14} /> Logout Account
            </button>
          </>
        )}

        {section === 'alerts' && (
          <div className="stack-form">
            <div className="notif-list">
              {[
                {
                  key: 'dailyStreak',
                  title: 'Daily Streak Reminder 🔥',
                  desc: 'Roz streak bachane ke liye reminder alert',
                },
                {
                  key: 'electionResult',
                  title: '11:00–11:30 AM Winner Alert 🏆',
                  desc: '1-day voting close hone aur next day winner declare hone par alert',
                },
                {
                  key: 'splitReminder',
                  title: 'Friend Split Updates 💸',
                  desc: 'Udhar settlement aur bill split alerts',
                },
                {
                  key: 'roastAlerts',
                  title: 'AI Roast Notifications 😎',
                  desc: 'Over-budget aur funny kharcha roasts',
                },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="notif-row"
                  onClick={() => handleToggleNotif(item.key)}
                >
                  <div style={{ textAlign: 'left' }}>
                    <strong>{item.title}</strong>
                    <div className="muted-sub">{item.desc}</div>
                  </div>
                  <span className={`toggle-pill ${notifs[item.key] ? 'on' : ''}`}>
                    {notifs[item.key] ? 'ON' : 'OFF'}
                  </span>
                </button>
              ))}
            </div>

            <button type="button" className="secondary-cta" onClick={handleTestNotification}>
              <Bell size={14} /> Send Test Notification
            </button>
          </div>
        )}

        {section === 'security' && (
          <div className="stack-form">
            <form onSubmit={handleChangePassword} className="stack-form">
              <label>
                <span>Current Password</span>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Purana password daalein"
                  required
                />
              </label>
              <label>
                <span>New Password (Min 6 chars)</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Naya password daalein"
                  required
                />
              </label>
              <button type="submit" className="primary-cta" disabled={saving}>
                <KeyRound size={15} /> {saving ? 'Updating...' : 'Update New Password 🔐'}
              </button>
            </form>

            <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span className="eyebrow">UNINSTALL-SAFE BACKUP &amp; CLOUD SYNC</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="secondary-cta"
                  style={{ flex: 1 }}
                  onClick={() => {
                    saveBackupToDevice(true);
                    showToast('💾 BroCheck-Backup.json Downloads mein save ho gaya!');
                  }}
                >
                  <Download size={14} /> Save Backup
                </button>
                <label className="secondary-cta" style={{ flex: 1, cursor: 'pointer', textAlign: 'center' }}>
                  <Upload size={14} /> Restore File
                  <input
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const txt = await f.text();
                        const res = importBackupPayload(txt);
                        showToast(`✅ ${res.usersRestored} accounts restored! Reloading...`);
                        setTimeout(() => window.location.reload(), 600);
                      } catch (err) {
                        showToast(err.message);
                      }
                    }}
                  />
                </label>
              </div>
              <div className="join-code-form">
                <input
                  type="url"
                  value={cloudUrlInput}
                  onChange={(e) => setCloudUrlInput(e.target.value)}
                  placeholder="https://brocheck.onrender.com"
                />
                <button
                  type="button"
                  className="primary-cta compact"
                  onClick={() => {
                    try {
                      const saved = setCloudUrl(cloudUrlInput);
                      showToast(saved ? `☁️ Cloud Sync set: ${saved}` : 'Cloud Sync cleared (Offline mode)');
                    } catch (err) {
                      showToast(err.message);
                    }
                  }}
                >
                  <Cloud size={14} /> Save
                </button>
              </div>
            </div>

            <button type="button" className="secondary-cta" style={{ marginTop: 6 }} onClick={onLoadDemo}>
              <Sparkles size={14} /> Load Sample Demo Data
            </button>

            <button type="button" className="danger-outline-btn" onClick={onResetFresh}>
              <RotateCcw size={14} /> Reset Fresh (Clear Expenses)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
