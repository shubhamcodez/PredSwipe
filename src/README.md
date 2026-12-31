# PredSwipe React Frontend, Engagement Engine & Web Dev Platform (`src/`)

> **Status:** `production` | **Last verified:** 2026-12-30 @ `7cce4a8`
> **Live Method:** `predswipe-ui-v2` — Zero-wall 60fps `framer-motion` Swipe Arena, Easier Kalshi Connection (Google OAuth + Kalshi OAuth 2.0 `S256` PKCE + 1-Click Ed25519 Vault + `.key`/`.txt` File Drop), integer-cent binary contract economics, and interactive Web Developer Studio
> **History:** [`ARCHIVE.md`](ARCHIVE.md) | **Open problems:** [`RESEARCH.md`](RESEARCH.md) | **Parent:** [`../README.md`](../README.md)

## 1. Purpose & Live Method
- **Objective:** Deliver a single relative-asset (`base: './'`) React 18 frontend running identically across Web/PWA (`http://localhost:3000`), Electron 33 (`file://`), and Capacitor 6 Android/iOS (`https://localhost`) with zero login barrier on initial load, authentic 11-category crest resolution, live Kalshi Trade API v2 execution, and a full Web Developer Platform.
- **Explicit non-goals:**
  - Never block initial market discovery behind a mandatory API-key wall (`/` and `/swipe` mount `SwipeArena` immediately).
  - Never persist plaintext private keys in `localStorage` (vaulted sessions store only opaque `ps_sess_*` tokens; `sessionStorage` legacy keys remain read-compatible solely for backward compatibility).
  - Never introduce floating-point cent drift in binary contract sizing (`totalCostCents + netProfitCents === maxPayoutCents` holds identically in integer cents).
- **Active specification:**
  - **Binary Contract Economics (`utils/marketMath.js::computeOrderMetrics`):** Price clamped to integer `[1, 99]` cents; `contracts = max(1, floor(round(stakeDollars * 100) / effectivePriceCents))` (or explicit integer `count >= 1`); `totalCostCents = contracts * effectivePriceCents`; `maxPayoutCents = contracts * 100`; `netProfitCents = maxPayoutCents - totalCostCents`; `roiPercent = round((netProfitCents / totalCostCents) * 100, 2)`.
  - **Deterministic Sparklines (`utils/marketMath.js::generateProbabilitySparkline`):** FNV-1a 32-bit hash + Mulberry32 PRNG seeded strictly from `ticker|yesBid|yesAsk|lastPrice|points` walking backward from current `midCents` (`series[points - 1] === midCents`) so re-renders never jitter.
  - **Cross-Platform Routing (`App.js::App`):** Selects `HashRouter` on `window.location.protocol === 'file:'` (Electron) and `BrowserRouter` on `http:`/`https:` (Web, Capacitor, Vitest).

