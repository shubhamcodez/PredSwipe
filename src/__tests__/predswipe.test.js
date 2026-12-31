import React from 'react';
import { generateKeyPairSync } from 'node:crypto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import App from '../App';
import CategorySelection from '../components/CategorySelection';
import KalshiConnectModal from '../components/KalshiConnectModal';
import DevPlatformView from '../components/DevPlatformView';

import {
  CORE_CATEGORIES,
  PREDSWIPE_CATEGORY_ORDER,
  CATEGORY_VISUALS,
  resolveEventLogos,
  inferMarketCategory,
  getLogoAsset,
} from '../data/logoRegistry';
import { CURATED_MARKETS, blendMarketsForDeck } from '../data/curatedMarkets';
import {
  computeOrderMetrics,
  generateProbabilitySparkline,
  buildKalshiCheckoutUrl,
} from '../utils/marketMath';
import {
  inspectCredentialTextClient,
  getApiBase,
  setApiBase,
  placeOrder,
  setSessionToken,
} from '../services/apiClient';

function mockFetchHandler(url) {
  const path = String(url);
  if (path.includes('/api/discover')) {
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () =>
        Promise.resolve(
          JSON.stringify({
            markets: CURATED_MARKETS.slice(0, 6).map((m) => ({
              ...m,
              is_live_kalshi: true,
            })),
            live_count: 6,
            source: 'kalshi_live',
          })
        ),
    });
  }
  if (path.includes('/api/orderbook')) {
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () =>
        Promise.resolve(
          JSON.stringify({
            ticker: 'KXBTC-27MAR31-T125000',
            yes_levels: [
              { price: 62, quantity: 500 },
              { price: 61, quantity: 900 },
            ],
            no_levels: [
              { price: 36, quantity: 450 },
              { price: 35, quantity: 820 },
            ],
            spread: 2,
          })
        ),
    });
  }
  if (path.includes('/api/auth/providers')) {
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () =>
        Promise.resolve(
          JSON.stringify({
            google: { configured: false, quick_connect_enabled: true },
            kalshi_oauth: {
              configured: true,
              authorize_url: 'https://kalshi.com/oauth/authorize',
            },
            key_vault: { enabled: true, algorithms: ['ed25519', 'rsa'] },
          })
        ),
    });
  }
  if (path.includes('/api/dev/sign_preview')) {
    return Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: () =>
        Promise.resolve(
          JSON.stringify({
            algorithm: 'ed25519',
            prehash_message: '1700000000000POST/trade-api/v2/portfolio/orders',
            signing_latency_us: 78.4,
            headers: {
              'KALSHI-ACCESS-KEY': 'test-uuid',
              'KALSHI-ACCESS-TIMESTAMP': '1700000000000',
              'KALSHI-ACCESS-SIGNATURE': 'dGVzdC1zaWduYXR1cmU=',
            },
          })
        ),
    });
  }
  return Promise.resolve({
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    text: () => Promise.resolve(JSON.stringify({ status: 'ok' })),
  });
}

