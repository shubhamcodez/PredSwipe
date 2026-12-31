import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  Layers,
  LayoutGrid,
  Briefcase,
  Code2,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Info,
} from 'lucide-react';

import TopBar from './components/TopBar';
import SwipeArena from './components/SwipeArena';
import CategorySelection from './components/CategorySelection';
import PortfolioView from './components/PortfolioView';
import DevPlatformView from './components/DevPlatformView';
import KalshiConnectModal from './components/KalshiConnectModal';
import Login from './components/Login';

import { CURATED_MARKETS, blendMarketsForDeck } from './data/curatedMarkets';
import {
  discoverMarkets,
  fetchSession,
  fetchBalance,
  placeOrder,
  setSessionToken,
  getSessionToken,
  getLegacySessionKeys,
} from './services/apiClient';
import {
  createDefaultPaperLedger,
  loadPaperLedger,
  savePaperLedger,
  executePaperTrade,
  valuatePaperLedger,
  closePaperPosition,
} from './utils/paperPortfolio';
import {
  isSoundMuted,
  toggleSoundMuted,
  playSwipeSound,
  triggerHaptic,
  loadEngagementState,
  saveEngagementState,
} from './utils/engagement';
import { formatUsd } from './utils/marketMath';
import './App.css';

function resolveActiveTabFromPath(pathname) {
  if (pathname.startsWith('/categories')) return 'categories';
  if (pathname.startsWith('/portfolio')) return 'portfolio';
  if (pathname.startsWith('/dev')) return 'dev';
  return 'arena';
}

