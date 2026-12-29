import React, { useState } from 'react';
import { ShieldCheck, User, Eye, EyeOff, LogIn, UserPlus, KeyRound, ArrowLeft, Upload, Cloud } from 'lucide-react';
import { BroCheckLogo } from './BroCheckLogo';
import { api, getCloudUrl, setCloudUrl, importBackupPayload } from '../data/api';

export function AuthModal({ onSuccess, onClose, allowClose = false, initialTab = 'customer' }) {
  const urlRef = new URLSearchParams(window.location.search).get('ref') || '';
  const [roleTab, setRoleTab] = useState(initialTab); // 'customer' | 'admin'
  const [mode, setMode] = useState(urlRef ? 'register' : 'login'); // 'login' | 'register' | 'forgot'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(urlRef.toUpperCase());
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCloudBox, setShowCloudBox] = useState(false);
  const [cloudInput, setCloudInput] = useState(() => getCloudUrl());

  function switchRole(next) {
    setRoleTab(next);
    setMode('login');
    setError('');
    setInfo('');
    setOtpSent(false);
    setOtp('');
    setNewPassword('');
    setEmail('');
    setPassword('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      let data;
      if (roleTab === 'customer' && mode === 'register') {
        data = await api.register({ name, email, password, referralCode });
      } else {
        data = await api.login({ email, password, role: roleTab });
      }
      onSuccess(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestOtp(e) {
    e?.preventDefault?.();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await api.forgotPassword(email);
      setOtpSent(true);
      setInfo(
        res.message ||
          'Agar ye email registered hai, to 6-digit reset code bhej diya gaya hai. Inbox ya Spam folder check karein.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await api.resetPassword({ email, otp, newPassword });
      setMode('login');
      setOtpSent(false);
      setOtp('');
      setNewPassword('');
      setInfo(res.message || 'Password reset ho gaya! Ab login karein.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const cardContent = (
    <div className={allowClose ? 'modal-sheet auth-sheet' : 'auth-gate-card'} onClick={(e) => e.stopPropagation()}>
      {allowClose ? (
        <div className="modal-head">
          <BroCheckLogo size={34} showText={true} />
          <button type="button" className="close-x" onClick={onClose}>
            ✕
          </button>
        </div>
      ) : (
        <div className="auth-gate-hero">
          <BroCheckLogo size={54} showText={true} />
          <p className="auth-tagline">Track Smart. Roast Hard. Split Fast.</p>
          <span className="auth-gate-note">
            Aage badhne ke liye Login karein ya naya Account banayein
          </span>
        </div>
      )}

      {/* Role Switcher */}
      <div className="auth-role-tabs">
        <button
          type="button"
          className={`auth-role-btn ${roleTab === 'customer' ? 'active' : ''}`}
          onClick={() => switchRole('customer')}
        >
          <User size={15} /> Customer
        </button>
        <button
          type="button"
          className={`auth-role-btn ${roleTab === 'admin' ? 'active' : ''}`}
          onClick={() => switchRole('admin')}
        >
          <ShieldCheck size={15} /> Admin
        </button>
      </div>

      {mode === 'forgot' ? (
        <div>
          <button
            type="button"
            className="forgot-back-btn"
            onClick={() => {
              setMode('login');
              setError('');
              setInfo('');
            }}
          >
            <ArrowLeft size={14} /> Back to Login
          </button>

          {!otpSent ? (
            <form onSubmit={handleRequestOtp} className="stack-form">
              <label>
                <span>Apna Registered Email Daalein</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </label>
              {error && <div className="form-error">{error}</div>}
              <button type="submit" className="primary-cta" disabled={loading}>
                <KeyRound size={15} />
                <span>{loading ? 'Sending...' : 'Get 6-Digit Reset Code'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="stack-form">
              {info && <div className="form-info">{info}</div>}
              <label>
                <span>6-Digit Reset Code ({email})</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code from email"
                  required
                />
              </label>
              <label>
                <span>New Password (Min 6 chars)</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  required
                />
              </label>
              {error && <div className="form-error">{error}</div>}
              <button type="submit" className="primary-cta" disabled={loading}>
                <KeyRound size={15} />
                <span>{loading ? 'Updating...' : 'Set New Password ✅'}</span>
              </button>
              <button
                type="button"
                className="forgot-link-btn"
                disabled={loading}
                onClick={handleRequestOtp}
                style={{ alignSelf: 'center', marginTop: 4 }}
              >
                Didn&apos;t receive code? Resend Code
              </button>
            </form>
          )}
        </div>
      ) : (
        <>
          {roleTab === 'customer' && (
            <div className="auth-subtoggle">
              <button
                type="button"
                className={mode === 'login' ? 'active' : ''}
                onClick={() => {
                  setMode('login');
                  setError('');
                  setInfo('');
                }}
              >
                Login
              </button>
              <button
                type="button"
                className={mode === 'register' ? 'active' : ''}
                onClick={() => {
                  setMode('register');
                  setError('');
                  setInfo('');
                }}
              >
                Create Account
              </button>
            </div>
          )}

          {info && <div className="form-info">{info}</div>}

          <form onSubmit={handleSubmit} className="stack-form">
            {roleTab === 'customer' && mode === 'register' && (
              <>
                <label>
                  <span>Full Name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Priya Verma"
                    required
                  />
                </label>
                <label>
                  <span>Friend Referral Code (Optional)</span>
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="e.g. BRO-ARJUN"
                  />
                </label>
              </>
            )}

            <label>
              <span>{roleTab === 'admin' ? 'Admin Email' : 'Email Address'}</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={roleTab === 'admin' ? 'Enter admin email' : 'you@example.com'}
                required
              />
            </label>

            <label>
              <span>Password</span>
              <div className="pass-input-wrap">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Min 6 characters' : '••••••••'}
                  required
                />
                <button
                  type="button"
                  className="eye-btn"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label="Toggle password"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {mode === 'login' && (
              <div className="forgot-row">
                <button
                  type="button"
                  className="forgot-link-btn"
                  onClick={() => {
                    setMode('forgot');
                    setOtpSent(false);
                    setError('');
                    setInfo('');
                  }}
                >
                  Forgot Password?
                </button>
              </div>
            )}

            {error && <div className="form-error">{error}</div>}

            <button type="submit" className="primary-cta" disabled={loading}>
              {mode === 'register' && roleTab === 'customer' ? <UserPlus size={16} /> : <LogIn size={16} />}
              <span>
                {loading
                  ? 'Please wait...'
                  : roleTab === 'admin'
                    ? 'Login as Admin'
                    : mode === 'register'
                      ? 'Create Account & Start 🚀'
                      : 'Login to BroCheck'}
              </span>
            </button>
          </form>

          {/* Uninstall-Safe Restore & Cloud Server Sync */}
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <label className="secondary-cta" style={{ flex: 1, margin: 0, cursor: 'pointer', textAlign: 'center' }}>
                <Upload size={14} /> Restore Backup
                <input
                  type="file"
                  accept=".json,application/json"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setError('');
                    try {
                      const txt = await f.text();
                      const res = importBackupPayload(txt);
                      setInfo(`✅ Backup restored (${res.usersRestored} accounts)! Ab apni email se Login karein.`);
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                />
              </label>
              <button
                type="button"
                className="secondary-cta"
                style={{ flex: 1, margin: 0 }}
                onClick={() => setShowCloudBox((v) => !v)}
              >
                <Cloud size={14} /> {getCloudUrl() ? 'Cloud Sync ON ✅' : 'Cloud Server'}
              </button>
            </div>

            {showCloudBox && (
              <div className="stack-form" style={{ padding: 10, borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' }}>
                <label>
                  <span>Cloud Server URL (Uninstall-proof auto sync)</span>
                  <input
                    type="url"
                    value={cloudInput}
                    onChange={(e) => setCloudInput(e.target.value)}
                    placeholder="https://brocheck.onrender.com (blank = offline)"
                  />
                </label>
                <button
                  type="button"
                  className="primary-cta compact"
                  onClick={() => {
                    setError('');
                    try {
                      const saved = setCloudUrl(cloudInput);
                      setInfo(saved ? `Cloud Sync connected: ${saved} ☁️` : 'Switched to Offline Mode');
                      setShowCloudBox(false);
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Save Server URL
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (allowClose) {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        {cardContent}
      </div>
    );
  }

  return <div className="auth-gate-screen">{cardContent}</div>;
}
