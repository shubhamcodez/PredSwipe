/**
 * PredSwipe Paper Trading Book ($10,000 Starting Bankroll, Marked to Live Kalshi Odds)
 *
 * Pure state reducers + safe `localStorage` persistence so users can trade immediately
 * against live Kalshi v2 orderbooks in Paper or Kalshi OAuth mode with zero friction.
 */

import { clampPriceCents, deriveMarketPrices, formatUsd } from './marketMath';

export const PAPER_LEDGER_STORAGE_KEY = 'predswipe_paper_ledger_v2';
export const DEFAULT_STARTING_CASH_CENTS = 1_000_000; // $10,000.00

export function createDefaultPaperLedger() {
  return {
    startingCashCents: DEFAULT_STARTING_CASH_CENTS,
    cashCents: DEFAULT_STARTING_CASH_CENTS,
    realizedPnlCents: 0,
    closedWins: 0,
    closedTotal: 0,
    positions: [],
    fills: [],
  };
}

export function loadPaperLedger() {
  if (typeof window === 'undefined') return createDefaultPaperLedger();
  try {
    const raw = window.localStorage.getItem(PAPER_LEDGER_STORAGE_KEY);
    if (!raw) return createDefaultPaperLedger();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Number.isFinite(Number(parsed.cashCents))) {
      return createDefaultPaperLedger();
    }
    return {
      startingCashCents: Number(parsed.startingCashCents) || DEFAULT_STARTING_CASH_CENTS,
      cashCents: Math.max(0, Math.round(Number(parsed.cashCents))),
      realizedPnlCents: Math.round(Number(parsed.realizedPnlCents) || 0),
      closedWins: Math.max(0, Math.floor(Number(parsed.closedWins) || 0)),
      closedTotal: Math.max(0, Math.floor(Number(parsed.closedTotal) || 0)),
      positions: Array.isArray(parsed.positions) ? parsed.positions : [],
      fills: Array.isArray(parsed.fills) ? parsed.fills : [],
    };
  } catch {
    return createDefaultPaperLedger();
  }
}

export function savePaperLedger(ledger) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PAPER_LEDGER_STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Pure reducer executing a realistic paper fill at `fillPriceCents`.
 */