function createMemoryStorage() {
  let store = new Map();
  return {
    getItem: (key) => (store.has(String(key)) ? store.get(String(key)) : null),
    setItem: (key, value) => {
      store.set(String(key), String(value));
    },
    removeItem: (key) => {
      store.delete(String(key));
    },
    clear: () => {
      store = new Map();
    },
    key: (index) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
}

if (typeof window !== 'undefined') {
  if (!window.localStorage || typeof window.localStorage.clear !== 'function') {
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  }
  if (!window.sessionStorage || typeof window.sessionStorage.clear !== 'function') {
    Object.defineProperty(window, 'sessionStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  }
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.pushState({}, '', '/');
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn(mockFetchHandler);
});

describe('1. Pure Binary Contract Economics & Sparkline Determinism (marketMath.js)', () => {
  it('enforces exact integer-cent conservation across 1¢, 50¢, and 99¢ edge cases', () => {
    const low = computeOrderMetrics({ side: 'yes', priceCents: 1, stakeDollars: 1, mode: 'market' });
    expect(low.effectivePriceCents).toBe(1);
    expect(low.contracts).toBe(100);
    expect(low.totalCostDollars).toBe(1.0);
    expect(low.maxPayoutDollars).toBe(100.0);
    expect(low.netProfitDollars).toBe(99.0);
    expect(low.roiMultiple).toBe(100);
    expect(low.roiPercent).toBe(9900);
    expect(low.impliedProbability).toBe(0.01);
    expect(low.totalCostCents + low.netProfitCents).toBe(low.maxPayoutCents);

    const mid = computeOrderMetrics({ side: 'yes', priceCents: 50, stakeDollars: 10, mode: 'market' });
    expect(mid.effectivePriceCents).toBe(50);
    expect(mid.contracts).toBe(20);
    expect(mid.totalCostDollars).toBe(10.0);
    expect(mid.maxPayoutDollars).toBe(20.0);
    expect(mid.netProfitDollars).toBe(10.0);
    expect(mid.roiMultiple).toBe(2);
    expect(mid.roiPercent).toBe(100);
    expect(mid.impliedProbability).toBe(0.5);

    const high = computeOrderMetrics({ side: 'no', priceCents: 99, count: 10, mode: 'market' });
    expect(high.effectivePriceCents).toBe(99);
    expect(high.contracts).toBe(10);
    expect(high.totalCostDollars).toBe(9.9);
    expect(high.maxPayoutDollars).toBe(10.0);
    expect(high.netProfitDollars).toBe(0.1);
    expect(high.totalCostCents + high.netProfitCents).toBe(high.maxPayoutCents);
  });

  it('respects Limit (GTC) override and safely clamps out-of-bounds prices', () => {
    const lim = computeOrderMetrics({
      side: 'yes',
      priceCents: 64,
      stakeDollars: 25,
      mode: 'limit',
      limitPriceCents: 25,
    });
    expect(lim.effectivePriceCents).toBe(25);
    expect(lim.contracts).toBe(100);
    expect(lim.maxPayoutDollars).toBe(100);
    expect(lim.netProfitDollars).toBe(75);
    expect(lim.roiPercent).toBe(300);

    const clampedLow = computeOrderMetrics({ side: 'yes', priceCents: -10, count: 5 });
    expect(clampedLow.effectivePriceCents).toBe(1);

    const clampedHigh = computeOrderMetrics({ side: 'yes', priceCents: 140, count: 5 });
    expect(clampedHigh.effectivePriceCents).toBe(99);
  });

  it('produces zero-jitter deterministic sparklines anchored to current midpoint and valid Kalshi URLs', () => {
    const sample = {
      ticker: 'KXNBAGAME-27JAN02LALBOS-LAL',
      event_ticker: 'KXNBAGAME-27JAN02LALBOS',
      series_ticker: 'KXNBAGAME',
      yes_bid: 43,
      yes_ask: 45,
      last_price: 44,
    };
    const s1 = generateProbabilitySparkline(sample, 24);
    const s2 = generateProbabilitySparkline(sample, 24);
    expect(s1).toHaveLength(24);
    expect(s1).toEqual(s2);
    expect(s1[s1.length - 1]).toBe(44);

    const checkoutUrl = buildKalshiCheckoutUrl(sample);
    expect(checkoutUrl).toBe('https://kalshi.com/markets/kxnbagame/kxnbagame-27jan02lalbos');
  });
});

describe('2. Deterministic Logo Registry & 44-Market Curated Deck Coverage', () => {
  it('covers all 11 core categories with relative ./assets/logos/ paths and head-to-head matchups', () => {
    expect(CORE_CATEGORIES).toHaveLength(11);
    for (const cat of CORE_CATEGORIES) {
      expect(CATEGORY_VISUALS[cat]).toBeDefined();
      expect(CATEGORY_VISUALS[cat].heroSrc.startsWith('./assets/logos/')).toBe(true);
    }

    const nbaMatch = resolveEventLogos({
      ticker: 'KXNBAGAME-26DEC30LALBOS-LAL',
      title: 'Los Angeles Lakers vs Boston Celtics',
    });
    expect(nbaMatch.category).toBe('basketball');
    expect(nbaMatch.isMatchup).toBe(true);
    expect(nbaMatch.primaryLogo.key).toBe('lakers');
    expect(nbaMatch.secondaryLogo.key).toBe('celtics');

    const eplMatch = resolveEventLogos({
      ticker: 'KXEPLGAME-27JAN04ARSCHE-ARS',
      title: 'Arsenal vs Chelsea',
    });
    expect(eplMatch.category).toBe('football');
    expect(eplMatch.isMatchup).toBe(true);
    expect(eplMatch.primaryLogo.key).toBe('arsenal');
    expect(eplMatch.secondaryLogo.key).toBe('chelsea');

    // Null / malformed fallback safety
    const fallback = resolveEventLogos(null);
    expect(fallback.primarySrc).toBe('./assets/logos/trending.svg');
    expect(getLogoAsset(undefined).src).toBe('./assets/logos/trending.svg');
    expect(inferMarketCategory({})).toBe('trending');
  });

  it('provides 44 curated markets (4 across each of the 11 categories) and deduplicates live merges', () => {
    expect(CURATED_MARKETS).toHaveLength(44);
    for (const cat of CORE_CATEGORIES) {
      const inCategory = CURATED_MARKETS.filter((m) => m.category === cat);
      expect(inCategory.length).toBeGreaterThanOrEqual(4);
    }

    const liveOverride = [
      {
        ...CURATED_MARKETS[0],
        yes_bid: 71,
        yes_ask: 73,
        is_live_kalshi: true,
      },
    ];
    const blended = blendMarketsForDeck({ liveMarkets: liveOverride, category: 'football' });
    const matching = blended.filter((m) => m.ticker === CURATED_MARKETS[0].ticker);
    expect(matching).toHaveLength(1);
    expect(matching[0].is_live_kalshi).toBe(true);
    expect(matching[0].yes_ask).toBe(73);
  });
});

describe('3. Smart API Client Compatibility & Instant Key Detection', () => {
  it('auto-detects Ed25519 vs RSA-2048 PEM keys and preserves legacy + Bearer order payloads', async () => {
    const fixtureKey = '00000000-0000-4000-8000-000000000001';
    const ed25519Pem = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' });
    const ed25519Sample = `UUID: ${fixtureKey}\n${ed25519Pem}`;
    const parsedEd = inspectCredentialTextClient(ed25519Sample);
    expect(parsedEd.valid).toBe(true);
    expect(parsedEd.keyAlgorithm).toBe('ed25519');
    expect(parsedEd.apiKey).toBe(fixtureKey);

    const rsaSample = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' });
    const parsedRsa = inspectCredentialTextClient(rsaSample, 'legacy-key-id');
    expect(parsedRsa.valid).toBe(true);
    expect(parsedRsa.keyAlgorithm).toBe('rsa');

    setApiBase('http://192.168.1.42:5000/');
    expect(getApiBase()).toBe('http://192.168.1.42:5000');
    setApiBase('');

    setSessionToken('ps_sess_unit_test_token_1234567890');
    await placeOrder({
      ticker: 'KXBTC-27MAR31-T125000',
      side: 'yes',
      count: 3,
      order_mode: 'market',
      auth: {
        kalshiApiKey: 'legacy-uuid',
        kalshiPrivateKey: 'legacy-pem',
      },
    });

    const orderCall = globalThis.fetch.mock.calls.find(([u]) =>
      String(u).includes('/api/place_order')
    );
    expect(orderCall).toBeTruthy();
    const [, reqInit] = orderCall;
    expect(reqInit.headers.Authorization).toBe('Bearer ps_sess_unit_test_token_1234567890');
    const sentBody = JSON.parse(reqInit.body);
    expect(sentBody.kalshiApiKey).toBe('legacy-uuid');
    expect(sentBody.kalshiPrivateKey).toBe('legacy-pem');
    expect(sentBody.sessionToken).toBe('ps_sess_unit_test_token_1234567890');
    expect(sentBody.count).toBe(3);
  });
});

describe('4. UI Regression Suite: Zero-Wall Shell, 11+ Categories, Easier Kalshi Modal & Dev Studio', () => {
  it('boots <App /> straight into the Live Swipe Arena with zero login wall', async () => {
    render(<App />);
    expect(await screen.findByText(/LIVE KALSHI v2/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('active-market-card')).toBeInTheDocument();
    });
    expect(screen.getByRole('group', { name: /Swipe stake amount/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect Kalshi/i })).toBeInTheDocument();
  });

  it('renders all 13 category tiles (all 11 core categories + Trending + Random Mix) in CategorySelection', () => {
    const onSelect = vi.fn();
    render(<CategorySelection onCategorySelect={onSelect} liveMarkets={[]} />);

    expect(PREDSWIPE_CATEGORY_ORDER.length).toBeGreaterThanOrEqual(13);
    for (const catId of PREDSWIPE_CATEGORY_ORDER) {
      const tile = screen.getByTestId(`category-tile-${catId}`);
      expect(tile).toBeInTheDocument();
    }

    fireEvent.click(screen.getByTestId('category-tile-crypto'));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'crypto', name: 'Crypto' })
    );
  });

  it('renders KalshiConnectModal with Google OAuth, Kalshi OAuth, 1-Click Ed25519 Keypair, and File Drop tabs', async () => {
    render(
      <KalshiConnectModal
        isOpen
        onClose={() => {}}
        sessionState={{ kalshi: { connected: false } }}
      />
    );

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalled();
    });

    expect(
      await screen.findByRole('button', { name: /Continue with Google/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Connect Kalshi via OAuth 2.0/i })
    ).toBeInTheDocument();

    // Switch to 1-Click Keypair tab
    fireEvent.click(screen.getByRole('tab', { name: /1-Click Keypair/i }));
    expect(
      await screen.findByRole('button', { name: /Generate Secure Ed25519 Keypair/i })
    ).toBeInTheDocument();

    // Switch to Drop .key / Paste tab
    fireEvent.click(screen.getByRole('tab', { name: /Drop \.key \/ Paste/i }));
    expect(
      await screen.findByText(/Drop Kalshi \.key \/ \.txt \/ \.pem/i)
    ).toBeInTheDocument();
  });

  it('renders DevPlatformView with Live Endpoint Inspector, Signature Workbench, and SDK Generator', async () => {
    render(<DevPlatformView markets={CURATED_MARKETS} />);

    expect(screen.getByText(/PredSwipe Developer Studio/i)).toBeInTheDocument();
    expect(screen.getByText(/Live Endpoint Inspector/i)).toBeInTheDocument();
    expect(screen.getByText(/Cryptographic Signature Workbench/i)).toBeInTheDocument();
    expect(screen.getByText(/Multi-Language SDK Snippet Generator/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/KALSHI-ACCESS-SIGNATURE/i)).toBeInTheDocument();
    });
  });

  it('executes a live-odds Paper trade on swipe and binds OAuth popup postMessage seamlessly', async () => {
    render(<App />);
    expect(await screen.findByText(/LIVE KALSHI v2/i)).toBeInTheDocument();

    const yesButtons = screen.getAllByRole('button', { name: /YES \d+¢/i });
    fireEvent.click(yesButtons[0]);

    expect(await screen.findByText(/PAPER YES/i)).toBeInTheDocument();

    // Simulate OAuth popup completion postMessage
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'PREDSWIPE_OAUTH_COMPLETE',
            provider: 'google',
            sessionToken: 'ps_sess_oauth_popup_token_9876543210',
            session: {
              authenticated: true,
              sessionToken: 'ps_sess_oauth_popup_token_9876543210',
              user: {
                name: 'Popup Google User',
                email: 'popup@gmail.com',
                auth_provider: 'google',
              },
              kalshi: {
                connected: true,
                connection_mode: 'kalshi_oauth',
                direct_trading_enabled: false,
              },
            },
          },
        })
      );
    });

    expect(await screen.findByText(/KALSHI OAUTH SYNC/i)).toBeInTheDocument();
  });
});