## 2. Files & Symbols
| File | Symbols | Role |
|---|---|---|
| `index.js` | `root.render(<App />)` | React 18 concurrent root mount |
| `index.css`, `App.css` | `:root`, `.ps-app`, `.ps-studio-grid`, `.ps-swipe-card`, `.ps-mobile-tabbar` | Obsidian dark fintech design tokens (`#06080F` canvas, `#0D121F` cards), strict `tabular-nums` (`JetBrains Mono`), iOS/Android `env(safe-area-inset-*)`, 3-column desktop studio (`>= 1024px`), and mobile bottom tab bar (`< 1024px`) |
| `App.js` | `::App`, `::PredSwipeShell` | Zero-wall shell, live `/api/discover` hydration, `?auth_session=` & `PREDSWIPE_OAUTH_COMPLETE` `postMessage` OAuth listeners, unified Live vs Paper execution, and toast notifications |
| `utils/marketMath.js` | `::clampPriceCents`, `::deriveMarketPrices`, `::computeOrderMetrics`, `::generateProbabilitySparkline`, `::buildSparklineGeometry`, `::buildKalshiCheckoutUrl`, `::formatCompactNumber`, `::formatUsd`, `::formatCountdown` | Pure integer-cent contract math, deterministic SVG sparkline generator, and verified `https://kalshi.com/markets/...` deep-link builder |
| `utils/paperPortfolio.js` | `::createDefaultPaperLedger`, `::loadPaperLedger`, `::savePaperLedger`, `::executePaperTrade`, `::valuatePaperLedger`, `::closePaperPosition`, `::formatShareableSlipText` | `$10,000.00` (`1,000,000` cents) starting paper ledger with live Kalshi midpoint mark-to-market valuation and shareable slip formatter |
| `utils/engagement.js` | `::triggerTradeConfetti`, `::triggerMilestoneConfetti`, `::playSwipeSound`, `::playStreakSound`, `::playCardTick`, `::triggerHaptic`, `::computeXpLevel` | `canvas-confetti` bursts (jsdom-guarded), zero-dependency WebAudio synth SFX, Capacitor native haptics wrapper, and XP/Streak progression |
| `data/logoRegistry.js` | `::LOGO_ASSETS`, `::CATEGORY_VISUALS`, `::AUTH_BRAND_LOGOS`, `::CORE_CATEGORIES`, `::PREDSWIPE_CATEGORY_ORDER`, `::getLogoAsset`, `::inferMarketCategory`, `::resolveEventLogos` | Frozen deterministic crest & brand logo resolver across 120+ clubs/teams/tokens/labs (`./assets/logos/...`) |
| `data/curatedMarkets.js` | `::CURATED_MARKETS`, `::blendMarketsForDeck`, `::buildCategorySummaries` | 44-market curated deck (`4` markets × `11` categories) blended and deduplicated behind live Kalshi `/api/discover` feeds |
| `services/apiClient.js` | `::getApiBase`, `::setApiBase`, `::apiRequest`, `::getApiTelemetry`, `::discoverMarkets`, `::fetchOrderbook`, `::fetchBalance`, `::fetchPortfolio`, `::placeOrder`, `::cancelOrder`, `::inspectCredentialTextClient`, `::fetchAuthProviders`, `::saveOAuthConfig`, `::fetchSession`, `::startGoogleOAuth`, `::googleQuickConnect`, `::startKalshiOAuth`, `::generateKalshiKeypair`, `::connectKalshiKey`, `::logoutSession`, `::fetchDevSpec`, `::previewKalshiSignature` | Cross-platform HTTP gateway with Bearer session injection, 100% legacy `{kalshiApiKey, kalshiPrivateKey}` compatibility, instant client-side Ed25519/RSA key inspection, and rolling `p50`/`p95`/`p99` RTT telemetry |
| `components/TopBar.js` | `::TopBar` | Scrolling live Kalshi market pulse marquee, desktop navigation tabs, streak/XP indicator, connection/balance pill, Google badge, mute toggle, and Connect CTA |
| `components/KalshiConnectModal.js` | `::KalshiConnectModal` | 3-tab Easier Kalshi Connection modal (Google & Kalshi OAuth 2.0 `S256` PKCE, 1-Click Ed25519 Keypair Wizard, and `.key`/`.txt`/`.pem` Drag-and-Drop importer) |
| `components/SwipeArena.js` | `::SwipeArena` | 60fps `framer-motion` spring card stack, dual matchup crests, deterministic sparkline, keyboard hotkeys (`←`, `→`, `Space`, `U`, `1–5`), stake sizing chips (`$5–$100`), Market `IOC` vs Limit `GTC` slider, and live `/api/orderbook` depth ladder |
| `components/CategorySelection.js` | `::CategorySelection` | 13-tile visual sector grid (`Trending`, all `11` core categories, `Random Mix`) with hero logos, brand clusters, live counts, and featured market previews |
| `components/PortfolioView.js` | `::PortfolioView` | Unified Live Kalshi Portfolio (`/api/portfolio` positions, fills, and 1-click order cancel) + Paper Trading Book + Shareable Conviction Slip modal |
| `components/DevPlatformView.js` | `::DevPlatformView` | Live Endpoint Inspector (`p50`/`p95`/`p99` telemetry), Ed25519 vs RSA-PSS Signature Workbench, Python/JS/cURL SDK generator, and runtime LAN/OAuth config |
| `components/Login.js`, `components/SwipeInterface.js` | `::Login`, `::SwipeInterface` | Thin route/component adapters preserving 100% backward compatibility with `/login` and legacy `<SwipeInterface />` callers |
| `__tests__/predswipe.test.js` | `12` Vitest specs | Unit, component regression, OAuth `postMessage`, and `1x`/`10x`/`100x` pure-core scaling benchmark suite |

