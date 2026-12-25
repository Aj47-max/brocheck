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
  Megaphone,
  Tag,
  Trash2,
  Plus,
  ExternalLink,
  Bell,
  Send,
} from 'lucide-react';
import { api } from '../data/api';
import { formatINR } from '../data/storage';

export function AdminTab({ onSettingsUpdated, onDealsUpdated, showToast }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [merchantUpiId, setMerchantUpiId] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [proPriceMonthly, setProPriceMonthly] = useState('29');
  const [proPriceQuarterly, setProPriceQuarterly] = useState('79');
  const [proPlusPrice, setProPlusPrice] = useState('499');
  const [superVotePrice, setSuperVotePrice] = useState('10');
  const [budgetResetPrice, setBudgetResetPrice] = useState('18');
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [resendApiKey, setResendApiKey] = useState('');
  const [rupeoEnabled, setRupeoEnabled] = useState(false);
  const [rupeoBaseUrl, setRupeoBaseUrl] = useState('https://rupeo.onrender.com');
  const [rupeoApiKey, setRupeoApiKey] = useState('');
  const [rupeoApiSecret, setRupeoApiSecret] = useState('');
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramBotToken, setTelegramBotToken] = useState('');
  const [telegramChatIds, setTelegramChatIds] = useState('');
  const [telegramNotifyPayments, setTelegramNotifyPayments] = useState(true);
  const [telegramNotifySignups, setTelegramNotifySignups] = useState(true);
  const [telegramNotifyElections, setTelegramNotifyElections] = useState(true);
  const [detectedChats, setDetectedChats] = useState([]);
  const [sponsorEnabled, setSponsorEnabled] = useState(false);
  const [sponsorTag, setSponsorTag] = useState('CAMPUS SPONSOR');
  const [sponsorTitle, setSponsorTitle] = useState('');
  const [sponsorSubtitle, setSponsorSubtitle] = useState('');
  const [sponsorCta, setSponsorCta] = useState('Check Offer');
  const [sponsorUrl, setSponsorUrl] = useState('');
  const [dealBrand, setDealBrand] = useState('');
  const [dealOffer, setDealOffer] = useState('');
  const [dealCode, setDealCode] = useState('');
  const [dealBadge, setDealBadge] = useState('Affiliate');
  const [dealUrl, setDealUrl] = useState('');
  const [testNotifyText, setTestNotifyText] = useState('Received ₹499 from Student via UPI');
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
      setProPlusPrice(String(data.settings.proPlusPrice || 499));
      setSuperVotePrice(String(data.settings.superVotePrice || 10));
      setBudgetResetPrice(String(data.settings.budgetResetPrice || 18));
      setSmtpHost(data.settings.mail?.smtpHost || 'smtp.gmail.com');
      setSmtpPort(String(data.settings.mail?.smtpPort || 465));
      setSmtpUser(data.settings.mail?.smtpUser || '');
      setSmtpPass(data.settings.mail?.smtpPass || '');
      setFromEmail(data.settings.mail?.fromEmail || '');
      setResendApiKey(data.settings.mail?.resendApiKey || '');
      setRupeoEnabled(Boolean(data.settings.rupeo?.enabled));
      setRupeoBaseUrl(data.settings.rupeo?.baseUrl || 'https://rupeo.onrender.com');
      setRupeoApiKey(data.settings.rupeo?.apiKey || '');
      setRupeoApiSecret(data.settings.rupeo?.apiSecret || '');
      setTelegramEnabled(Boolean(data.settings.telegram?.enabled));
      setTelegramBotToken(data.settings.telegram?.botToken || '');
      setTelegramChatIds(data.settings.telegram?.chatIds || '');
      setTelegramNotifyPayments(data.settings.telegram?.notifyPayments !== false);
      setTelegramNotifySignups(data.settings.telegram?.notifySignups !== false);
      setTelegramNotifyElections(data.settings.telegram?.notifyElections !== false);
      setSponsorEnabled(Boolean(data.settings.sponsorBanner?.enabled));
      setSponsorTag(data.settings.sponsorBanner?.tag || 'CAMPUS SPONSOR');
      setSponsorTitle(data.settings.sponsorBanner?.title || '');
      setSponsorSubtitle(data.settings.sponsorBanner?.subtitle || '');
      setSponsorCta(data.settings.sponsorBanner?.ctaText || 'Check Offer');
      setSponsorUrl(data.settings.sponsorBanner?.url || '');
      if (Array.isArray(data.affiliateDeals)) onDealsUpdated?.(data.affiliateDeals);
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
        proPlusPrice: Number(proPlusPrice),
        superVotePrice: Number(superVotePrice),
        budgetResetPrice: Number(budgetResetPrice),
        mail: {
          smtpHost,
          smtpPort: Number(smtpPort) || 465,
          smtpUser,
          smtpPass,
          fromEmail,
          resendApiKey,
        },
        rupeo: {
          enabled: rupeoEnabled,
          baseUrl: rupeoBaseUrl,
          apiKey: rupeoApiKey,
          apiSecret: rupeoApiSecret,
        },
        telegram: {
          enabled: telegramEnabled,
          botToken: telegramBotToken,
          chatIds: telegramChatIds,
          notifyPayments: telegramNotifyPayments,
          notifySignups: telegramNotifySignups,
          notifyElections: telegramNotifyElections,
        },
        sponsorBanner: {
          enabled: sponsorEnabled,
          tag: sponsorTag,
          title: sponsorTitle,
          subtitle: sponsorSubtitle,
          ctaText: sponsorCta,
          url: sponsorUrl,
        },
      });
      onSettingsUpdated(res.settings);
      showToast('Settings, Sponsor Banner & Rupeo Link saved ✅');
      loadData();
    } catch (err) {
      showToast(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddDeal(e) {
    e.preventDefault();
    try {
      const res = await api.addAdminDeal({
        brand: dealBrand,
        offer: dealOffer,
        code: dealCode,
        badge: dealBadge,
        url: dealUrl,
      });
      onDealsUpdated?.(res.deals || []);
      setDealBrand('');
      setDealOffer('');
      setDealCode('');
      setDealUrl('');
      showToast('Affiliate deal added live ✅');
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDeleteDeal(id) {
    try {
      const res = await api.deleteAdminDeal(id);
      onDealsUpdated?.(res.deals || []);
      showToast('Deal removed');
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTestEmail() {
    try {
      const res = await api.testAdminEmail();
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTestAutoVerify() {
    try {
      const res = await api.testAutoVerify({
        title: 'Google Pay for Business',
        text: testNotifyText,
      });
      showToast(res.matched ? `⚡ Auto-Approved: ${res.label}` : 'Webhook logged (koi matching pending order nahi mila)');
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTestRupeo() {
    try {
      const res = await api.testRupeoConnection({
        baseUrl: rupeoBaseUrl,
        apiKey: rupeoApiKey,
        apiSecret: rupeoApiSecret,
      });
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleDetectTelegram() {
    try {
      const res = await api.detectTelegramChats({ botToken: telegramBotToken });
      setDetectedChats(res.chats || []);
      if (res.chatIdsCsv) {
        const existing = telegramChatIds
          .split(/[\s,;]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const merged = [...new Set([...existing, ...(res.chats || []).map((c) => c.id)])].join(', ');
        setTelegramChatIds(merged);
      }
      showToast(res.message || 'Chats detected ✅');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTestTelegram() {
    try {
      const res = await api.testTelegramAlert({
        botToken: telegramBotToken,
        chatIds: telegramChatIds,
      });
      showToast(res.message);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleReview(id, action) {
    try {
      await api.reviewPayment(id, action);
      showToast(action === 'approve' ? 'Payment approved! Customer plan upgraded 👑' : 'Payment rejected');
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleReviewNomination(id, action) {
    try {
      await api.reviewNomination(id, action);
      showToast(
        action === 'approve'
          ? 'Candidate approved & added to Election Ballot ✅'
          : 'Candidate nomination rejected'
      );
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleReviewSuperVote(id, action) {
    try {
      await api.reviewSuperVote(id, action);
      showToast(
        action === 'approve'
          ? '👑 Super-Vote approved! +5 Points added to contender'
          : 'Super-Vote rejected'
      );
      loadData();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleTierChange(userId, tier) {
    try {
      await api.setUserTier(userId, tier);
      showToast(`Customer plan set to ${tier.toUpperCase()}`);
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
  const nominations = overview?.nominations || [];
  const superVotes = overview?.superVotes || [];
  const autoVerifyLogs = overview?.autoVerifyLogs || [];
  const autoVerify = overview?.settings?.autoVerify || {};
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
              <Crown size={13} /> Pro / Pro+
            </span>
            <strong>
              {stats.proCustomers || 0} / {stats.proPlusCustomers || 0}
            </strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">
              <Users size={13} /> Customers ({stats.affiliateClicks || 0} Ad Clicks)
            </span>
            <strong>{stats.totalCustomers || 0}</strong>
          </div>
        </div>
      </section>

      {/* Merchant UPI Setup */}
      <section className="admin-panel-card">
        <div className="section-head">
          <h3>
            <ShieldCheck size={16} className="lime-icon" /> Apna UPI ID &amp; Plan Prices
          </h3>
        </div>
        <p className="muted-sub">
          Customers Pro ya Premium+ (Election Hosting) lene par isi UPI par pay karenge.
        </p>

        <form onSubmit={handleSaveUpi} className="stack-form" style={{ marginTop: 12 }}>
          <label>
            <span>Your UPI ID (GPay / PhonePe / Paytm)</span>
            <input
              type="text"
              value={merchantUpiId}
              onChange={(e) => setMerchantUpiId(e.target.value)}
              placeholder="e.g. ahirarjun47-8@oksbi"
              required
            />
          </label>
          <label>
            <span>Receiver Display Name</span>
            <input
              type="text"
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              placeholder="A. J • BroCheck"
            />
          </label>
          <div className="three-col-inputs">
            <label>
              <span>Pro 1M (₹)</span>
              <input
                type="number"
                min="1"
                value={proPriceMonthly}
                onChange={(e) => setProPriceMonthly(e.target.value)}
              />
            </label>
            <label>
              <span>Pro 3M (₹)</span>
              <input
                type="number"
                min="1"
                value={proPriceQuarterly}
                onChange={(e) => setProPriceQuarterly(e.target.value)}
              />
            </label>
            <label>
              <span>Candidate Form (₹)</span>
              <input
                type="number"
                min="1"
                value={proPlusPrice}
                onChange={(e) => setProPlusPrice(e.target.value)}
              />
            </label>
          </div>
          <div className="two-col-inputs">
            <label>
              <span>Super-Vote Price (₹)</span>
              <input
                type="number"
                min="1"
                value={superVotePrice}
                onChange={(e) => setSuperVotePrice(e.target.value)}
              />
            </label>
            <label>
              <span>Budget Reset Fee (₹)</span>
              <input
                type="number"
                min="1"
                value={budgetResetPrice}
                onChange={(e) => setBudgetResetPrice(e.target.value)}
              />
            </label>
          </div>

          <details className="mail-details-box">
            <summary>📧 Real Email OTP Settings (Gmail SMTP / Resend)</summary>
            <div className="stack-form" style={{ marginTop: 10 }}>
              <label>
                <span>Resend API Key (Fastest — optional)</span>
                <input
                  type="password"
                  value={resendApiKey}
                  onChange={(e) => setResendApiKey(e.target.value)}
                  placeholder="re_xxxxxxxx..."
                />
              </label>
              <div className="two-col-inputs">
                <label>
                  <span>SMTP Host</span>
                  <input
                    type="text"
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.gmail.com"
                  />
                </label>
                <label>
                  <span>SMTP Port</span>
                  <input
                    type="number"
                    value={smtpPort}
                    onChange={(e) => setSmtpPort(e.target.value)}
                    placeholder="465"
                  />
                </label>
              </div>
              <div className="two-col-inputs">
                <label>
                  <span>SMTP Email / User</span>
                  <input
                    type="text"
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="yourgmail@gmail.com"
                  />
                </label>
                <label>
                  <span>App Password</span>
                  <input
                    type="password"
                    value={smtpPass}
                    onChange={(e) => setSmtpPass(e.target.value)}
                    placeholder="16-char app password"
                  />
                </label>
              </div>
              <label>
                <span>From Email (Optional)</span>
                <input
                  type="email"
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  placeholder="noreply@yourdomain.com"
                />
              </label>
              <button type="button" className="secondary-cta" onClick={handleTestEmail}>
                Send Test OTP Email
              </button>
            </div>
          </details>

          <button type="submit" className="primary-cta" disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save UPI, Pricing & Email'}
          </button>
        </form>
      </section>

      {/* Link Rupeo Payment Gateway */}
      <section className="admin-panel-card">
        <div className="section-head">
          <h3>🔗 Link Rupeo Payment Gateway</h3>
          <span className={`pay-status ${rupeoEnabled ? 'approved' : 'pending'}`}>
            {rupeoEnabled ? 'LINKED' : 'OPTIONAL'}
          </span>
        </div>
        <p className="muted-sub">
          Apne Rupeo app ka Base URL aur Merchant API Keys daalein — customer pay karte hi automatic order verify &amp; unlock hoga!
        </p>

        <div className="stack-form" style={{ marginTop: 10 }}>
          <label className="roll-toggle-row">
            <input
              type="checkbox"
              checked={rupeoEnabled}
              onChange={(e) => setRupeoEnabled(e.target.checked)}
            />
            <span>Enable Live Rupeo Checkout (Auto-Pay)</span>
          </label>
          <label>
            <span>Rupeo Base URL</span>
            <input
              type="url"
              value={rupeoBaseUrl}
              onChange={(e) => setRupeoBaseUrl(e.target.value)}
              placeholder="https://rupeo.onrender.com"
            />
          </label>
          <div className="two-col-inputs">
            <label>
              <span>Rupeo X-Api-Key</span>
              <input
                type="text"
                value={rupeoApiKey}
                onChange={(e) => setRupeoApiKey(e.target.value)}
                placeholder="key_..."
              />
            </label>
            <label>
              <span>Rupeo X-Api-Secret</span>
              <input
                type="password"
                value={rupeoApiSecret}
                onChange={(e) => setRupeoApiSecret(e.target.value)}
                placeholder="sec_..."
              />
            </label>
          </div>
          <div className="two-col-inputs">
            <button type="button" className="secondary-cta" onClick={handleTestRupeo}>
              Test Connection
            </button>
            <button type="button" className="primary-cta" onClick={handleSaveUpi} disabled={saving}>
              Save Link
            </button>
          </div>
        </div>
      </section>

      {/* Telegram Bot Alerts (Supports 1, 2 or more Chat IDs) */}
      <section className="admin-panel-card">
        <div className="section-head">
          <h3>
            <Bell size={16} className="lime-icon" /> Telegram Bot Alerts (2+ Chats Supported)
          </h3>
          <span className={`pay-status ${telegramEnabled ? 'approved' : 'pending'}`}>
            {telegramEnabled ? 'ACTIVE' : 'OFF'}
          </span>
        </div>
        <p className="muted-sub">
          Naye BroCheck Telegram bot par har payment, ₹18 reset, signup aur election ka instant alert paayein — comma lagakar <b>2 ya zyada Chat IDs</b> ek saath daal sakte hain!
        </p>

        <details className="mail-details-box" style={{ marginTop: 8 }}>
          <summary>🤖 Naya Bot Kaise Banayein? (30-Second @BotFather Guide)</summary>
          <div className="muted-sub" style={{ marginTop: 8, lineHeight: 1.55 }}>
            1. Telegram par <b>@BotFather</b> kholein → <code>/newbot</code> bhejein.<br />
            2. Bot Name daalein (e.g. <code>BroCheck Alerts</code>) aur username daalein (<code>BroCheckAlertsBot</code>).<br />
            3. Mila hua <b>Bot Token</b> niche paste karein.<br />
            4. Jin <b>2 accounts ya groups</b> par alert chahiye, un dono se naye bot ko <code>/start</code> bhejein aur <b>Detect Chat IDs</b> dabayein!
          </div>
        </details>

        <div className="stack-form" style={{ marginTop: 10 }}>
          <label className="roll-toggle-row">
            <input
              type="checkbox"
              checked={telegramEnabled}
              onChange={(e) => setTelegramEnabled(e.target.checked)}
            />
            <span>Enable Telegram Bot Notifications</span>
          </label>
          <label>
            <span>New Bot Token (@BotFather)</span>
            <input
              type="password"
              value={telegramBotToken}
              onChange={(e) => setTelegramBotToken(e.target.value)}
              placeholder="1234567890:AAHxxxxxxxxxxxxxxxxxxxx"
            />
          </label>
          <label>
            <span>Telegram Chat IDs (Comma-separated — e.g. 2 accounts/groups)</span>
            <input
              type="text"
              value={telegramChatIds}
              onChange={(e) => setTelegramChatIds(e.target.value)}
              placeholder="123456789, 987654321"
            />
          </label>

          {detectedChats.length > 0 && (
            <div className="emoji-picker" style={{ marginTop: 2 }}>
              {detectedChats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="emoji-opt"
                  onClick={() => {
                    const list = telegramChatIds
                      .split(/[\s,;]+/)
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (!list.includes(c.id)) {
                      setTelegramChatIds([...list, c.id].join(', '));
                    }
                  }}
                >
                  {c.label} ({c.id})
                </button>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, margin: '4px 0' }}>
            <label className="check-row" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={telegramNotifyPayments}
                onChange={(e) => setTelegramNotifyPayments(e.target.checked)}
              />
              <span>💸 Payments, ₹18 Reset, Nominations &amp; Super Votes</span>
            </label>
            <label className="check-row" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={telegramNotifySignups}
                onChange={(e) => setTelegramNotifySignups(e.target.checked)}
              />
              <span>👤 New Student Signups</span>
            </label>
            <label className="check-row" style={{ margin: 0 }}>
              <input
                type="checkbox"
                checked={telegramNotifyElections}
                onChange={(e) => setTelegramNotifyElections(e.target.checked)}
              />
              <span>🗳️ New Elections Hosted</span>
            </label>
          </div>

          <div className="two-col-inputs">
            <button type="button" className="secondary-cta" onClick={handleDetectTelegram}>
              Detect Chat IDs
            </button>
            <button type="button" className="secondary-cta" onClick={handleTestTelegram}>
              <Send size={14} /> Test Alert
            </button>
          </div>
          <button type="button" className="primary-cta" onClick={handleSaveUpi} disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save Telegram Settings'}
          </button>
        </div>
      </section>

      {/* Direct Campus Sponsor Banner Ad (Zero-Commission Ad Slot) */}
      <section className="admin-panel-card">
        <div className="section-head">
          <h3>
            <Megaphone size={16} className="lime-icon" /> Campus Sponsor Ad Banner
          </h3>
          <span className={`pay-status ${sponsorEnabled ? 'approved' : 'pending'}`}>
            {overview?.settings?.sponsorBanner?.clicks || 0} Clicks
          </span>
        </div>
        <p className="muted-sub">
          Bina Google approval ke direct local Coaching, Cafe, Hostel ya Brand se ₹500–₹3,000/week lekar Home &amp; Deals tab mein Sponsored Banner dikhayein!
        </p>

        <div className="stack-form" style={{ marginTop: 10 }}>
          <label className="check-row" style={{ margin: '2px 0' }}>
            <input
              type="checkbox"
              checked={sponsorEnabled}
              onChange={(e) => setSponsorEnabled(e.target.checked)}
            />
            <span>Show Sponsored Banner to Students</span>
          </label>
          <div className="two-col-inputs">
            <label>
              <span>Tag Label</span>
              <input
                type="text"
                value={sponsorTag}
                onChange={(e) => setSponsorTag(e.target.value)}
                placeholder="CAMPUS SPONSOR"
              />
            </label>
            <label>
              <span>Button Text</span>
              <input
                type="text"
                value={sponsorCta}
                onChange={(e) => setSponsorCta(e.target.value)}
                placeholder="Check Offer"
              />
            </label>
          </div>
          <label>
            <span>Sponsor Headline</span>
            <input
              type="text"
              value={sponsorTitle}
              onChange={(e) => setSponsorTitle(e.target.value)}
              placeholder="e.g. Chai & Coding Cafe — Flat 20% Student Off!"
            />
          </label>
          <label>
            <span>Description</span>
            <input
              type="text"
              value={sponsorSubtitle}
              onChange={(e) => setSponsorSubtitle(e.target.value)}
              placeholder="e.g. College ID dikhao aur free cold coffee pao"
            />
          </label>
          <label>
            <span>Target Link (Website / WhatsApp / Instagram)</span>
            <input
              type="url"
              value={sponsorUrl}
              onChange={(e) => setSponsorUrl(e.target.value)}
              placeholder="https://wa.me/91..."
            />
          </label>
          <button type="button" className="primary-cta" onClick={handleSaveUpi} disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save Sponsor Banner'}
          </button>
        </div>
      </section>

      {/* Affiliate Deals Manager (EarnKaro / Cuelinks / Amazon) */}
      <section className="admin-panel-card">
        <div className="section-head">
          <h3>
            <Tag size={16} className="lime-icon" /> Affiliate Deals Manager ({(overview?.affiliateDeals || []).length})
          </h3>
        </div>
        <p className="muted-sub">
          EarnKaro, Cuelinks ya Amazon Associates ka apna tracked <code>https://</code> link daalein — har student click par commission track hoga!
        </p>

        <div className="emoji-picker" style={{ margin: '8px 0' }}>
          <button
            type="button"
            className="emoji-opt"
            onClick={() => {
              setDealBrand('Amazon Student Deals');
              setDealOffer('Up to 60% OFF on Hostel Gadgets, Sneakers & Books');
              setDealBadge('Amazon');
              setDealCode('');
            }}
          >
            🛒 Amazon Preset
          </button>
          <button
            type="button"
            className="emoji-opt"
            onClick={() => {
              setDealBrand('Zomato / Swiggy Offer');
              setDealOffer('Flat ₹75 OFF via Partner Link on Orders above ₹199');
              setDealBadge('Food CPA');
              setDealCode('EAT75');
            }}
          >
            🍕 Food Preset
          </button>
          <button
            type="button"
            className="emoji-opt"
            onClick={() => {
              setDealBrand('Zero-Balance Student Bank');
              setDealOffer('Open Free Digital Account + Earn ₹100 Bonus');
              setDealBadge('₹300 CPA');
              setDealCode('');
            }}
          >
            💳 Bank CPA Preset
          </button>
        </div>

        <form onSubmit={handleAddDeal} className="stack-form">
          <div className="two-col-inputs">
            <input
              type="text"
              value={dealBrand}
              onChange={(e) => setDealBrand(e.target.value)}
              placeholder="Brand (e.g. Amazon / Boat)"
              required
            />
            <input
              type="text"
              value={dealBadge}
              onChange={(e) => setDealBadge(e.target.value)}
              placeholder="Badge (e.g. 10% Cashback)"
            />
          </div>
          <input
            type="text"
            value={dealOffer}
            onChange={(e) => setDealOffer(e.target.value)}
            placeholder="Offer details"
            required
          />
          <div className="two-col-inputs">
            <input
              type="url"
              value={dealUrl}
              onChange={(e) => setDealUrl(e.target.value)}
              placeholder="Real Affiliate URL (https://...)"
              required
            />
            <input
              type="text"
              value={dealCode}
              onChange={(e) => setDealCode(e.target.value.toUpperCase())}
              placeholder="Coupon Code (optional)"
            />
          </div>
          <button type="submit" className="primary-cta compact">
            <Plus size={14} /> Publish Affiliate Deal
          </button>
        </form>

        {(overview?.affiliateDeals || []).length > 0 && (
          <div className="admin-list" style={{ marginTop: 12 }}>
            {overview.affiliateDeals.map((d) => (
              <div key={d.id} className="admin-item-card">
                <div className="admin-item-top">
                  <div>
                    <strong>
                      {d.brand} <span className="deal-badge">{d.badge}</span>
                    </strong>
                    <div className="muted-sub">{d.offer}</div>
                  </div>
                  <div className="split-amt-box">
                    <strong>{d.clicks || 0} Clicks</strong>
                    <button
                      type="button"
                      className="icon-del-btn"
                      onClick={() => handleDeleteDeal(d.id)}
                      aria-label="Delete deal"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="utr-line" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {d.url}
                  </span>
                  <a href={d.url} target="_blank" rel="noreferrer" className="mini-action copy">
                    <ExternalLink size={12} /> Open
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rupeo Auto-Verify Webhook Setup */}
      <section className="admin-panel-card">
        <div className="section-head">
          <h3>⚡ Rupeo Auto-Verify UPI Webhook</h3>
          <span className="pay-status approved">READY</span>
        </div>
        <p className="muted-sub">
          Apne <b>RupeoAutoVerify.apk</b> ya MacroDroid mein ye Base URL &amp; Keys daalein — GPay Business notification aate hi ₹10 / ₹29 / ₹499 orders automatic approve honge!
        </p>

        <div className="stack-form" style={{ marginTop: 10 }}>
          <div className="utr-line">
            Endpoint: <code>{window.location.origin}/api/v1/notify-payment</code>
          </div>
          <div className="utr-line">
            X-Api-Key: <code>{autoVerify.apiKey || '—'}</code>
          </div>
          <div className="utr-line">
            X-Api-Secret: <code>{autoVerify.apiSecret || '—'}</code>
          </div>

          <div className="join-code-form" style={{ marginTop: 4 }}>
            <input
              type="text"
              value={testNotifyText}
              onChange={(e) => setTestNotifyText(e.target.value)}
              placeholder="Received ₹499 via UPI"
            />
            <button type="button" className="primary-cta compact" onClick={handleTestAutoVerify}>
              Simulate
            </button>
          </div>

          {autoVerifyLogs.length > 0 && (
            <div className="my-pay-list" style={{ marginTop: 6 }}>
              <span className="eyebrow">RECENT AUTO-VERIFY EVENTS</span>
              {autoVerifyLogs.slice(0, 3).map((lg) => (
                <div key={lg.id} className="my-pay-row">
                  <span>{lg.summary}</span>
                  <span className={`pay-status ${lg.matched ? 'approved' : 'pending'}`}>
                    {lg.matched ? 'MATCHED' : 'LOGGED'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Fun Contest ₹10 Super-Votes Queue */}
      <section className="section-block">
        <div className="section-head">
          <h3>👑 Fun Contest Super-Votes ({superVotes.length})</h3>
        </div>
        {superVotes.length === 0 ? (
          <div className="empty-card">
            Abhi koi ₹10 Super-Vote request nahi aayi hai. Fun Contest mein fans jab support bhejenge toh yahan dikhega!
          </div>
        ) : (
          <div className="admin-list">
            {superVotes.map((sv) => (
              <div key={sv.id} className="admin-item-card">
                <div className="admin-item-top">
                  <div>
                    <strong>
                      👑 {sv.candidateName} (+{sv.boostVotes} Votes)
                    </strong>
                    <div className="muted-sub">
                      By {sv.userName} • {sv.electionTitle}
                    </div>
                  </div>
                  <div className="split-amt-box">
                    <strong>{formatINR(sv.amount)}</strong>
                    <span className={`pay-status ${sv.status}`}>{sv.status.toUpperCase()}</span>
                  </div>
                </div>
                <div className="utr-line">
                  UTR: <code>{sv.utr}</code> • {sv.userEmail}
                </div>
                {sv.status === 'pending' && (
                  <div className="admin-review-actions">
                    <button
                      type="button"
                      className="approve-btn"
                      onClick={() => handleReviewSuperVote(sv.id, 'approve')}
                    >
                      <Check size={14} /> Approve +5 Votes
                    </button>
                    <button
                      type="button"
                      className="reject-btn"
                      onClick={() => handleReviewSuperVote(sv.id, 'reject')}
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

      {/* Candidate Nominations Queue (₹499) */}
      <section className="section-block">
        <div className="section-head">
          <h3>🎓 Candidate Nomination Forms ({nominations.length})</h3>
        </div>
        {nominations.length === 0 ? (
          <div className="empty-card">
            Abhi koi Candidate ₹499 form nahi aaya hai. Jab koi student election mein khade hone ka form bharega toh yahan dikhega!
          </div>
        ) : (
          <div className="admin-list">
            {nominations.map((n) => (
              <div key={n.id} className="admin-item-card">
                <div className="admin-item-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {n.photoUrl && (
                      <img src={n.photoUrl} alt={n.candidateName} className="photo-preview-thumb" />
                    )}
                    <div>
                      <strong>
                        {n.emoji} {n.candidateName}
                      </strong>
                      <div className="muted-sub">
                        {n.badge} {n.symbolName ? `• Chinh: ${n.symbolName}` : ''} • {n.electionTitle}
                      </div>
                    </div>
                  </div>
                  <div className="split-amt-box">
                    <strong>{formatINR(n.amount)}</strong>
                    <span className={`pay-status ${n.status}`}>{n.status.toUpperCase()}</span>
                  </div>
                </div>
                <div className="utr-line">
                  UTR: <code>{n.utr}</code> • {n.userEmail}
                </div>
                {n.status === 'pending' && (
                  <div className="admin-review-actions">
                    <button
                      type="button"
                      className="approve-btn"
                      onClick={() => handleReviewNomination(n.id, 'approve')}
                    >
                      <Check size={14} /> Approve &amp; Add to Ballot
                    </button>
                    <button
                      type="button"
                      className="reject-btn"
                      onClick={() => handleReviewNomination(n.id, 'reject')}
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
                  Plan:{' '}
                  <b>
                    {p.plan === 'budget_reset'
                      ? 'Reset Total Used 🔄'
                      : p.plan === 'pro_plus'
                        ? 'Premium+ (Election)'
                        : p.plan}
                  </b>{' '}
                  • UTR: <code>{p.utr}</code>
                </div>
                {p.status === 'pending' && (
                  <div className="admin-review-actions">
                    <button
                      type="button"
                      className="approve-btn"
                      onClick={() => handleReview(p.id, 'approve')}
                    >
                      <Check size={14} />{' '}
                      {p.plan === 'budget_reset' ? 'Approve & Reset Used' : 'Approve Plan'}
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
                <div className="muted-sub">
                  {c.email} • Refs: {c.referralCount || 0} ({c.referralCode || '—'})
                </div>
              </div>
              <select
                value={c.tier || (c.isProPlus ? 'pro_plus' : c.isPro ? 'pro' : 'free')}
                onChange={(e) => handleTierChange(c.id, e.target.value)}
                className="mini-select"
                aria-label={`Plan for ${c.name}`}
              >
                <option value="free">Free</option>
                <option value="pro">Pro</option>
                <option value="pro_plus">Premium+ 🗳️</option>
              </select>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
