import React, { useState } from 'react';
import { ShieldCheck, User, Eye, EyeOff, LogIn, UserPlus } from 'lucide-react';
import { BroCheckLogo } from './BroCheckLogo';
import { api } from '../data/api';

export function AuthModal({ onSuccess, onClose, allowClose = true, initialTab = 'customer' }) {
  const [roleTab, setRoleTab] = useState(initialTab); // 'customer' | 'admin'
  const [mode, setMode] = useState('login'); // 'login' | 'register' (customer only)
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function switchRole(next) {
    setRoleTab(next);
    setMode('login');
    setError('');
    setEmail('');
    setPassword('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let data;
      if (roleTab === 'customer' && mode === 'register') {
        data = await api.register({ name, email, password });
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

  function fillDemoCustomer() {
    setRoleTab('customer');
    setMode('login');
    setEmail('rohan@brocheck.in');
    setPassword('Demo1234!');
    setError('');
  }

  return (
    <div className="modal-backdrop" onClick={allowClose ? onClose : undefined}>
      <div className="modal-sheet auth-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <BroCheckLogo size={32} showText={true} />
          {allowClose && (
            <button type="button" className="close-x" onClick={onClose}>
              ✕
            </button>
          )}
        </div>

        {/* Role Switcher */}
        <div className="auth-role-tabs">
          <button
            type="button"
            className={`auth-role-btn ${roleTab === 'customer' ? 'active' : ''}`}
            onClick={() => switchRole('customer')}
          >
            <User size={15} /> Customer Login
          </button>
          <button
            type="button"
            className={`auth-role-btn ${roleTab === 'admin' ? 'active' : ''}`}
            onClick={() => switchRole('admin')}
          >
            <ShieldCheck size={15} /> Admin Login
          </button>
        </div>

        {roleTab === 'customer' && (
          <div className="auth-subtoggle">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              New Account
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack-form">
          {roleTab === 'customer' && mode === 'register' && (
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
                placeholder="••••••••"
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

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="primary-cta" disabled={loading}>
            {mode === 'register' && roleTab === 'customer' ? <UserPlus size={16} /> : <LogIn size={16} />}
            <span>
              {loading
                ? 'Checking...'
                : roleTab === 'admin'
                  ? 'Login to Admin Panel'
                  : mode === 'register'
                    ? 'Create Customer Account'
                    : 'Login as Customer'}
            </span>
          </button>
        </form>

        {roleTab === 'customer' && (
          <button type="button" className="demo-fill-btn" onClick={fillDemoCustomer}>
            Quick Fill Demo Customer (rohan@brocheck.in)
          </button>
        )}
      </div>
    </div>
  );
}