## 3. Interfaces & Data
| Kind | Name | Contract |
|---|---|---|
| HTTP Gateway | `services/apiClient.js` -> `:5000` | Consumes `/api/discover`, `/api/orderbook`, `/api/balance`, `/api/portfolio`, `/api/place_order`, `/api/cancel_order`, `/api/auth/*`, `/api/dev/*`, and `/.well-known/oauth-client.json` |
| Window Message | `window.postMessage({ type: 'PREDSWIPE_OAUTH_COMPLETE', sessionToken, provider, session })` | Bound in `App.js::PredSwipeShell` to complete popup Google & Kalshi OAuth 2.0 PKCE flows without page reload |
| Browser Storage | `localStorage['predswipe_session_token']`, `localStorage['predswipe_api_base']`, `localStorage['predswipe_paper_ledger_v2']`, `localStorage['predswipe_engagement_v2']` | Safe try/catch storage wrappers; zero plaintext private keys written to `localStorage` |
| Parity | `utils/marketMath.js::deriveMarketPrices` <-> `backend/server.py::build_orderbook_summary` | Exact complementary binary book identity (`yes_ask = 100 - no_bid`, `no_ask = 100 - yes_bid`, `1..99` cents) verified in `__tests__/predswipe.test.js` |

## 4. Scoring & Performance Contract (Frozen)
| Dimension | Specification |
|---|---|
| **Primary KPI(s)** | (1) Automated Vitest pass rate (`100%`, `12/12` specs, `0` React/Router stderr warnings); (2) Category coverage (`13/13` tiles rendered vs legacy `1/6`); (3) Production bundle gzip size (`< 200 kB`) |
| **Control baseline** | `T-00` @ `7cce4a8` legacy frontend (`3` components, `1/6` categories rendered due to hardcoded `basketball` filter, blocking plaintext login wall, `0` tests) |
| **Sample sizes (`N`)** | Pure-core scaling benchmark across `1x` (`N=50`), `10x` (`N=500`), and `100x` (`N=5,000`) markets combining `resolveEventLogos` + `computeOrderMetrics` + `generateProbabilitySparkline(24)` |
| **Performance budgets** | `N=50` total `< 25 ms` (measured `1.73 ms`, p50 `20.0 us`); `N=500` total `< 100 ms` (measured `8.03 ms`, p50 `15.8 us`); `N=5,000` total `< 500 ms` (measured `57.70 ms`, p50 `11.5 us`, p99 `29.1 us`); Vite production build `< 5.0 s` (measured `1.64 s`, `155.44 kB` gzip JS + `4.89 kB` gzip CSS) |
| **Hard promotion gates** | `npm test` `12/12` green; `npm run build` `0` errors; `totalCostCents + netProfitCents === maxPayoutCents` across `1¢..99¢`; `0` unreferenced legacy CSS files |

## 5. Reproduce & Test
```powershell
npm test
npm run build
```

## 6. Child Folders
| Folder | Purpose |
|---|---|
| `components/` | Interactive UI views (`TopBar`, `SwipeArena`, `CategorySelection`, `KalshiConnectModal`, `PortfolioView`, `DevPlatformView`, plus `Login` and `SwipeInterface` adapters) |
| `data/` | Frozen `logoRegistry.js` asset resolver and 44-market `curatedMarkets.js` multi-category deck |
| `services/` | Smart cross-platform HTTP & OAuth client (`apiClient.js`) with rolling latency telemetry |
| `utils/` | Pure contract math (`marketMath.js`), Paper Ledger (`paperPortfolio.js`), and WebAudio/Confetti/Haptics engine (`engagement.js`) |
| `__tests__/` | Vitest + Testing Library unit, UI regression, and `1x`/`10x`/`100x` scaling benchmark suite (`predswipe.test.js`) |

## 7. Change Log (latest first)
| Date | Change | Commit |
|---|---|---|
| 2026-12-30 | Redesigned `index.css`, `App.css`, `TopBar.js`, `SwipeArena.js`, `CategorySelection.js`, `PortfolioView.js`, and `KalshiConnectModal.js` into a serious matte-carbon (`#09090B`) single-deck Tinder swipe-to-trade UI with physical 3-card stack, angled `YES`/`NO` drag stamps, inline `$1–$100` stake selector, circular Tinder dock, and on-demand orderbook drawer (`T-F02`) | `working-tree` |
| 2026-12-30 | Built zero-wall `App.js` shell, 60fps `SwipeArena`, 3-tab `KalshiConnectModal` (Google OAuth + Kalshi OAuth 2.0 + 1-Click Ed25519 Keygen + `.key` File Drop), 13-tile `CategorySelection` (fixing legacy basketball-only filter), `PortfolioView`, `DevPlatformView`, pure `marketMath.js` / `paperPortfolio.js` / `engagement.js` / `apiClient.js`, retired 3 obsolete light-mode CSS files, and verified `12/12` Vitest tests + `1.64s` Vite production build (`T-F01`) | `7cce4a8` |