function PredSwipeShell() {
  const location = useLocation();
  const navigate = useNavigate();

  const [liveMarkets, setLiveMarkets] = useState([]);
  const [isRefreshingMarkets, setIsRefreshingMarkets] = useState(false);
  const [activeCategory, setActiveCategory] = useState('trending');
  const [focusedTicker, setFocusedTicker] = useState('');

  // Session & Connection State (Vault + Legacy sessionStorage compatibility)
  const [sessionState, setSessionState] = useState(() => {
    const legacy = getLegacySessionKeys();
    if (legacy.kalshiApiKey && legacy.kalshiPrivateKey) {
      return {
        authenticated: true,
        sessionToken: getSessionToken() || null,
        user: {
          name: 'Kalshi Key Trader',
          email: '',
          auth_provider: 'kalshi_key',
        },
        legacyKeys: legacy,
        kalshi: {
          connected: true,
          connection_mode: 'trading_key',
          direct_trading_enabled: true,
          trading_key: {
            configured: true,
            api_key_masked: `${legacy.kalshiApiKey.slice(0, 8)}...`,
            key_algorithm: 'rsa',
            env: 'prod',
          },
        },
      };
    }
    return {
      authenticated: false,
      sessionToken: getSessionToken() || null,
      user: null,
      kalshi: {
        connected: false,
        connection_mode: 'none',
        direct_trading_enabled: false,
      },
    };
  });

  const [liveBalanceDollars, setLiveBalanceDollars] = useState(null);
  const [connectModalOpen, setConnectModalOpen] = useState(false);

  // Paper Book & Gamified Engagement State
  const [paperLedger, setPaperLedger] = useState(() => loadPaperLedger());
  const [engagement, setEngagement] = useState(() => loadEngagementState());
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((type, message) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Configure native mobile status bar on Capacitor iOS/Android
  useEffect(() => {
    try {
      if (Capacitor?.isNativePlatform?.()) {
        StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      }
    } catch {
      // Safe no-op on web/desktop
    }
  }, []);

  // Hydrate live Kalshi markets immediately on boot (Zero-Wall Instant Live Shell)
  const refreshMarkets = useCallback(async (forceRefresh = false) => {
    setIsRefreshingMarkets(true);
    try {
      const res = await discoverMarkets({ refresh: forceRefresh, limit: 300 });
      if (Array.isArray(res.markets) && res.markets.length > 0) {
        setLiveMarkets(res.markets);
      }
    } finally {
      setIsRefreshingMarkets(false);
    }
  }, []);

  useEffect(() => {
    refreshMarkets(false);
  }, [refreshMarkets]);

  // Hydrate server session & balance
  const hydrateSessionAndBalance = useCallback(
    async (explicitToken, celebratoryProvider = '') => {
      const sess = await fetchSession(explicitToken);
      if (sess.ok && sess.authenticated) {
        setSessionState((prev) => ({
          ...prev,
          ...sess,
        }));
        if (sess.kalshi?.direct_trading_enabled) {
          const bal = await fetchBalance({ sessionToken: sess.sessionToken });
          if (bal.ok && bal.balanceDollars !== null) {
            setLiveBalanceDollars(bal.balanceDollars);
          }
        }
        if (celebratoryProvider) {
          pushToast(
            'success',
            `Connected via ${celebratoryProvider.toUpperCase()} — encrypted session active.`
          );
        }
      }
    },
    [pushToast]
  );

  // Check initial session token + URL OAuth query params (`?auth_session=...&provider=...`)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const querySession = params.get('auth_session');
    const provider = params.get('provider') || '';
    const oauthError = params.get('oauth_error');

    if (oauthError) {
      pushToast('error', `OAuth notice: ${oauthError}`);
    }

    if (querySession) {
      setSessionToken(querySession);
      params.delete('auth_session');
      params.delete('provider');
      params.delete('oauth_error');
      const cleanQuery = params.toString();
      const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
      hydrateSessionAndBalance(querySession, provider || 'OAuth');
      return;
    }

    const existingToken = getSessionToken();
    if (existingToken) {
      hydrateSessionAndBalance(existingToken, '');
    }
  }, [hydrateSessionAndBalance, pushToast]);

  // Listen for popup `postMessage` (`type === 'PREDSWIPE_OAUTH_COMPLETE'`)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onMessage = (event) => {
      const payload = event?.data;
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'PREDSWIPE_OAUTH_COMPLETE') {
        if (payload.sessionToken) {
          setSessionToken(payload.sessionToken);
        }
        if (payload.session) {
          setSessionState((prev) => ({ ...prev, ...payload.session }));
        }
        setConnectModalOpen(false);
        hydrateSessionAndBalance(
          payload.sessionToken || getSessionToken(),
          payload.provider || 'OAuth'
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [hydrateSessionAndBalance]);

  // Refresh live balance when legacy keys or vaulted trading keys become active
  useEffect(() => {
    if (!sessionState?.kalshi?.direct_trading_enabled) {
      setLiveBalanceDollars(null);
      return;
    }
    fetchBalance({
      sessionToken: sessionState.sessionToken,
      kalshiApiKey: sessionState.legacyKeys?.kalshiApiKey,
      kalshiPrivateKey: sessionState.legacyKeys?.kalshiPrivateKey,
    }).then((res) => {
      if (res.ok && res.balanceDollars !== null) {
        setLiveBalanceDollars(res.balanceDollars);
      }
    });
  }, [sessionState]);

  const allMarketsBlended = useMemo(
    () => blendMarketsForDeck({ liveMarkets, category: 'trending' }),
    [liveMarkets]
  );

  const paperSummary = useMemo(
    () => valuatePaperLedger(paperLedger, allMarketsBlended),
    [paperLedger, allMarketsBlended]
  );

  const handleSessionUpdated = useCallback(
    (nextSession, meta) => {
      setSessionState((prev) => ({
        ...prev,
        ...nextSession,
        legacyKeys:
          meta?.kalshiApiKey && meta?.kalshiPrivateKey
            ? { kalshiApiKey: meta.kalshiApiKey, kalshiPrivateKey: meta.kalshiPrivateKey }
            : prev.legacyKeys,
      }));
      if (meta?.balanceDollars !== undefined && meta?.balanceDollars !== null) {
        setLiveBalanceDollars(meta.balanceDollars);
      }
    },
    []
  );

  // Unified Trade Execution (Live Kalshi API v2 when trading key active, else realistic Paper Ledger)
  const handleExecuteTrade = useCallback(
    async ({ market, side, metrics, orderMode, limitPriceCents }) => {
      const nextStreak = engagement.streak + 1;
      const nextXp = engagement.xp + 25 + Math.min(35, nextStreak * 5);
      const nextEngagement = {
        xp: nextXp,
        streak: nextStreak,
        bestStreak: Math.max(engagement.bestStreak, nextStreak),
        totalTrades: engagement.totalTrades + 1,
      };
      setEngagement(nextEngagement);
      saveEngagementState(nextEngagement);

      playSwipeSound(side);
      triggerHaptic(side === 'yes' ? 'medium' : 'light');

      const isDirectLive = Boolean(sessionState?.kalshi?.direct_trading_enabled);

      if (isDirectLive && market?.is_live_kalshi) {
        const orderRes = await placeOrder({
          ticker: market.ticker,
          side,
          count: metrics.contracts,
          order_mode: orderMode,
          limit_price_cents: orderMode === 'limit' ? limitPriceCents : undefined,
          env: sessionState?.kalshi?.trading_key?.env || 'prod',
          auth: {
            sessionToken: sessionState.sessionToken,
            kalshiApiKey: sessionState.legacyKeys?.kalshiApiKey,
            kalshiPrivateKey: sessionState.legacyKeys?.kalshiPrivateKey,
          },
        });

        if (orderRes.ok) {
          const orderObj = orderRes.data?.order || orderRes.data || {};
          const orderId = orderObj.order_id || orderObj.id || 'FILLED';
          pushToast(
            'success',
            `LIVE KALSHI ${side.toUpperCase()} • ${metrics.contracts}x ${market.ticker} @ ${metrics.effectivePriceCents}¢ (${String(orderId).slice(0, 10)})`
          );
          fetchBalance({
            sessionToken: sessionState.sessionToken,
            kalshiApiKey: sessionState.legacyKeys?.kalshiApiKey,
            kalshiPrivateKey: sessionState.legacyKeys?.kalshiPrivateKey,
          }).then((b) => {
            if (b.ok && b.balanceDollars !== null) setLiveBalanceDollars(b.balanceDollars);
          });
          return;
        }

        pushToast(
          'error',
          `Live order rejected (${orderRes.error}) — recorded in Paper Book instead.`
        );
      }

      // Paper Ledger Execution at live Kalshi ask
      const paperResult = executePaperTrade(paperLedger, {
        market,
        side,
        contracts: metrics.contracts,
        fillPriceCents: metrics.effectivePriceCents,
        mode: orderMode,
      });

      if (paperResult.ok) {
        setPaperLedger(paperResult.ledger);
        savePaperLedger(paperResult.ledger);
        pushToast(
          'success',
          `PAPER ${side.toUpperCase()} • ${paperResult.fill.contracts} cts @ ${paperResult.fill.priceCents}¢ (${formatUsd(
            paperResult.fill.totalCostCents / 100
          )} staked)`
        );
      } else {
        pushToast('error', paperResult.error);
      }
    },
    [engagement, sessionState, paperLedger, pushToast]
  );

  const handleClosePaperPos = useCallback(
    (posKey, markCents) => {
      const updated = closePaperPosition(paperLedger, posKey, markCents);
      setPaperLedger(updated);
      savePaperLedger(updated);
      pushToast('success', 'Closed paper position at live Kalshi midpoint.');
    },
    [paperLedger, pushToast]
  );

  const handleResetPaperBook = useCallback(() => {
    const fresh = createDefaultPaperLedger();
    setPaperLedger(fresh);
    savePaperLedger(fresh);
    pushToast('info', 'Paper trading book reset to $10,000.00.');
  }, [pushToast]);

  const activeView = resolveActiveTabFromPath(location.pathname);

  const navigateToView = useCallback(
    (viewId) => {
      if (viewId === 'categories') navigate('/categories');
      else if (viewId === 'portfolio') navigate('/portfolio');
      else if (viewId === 'dev') navigate('/dev');
      else navigate('/');
    },
    [navigate]
  );

  const handleJumpToTicker = useCallback(
    (market) => {
      if (!market) return;
      setActiveCategory('trending');
      setFocusedTicker(market.ticker);
      navigate('/');
    },
    [navigate]
  );

  const handleToggleMute = useCallback(() => {
    const muted = toggleSoundMuted();
    setSoundMutedState(muted);
  }, []);

  const arenaElement = (
    <SwipeArena
      liveMarkets={liveMarkets}
      activeCategory={activeCategory}
      onSelectCategory={(catId) => setActiveCategory(catId)}
      focusedTicker={focusedTicker}
      onClearFocusedTicker={() => setFocusedTicker('')}
      onExecuteTrade={handleExecuteTrade}
      onRefreshMarkets={() => refreshMarkets(true)}
      isRefreshing={isRefreshingMarkets}
      isModalOpen={connectModalOpen}
      sessionState={sessionState}
      paperSummary={paperSummary}
    />
  );

  return (
    <div className="ps-app">
      <TopBar
        activeView={activeView}
        onSelectView={navigateToView}
        sessionState={sessionState}
        liveBalanceDollars={liveBalanceDollars}
        paperEquityDollars={paperSummary.totalEquityDollars}
        openPositionsCount={paperSummary.positions.length}
        soundMuted={soundMuted}
        onToggleSound={handleToggleMute}
        onOpenConnectModal={() => setConnectModalOpen(true)}
      />

      <main className="ps-main">
        <Routes>
          <Route path="/" element={arenaElement} />
          <Route path="/swipe" element={arenaElement} />
          <Route
            path="/categories"
            element={
              <CategorySelection
                liveMarkets={liveMarkets}
                activeCategory={activeCategory}
                onCategorySelect={(cat) => {
                  const id = typeof cat === 'string' ? cat : cat?.id || 'trending';
                  setActiveCategory(id);
                  navigate('/swipe');
                }}
              />
            }
          />
          <Route
            path="/portfolio"
            element={
              <PortfolioView
                sessionState={sessionState}
                paperSummary={paperSummary}
                onClosePaperPosition={handleClosePaperPos}
                onResetPaperLedger={handleResetPaperBook}
                onOpenConnectModal={() => setConnectModalOpen(true)}
                onNotify={pushToast}
              />
            }
          />
          <Route
            path="/dev"
            element={
              <DevPlatformView
                markets={allMarketsBlended}
                onNotify={pushToast}
              />
            }
          />
          <Route
            path="/login"
            element={
              <Login
                sessionState={sessionState}
                onSessionUpdated={handleSessionUpdated}
                onClose={() => navigate('/')}
                onNotify={pushToast}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Mobile Native Bottom Tab Bar (`< 900px`) */}
      <nav className="ps-mobile-tabbar" aria-label="Mobile navigation">
        <button
          type="button"
          className={`ps-mobile-tab ${activeView === 'arena' ? 'active' : ''}`}
          onClick={() => navigateToView('arena')}
        >
          <Layers size={18} />
          <span>Swipe</span>
        </button>
        <button
          type="button"
          className={`ps-mobile-tab ${activeView === 'categories' ? 'active' : ''}`}
          onClick={() => navigateToView('categories')}
        >
          <LayoutGrid size={18} />
          <span>Markets</span>
        </button>
        <button
          type="button"
          className={`ps-mobile-tab ${activeView === 'portfolio' ? 'active' : ''}`}
          onClick={() => navigateToView('portfolio')}
        >
          <Briefcase size={18} />
          <span>Portfolio</span>
        </button>
        <button
          type="button"
          className={`ps-mobile-tab ${activeView === 'dev' ? 'active' : ''}`}
          onClick={() => navigateToView('dev')}
        >
          <Code2 size={18} />
          <span>API</span>
        </button>
        <button
          type="button"
          className="ps-mobile-tab"
          onClick={() => setConnectModalOpen(true)}
        >
          <KeyRound size={18} />
          <span>Account</span>
        </button>
      </nav>

      {/* Easier Kalshi Connection Modal */}
      <KalshiConnectModal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        sessionState={sessionState}
        onSessionUpdated={handleSessionUpdated}
        onNotify={pushToast}
      />

      {/* Execution & OAuth Toasts */}
      <div className="ps-toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`ps-toast ${t.type}`}>
            {t.type === 'success' ? (
              <CheckCircle2 size={18} style={{ color: 'var(--yes-bright)', flexShrink: 0 }} />
            ) : t.type === 'error' ? (
              <AlertCircle size={18} style={{ color: 'var(--no-bright)', flexShrink: 0 }} />
            ) : (
              <Info size={18} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const isFileProtocol =
    typeof window !== 'undefined' && window.location?.protocol === 'file:';
  const RouterImpl = isFileProtocol ? HashRouter : BrowserRouter;

  return (
    <RouterImpl future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PredSwipeShell />
    </RouterImpl>
  );
}