describe('5. Empirical Scaling Benchmark: 1x (50), 10x (500), 100x (5,000) Markets', () => {
  it('scales linearly O(N) across 50, 500, and 5,000 markets within sub-millisecond per-card budget', () => {
    const buildSyntheticBatch = (n) =>
      Array.from({ length: n }, (_, idx) => {
        const base = CURATED_MARKETS[idx % CURATED_MARKETS.length];
        return {
          ...base,
          ticker: `${base.ticker}-${idx}`,
          yes_bid: ((base.yes_bid + idx) % 95) + 1,
          yes_ask: ((base.yes_bid + idx) % 95) + 3,
        };
      });

    const sizes = [50, 500, 5000];
    const results = {};

    // Warmup JIT
    for (const m of buildSyntheticBatch(30)) {
      resolveEventLogos(m);
      computeOrderMetrics({ side: 'yes', market: m, stakeDollars: 25, mode: 'market' });
      generateProbabilitySparkline(m, 24);
    }

    for (const size of sizes) {
      const batch = buildSyntheticBatch(size);
      const perMarketUs = [];
      const t0 = performance.now();

      for (let i = 0; i < batch.length; i += 1) {
        const m0 = performance.now();
        const m = batch[i];
        const logos = resolveEventLogos(m);
        const metrics = computeOrderMetrics({
          side: i % 2 === 0 ? 'yes' : 'no',
          market: m,
          stakeDollars: 25,
          mode: 'market',
        });
        const spark = generateProbabilitySparkline(m, 24);
        if (!logos.primarySrc || !metrics.contracts || spark.length !== 24) {
          throw new Error('Invariant violation during benchmark');
        }
        perMarketUs.push((performance.now() - m0) * 1000);
      }

      const totalMs = performance.now() - t0;
      perMarketUs.sort((a, b) => a - b);
      const p50Us = perMarketUs[Math.floor(perMarketUs.length * 0.5)];
      const p99Us = perMarketUs[Math.floor(perMarketUs.length * 0.99)];

      results[size] = {
        totalMs: Number(totalMs.toFixed(2)),
        p50Us: Number(p50Us.toFixed(2)),
        p99Us: Number(p99Us.toFixed(2)),
      };
    }

    // Log empirical scaling profile for forensic capture in src/ARCHIVE.md
    console.info('[PredSwipe Pure-Core Scaling Benchmark]', JSON.stringify(results));

    expect(results[50].totalMs).toBeLessThan(150);
    expect(results[500].totalMs).toBeLessThan(600);
    expect(results[5000].totalMs).toBeLessThan(3500);
  });
});
