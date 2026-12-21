import React from 'react';

export function BroCheckLogo({
  size = 40,
  showText = true,
  isPro = false,
  animateClap = false,
  stacked = false,
}) {
  return (
    <div className={`bc-logo-wrap ${stacked ? 'stacked' : ''} ${animateClap ? 'is-animating' : ''}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 512 512"
        fill="none"
        className={`bc-logo-svg ${animateClap ? 'bc-logo-pulse' : ''}`}
        aria-label="BroCheck Two Friends Clapping Logo"
      >
        <defs>
          <linearGradient id="bcBg" x1="36" y1="24" x2="476" y2="488" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#191E2E" />
            <stop offset="55%" stopColor="#0C1019" />
            <stop offset="100%" stopColor="#07090E" />
          </linearGradient>
          <linearGradient id="bcRim" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C8FF3D" stopOpacity="0.88" />
            <stop offset="50%" stopColor="#22C55E" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.88" />
          </linearGradient>
          <radialGradient
            id="bcClapGlow"
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(256 178) scale(170)"
          >
            <stop offset="0%" stopColor="#C8FF3D" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#8B5CF6" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#07090E" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="bcBroLeft" x1="100" y1="145" x2="248" y2="390" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DCFF6B" />
            <stop offset="55%" stopColor="#4ADE80" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <linearGradient id="bcBroRight" x1="412" y1="145" x2="264" y2="390" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F3E8FF" />
            <stop offset="50%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#6D28D9" />
          </linearGradient>
          <linearGradient id="bcSpark" x1="210" y1="88" x2="302" y2="155" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#C8FF3D" />
          </linearGradient>
        </defs>

        <rect x="16" y="16" width="480" height="480" rx="116" fill="url(#bcBg)" />
        <rect x="16" y="16" width="480" height="480" rx="116" fill="url(#bcClapGlow)" />
        <rect x="20" y="20" width="472" height="472" rx="112" stroke="url(#bcRim)" strokeWidth="6" />

        {/* Clap Impact Rays */}
        <g className={animateClap ? 'bc-clap-sparks' : ''}>
          <g stroke="url(#bcSpark)" strokeWidth="14" strokeLinecap="round">
            <path d="M256 84V118" />
            <path d="M202 102L222 128" />
            <path d="M310 102L290 128" />
          </g>
          <circle cx="256" cy="176" r="28" fill="#FEF08A" fillOpacity="0.32" />
          <path d="M256 146V198" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" strokeOpacity="0.9" />
        </g>

        {/* Left Friend */}
        <g className={animateClap ? 'bc-clap-left' : ''}>
          <circle cx="154" cy="202" r="35" fill="url(#bcBroLeft)" />
          <path
            d="M96 368C96 300 130 256 178 256C202 256 218 272 214 300L202 372C200 384 190 392 178 392H118C105 392 96 382 96 368Z"
            fill="url(#bcBroLeft)"
          />
          <path
            d="M186 276C212 246 230 216 244 180"
            stroke="url(#bcBroLeft)"
            strokeWidth="34"
            strokeLinecap="round"
          />
          <rect x="234" y="148" width="22" height="48" rx="11" transform="rotate(14 245 172)" fill="#D9FF5B" />
        </g>

        {/* Right Friend */}
        <g className={animateClap ? 'bc-clap-right' : ''}>
          <circle cx="358" cy="202" r="35" fill="url(#bcBroRight)" />
          <path
            d="M416 368C416 300 382 256 334 256C310 256 294 272 298 300L310 372C312 384 322 392 334 392H394C407 392 416 382 416 368Z"
            fill="url(#bcBroRight)"
          />
          <path
            d="M326 276C300 246 282 216 268 180"
            stroke="url(#bcBroRight)"
            strokeWidth="34"
            strokeLinecap="round"
          />
          <rect x="256" y="148" width="22" height="48" rx="11" transform="rotate(-14 267 172)" fill="#E9D5FF" />
        </g>

        {/* Unity Arc */}
        <path d="M148 416C205 446 307 446 364 416" stroke="url(#bcRim)" strokeWidth="12" strokeLinecap="round" />
      </svg>

      {showText && (
        <div className="bc-wordmark">
          <span className={`bc-brand-text ${animateClap ? 'bc-brand-blink' : ''}`}>
            Bro<span className="bc-brand-accent">Check</span>
          </span>
          {isPro && <span className="bc-pro-pill">PRO</span>}
        </div>
      )}
    </div>
  );
}
