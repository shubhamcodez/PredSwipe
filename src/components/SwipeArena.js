import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import {
  Search,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Check,
  X,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CATEGORY_VISUALS,
  CORE_CATEGORIES,
  resolveEventLogos,
} from '../data/logoRegistry';
import { blendMarketsForDeck } from '../data/curatedMarkets';
import {
  deriveMarketPrices,
  computeOrderMetrics,
  generateProbabilitySparkline,
  buildSparklineGeometry,
  buildKalshiCheckoutUrl,
  formatCompactNumber,
  formatUsd,
  formatCountdown,
} from '../utils/marketMath';
import { fetchOrderbook } from '../services/apiClient';
import { playCardTick } from '../utils/engagement';

const STAKE_PRESETS = [1, 5, 10, 25, 100];
const RAIL_CATEGORY_ORDER = ['trending', ...CORE_CATEGORIES, 'random'];

function buildSyntheticOrderbook(prices) {
  return {
    yes_levels: [
      { price: prices.yesBid, quantity: 420 },
      { price: Math.max(1, prices.yesBid - 1), quantity: 780 },
      { price: Math.max(1, prices.yesBid - 2), quantity: 1240 },
    ],
    no_levels: [
      { price: prices.noBid, quantity: 390 },
      { price: Math.max(1, prices.noBid - 1), quantity: 690 },
      { price: Math.max(1, prices.noBid - 2), quantity: 1120 },
    ],
    spread: prices.spreadCents,
  };
}