export function executePaperTrade(ledger, { market, side = 'yes', contracts = 1, fillPriceCents, mode = 'market' }) {
  const safeLedger = ledger || createDefaultPaperLedger();
  const normSide = side === 'no' ? 'no' : 'yes';
  const unitPrice = clampPriceCents(fillPriceCents, 50);
  const requestedCount = Math.max(1, Math.floor(Number(contracts) || 1));
  const maxAffordable = Math.floor(safeLedger.cashCents / unitPrice);

  if (maxAffordable < 1) {
    return {
      ok: false,
      error: 'Insufficient Paper Balance — reset or close a position in Portfolio.',
      ledger: safeLedger,
    };
  }

  const finalCount = Math.min(requestedCount, maxAffordable);
  const costCents = finalCount * unitPrice;
  const ticker = market?.ticker || `PAPER-${Date.now()}`;
  const posKey = `${ticker}::${normSide}`;
  const nowIso = new Date().toISOString();

  const nextPositions = [...safeLedger.positions];
  const existingIdx = nextPositions.findIndex((p) => p.key === posKey);

  if (existingIdx >= 0) {
    const prev = nextPositions[existingIdx];
    const combinedContracts = prev.contracts + finalCount;
    const combinedCostCents = prev.totalCostCents + costCents;
    const avgEntryCents = Number((combinedCostCents / combinedContracts).toFixed(2));
    nextPositions[existingIdx] = {
      ...prev,
      contracts: combinedContracts,
      totalCostCents: combinedCostCents,
      avgEntryCents,
      updatedAt: nowIso,
    };
  } else {
    nextPositions.unshift({
      key: posKey,
      id: `ppos_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ticker,
      event_ticker: market?.event_ticker || '',
      series_ticker: market?.series_ticker || '',
      category: market?.category || 'trending',
      title: market?.title || market?.question || ticker,
      subtitle: market?.subtitle || '',
      side: normSide,
      contracts: finalCount,
      avgEntryCents: unitPrice,
      totalCostCents: costCents,
      openedAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const fillRecord = {
    id: `pfill_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ticker,
    title: market?.title || market?.question || ticker,
    side: normSide,
    mode,
    contracts: finalCount,
    priceCents: unitPrice,
    totalCostCents: costCents,
    maxPayoutCents: finalCount * 100,
    filledAt: nowIso,
  };

  const nextLedger = {
    ...safeLedger,
    cashCents: safeLedger.cashCents - costCents,
    positions: nextPositions,
    fills: [fillRecord, ...safeLedger.fills].slice(0, 60),
  };

  return {
    ok: true,
    fill: fillRecord,
    ledger: nextLedger,
  };
}

/**
 * Mark paper positions to live Kalshi midpoints and compute portfolio equity & P&L.
 */
export function valuatePaperLedger(ledger, allMarkets = []) {
  const safeLedger = ledger || createDefaultPaperLedger();
  const marketByTicker = new Map();
  if (Array.isArray(allMarkets)) {
    for (const m of allMarkets) {
      if (m && m.ticker) marketByTicker.set(m.ticker, m);
    }
  }

  let openMarketValueCents = 0;
  let openCostBasisCents = 0;

  const markedPositions = safeLedger.positions.map((pos) => {
    const liveMarket = marketByTicker.get(pos.ticker);
    let markCents = pos.avgEntryCents;
    if (liveMarket) {
      const derived = deriveMarketPrices(liveMarket);
      markCents = pos.side === 'no' ? 100 - derived.midCents : derived.midCents;
      markCents = clampPriceCents(markCents, pos.avgEntryCents);
    }

    const marketValueCents = Math.round(pos.contracts * markCents);
    const unrealizedPnlCents = marketValueCents - pos.totalCostCents;
    const unrealizedRoiPct =
      pos.totalCostCents > 0
        ? Number(((unrealizedPnlCents / pos.totalCostCents) * 100).toFixed(2))
        : 0;

    openMarketValueCents += marketValueCents;
    openCostBasisCents += pos.totalCostCents;

    return {
      ...pos,
      markCents,
      marketValueCents,
      marketValueDollars: Number((marketValueCents / 100).toFixed(2)),
      costDollars: Number((pos.totalCostCents / 100).toFixed(2)),
      maxPayoutDollars: Number(pos.contracts.toFixed(2)),
      unrealizedPnlCents,
      unrealizedPnlDollars: Number((unrealizedPnlCents / 100).toFixed(2)),
      unrealizedRoiPct,
      liveMarket: liveMarket || null,
    };
  });

  const totalEquityCents = safeLedger.cashCents + openMarketValueCents;
  const totalPnlCents = totalEquityCents - safeLedger.startingCashCents;
  const totalRoiPct =
    safeLedger.startingCashCents > 0
      ? Number(((totalPnlCents / safeLedger.startingCashCents) * 100).toFixed(2))
      : 0;

  const winningOpen = markedPositions.filter((p) => p.unrealizedPnlCents >= 0).length;
  const totalTracked = safeLedger.closedTotal + markedPositions.length;
  const winRatePct =
    totalTracked > 0
      ? Math.round(((safeLedger.closedWins + winningOpen) / totalTracked) * 100)
      : 0;

  return {
    cashDollars: Number((safeLedger.cashCents / 100).toFixed(2)),
    openValueDollars: Number((openMarketValueCents / 100).toFixed(2)),
    openCostDollars: Number((openCostBasisCents / 100).toFixed(2)),
    totalEquityDollars: Number((totalEquityCents / 100).toFixed(2)),
    totalPnlDollars: Number((totalPnlCents / 100).toFixed(2)),
    realizedPnlDollars: Number((safeLedger.realizedPnlCents / 100).toFixed(2)),
    totalRoiPct,
    winRatePct,
    positions: markedPositions,
    fills: safeLedger.fills,
  };
}

/**
 * Close an open paper position at its current live mark price.
 */
export function closePaperPosition(ledger, positionKey, markCents) {
  const safeLedger = ledger || createDefaultPaperLedger();
  const target = safeLedger.positions.find((p) => p.key === positionKey);
  if (!target) return safeLedger;

  const exitCents = clampPriceCents(markCents ?? target.avgEntryCents);
  const proceedsCents = Math.round(target.contracts * exitCents);
  const pnlCents = proceedsCents - target.totalCostCents;

  return {
    ...safeLedger,
    cashCents: safeLedger.cashCents + proceedsCents,
    realizedPnlCents: safeLedger.realizedPnlCents + pnlCents,
    closedTotal: safeLedger.closedTotal + 1,
    closedWins: safeLedger.closedWins + (pnlCents >= 0 ? 1 : 0),
    positions: safeLedger.positions.filter((p) => p.key !== positionKey),
  };
}

export function formatShareableSlipText(position) {
  if (!position) return '';
  const sideTag = String(position.side || 'yes').toUpperCase();
  const entry = Math.round(Number(position.avgEntryCents || position.priceCents || 50));
  const mark = Math.round(Number(position.markCents || entry));
  const contracts = position.contracts || 1;
  const maxPayout = formatUsd(contracts);
  const pnlSign = (position.unrealizedPnlDollars || 0) >= 0 ? '+' : '';
  return [
    `PREDSWIPE CONVICTION SLIP`,
    `${position.title}`,
    `Ticker: ${position.ticker} • Side: ${sideTag} @ ${entry}¢ (Mark ${mark}¢)`,
    `Size: ${contracts} contracts • Max Payout: ${maxPayout} • P&L: ${pnlSign}${position.unrealizedRoiPct ?? 0}%`,
    `Verify live odds -> https://kalshi.com/markets`,
  ].join('\n');
}
