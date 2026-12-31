/**
 * PredSwipe Pure Binary Contract Economics, Deterministic Sparklines & Kalshi Deep-Links
 *
 * Architectural invariants:
 * - Zero I/O, zero randomness without explicit deterministic seed, zero floating-point cent drift.
 * - All contract cashflows are computed in exact integer cents (`1..99` per contract, `100` settlement)
 *   so `totalCostCents + netProfitCents === maxPayoutCents` holds identically for all inputs.
 */

/**
 * Clamp any raw price input into Kalshi's valid binary contract tick range `[1, 99]` cents.
 */
export function clampPriceCents(rawPrice, fallback = 50) {
  const num = Number(rawPrice);
  if (!Number.isFinite(num)) {
    const safeFallback = Number(fallback);
    return Number.isFinite(safeFallback)
      ? Math.min(99, Math.max(1, Math.round(safeFallback)))
      : 50;
  }
  return Math.min(99, Math.max(1, Math.round(num)));
}

/**
 * Derive executable integer-cent bid/ask/mid quotes from a raw or normalized Kalshi market.
 */
export function deriveMarketPrices(market) {
  const safe = market && typeof market === 'object' ? market : {};

  const toValidCentOrNull = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    const rounded = Math.round(n);
    return rounded >= 1 && rounded <= 99 ? rounded : null;
  };

  let yesBid = toValidCentOrNull(safe.yes_bid);
  let yesAsk = toValidCentOrNull(safe.yes_ask);
  let noBid = toValidCentOrNull(safe.no_bid);
  let noAsk = toValidCentOrNull(safe.no_ask);
  const lastPrice = toValidCentOrNull(safe.last_price);

  const decimalProb =
    safe.price !== null && safe.price !== undefined && Number.isFinite(Number(safe.price))
      ? clampPriceCents(Number(safe.price) * 100, 50)
      : null;

  // Complementary binary book identity: yesAsk = 100 - noBid, noAsk = 100 - yesBid
  if (yesAsk === null && noBid !== null) {
    yesAsk = clampPriceCents(100 - noBid);
  }
  if (noAsk === null && yesBid !== null) {
    noAsk = clampPriceCents(100 - yesBid);
  }
  if (yesBid === null && noAsk !== null) {
    yesBid = clampPriceCents(100 - noAsk);
  }
  if (noBid === null && yesAsk !== null) {
    noBid = clampPriceCents(100 - yesAsk);
  }

  const anchorYes =
    yesAsk ??
    (yesBid !== null ? clampPriceCents(yesBid + 1) : null) ??
    lastPrice ??
    decimalProb ??
    50;

  const effectiveYesAsk = clampPriceCents(yesAsk ?? anchorYes);
  const effectiveYesBid = clampPriceCents(
    yesBid ?? Math.max(1, effectiveYesAsk - 2)
  );
  const effectiveNoAsk = clampPriceCents(
    noAsk ?? 100 - effectiveYesBid
  );
  const effectiveNoBid = clampPriceCents(
    noBid ?? Math.max(1, 100 - effectiveYesAsk)
  );

  const midCents = clampPriceCents(
    yesBid !== null && yesAsk !== null
      ? (yesBid + yesAsk) / 2
      : lastPrice ?? decimalProb ?? effectiveYesAsk
  );

  const spreadCents = Math.max(0, effectiveYesAsk - effectiveYesBid);

  return {
    yesBid: effectiveYesBid,
    yesAsk: effectiveYesAsk,
    noBid: effectiveNoBid,
    noAsk: effectiveNoAsk,
    lastPrice: lastPrice ?? midCents,
    midCents,
    spreadCents,
    impliedProbability: Number((midCents / 100).toFixed(4)),
  };
}

/**
 * Compute exact integer-cent safe binary order economics for Kalshi YES/NO contracts.
 *
 * Each contract costs `effectivePriceCents` (`1¢..99¢`) and pays `$1.00` (`100¢`) if the chosen
 * outcome settles true, or `$0.00` otherwise.
 *
 * @param {Object} params
 * @param {'yes'|'no'} [params.side='yes']
 * @param {number} [params.priceCents] - Explicit contract price in cents (`1..99`)
 * @param {Object} [params.market] - Optional market object when `priceCents` is omitted
 * @param {number} [params.stakeDollars] - Target dollar budget (e.g. `10` for `$10`)
 * @param {number} [params.count] - Explicit contract count (takes precedence when provided)
 * @param {'market'|'limit'} [params.mode='market']
 * @param {number} [params.limitPriceCents] - Limit price override when `mode === 'limit'`
 */
