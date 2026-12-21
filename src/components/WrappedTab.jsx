import React, { useMemo } from 'react';
import { Download, Crown, Gift, PlayCircle, Copy, Sparkles, Vote, Users, Share2, ExternalLink } from 'lucide-react';
import { CATEGORIES, getWrappedPersona } from '../data/roastEngine';
import { api } from '../data/api';
import { formatINR } from '../data/storage';
import { BroCheckLogo } from './BroCheckLogo';

export function WrappedTab({
  authUser,
  profile,
  settings,
  affiliateDeals = [],
  expenses,
  onOpenCheckout,
  onUnlockAdPreview,
  showToast,
}) {
  const totalSpent = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [expenses]
  );

  const topCategory = useMemo(() => {
    const totals = {};
    expenses.forEach((e) => {
      totals[e.category] = (totals[e.category] || 0) + Number(e.amount || 0);
    });
    const bestId = Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] || 'chai';
    const cat = CATEGORIES.find((c) => c.id === bestId) || CATEGORIES[0];
    return { ...cat, amount: totals[bestId] || 0 };
  }, [expenses]);

  const persona = useMemo(() => getWrappedPersona(expenses), [expenses]);

  function downloadWrappedCard() {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 900, 1200);
    grad.addColorStop(0, '#131827');
    grad.addColorStop(0.5, '#090C14');
    grad.addColorStop(1, '#1A112E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 1200);

    ctx.fillStyle = 'rgba(200, 255, 61, 0.14)';
    ctx.beginPath();
    ctx.arc(180, 220, 260, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(139, 92, 246, 0.18)';
    ctx.beginPath();
    ctx.arc(740, 960, 280, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#C8FF3D';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('BROCHECK WRAPPED • 2026', 72, 110);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(`${profile.name}'s Kharcha Report`, 72, 195);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(72, 260, 756, 220);
    ctx.fillStyle = '#C8FF3D';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(persona.title, 104, 345);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '28px sans-serif';
    ctx.fillText(persona.subtitle, 104, 410);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '28px sans-serif';
    ctx.fillText('TOTAL SPENT THIS MONTH', 72, 580);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 88px sans-serif';
    ctx.fillText(formatINR(totalSpent), 72, 675);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '28px sans-serif';
    ctx.fillText('BIGGEST MONEY PIT', 72, 790);
    ctx.fillStyle = '#A78BFA';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(`${topCategory.emoji} ${topCategory.label} (${formatINR(topCategory.amount)})`, 72, 855);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '28px sans-serif';
    ctx.fillText('SAVINGS STREAK', 72, 965);
    ctx.fillStyle = '#4ADE80';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(`🔥 ${profile.streakDays} Days Strong`, 72, 1030);

    if (!profile.isPro) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '24px sans-serif';
      ctx.fillText('Made with BroCheck App • Track Smart, Roast Hard', 72, 1135);
    }

    const link = document.createElement('a');
    link.download = `brocheck-wrapped-${profile.name.toLowerCase()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Wrapped Story Card downloaded! Share on Insta 🚀');
  }

  function handleCopyCode(brand, code) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    showToast(`${brand} code "${code}" copied!`);
  }

  function handleGrabDeal(deal) {
    api.trackDealClick(deal.id).catch(() => {});
    window.open(deal.url, '_blank', 'noreferrer');
  }

  function handleOpenSponsor() {
    const sp = settings?.sponsorBanner;
    if (!sp?.url) return;
    api.trackSponsorClick().catch(() => {});
    window.open(sp.url, '_blank', 'noreferrer');
  }

  return (
    <div className="tab-content">
      {/* Viral Shareable Wrapped Card */}
      <section className="wrapped-poster">
        <div className="wrapped-top">
          <BroCheckLogo size={34} showText={true} isPro={profile.isPro} />
          <span className="wrapped-pill">WRAPPED</span>
        </div>

        <div className="wrapped-persona">
          <span className="eyebrow">{profile.name.toUpperCase()} KA VIBE</span>
          <h2>{persona.title}</h2>
          <p>{persona.subtitle}</p>
        </div>

        <div className="wrapped-metrics">
          <div className="w-metric">
            <span>Total Kharcha</span>
            <strong>{formatINR(totalSpent)}</strong>
          </div>
          <div className="w-metric">
            <span>Top Money Pit</span>
            <strong>
              {topCategory.emoji} {formatINR(topCategory.amount)}
            </strong>
          </div>
        </div>

        <button type="button" className="primary-cta" onClick={downloadWrappedCard}>
          <Download size={16} /> Download Story Card (PNG)
        </button>
      </section>

      {/* Refer 3 Friends = 7 Days Free Pro */}
      <section className="pro-card">
        <div className="pro-head">
          <div className="pro-badge">
            <Users size={15} /> Refer 3 Friends = 7 Days Pro
          </div>
          <span className="pro-price">{(authUser?.referralCount || 0) % 3}/3 Joined</span>
        </div>
        <p className="muted-sub" style={{ marginBottom: 10 }}>
          Apne 3 college friends ko invite karo — jaise hi 3 dost account banayenge, aapko <b>7 Days Shark Tank Pro</b> free milega!
        </p>

        <div className="progress-track" style={{ marginBottom: 10 }}>
          <div
            className="progress-fill"
            style={{
              width: `${Math.min(100, (((authUser?.referralCount || 0) % 3) / 3) * 100 || (authUser?.referralCount >= 3 ? 100 : 0))}%`,
            }}
          />
        </div>

        <div className="election-share-row" style={{ marginTop: 0 }}>
          <div className="join-code-badge">
            Your Code: <code>{authUser?.referralCode || 'BRO-USER'}</code>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="mini-action copy"
              onClick={() => {
                const code = authUser?.referralCode || '';
                if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
                showToast(`Referral code "${code}" copied!`);
              }}
            >
              <Copy size={13} /> Copy
            </button>
            <button
              type="button"
              className="mini-action wa"
              onClick={() => {
                const code = authUser?.referralCode || '';
                const link = `${window.location.origin}/?ref=${code}`;
                const msg = `Yo bro 👋 BroCheck app try kar — daily chai/Zomato kharcha roast karta hai aur CR voting bhi hai!\nMera Referral Code *${code}* use karke account bana le:\n${link}`;
                window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noreferrer');
              }}
            >
              <Share2 size={13} /> Invite
            </button>
          </div>
        </div>

        {authUser?.tempProActive && authUser?.proExpiresAt && (
          <div className="vote-receipt-banner" style={{ marginTop: 10 }}>
            <Sparkles size={14} />
            <span>
              🎉 7-Day Referral Pro Active! (Valid till{' '}
              {new Date(authUser.proExpiresAt).toLocaleDateString('en-IN')})
            </span>
          </div>
        )}
      </section>

      {/* Premium+ Election Hosting Plan (₹499) */}
      <section className="pro-plus-card">
        <div className="pro-head">
          <div className="pro-badge" style={{ color: '#ddd6fe' }}>
            <Vote size={15} /> BroCheck PREMIUM+
          </div>
          <span className="pro-price">{formatINR(settings.proPlusPrice || 499)}</span>
        </div>
        <h3>Host School &amp; College Elections 🗳️</h3>
        <ul className="pro-perks">
          <li>🛡️ 1 Mobile + 1 Login = Strictly 1 Vote (Zero Fake Votes)</li>
          <li>🔗 Unique Join Code &amp; WhatsApp Invite Link</li>
          <li>📊 Live Candidate Results + All Pro Features Included</li>
        </ul>
        <button type="button" className="primary-cta" onClick={() => onOpenCheckout('pro_plus')}>
          <Sparkles size={15} />
          {profile.isProPlus
            ? 'Premium+ Active ✅ (Host in Vote Tab)'
            : `Unlock Premium+ (${formatINR(settings.proPlusPrice || 499)} UPI)`}
        </button>
      </section>

      {/* BroCheck Pro (₹29) */}
      <section className="pro-card">
        <div className="pro-head">
          <div className="pro-badge">
            <Crown size={15} /> BroCheck PRO
          </div>
          <span className="pro-price">{formatINR(settings.proPriceMonthly)} / month</span>
        </div>
        <h3>Unlock Shark Tank Mode &amp; HD Wrapped</h3>
        <ul className="pro-perks">
          <li>🦈 Brutal Shark Tank AI Roasts</li>
          <li>♾️ Unlimited Friend Split Groups</li>
          <li>✨ Watermark-Free Insta Story Wrapped</li>
        </ul>

        <div className="pro-cta-row">
          <button type="button" className="secondary-cta" onClick={() => onOpenCheckout('monthly')}>
            <Sparkles size={15} />
            {profile.isPro ? 'Pro Active ✅ (View Pass)' : `Get Pro (${formatINR(settings.proPriceMonthly)} UPI)`}
          </button>
          {!profile.isPro && !profile.adPreviewUnlocked && (
            <button type="button" className="secondary-cta" onClick={onUnlockAdPreview}>
              <PlayCircle size={15} /> Watch Ad = Free Shark Mode Preview
            </button>
          )}
        </div>
      </section>

      {/* Campus Sponsor Banner (if enabled in Admin) */}
      {settings?.sponsorBanner?.enabled && settings?.sponsorBanner?.title && settings?.sponsorBanner?.url && (
        <section className="sponsor-banner-card">
          <div className="sponsor-meta">
            <span className="sponsor-tag">{settings.sponsorBanner.tag || 'CAMPUS SPONSOR'}</span>
            <strong>{settings.sponsorBanner.title}</strong>
            {settings.sponsorBanner.subtitle && <p>{settings.sponsorBanner.subtitle}</p>}
          </div>
          <button type="button" className="primary-cta compact" onClick={handleOpenSponsor}>
            {settings.sponsorBanner.ctaText || 'Check Offer'} <ExternalLink size={13} />
          </button>
        </section>
      )}

      {/* Student Affiliate Deals */}
      <section className="section-block">
        <div className="section-head">
          <h3>
            <Gift size={16} className="lime-icon" /> Student Deals &amp; Cashback
          </h3>
          <span className="muted-tag">Affiliate Deals</span>
        </div>

        {affiliateDeals.length === 0 ? (
          <div className="empty-card">
            Abhi koi verified affiliate deal live nahi hai. Admin panel se EarnKaro, Cuelinks ya Amazon partner links add hone par yahan dikhenge!
          </div>
        ) : (
          <div className="deals-list">
            {affiliateDeals.map((d) => (
              <div key={d.id} className="deal-card">
                <div style={{ flex: 1 }}>
                  <div className="deal-top">
                    <strong>{d.brand}</strong>
                    <span className="deal-badge">{d.badge}</span>
                  </div>
                  <p className="deal-offer">{d.offer}</p>
                </div>
                <div className="deal-actions-row">
                  {d.code && (
                    <button
                      type="button"
                      className="code-btn"
                      onClick={() => handleCopyCode(d.brand, d.code)}
                    >
                      <Copy size={13} /> {d.code}
                    </button>
                  )}
                  <button
                    type="button"
                    className="grab-deal-btn"
                    onClick={() => handleGrabDeal(d)}
                  >
                    Grab Deal <ExternalLink size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
