import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  IndianRupee,
  Users,
  Clock,
  Check,
  X,
  Crown,
  Save,
  RefreshCw,
} from 'lucide-react';
import { api } from '../data/api';
import { formatINR } from '../data/storage';

export function AdminTab({ onSettingsUpdated, showToast }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [merchantUpiId, setMerchantUpiId] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [proPriceMonthly, setProPriceMonthly] = useState('29');
  const [proPriceQuarterly, setProPriceQuarterly] = useState('79');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.adminOverview();
      setOverview(data);
      setMerchantUpiId(data.settings.merchantUpiId || '');
      setMerchantName(data.settings.merchantName || '');
      setProPriceMonthly(String(data.settings.proPriceMonthly || 29));
      setProPriceQuarterly(String(data.settings.proPriceQuarterly || 79));
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSaveUpi(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateAdminSettings({
        merchantUpiId,
        merchantName,
        proPriceMonthly: Number(proPriceMonthly),
        proPriceQuarterly: Number(proPriceQuarterly),
      });
      onSettingsUpdated(res.settings);
      showToast('Merchant UPI & Pricing updated ✅');
      loadData();
    } catch (err) {
      showToast(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleReview(id, action) {
    try {
      await api.reviewPayment(id, action);
      showToast(action === 'approve' ? 'Payment approved! Customer is now PRO 👑' : 'Payment rejected');
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTogglePro(userId) {
    try {
      await api.toggleUserPro(userId);
      showToast('Customer Pro status updated');
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  if (loading && !overview) {
    return <div className="empty-card">Loading Admin Dashboard...</div>;
  }

  const stats = overview?.stats || {};
  const payments = overview?.payments || [];
  const customers = overview?.customers || [];

  return (
    <div className="tab-content">
      {/* Admin Hero Header */}
      <section className="admin-hero-card">
        <div className="section-head">
          <div>
            <span className="eyebrow">ADMIN CONTROL PANEL</span>
            <h2 className="hero-greeting">Arjun&apos;s Revenue Hub 💼</h2>
          </div>
          <button type="button" className="icon-circle-btn" onClick={loadData} title="Refresh">
            <RefreshCw size={15} />
          </button>
        </div>

        <div className="admin-kpi-grid">
          <div className="kpi-box">
            <span className="kpi-label">
              <IndianRupee size={13} /> Revenue
            </span>
            <strong className="lime-text">{formatINR(stats.totalRevenue)}</strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">
              <Clock size={13} /> Pending UPI
            </span>
            <strong>{stats.pendingPayments || 0}</strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">
              <Crown size={13} /> Pro Users
            </span>
            <strong>{stats.proCustomers || 0}</strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">
              <Users size={13} /> Customers
            </span>
            <strong>{stats.totalCustomers || 0}</strong>
          </div>
        </div>
      </section>

      {/* Merchant UPI Setup */}
      <section className="admin-panel-card">
        <div className="section-head">
          <h3>
            <ShieldCheck size={16} className="lime-icon" /> Apna UPI ID &amp; Pro Price Set Karein
          </h3>
        </div>
        <p className="muted-sub">
          Customers subscription lene par isi UPI ID / QR par payment bhejenge.
        </p>

        <form onSubmit={handleSaveUpi} className="stack-form" style={{ marginTop: 12 }}>
          <label>
            <span>Your UPI ID (GPay / PhonePe / Paytm)</span>
            <input
              type="text"
              value={merchantUpiId}
              onChange={(e) => setMerchantUpiId(e.target.value)}
              placeholder="e.g. arjungojiya@okicici"
              required
            />
          </label>
          <label>
            <span>Receiver Display Name</span>
            <input
              type="text"
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              placeholder="Arjun Gojiya • BroCheck"
            />
          </label>
          <div className="two-col-inputs">
            <label>
              <span>Monthly Price (₹)</span>
              <input
                type="number"
                min="1"
                value={proPriceMonthly}
                onChange={(e) => setProPriceMonthly(e.target.value)}
              />
            </label>
            <label>
              <span>3-Month Price (₹)</span>
              <input
                type="number"
                min="1"
                value={proPriceQuarterly}
                onChange={(e) => setProPriceQuarterly(e.target.value)}
              />
            </label>
          </div>
          <button type="submit" className="primary-cta" disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save UPI & Pricing'}
          </button>
        </form>
      </section>

      {/* UPI Payment Approvals Queue */}
      <section className="section-block">
        <div className="section-head">
          <h3>💸 Subscription Payments ({payments.length})</h3>
        </div>
        {payments.length === 0 ? (
          <div className="empty-card">
            Abhi tak koi UPI payment request nahi aayi hai. Jab customer UTR submit karega toh yahan dikhega!
          </div>
        ) : (
          <div className="admin-list">
            {payments.map((p) => (
              <div key={p.id} className="admin-item-card">
                <div className="admin-item-top">
                  <div>
                    <strong>{p.userName}</strong>
                    <div className="muted-sub">{p.userEmail}</div>
                  </div>
                  <div className="split-amt-box">
                    <strong>{formatINR(p.amount)}</strong>
                    <span className={`pay-status ${p.status}`}>{p.status.toUpperCase()}</span>
                  </div>
                </div>
                <div className="utr-line">
                  Plan: <b>{p.plan}</b> • UTR: <code>{p.utr}</code>
                </div>
                {p.status === 'pending' && (
                  <div className="admin-review-actions">
                    <button
                      type="button"
                      className="approve-btn"
                      onClick={() => handleReview(p.id, 'approve')}
                    >
                      <Check size={14} /> Approve Pro
                    </button>
                    <button
                      type="button"
                      className="reject-btn"
                      onClick={() => handleReview(p.id, 'reject')}
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Customers Directory */}
      <section className="section-block">
        <div className="section-head">
          <h3>👥 Registered Customers ({customers.length})</h3>
        </div>
        <div className="admin-list">
          {customers.map((c) => (
            <div key={c.id} className="admin-user-row">
              <div>
                <strong>{c.name}</strong>
                <div className="muted-sub">{c.email}</div>
              </div>
              <button
                type="button"
                className={`settle-btn ${c.isPro ? 'active' : ''}`}
                onClick={() => handleTogglePro(c.id)}
              >
                <Crown size={13} /> {c.isPro ? 'PRO Active' : 'Make Pro'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
