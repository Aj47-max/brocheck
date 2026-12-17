import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, CheckCircle2, Clock, Sparkles, QrCode } from 'lucide-react';
import { api } from '../data/api';
import { buildUpiLink, formatINR } from '../data/storage';

export function ProCheckoutModal({ user, settings, onClose, onRequireAuth, onPaymentSubmitted, showToast }) {
  const [plan, setPlan] = useState('monthly');
  const [showQr, setShowQr] = useState(false);
  const [utr, setUtr] = useState('');
  const [myPayments, setMyPayments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const amount = plan === 'quarterly' ? settings.proPriceQuarterly : settings.proPriceMonthly;
  const upiLink = buildUpiLink(
    settings.merchantUpiId,
    settings.merchantName,
    amount,
    `BroCheck Pro (${plan})`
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
      showToast('Payment submitted! Admin approval ke baad Pro unlock ho jayega ✅');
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
          <h3>BroCheck Pro UPI Pay 👑</h3>
          <button type="button" className="close-x" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Plan Switcher */}
        <div className="plan-grid">
          <button
            type="button"
            className={`plan-card ${plan === 'monthly' ? 'active' : ''}`}
            onClick={() => setPlan('monthly')}
          >
            <span>1 Month Pro</span>
            <strong>{formatINR(settings.proPriceMonthly)}</strong>
          </button>
          <button
            type="button"
            className={`plan-card ${plan === 'quarterly' ? 'active' : ''}`}
            onClick={() => setPlan('quarterly')}
          >
            <span>3 Months Saver</span>
            <strong>{formatINR(settings.proPriceQuarterly)}</strong>
          </button>
        </div>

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
                  <strong>{formatINR(p.amount)}</strong> • <span>UTR: {p.utr}</span>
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