export function computeOrderMetrics({
  side = 'yes',
  priceCents,
  market,
  stakeDollars,
  count,
  mode = 'market',
  limitPriceCents,
} = {}) {
  const normalizedSide = String(side || 'yes').trim().toLowerCase() === 'no' ? 'no' : 'yes';
  const normalizedMode = String(mode || 'market').trim().toLowerCase() === 'limit' ? 'limit' : 'market';

  let resolvedCents;
  if (normalizedMode === 'limit' && limitPriceCents !== undefined && limitPriceCents !== null) {
    resolvedCents = clampPriceCents(limitPriceCents);
  } else if (priceCents !== undefined && priceCents !== null) {
    resolvedCents = clampPriceCents(priceCents);
  } else if (market && typeof market === 'object') {
    const derived = deriveMarketPrices(market);
    resolvedCents = normalizedSide === 'no' ? derived.noAsk : derived.yesAsk;
  } else {
    resolvedCents = 50;
  }

  let contracts;
  const parsedCount = count !== undefined && count !== null ? Number(count) : NaN;
  const parsedStake =
    stakeDollars !== undefined && stakeDollars !== null ? Number(stakeDollars) : NaN;

  if (Number.isFinite(parsedCount) && parsedCount >= 1) {
    contracts = Math.max(1, Math.floor(parsedCount));
  } else if (Number.isFinite(parsedStake) && parsedStake > 0) {
    const budgetCents = Math.round(parsedStake * 100);
    contracts = Math.max(1, Math.floor(budgetCents / resolvedCents));
  } else {
    const defaultBudgetCents = 1000; // $10.00 default ticket
    contracts = Math.max(1, Math.floor(defaultBudgetCents / resolvedCents));
  }

  const totalCostCents = contracts * resolvedCents;
  const maxPayoutCents = contracts * 100;
  const netProfitCents = maxPayoutCents - totalCostCents;

  const totalCostDollars = Number((totalCostCents / 100).toFixed(2));
  const maxPayoutDollars = Number((maxPayoutCents / 100).toFixed(2));
  const netProfitDollars = Number((netProfitCents / 100).toFixed(2));

  const roiMultiple = Number((maxPayoutCents / totalCostCents).toFixed(4));
  const roiPercent = Number(((netProfitCents / totalCostCents) * 100).toFixed(2));
  const impliedProbability = Number((resolvedCents / 100).toFixed(4));

  return {
    side: normalizedSide,
    mode: normalizedMode,
    contracts,
    effectivePriceCents: resolvedCents,
    totalCostCents,
    maxPayoutCents,
    netProfitCents,
    totalCostDollars,
    maxPayoutDollars,
    netProfitDollars,
    roiMultiple,
    roiPercent,
    impliedProbability,
  };
}

/**
 * FNV-1a 32-bit string hash for deterministic sparkline seeding.
 */
