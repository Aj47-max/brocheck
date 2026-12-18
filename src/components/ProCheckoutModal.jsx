import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, CheckCircle2, Clock, Sparkles, QrCode, Vote, Zap, RefreshCw } from 'lucide-react';
import { api } from '../data/api';
import { buildUpiLink, formatINR } from '../data/storage';

export function ProCheckoutModal({
  user,
  settings,
  initialPlan = 'pro_plus',
  onClose,
  onRequireAuth,
  onPaymentSubmitted,
  onUserUpdated,
  showToast,
}) {
  const [plan, setPlan] = useState(initialPlan);
  const [showQr, setShowQr] = useState(false);
  const [utr, setUtr] = useState('');
  const [myPayments, setMyPayments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [rupeoSession, setRupeoSession] = useState(null); // { recordId, order }
  const [checkingRupeo, setCheckingRupeo] = useState(false);
  const [error, setError] = useState('');

  const amount =
    plan === 'pro_plus'
      ? settings.proPlusPrice || 499
      : plan === 'quarterly'
        ? settings.proPriceQuarterly
        : settings.proPriceMonthly;

  const upiLink = buildUpiLink(
    settings.merchantUpiId,
    settings.merchantName,
    amount,
    plan === 'pro_plus' ? 'BroCheck Premium+ (499)' : `BroCheck Pro (${plan})`
  );

  useEffect(() => {
    if (!user) return;
    api
      .myPayments()
      .then((res) => setMyPayments(res.payments || []))
      .catch(() => {});
  }, [user]);

  function copyUpi() {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(settings.merchantUpiId).catch(() => {});
    }
    showToast(`Copied UPI: ${settings.merchantUpiId}`);
  }

  async function handleStartRupeoPay() {
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await api.createRupeoOrder({ kind: 'subscription', plan });
      setRupeoSession({ recordId: res.recordId, order: res.order });
      const launchUrl = res.order?.upi_intent || res.order?.payment_url;
      if (launchUrl) {
        window.open(launchUrl, '_blank', 'noreferrer');
      }
      showToast('Rupeo order created! Pay karein aur status check karein ⚡');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckRupeoStatus() {
    if (!rupeoSession?.order?.order_id) return;
    setCheckingRupeo(true);
    try {
      const res = await api.checkRupeoOrder({
        orderId: rupeoSession.order.order_id,
        recordId: rupeoSession.recordId,
      });
      if (res.paid) {
        if (res.user && onUserUpdated) onUserUpdated(res.user);
        setRupeoSession(null);
        showToast('🎉 Rupeo Payment Verified! Plan Unlocked Automatically');
        onClose();
      } else {
        showToast(`Status: ${res.order?.status || 'pending'} • Thodi der baad dubara check karein`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingRupeo(false);
    }
  }

  async function handleSubmitUtr(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await api.submitPayment({ plan, utr });
      setMyPayments((prev) => [res.payment, ...prev]);
      setUtr('');
      showToast('Payment submitted! Admin approval ke baad plan unlock ho jayega ✅');
      onPaymentSubmitted();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet checkout-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>BroCheck Plans &amp; UPI Pay 👑</h3>
          <button type="button" className="close-x" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* 3-Tier Plan Switcher */}
        <div className="plan-grid-3">
          <button
            type="button"
            className={`plan-card ${plan === 'monthly' ? 'active' : ''}`}
            onClick={() => setPlan('monthly')}
          >
            <span>Pro 1M</span>
            <strong>{formatINR(settings.proPriceMonthly)}</strong>
          </button>
          <button
            type="button"
            className={`plan-card ${plan === 'quarterly' ? 'active' : ''}`}
            onClick={() => setPlan('quarterly')}
          >
            <span>Pro 3M</span>
            <strong>{formatINR(settings.proPriceQuarterly)}</strong>
          </button>
          <button
            type="button"
            className={`plan-card plus ${plan === 'pro_plus' ? 'active' : ''}`}
            onClick={() => setPlan('pro_plus')}
          >
            <span>Premium+ 🗳️</span>
            <strong>{formatINR(settings.proPlusPrice || 499)}</strong>
          </button>
        </div>

        {plan === 'pro_plus' && (
          <div className="plus-highlight-box">
            <Vote size={15} />
            <span>
              <b>Premium+ ({formatINR(settings.proPlusPrice || 499)}):</b> School/College Elections host karein, Share Code banayein &amp; 1-Device Anti-Fake Voting + All Pro Perks!
            </span>
          </div>
        )}

        {/* Live Rupeo Instant Pay (when linked in Admin) */}
        {settings.rupeoEnabled && (
          <div className="plus-highlight-box" style={{ flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Zap size={15} />
              <b>Rupeo Instant Auto-Verify Active</b>
            </div>
            {!rupeoSession ? (
              <button
                type="button"
                className="primary-cta"
                onClick={handleStartRupeoPay}
                disabled={submitting}
              >
                <Zap size={15} />
                {submitting ? 'Creating Order...' : `Pay ${formatINR(amount)} via Rupeo (Auto-Verify)`}
              </button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
                <div className="muted-sub">
                  Order: <b>{rupeoSession.order.order_id}</b>
                </div>
                <div className="two-col-inputs">
                  {(rupeoSession.order.upi_intent || rupeoSession.order.payment_url) && (
                    <a
                      href={rupeoSession.order.upi_intent || rupeoSession.order.payment_url}
                      target="_blank"
                      rel="noreferrer"
                      className="secondary-cta"
                    >
                      <ExternalLink size={14} /> Open UPI
                    </a>
                  )}
                  <button
                    type="button"
                    className="primary-cta"
                    onClick={handleCheckRupeoStatus}
                    disabled={checkingRupeo}
                  >
                    <RefreshCw size={14} /> {checkingRupeo ? 'Checking...' : 'Verify Paid'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Clean UPI Direct Pay Box + Optional QR */}
        <div className="upi-pay-box" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="upi-meta">
            <span className="eyebrow">PAY TO MERCHANT UPI</span>
            <div className="upi-id-row">
              <code>{settings.merchantUpiId}</code>
              <button type="button" className="mini-action copy" onClick={copyUpi}>
                <Copy size={13} /> Copy
              </button>
            </div>
            <p className="muted-sub">{settings.merchantName}</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <a href={upiLink} className="primary-cta compact" style={{ flex: 1 }}>
                <ExternalLink size={14} /> Pay {formatINR(amount)} via UPI App
              </a>
              <button
                type="button"
                className="mini-action copy"
                onClick={() => setShowQr((v) => !v)}
              >
                <QrCode size={14} /> {showQr ? 'Hide QR' : 'Show QR'}
              </button>
            </div>
          </div>

          {showQr && (
            <div className="qr-frame" style={{ alignSelf: 'center', marginTop: 6 }}>
              <img
                src="/merchant-qr.png"
                alt="Arjun GPay UPI QR Code"
                className="qr-img"
                style={{ width: 190, height: 'auto', borderRadius: 10 }}
              />
            </div>
          )}
        </div>

        {/* UTR Verification Form */}
        {!user ? (
          <button type="button" className="secondary-cta" onClick={onRequireAuth}>
            <Sparkles size={15} /> Customer Login karke Payment Submit Karein
          </button>
        ) : (
          <form onSubmit={handleSubmitUtr} className="stack-form">
            <label>
              <span>Payment ke baad 12-digit UTR / Ref ID daalein</span>
              <input
                type="text"
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="e.g. 435219874512"
                required
              />
            </label>
            {error && <div className="form-error">{error}</div>}
            <button type="submit" className="primary-cta" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Payment for Approval ✅'}
            </button>
          </form>
        )}

        {myPayments.length > 0 && (
          <div className="my-pay-list">
            <span className="eyebrow">RECENT SUBSCRIPTION REQUESTS</span>
            {myPayments.slice(0, 3).map((p) => (
              <div key={p.id} className="my-pay-row">
                <div>
                  <strong>{formatINR(p.amount)}</strong> ({p.plan === 'pro_plus' ? 'Premium+' : p.plan}) • <span>UTR: {p.utr}</span>
                </div>
                <span className={`pay-status ${p.status}`}>
                  {p.status === 'approved' ? (
                    <>
                      <CheckCircle2 size={12} /> Approved
                    </>
                  ) : p.status === 'rejected' ? (
                    'Rejected'
                  ) : (
                    <>
                      <Clock size={12} /> Pending
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
