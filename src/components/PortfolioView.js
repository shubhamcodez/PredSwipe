import React, { useState, useEffect, useCallback } from 'react';
import {
  Share2,
  RefreshCw,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  RotateCcw,
  X,
} from 'lucide-react';
import { resolveEventLogos } from '../data/logoRegistry';
import { buildKalshiCheckoutUrl, formatUsd } from '../utils/marketMath';
import { formatShareableSlipText } from '../utils/paperPortfolio';
import { fetchPortfolio, cancelOrder } from '../services/apiClient';

export default function PortfolioView({
  sessionState,
  paperSummary,
  onClosePaperPosition,
  onResetPaperLedger,
  onOpenConnectModal,
  onNotify,
}) {
  const [livePortfolio, setLivePortfolio] = useState(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [cancelingId, setCancelingId] = useState('');
  const [shareSlip, setShareSlip] = useState(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  const isDirectLive = Boolean(sessionState?.kalshi?.direct_trading_enabled);

  const loadLiveBook = useCallback(async () => {
    if (!isDirectLive) return;
    setLoadingLive(true);
    try {
      const res = await fetchPortfolio({
        kalshiApiKey: sessionState?.legacyKeys?.kalshiApiKey,
        kalshiPrivateKey: sessionState?.legacyKeys?.kalshiPrivateKey,
      });
      if (res.ok) {
        setLivePortfolio(res);
      }
    } finally {
      setLoadingLive(false);
    }
  }, [isDirectLive, sessionState]);

  useEffect(() => {
    loadLiveBook();
  }, [loadLiveBook]);

  const handleCancelRestingOrder = async (orderId) => {
    if (!orderId) return;
    setCancelingId(orderId);
    try {
      const res = await cancelOrder(orderId, {
        kalshiApiKey: sessionState?.legacyKeys?.kalshiApiKey,
        kalshiPrivateKey: sessionState?.legacyKeys?.kalshiPrivateKey,
      });
      if (res.ok) {
        if (onNotify) onNotify('success', `Canceled resting order ${orderId}`);
        await loadLiveBook();
      } else if (onNotify) {
        onNotify('error', res.error || 'Failed to cancel order');
      }
    } finally {
      setCancelingId('');
    }
  };

  const handleCopySlip = async () => {
    if (!shareSlip) return;
    const text = formatShareableSlipText(shareSlip);
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedSlip(true);
      setTimeout(() => setCopiedSlip(false), 2400);
      if (onNotify) onNotify('success', 'Position receipt copied to clipboard.');
    } catch {
      // Ignore clipboard error
    }
  };

  const paperPositions = paperSummary?.positions || [];
  const livePositions = livePortfolio?.positions || [];
  const restingOrders = livePortfolio?.open_orders || [];
  const recentFills = livePortfolio?.fills || [];

  return (
    <section
      aria-label="Portfolio and positions"
      style={{ maxWidth: 1080, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}
    >
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h1 className="font-display" style={{ fontSize: 'clamp(1.4rem, 2.4vw, 1.75rem)', fontWeight: 650 }}>
            Portfolio
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginTop: 3 }}>
            Positions marked in real time against live Kalshi midpoints.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {isDirectLive ? (
            <button type="button" className="ps-btn-secondary" onClick={loadLiveBook}>
              <RefreshCw size={14} />
              <span>{loadingLive ? 'Syncing...' : 'Sync Kalshi'}</span>
            </button>
          ) : (
            <button type="button" className="ps-btn-primary" onClick={onOpenConnectModal}>
              <span>Connect Kalshi Account</span>
            </button>
          )}
        </div>
      </div>

      {/* Institutional KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 12,
        }}
      >
        <div className="ps-panel">
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Net Liquidation Value</div>
          <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 650, marginTop: 6 }}>
            {formatUsd(paperSummary?.totalEquityDollars ?? 10000)}
          </div>
          <div
            className="tabular-nums"
            style={{
              fontSize: 12,
              marginTop: 4,
              color: (paperSummary?.totalPnlDollars || 0) >= 0 ? 'var(--yes)' : 'var(--no)',
            }}
          >
            {formatUsd(paperSummary?.totalPnlDollars || 0, { signed: true })} (
            {(paperSummary?.totalRoiPct || 0) >= 0 ? '+' : ''}
            {paperSummary?.totalRoiPct || 0}%)
          </div>
        </div>

        <div className="ps-panel">
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Buying Power</div>
          <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 650, marginTop: 6 }}>
            {formatUsd(paperSummary?.cashDollars ?? 10000)}
          </div>
          <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            Open Exposure: {formatUsd(paperSummary?.openValueDollars || 0)}
          </div>
        </div>

        <div className="ps-panel">
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Open Contracts</div>
          <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 650, marginTop: 6 }}>
            {paperPositions.length}
          </div>
          <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            In-the-money rate: {paperSummary?.winRatePct || 0}%
          </div>
        </div>

        <div className="ps-panel">
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Kalshi Exchange Cash</div>
          <div
            className="tabular-nums"
            style={{
              fontSize: 24,
              fontWeight: 650,
              marginTop: 6,
              color: isDirectLive ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            {isDirectLive && livePortfolio?.balance_dollars !== undefined && livePortfolio?.balance_dollars !== null
              ? formatUsd(livePortfolio.balance_dollars)
              : isDirectLive
                ? 'Synced'
                : 'Unlinked'}
          </div>
          <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {restingOrders.length} Resting · {livePositions.length} Live
          </div>
        </div>
      </div>

      {/* Live Kalshi Exchange Book */}
      {isDirectLive && (
        <div className="ps-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="ps-panel-header" style={{ marginBottom: 0 }}>
            <span className="ps-panel-title">Live Kalshi Exchange Positions &amp; Resting Orders</span>
          </div>

          {restingOrders.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {restingOrders.map((ord) => {
                const oid = ord.order_id || ord.id;
                return (
                  <div
                    key={oid}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#0d0d10',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div>
                      <div className="mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                        {ord.ticker} · {String(ord.side || 'yes').toUpperCase()}
                      </div>
                      <div className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Remaining: {ord.remaining_count ?? ord.count ?? 1} cts @ {ord.yes_price ?? ord.no_price ?? '--'}¢
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ps-btn-secondary"
                      onClick={() => handleCancelRestingOrder(oid)}
                      disabled={cancelingId === oid}
                      style={{ minHeight: 34, color: 'var(--no)' }}
                    >
                      <Trash2 size={13} />
                      <span>{cancelingId === oid ? 'Canceling...' : 'Cancel'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {livePositions.length === 0 && restingOrders.length === 0 && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              No active positions or resting orders on your linked Kalshi account.
            </div>
          )}

          {livePositions.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
              {livePositions.map((pos, idx) => (
                <div
                  key={`${pos.ticker}-${idx}`}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: '#0d0d10',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div className="mono" style={{ fontWeight: 600, fontSize: 13 }}>
                    {pos.ticker}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Net Contracts: {pos.position ?? pos.total_traded ?? 0}
                  </div>
                </div>
              ))}
            </div>
          )}

          {recentFills.length > 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Recent Fills Synced: {recentFills.length}
            </div>
          )}
        </div>
      )}

      {/* Open Paper Positions Table */}
      <div className="ps-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="ps-panel-header" style={{ marginBottom: 0 }}>
          <span className="ps-panel-title">Positions (Marked to Live Kalshi Midpoints)</span>
          <button
            type="button"
            className="ps-btn-secondary"
            onClick={onResetPaperLedger}
            style={{ minHeight: 34, padding: '0 12px', fontSize: 12 }}
          >
            <RotateCcw size={13} />
            <span>Reset Account</span>
          </button>
        </div>

        {paperPositions.length === 0 ? (
          <div style={{ padding: '28px 12px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13.5 }}>
            No open positions. Swipe right (YES) or left (NO) on any market to place a trade.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {paperPositions.map((pos) => {
              const logos = resolveEventLogos(pos.liveMarket || pos);
              const isPosUp = pos.unrealizedPnlDollars >= 0;
              return (
                <div
                  key={pos.key}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: '#0d0d10',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 220, flex: 1 }}>
                    <img
                      src={logos.primarySrc}
                      alt={logos.primaryLogo.label}
                      style={{ width: 32, height: 32, objectFit: 'contain' }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{pos.title}</div>
                      <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                        <span
                          style={{
                            color: pos.side === 'yes' ? 'var(--yes)' : 'var(--no)',
                            fontWeight: 600,
                          }}
                        >
                          {pos.side.toUpperCase()}
                        </span>{' '}
                        · {pos.contracts} cts · Avg {pos.avgEntryCents}¢ · Mark {pos.markCents}¢
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ textAlign: 'right', marginRight: 4 }}>
                      <div className="tabular-nums" style={{ fontWeight: 600, fontSize: 13.5 }}>
                        {formatUsd(pos.marketValueDollars)}
                      </div>
                      <div
                        className="tabular-nums"
                        style={{
                          fontSize: 11.5,
                          color: isPosUp ? 'var(--yes)' : 'var(--no)',
                        }}
                      >
                        {formatUsd(pos.unrealizedPnlDollars, { signed: true })} (
                        {isPosUp ? '+' : ''}
                        {pos.unrealizedRoiPct}%)
                      </div>
                    </div>

                    <button
                      type="button"
                      className="ps-btn-secondary"
                      onClick={() => setShareSlip(pos)}
                      style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                    >
                      <Share2 size={13} />
                      <span>Share</span>
                    </button>

                    <a
                      href={buildKalshiCheckoutUrl(pos)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ps-icon-btn"
                      style={{ width: 34, height: 34 }}
                      title="Open on Kalshi.com"
                    >
                      <ExternalLink size={14} />
                    </a>

                    <button
                      type="button"
                      className="ps-btn-secondary"
                      onClick={() => onClosePaperPosition && onClosePaperPosition(pos.key, pos.markCents)}
                      style={{ minHeight: 34, padding: '0 11px', fontSize: 12 }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Shareable Position Ticket Modal */}
      {shareSlip && (
        <div className="ps-modal-backdrop" onClick={() => setShareSlip(null)}>
          <div
            className="ps-modal-card"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span className="ps-brand-tag">POSITION RECEIPT</span>
              <button type="button" className="ps-icon-btn" onClick={() => setShareSlip(null)}>
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                padding: 18,
                borderRadius: 14,
                background: '#0d0d10',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-secondary)' }}>
                  PredSwipe · Kalshi v2
                </span>
                <span
                  className="mono"
                  style={{
                    padding: '2px 8px',
                    borderRadius: 6,
                    background: shareSlip.side === 'yes' ? 'var(--yes-soft)' : 'var(--no-soft)',
                    color: shareSlip.side === 'yes' ? 'var(--yes)' : 'var(--no)',
                    border: `1px solid ${shareSlip.side === 'yes' ? 'var(--yes-border)' : 'var(--no-border)'}`,
                    fontWeight: 700,
                    fontSize: 11.5,
                  }}
                >
                  {shareSlip.side.toUpperCase()}
                </span>
              </div>

              <div style={{ fontSize: 17, fontWeight: 650, lineHeight: 1.3 }}>
                {shareSlip.title}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border-hairline)' }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Avg / Mark</div>
                  <div className="tabular-nums" style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>
                    {shareSlip.avgEntryCents}¢ / {shareSlip.markCents}¢
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Payout</div>
                  <div className="tabular-nums" style={{ fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>
                    {formatUsd(shareSlip.contracts)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Return</div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontWeight: 600,
                      fontSize: 13.5,
                      marginTop: 2,
                      color: shareSlip.unrealizedRoiPct >= 0 ? 'var(--yes)' : 'var(--no)',
                    }}
                  >
                    {shareSlip.unrealizedRoiPct >= 0 ? '+' : ''}
                    {shareSlip.unrealizedRoiPct}%
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="ps-btn-primary"
              onClick={handleCopySlip}
              style={{ width: '100%', marginTop: 14 }}
            >
              {copiedSlip ? <Check size={15} /> : <Copy size={15} />}
              <span>{copiedSlip ? 'Copied Receipt' : 'Copy Position Receipt'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
