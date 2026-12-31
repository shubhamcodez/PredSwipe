import React from 'react';
import {
  Volume2,
  VolumeX,
  ShieldCheck,
} from 'lucide-react';
import { AUTH_BRAND_LOGOS } from '../data/logoRegistry';
import { formatUsd } from '../utils/marketMath';

export default function TopBar({
  activeView = 'arena',
  onSelectView,
  sessionState,
  liveBalanceDollars,
  paperEquityDollars = 10000,
  openPositionsCount = 0,
  soundMuted = false,
  onToggleSound,
  onOpenConnectModal,
}) {
  const user = sessionState?.user || null;
  const kalshi = sessionState?.kalshi || {};
  const isDirectLive = Boolean(kalshi.direct_trading_enabled);
  const isKalshiOAuth = !isDirectLive && kalshi.connection_mode === 'kalshi_oauth';
  const envLabel = kalshi.trading_key?.env === 'demo' ? 'Demo' : 'Live';

  const isGoogleUser =
    user &&
    (String(user.auth_provider || '').startsWith('google') ||
      (user.email && user.email.includes('@')));

  const connectionLabel = isDirectLive
    ? `${envLabel} Kalshi`
    : isKalshiOAuth
      ? 'Kalshi OAuth Sync'
      : 'Paper Account';

  const displayedBalance =
    isDirectLive && liveBalanceDollars !== null && liveBalanceDollars !== undefined
      ? formatUsd(liveBalanceDollars)
      : formatUsd(paperEquityDollars);

  const navItems = [
    { id: 'arena', label: 'Swipe' },
    { id: 'categories', label: 'Markets' },
    { id: 'portfolio', label: 'Portfolio', badge: openPositionsCount },
    { id: 'dev', label: 'API' },
  ];

  return (
    <header className="ps-topbar">
      <div className="ps-header-row">
        {/* Clean Monochrome Brand */}
        <button
          type="button"
          className="ps-brand"
          onClick={() => onSelectView && onSelectView('arena')}
        >
          <div className="ps-brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 18 18" fill="none">
              <rect x="2.5" y="3.5" width="9.5" height="12" rx="2.2" stroke="currentColor" strokeWidth="1.7" opacity="0.45" />
              <rect x="6" y="2.2" width="9.5" height="12" rx="2.2" fill="#09090B" stroke="currentColor" strokeWidth="1.8" transform="rotate(6 10.75 8.2)" />
            </svg>
          </div>
          <span className="ps-brand-title">PredSwipe</span>
        </button>

        {/* Minimal Center Navigation */}
        <nav className="ps-desktop-nav" aria-label="Primary navigation">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`ps-nav-btn ${isActive ? 'active' : ''}`}
                onClick={() => onSelectView && onSelectView(item.id)}
              >
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="ps-nav-count tabular-nums">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account Balance + Connect Kalshi */}
        <div className="ps-header-actions">
          <button
            type="button"
            className="ps-balance-pill"
            onClick={onOpenConnectModal}
            title="Account & Kalshi connection"
          >
            <span
              className={`ps-mode-dot ${
                isDirectLive ? 'live' : isKalshiOAuth ? 'oauth' : 'paper'
              }`}
            />
            <span className="tabular-nums" style={{ fontSize: 13, fontWeight: 600 }}>
              {displayedBalance}
            </span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {connectionLabel}
            </span>
          </button>

          {isGoogleUser && (
            <button
              type="button"
              className="ps-icon-btn"
              onClick={onOpenConnectModal}
              title={`Signed in as ${user.name} (${user.email || 'Google'})`}
              style={{ width: 'auto', padding: '0 10px', gap: 6 }}
            >
              <img
                src={AUTH_BRAND_LOGOS.google.src}
                alt="Google"
                style={{ width: 14, height: 14 }}
              />
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: 'var(--text-primary)',
                  maxWidth: 86,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user.name?.split(' ')[0] || 'Account'}
              </span>
            </button>
          )}

          <button
            type="button"
            className="ps-icon-btn"
            onClick={onToggleSound}
            aria-label={soundMuted ? 'Unmute audio feedback' : 'Mute audio feedback'}
            title={soundMuted ? 'Audio muted' : 'Audio subtle ticks active'}
          >
            {soundMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <button
            type="button"
            className={`ps-connect-cta ${isDirectLive || isKalshiOAuth ? 'connected' : ''}`}
            onClick={onOpenConnectModal}
          >
            {isDirectLive ? (
              <>
                <ShieldCheck size={15} style={{ color: 'var(--yes)' }} />
                <span>Connected</span>
              </>
            ) : (
              <span>Connect Kalshi</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