export default function SwipeArena({
  liveMarkets = [],
  activeCategory = 'trending',
  onSelectCategory,
  focusedTicker = '',
  onClearFocusedTicker,
  onExecuteTrade,
  onRefreshMarkets,
  isRefreshing = false,
  isModalOpen = false,
  sessionState,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [historyStack, setHistoryStack] = useState([]);
  const [stakeDollars, setStakeDollars] = useState(10);
  const [orderMode, setOrderMode] = useState('market');
  const [limitPriceCents, setLimitPriceCents] = useState(55);
  const [bookSheetOpen, setBookSheetOpen] = useState(false);
  const [orderbook, setOrderbook] = useState(null);
  const [orderbookLoading, setOrderbookLoading] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Physical Tinder card motion values
  const dragX = useMotionValue(0);
  const cardRotate = useTransform(dragX, [-260, 0, 260], [-14, 0, 14]);
  const yesStampOpacity = useTransform(dragX, [24, 105], [0, 1]);
  const noStampOpacity = useTransform(dragX, [-105, -24], [1, 0]);
  const nextCardScale = useTransform(dragX, [-180, 0, 180], [0.99, 0.955, 0.99]);
  const nextCardY = useTransform(dragX, [-180, 0, 180], [2, 12, 2]);

  const deck = useMemo(
    () =>
      blendMarketsForDeck({
        liveMarkets,
        category: activeCategory,
        searchQuery,
      }),
    [liveMarkets, activeCategory, searchQuery]
  );

  useEffect(() => {
    setCurrentIndex(0);
    setHistoryStack([]);
    dragX.set(0);
  }, [activeCategory, searchQuery, dragX]);

  useEffect(() => {
    if (!focusedTicker || !deck.length) return;
    const idx = deck.findIndex((m) => m.ticker === focusedTicker);
    if (idx >= 0) {
      setCurrentIndex(idx);
      dragX.set(0);
      if (onClearFocusedTicker) onClearFocusedTicker();
    }
  }, [focusedTicker, deck, dragX, onClearFocusedTicker]);

  const currentMarket = deck[currentIndex] || null;
  const nextCard1 = deck[currentIndex + 1] || null;
  const nextCard2 = deck[currentIndex + 2] || null;

  const prices = useMemo(() => deriveMarketPrices(currentMarket), [currentMarket]);
  const nextCardLogos = useMemo(
    () => (nextCard1 ? resolveEventLogos(nextCard1) : null),
    [nextCard1]
  );

  useEffect(() => {
    if (currentMarket) {
      setLimitPriceCents(prices.yesAsk);
    }
    dragX.set(0);
  }, [currentMarket?.ticker, prices.yesAsk, dragX, currentMarket]);

  // Fetch live `/api/orderbook` when Orderbook sheet opens or card changes
  useEffect(() => {
    if (!currentMarket?.ticker) {
      setOrderbook(null);
      return undefined;
    }
    let cancelled = false;
    setOrderbookLoading(true);

    fetchOrderbook(currentMarket.ticker)
      .then((res) => {
        if (cancelled) return;
        if (
          res.ok &&
          ((res.yes_levels && res.yes_levels.length) ||
            (res.no_levels && res.no_levels.length))
        ) {
          setOrderbook(res);
        } else {
          setOrderbook(buildSyntheticOrderbook(deriveMarketPrices(currentMarket)));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOrderbook(buildSyntheticOrderbook(deriveMarketPrices(currentMarket)));
        }
      })
      .finally(() => {
        if (!cancelled) setOrderbookLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentMarket]);

  const yesMetrics = useMemo(
    () =>
      computeOrderMetrics({
        side: 'yes',
        priceCents: prices.yesAsk,
        stakeDollars,
        mode: orderMode,
        limitPriceCents: orderMode === 'limit' ? limitPriceCents : undefined,
      }),
    [prices.yesAsk, stakeDollars, orderMode, limitPriceCents]
  );

  const noMetrics = useMemo(
    () =>
      computeOrderMetrics({
        side: 'no',
        priceCents: prices.noAsk,
        stakeDollars,
        mode: orderMode,
        limitPriceCents: orderMode === 'limit' ? 100 - limitPriceCents : undefined,
      }),
    [prices.noAsk, stakeDollars, orderMode, limitPriceCents]
  );

  const sparklineGeometry = useMemo(() => {
    const series = generateProbabilitySparkline(currentMarket, 24);
    return buildSparklineGeometry(series, 220, 38, 3);
  }, [currentMarket]);

  const logos = useMemo(() => resolveEventLogos(currentMarket), [currentMarket]);
  const kalshiUrl = useMemo(() => buildKalshiCheckoutUrl(currentMarket), [currentMarket]);

  const commitSwipe = useCallback(
    async (side, animateThrow = false) => {
      if (!currentMarket || isSubmittingOrder) return;
      setIsSubmittingOrder(true);

      const chosenMetrics = side === 'no' ? noMetrics : yesMetrics;
      const marketSnapshot = currentMarket;
      const prevIdx = currentIndex;

      if (animateThrow) {
        const targetX = side === 'yes' ? 420 : -420;
        try {
          await animate(dragX, targetX, { duration: 0.18, ease: [0.32, 0.72, 0, 1] });
        } catch {
          // Safe fallback in jsdom
        }
      }

      setHistoryStack((prev) => [
        ...prev.slice(-19),
        { index: prevIdx, side, ticker: marketSnapshot.ticker },
      ]);
      setCurrentIndex((prev) => prev + 1);
      dragX.set(0);

      try {
        if (onExecuteTrade) {
          await onExecuteTrade({
            market: marketSnapshot,
            side,
            metrics: chosenMetrics,
            orderMode,
            limitPriceCents: chosenMetrics.effectivePriceCents,
          });
        }
      } finally {
        setIsSubmittingOrder(false);
      }
    },
    [
      currentMarket,
      isSubmittingOrder,
      noMetrics,
      yesMetrics,
      currentIndex,
      dragX,
      onExecuteTrade,
      orderMode,
    ]
  );

  const handleSkip = useCallback(() => {
    if (!currentMarket) return;
    playCardTick();
    setHistoryStack((prev) => [
      ...prev.slice(-19),
      { index: currentIndex, side: 'skip', ticker: currentMarket.ticker },
    ]);
    setCurrentIndex((prev) => prev + 1);
    dragX.set(0);
  }, [currentMarket, currentIndex, dragX]);

  const handleUndo = useCallback(() => {
    if (historyStack.length === 0) return;
    playCardTick();
    const last = historyStack[historyStack.length - 1];
    setHistoryStack((prev) => prev.slice(0, -1));
    setCurrentIndex(last.index);
    dragX.set(0);
  }, [historyStack, dragX]);

  // Keyboard controls: <- Buy NO, -> Buy YES, Space Pass, U Rewind, 1-5 Stake
  useEffect(() => {
    const onKeyDown = (e) => {
      if (isModalOpen || bookSheetOpen) {
        if (e.key === 'Escape') setBookSheetOpen(false);
        return;
      }
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitSwipe('no', true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        commitSwipe('yes', true);
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        handleUndo();
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        const preset = STAKE_PRESETS[Number(e.key) - 1];
        if (preset) {
          playCardTick();
          setStakeDollars(preset);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, bookSheetOpen, commitSwipe, handleSkip, handleUndo]);

  const handleDragEnd = (_, info) => {
    const offset = info.offset.x;
    const velocity = info.velocity.x;
    if (offset > 105 || velocity > 500) {
      commitSwipe('yes', true);
    } else if (offset < -105 || velocity < -500) {
      commitSwipe('no', true);
    } else {
      animate(dragX, 0, { type: 'spring', stiffness: 420, damping: 30 });
    }
  };

  const isDirectLive = Boolean(sessionState?.kalshi?.direct_trading_enabled);
  const yesDepthLevels = (orderbook?.yes_levels || []).slice(0, 4);
  const noDepthLevels = (orderbook?.no_levels || []).slice(0, 4);
  const maxDepthQty = Math.max(
    100,
    ...yesDepthLevels.map((l) => Number(l.quantity) || 0),
    ...noDepthLevels.map((l) => Number(l.quantity) || 0)
  );

  return (
    <section className="ps-swipe-shell" aria-label="Swipe to Trade">
      {/* Compact Category Strip + Optional Search */}
      <div className="ps-filter-bar">
        <div className="ps-category-rail" role="tablist" aria-label="Market categories">
          {RAIL_CATEGORY_ORDER.map((catId) => {
            const visual = CATEGORY_VISUALS[catId];
            if (!visual) return null;
            const isActive = activeCategory === catId;
            const displayLabel = catId === 'trending' ? 'For You' : catId === 'random' ? 'Mix' : visual.name;
            return (
              <button
                key={catId}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`ps-cat-pill ${isActive ? 'active' : ''}`}
                onClick={() => onSelectCategory && onSelectCategory(catId)}
              >
                <span>{displayLabel}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="ps-icon-btn"
          onClick={() => setSearchOpen((v) => !v)}
          aria-label="Filter markets"
          title="Search markets"
          style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 999 }}
        >
          <Search size={14} />
        </button>

        <button
          type="button"
          className="ps-icon-btn"
          onClick={() => onRefreshMarkets && onRefreshMarkets()}
          aria-label="Refresh live Kalshi markets"
          title="Refresh live Kalshi markets"
          style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 999 }}
        >
          <RefreshCw
            size={14}
            style={{ animation: isRefreshing ? 'spin 1s linear infinite' : 'none' }}
          />
        </button>
      </div>

      {searchOpen && (
        <div style={{ width: '100%', maxWidth: 428 }}>
          <input
            type="search"
            className="ps-input"
            placeholder="Search team, ticker, Bitcoin, Fed..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filter prediction markets"
            autoFocus
          />
        </div>
      )}

      {/* Centered Single-Deck Tinder Stage */}
      <div className="ps-tinder-stage">
        {!currentMarket ? (
          <div
            className="ps-panel"
            style={{
              width: '100%',
              minHeight: 420,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: 14,
            }}
          >
            <h2 className="font-display" style={{ fontSize: 20, fontWeight: 600 }}>
              End of Deck
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, maxWidth: 300 }}>
              You have reviewed all active contracts in this sector.
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="ps-btn-primary"
                onClick={() => {
                  setCurrentIndex(0);
                  setSearchQuery('');
                }}
              >
                Start Over
              </button>
              <button
                type="button"
                className="ps-btn-secondary"
                onClick={() => onSelectCategory && onSelectCategory('trending')}
              >
                All Markets
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Physical 3-Card Tinder Stack */}
            <div className="ps-card-stack">
              {nextCard2 && (
                <div
                  className="ps-swipe-card-bg"
                  style={{
                    transform: 'translateY(22px) scale(0.91)',
                    opacity: 0.45,
                  }}
                />
              )}

              {nextCard1 && (
                <motion.div
                  className="ps-swipe-card-bg"
                  style={{
                    scale: nextCardScale,
                    y: nextCardY,
                    opacity: 0.82,
                  }}
                >
                  <div style={{ opacity: 0.35 }}>
                    <div className="ps-sector-tag">
                      {nextCardLogos?.badgeText || nextCard1.category}
                    </div>
                    <div
                      style={{
                        marginTop: 12,
                        fontSize: 18,
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {nextCard1.title || nextCard1.question}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Active Top Tinder Card */}
              <motion.article
                key={currentMarket.ticker}
                className="ps-swipe-card"
                data-testid="active-market-card"
                style={{ x: dragX, rotate: cardRotate }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.9}
                onDragEnd={handleDragEnd}
                initial={{ opacity: 0.92, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              >
                {/* Tinder Angled Rubber Stamps on Drag */}
                <motion.div className="ps-stamp yes" style={{ opacity: yesStampOpacity }}>
                  YES · {prices.yesAsk}¢
                </motion.div>
                <motion.div className="ps-stamp no" style={{ opacity: noStampOpacity }}>
                  NO · {prices.noAsk}¢
                </motion.div>

                {/* Top Meta Row */}
                <div className="ps-card-meta">
                  <div className="ps-meta-left">
                    <span className="ps-sector-tag">{logos.badgeText}</span>
                    <span className="ps-live-pill">
                      <span
                        className="ps-mode-dot live"
                        style={{
                          width: 5,
                          height: 5,
                          background: currentMarket.is_live_kalshi ? 'var(--yes)' : '#71717a',
                        }}
                      />
                      <span>{currentMarket.is_live_kalshi ? 'LIVE KALSHI v2' : 'KALSHI CONTRACT'}</span>
                    </span>
                  </div>

                  <span className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {formatCountdown(currentMarket.close_time)}
                  </span>
                </div>

                {/* Crest / Matchup Stage */}
                <div className="ps-crest-stage">
                  {logos.isMatchup && logos.secondaryLogo ? (
                    <>
                      <div className="ps-crest-team">
                        <div className="ps-crest-orb">
                          <img src={logos.primarySrc} alt={logos.primaryLogo.label} />
                        </div>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                          {logos.primaryLogo.shortLabel}
                        </span>
                      </div>

                      <div className="ps-vs-divider">
                        <img
                          src={logos.leagueSrc}
                          alt={logos.leagueLogo.label}
                          style={{ width: 20, height: 20, objectFit: 'contain', opacity: 0.85 }}
                        />
                        <span>VS</span>
                      </div>

                      <div className="ps-crest-team">
                        <div className="ps-crest-orb">
                          <img src={logos.secondarySrc} alt={logos.secondaryLogo.label} />
                        </div>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                          {logos.secondaryLogo.shortLabel}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div className="ps-crest-orb" style={{ width: 54, height: 54 }}>
                          <img src={logos.primarySrc} alt={logos.primaryLogo.label} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14.5 }}>
                            {logos.primaryLogo.label}
                          </div>
                          <div className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            {currentMarket.ticker}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {prices.midCents}%
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>chance</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Editorial Question */}
                <div>
                  <h2 className="ps-card-headline">
                    {currentMarket.title || currentMarket.question}
                  </h2>
                  {currentMarket.subtitle && (
                    <p className="ps-card-subtitle">{currentMarket.subtitle}</p>
                  )}
                </div>

                {/* Minimal Implied Probability & Trend Line */}
                <div className="ps-prob-strip">
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Implied Odds</div>
                    <div className="tabular-nums" style={{ display: 'flex', alignItems: 'baseline', gap: 7, marginTop: 2 }}>
                      <span style={{ fontSize: 18, fontWeight: 700 }}>
                        {prices.midCents}%
                      </span>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 500,
                          color: sparklineGeometry.deltaCents >= 0 ? 'var(--yes)' : 'var(--no)',
                        }}
                      >
                        {sparklineGeometry.deltaCents >= 0 ? '+' : ''}
                        {sparklineGeometry.deltaCents}¢
                      </span>
                    </div>
                  </div>

                  <svg
                    viewBox="0 0 220 38"
                    width="156"
                    height="36"
                    role="img"
                    aria-label={`Implied probability ${prices.midCents}%`}
                  >
                    <path
                      d={sparklineGeometry.linePath}
                      fill="none"
                      stroke={sparklineGeometry.deltaCents >= 0 ? '#00C805' : '#FF3B30'}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                    {sparklineGeometry.lastPoint && (
                      <circle
                        cx={sparklineGeometry.lastPoint.x}
                        cy={sparklineGeometry.lastPoint.y}
                        r="3"
                        fill={sparklineGeometry.deltaCents >= 0 ? '#00C805' : '#FF3B30'}
                      />
                    )}
                  </svg>
                </div>

                {/* Left / Right Swipe Trade Payoff Preview */}
                <div className="ps-payoff-row">
                  <button
                    type="button"
                    className="ps-payoff-tile no"
                    onClick={() => commitSwipe('no', true)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600 }}>
                      <span style={{ color: 'var(--no)' }}>← Swipe NO</span>
                      <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {noMetrics.effectivePriceCents}¢
                      </span>
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 5 }}>
                      {formatUsd(noMetrics.totalCostDollars)} →{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {formatUsd(noMetrics.maxPayoutDollars)}
                      </strong>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="ps-payoff-tile yes"
                    onClick={() => commitSwipe('yes', true)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600 }}>
                      <span style={{ color: 'var(--yes)' }}>Swipe YES →</span>
                      <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {yesMetrics.effectivePriceCents}¢
                      </span>
                    </div>
                    <div className="tabular-nums" style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 5 }}>
                      {formatUsd(yesMetrics.totalCostDollars)} →{' '}
                      <strong style={{ color: 'var(--yes)' }}>
                        {formatUsd(yesMetrics.maxPayoutDollars)}
                      </strong>
                    </div>
                  </button>
                </div>

                {/* Subtle Card Footer */}
                <div className="ps-card-footer-meta tabular-nums">
                  <span>
                    {formatCompactNumber(currentMarket.volume_24h || currentMarket.volume, '$')} vol ·{' '}
                    {formatCompactNumber(currentMarket.liquidity, '$')} liq
                  </span>
                  <span>
                    {orderMode === 'limit' ? `Limit ${limitPriceCents}¢` : `Spread ${prices.spreadCents}¢`}
                  </span>
                </div>
              </motion.article>
            </div>

            {/* Inline Stake Selector Pill */}
            <div className="ps-stake-bar" role="group" aria-label="Swipe stake amount">
              <span style={{ fontSize: 11, color: 'var(--text-muted)', paddingLeft: 10, paddingRight: 4 }}>
                Stake
              </span>
              {STAKE_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`ps-stake-pill ${stakeDollars === amt ? 'active' : ''}`}
                  onClick={() => {
                    playCardTick();
                    setStakeDollars(amt);
                  }}
                >
                  ${amt}
                </button>
              ))}
            </div>

            {/* Signature Tinder Circular Control Dock */}
            <div className="ps-tinder-dock">
              <button
                type="button"
                className="ps-dock-btn-sm"
                onClick={handleUndo}
                disabled={historyStack.length === 0}
                title="Rewind previous card (U)"
                aria-label="Rewind previous card"
              >
                <RotateCcw size={17} />
              </button>

              <button
                type="button"
                className="ps-dock-btn-lg no"
                onClick={() => commitSwipe('no', true)}
                disabled={isSubmittingOrder}
                title={`Swipe Left — Buy NO @ ${noMetrics.effectivePriceCents}¢`}
                aria-label={`NO ${noMetrics.effectivePriceCents}¢`}
              >
                <X size={28} strokeWidth={2.5} />
              </button>

              <button
                type="button"
                className="ps-dock-btn-sm"
                onClick={handleSkip}
                title="Pass without trading (Space)"
                aria-label="Pass market"
              >
                <SkipForward size={17} />
              </button>

              <button
                type="button"
                className="ps-dock-btn-lg yes"
                onClick={() => commitSwipe('yes', true)}
                disabled={isSubmittingOrder}
                title={`Swipe Right — Buy YES @ ${yesMetrics.effectivePriceCents}¢`}
                aria-label={`YES ${yesMetrics.effectivePriceCents}¢`}
              >
                <Check size={28} strokeWidth={2.6} />
              </button>

              <button
                type="button"
                className="ps-dock-btn-sm"
                onClick={() => setBookSheetOpen(true)}
                title="Orderbook, Limit Price & Contract Rules"
                aria-label="Inspect orderbook and contract rules"
              >
                <SlidersHorizontal size={16} />
              </button>
            </div>

            <div className="ps-hotkey-hint">
              Drag card or press <span className="mono">←</span> Buy No &nbsp;·&nbsp;{' '}
              <span className="mono">Space</span> Pass &nbsp;·&nbsp;{' '}
              <span className="mono">→</span> Buy Yes &nbsp;·&nbsp;{' '}
              <span className="mono">1–5</span> Stake
            </div>
          </>
        )}
      </div>

      {/* On-Demand Orderbook, Limit Price & Rules Drawer (Zero Clutter Until Opened) */}
      <AnimatePresence>
        {bookSheetOpen && currentMarket && (
          <div className="ps-modal-backdrop" onClick={() => setBookSheetOpen(false)}>
            <motion.div
              className="ps-modal-card"
              style={{ maxWidth: 480 }}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
                <div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {currentMarket.ticker}
                  </div>
                  <h3 style={{ fontSize: 16.5, fontWeight: 600, marginTop: 2 }}>
                    Order Execution &amp; Depth
                  </h3>
                </div>
                <button
                  type="button"
                  className="ps-icon-btn"
                  onClick={() => setBookSheetOpen(false)}
                  aria-label="Close orderbook drawer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Execution Type: Market IOC vs Limit GTC */}
              <div style={{ marginBottom: 16 }}>
                <div className="ps-segmented">
                  <button
                    type="button"
                    className={orderMode === 'market' ? 'active' : ''}
                    onClick={() => setOrderMode('market')}
                  >
                    Market (IOC)
                  </button>
                  <button
                    type="button"
                    className={orderMode === 'limit' ? 'active' : ''}
                    onClick={() => setOrderMode('limit')}
                  >
                    Limit (GTC)
                  </button>
                </div>

                {orderMode === 'limit' && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: 12,
                      borderRadius: 12,
                      background: '#0d0d10',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 8 }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Limit Price</span>
                      <span className="tabular-nums" style={{ fontWeight: 600 }}>
                        YES {limitPriceCents}¢ · NO {100 - limitPriceCents}¢
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={99}
                      value={limitPriceCents}
                      onChange={(e) => setLimitPriceCents(Number(e.target.value))}
                      aria-label="Limit price in cents"
                      style={{ width: '100%', accentColor: '#fafafa' }}
                    />
                  </div>
                )}
              </div>

              {/* Live Orderbook Depth */}
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: '#0d0d10',
                  border: '1px solid var(--border-hairline)',
                  marginBottom: 14,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 10 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Kalshi Orderbook {orderbookLoading ? '· Updating' : ''}
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    Spread {orderbook?.spread ?? prices.spreadCents}¢
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 10.5, color: 'var(--yes)', fontWeight: 600, marginBottom: 5 }}>
                      YES BIDS
                    </div>
                    {yesDepthLevels.map((lvl, idx) => (
                      <div key={`yb-${idx}`} className="ps-depth-row">
                        <div
                          className="ps-depth-fill yes"
                          style={{ width: `${Math.min(100, Math.round((lvl.quantity / maxDepthQty) * 100))}%` }}
                        />
                        <span style={{ position: 'relative', color: 'var(--yes)', fontWeight: 600 }}>
                          {lvl.price}¢
                        </span>
                        <span style={{ position: 'relative', color: 'var(--text-secondary)' }}>
                          {formatCompactNumber(lvl.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div>
                    <div style={{ fontSize: 10.5, color: 'var(--no)', fontWeight: 600, marginBottom: 5 }}>
                      NO BIDS
                    </div>
                    {noDepthLevels.map((lvl, idx) => (
                      <div key={`nb-${idx}`} className="ps-depth-row">
                        <div
                          className="ps-depth-fill no"
                          style={{ width: `${Math.min(100, Math.round((lvl.quantity / maxDepthQty) * 100))}%` }}
                        />
                        <span style={{ position: 'relative', color: 'var(--no)', fontWeight: 600 }}>
                          {lvl.price}¢
                        </span>
                        <span style={{ position: 'relative', color: 'var(--text-secondary)' }}>
                          {formatCompactNumber(lvl.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Contract Rules */}
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: '#0d0d10',
                  border: '1px solid var(--border-hairline)',
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.5,
                  marginBottom: 14,
                }}
              >
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                  Settlement Specification
                </div>
                <p>
                  {currentMarket.rules_primary ||
                    'CFTC-regulated binary event contract settling at $1.00 if the outcome occurs per official Kalshi source agency rules, or $0.00 otherwise.'}
                </p>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <a
                  href={kalshiUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ps-btn-secondary"
                  style={{ flex: 1, justifyContent: 'space-between' }}
                >
                  <span>View on Kalshi.com</span>
                  <ExternalLink size={14} />
                </a>
                <button
                  type="button"
                  className="ps-btn-primary"
                  onClick={() => setBookSheetOpen(false)}
                >
                  Done
                </button>
              </div>

              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10, textAlign: 'center' }}>
                {isDirectLive
                  ? 'Authenticated Kalshi Trade API v2 order routing active.'
                  : 'Paper account active — connect Kalshi to route live orders.'}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
