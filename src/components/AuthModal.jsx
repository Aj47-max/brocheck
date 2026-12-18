import React, { useState } from 'react';
import { ShieldCheck, User, Eye, EyeOff, LogIn, UserPlus, KeyRound, ArrowLeft } from 'lucide-react';
import { BroCheckLogo } from './BroCheckLogo';
import { api } from '../data/api';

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
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  function switchRole(next) {
    setRoleTab(next);
    setMode('login');
    setError('');
    setInfo('');
    setOtpSent(false);
    setDemoOtpHint('');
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
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await api.forgotPassword(email);
      setOtpSent(true);
      setDemoOtpHint(res.demoOtp || '');
      setInfo(res.message || '6-digit reset code taiyar hai! Neeche code aur naya password daalein.');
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
      setDemoOtpHint('');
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
              {demoOtpHint && (
                <div className="otp-hint-box">
                  Reset Code (Verification OTP): <strong>{demoOtpHint}</strong>
                </div>
              )}
              <label>
                <span>6-Digit Reset Code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter 6-digit code"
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