function fnv1aHash(input) {
  let hash = 0x811c9dc5;
  const str = String(input || 'predswipe');
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 deterministic PRNG returning values in `[0, 1)`.
 */
function createSeededRng(seedUint32) {
  let state = seedUint32 >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a deterministic, jitter-free implied-probability sparkline (`1..99` cents)
 * seeded strictly from `ticker` + current quotes, anchored so the terminal point
 * equals the current live market price.
 */
export function generateProbabilitySparkline(market, points = 24) {
  const safe = market && typeof market === 'object' ? market : {};
  const count = Math.max(2, Math.min(120, Math.floor(Number(points) || 24)));
  const derived = deriveMarketPrices(safe);
  const terminalCents = derived.midCents;

  const seedKey = [
    safe.ticker || safe.event_ticker || safe.title || safe.question || 'MARKET',
    derived.yesBid,
    derived.yesAsk,
    derived.lastPrice,
    count,
  ].join('|');

  const rng = createSeededRng(fnv1aHash(seedKey));

  // Build backwards from `terminalCents` so `series[count - 1] === terminalCents` without discontinuity
  const reverseWalk = new Array(count);
  reverseWalk[count - 1] = terminalCents;

  // Choose a realistic starting offset (-14..+14 cents)
  const driftBias = (rng() - 0.5) * 0.45;
  let current = terminalCents;

  for (let i = count - 2; i >= 0; i -= 1) {
    const stepShock = (rng() - 0.5) * 6.4 + driftBias;
    const meanPull = (50 - current) * 0.035;
    current = Math.min(98, Math.max(2, current + stepShock + meanPull));
    reverseWalk[i] = Math.round(current * 10) / 10;
  }

  reverseWalk[count - 1] = terminalCents;
  return reverseWalk;
}

/**
 * Pure SVG path builder turning a probability series into smooth polyline + gradient area paths.
 */
export function buildSparklineGeometry(series, width = 280, height = 56, pad = 4) {
  const values = Array.isArray(series) && series.length >= 2 ? series : [50, 50];
  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let i = 0; i < values.length; i += 1) {
    const v = Number(values[i]) || 50;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  const span = Math.max(6, maxVal - minVal);
  const lo = Math.max(0, minVal - span * 0.15);
  const hi = Math.min(100, maxVal + span * 0.15);
  const denom = Math.max(1, hi - lo);
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);

  const coords = values.map((v, idx) => {
    const x = Number((pad + (idx / (values.length - 1)) * innerW).toFixed(2));
    const norm = (v - lo) / denom;
    const y = Number((pad + (1 - norm) * innerH).toFixed(2));
    return { x, y, value: v };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x},${pt.y}`)
    .join(' ');

  const first = coords[0];
  const last = coords[coords.length - 1];
  const baseline = Number((height - pad).toFixed(2));
  const areaPath = `${linePath} L${last.x},${baseline} L${first.x},${baseline} Z`;
  const deltaCents = Number((last.value - first.value).toFixed(1));

  return {
    linePath,
    areaPath,
    coords,
    lastPoint: last,
    min: minVal,
    max: maxVal,
    deltaCents,
  };
}

/**
 * Build a verified `https://kalshi.com/markets/...` deep-link for 1-tap Google-authenticated checkout.
 */
export function buildKalshiCheckoutUrl(market) {
  const safe = market && typeof market === 'object' ? market : {};
  const sanitizeSlug = (val) =>
    String(val || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');

  const rawTicker = sanitizeSlug(safe.ticker);
  const rawEvent = sanitizeSlug(safe.event_ticker);
  const rawSeries =
    sanitizeSlug(safe.series_ticker) ||
    (rawEvent ? rawEvent.split('-')[0] : '') ||
    (rawTicker ? rawTicker.split('-')[0] : '');

  if (rawSeries && rawEvent) {
    return `https://kalshi.com/markets/${rawSeries}/${rawEvent}`;
  }
  if (rawSeries && rawTicker) {
    return `https://kalshi.com/markets/${rawSeries}/${rawTicker}`;
  }
  if (rawTicker) {
    return `https://kalshi.com/markets/${rawTicker}`;
  }
  return 'https://kalshi.com/markets';
}

/**
 * Format compact dollar/contract figures with deterministic tabular precision.
 */
export function formatCompactNumber(value, prefix = '') {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return `${prefix}0`;
  if (num >= 1_000_000) {
    return `${prefix}${(num / 1_000_000).toFixed(1)}M`;
  }
  if (num >= 1_000) {
    return `${prefix}${(num / 1_000).toFixed(num >= 100_000 ? 0 : 1)}K`;
  }
  return `${prefix}${Math.round(num).toLocaleString('en-US')}`;
}

export function formatUsd(amount, { signed = false } = {}) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  const absFormatted = Math.abs(num).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (num < 0) return `-$${absFormatted}`;
  if (signed && num > 0) return `+$${absFormatted}`;
  return `$${absFormatted}`;
}

export function formatCountdown(closeTimeIso, nowMs = Date.now()) {
  if (!closeTimeIso) return 'OPEN';
  const target = Date.parse(closeTimeIso);
  if (!Number.isFinite(target)) return 'OPEN';
  const diffSec = Math.max(0, Math.floor((target - nowMs) / 1000));
  if (diffSec === 0) return 'CLOSING';

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);

  if (days > 30) {
    const months = Math.floor(days / 30);
    return `${months}mo ${days % 30}d`;
  }
  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}m ${String(diffSec % 60).padStart(2, '0')}s`;
}

export default {
  clampPriceCents,
  deriveMarketPrices,
  computeOrderMetrics,
  generateProbabilitySparkline,
  buildSparklineGeometry,
  buildKalshiCheckoutUrl,
  formatCompactNumber,
  formatUsd,
  formatCountdown,
};
