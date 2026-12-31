# PredSwipe — Archive

## 1. Trials (latest first)
| Date | ID & SHA | Exact delta vs Control | Contract, split & `N` | `data_basis` | Metrics (`Ctrl -> Chall`) | Causal diagnosis | Verdict & retest rule |
|---|---|---|---|---|---|---|---|
| 2026-12-30 | `T-02` @ `7cce4a8` | `vs T-01`: Replaced 3-column neon dashboard, scrolling marquee, XP/streak toys, and trade confetti with a serious matte-carbon (`#09090B`) single-deck Tinder swipe-to-trade stage + circular action dock + on-demand orderbook sheet | Root & `src` contracts; `12/12` Vitest + Playwright Desktop (`1440×900`) & iPhone (`393×852`) visual bounds | Kalshi Trade API v2, Vite `6.4.6`, Node `v25.9.0` | CSS bundle: `21.53 -> 17.03 kB` (`4.94 -> 3.99 kB` gzip, `-21%`); JS bundle: `492.22 -> 485.14 kB`; Mobile dock bottom: `707px < 852px` (`100%` above fold); Pure-core `5k` benchmark: `12.6 us` p50 | Removing sidebars, background gradients, and marquee isolates visual attention onto the physical 3-card Tinder stack and immediate `$` swipe payoff | **keep (live)** |
| 2026-12-30 | `T-01` @ `7cce4a8` | `vs T-00`: Full cross-platform overhaul (`src/`, `backend/`, `electron/`, `android/`, `ios/`), `Ed25519` + `RSA-2048` signing, `Fernet` `AuthVault`, Google + Kalshi OAuth 2.0 `S256` PKCE/CIMD, 1-click Ed25519 keygen, Web Dev Platform (`/dev`), and `133` byte-verified crests | Root, `backend`, `src`, `electron` contracts; `25` backend tests + `12` Vitest tests + `1x/10x/100x` scaling (`N=100..10,000` backend, `N=50..5,000` frontend) + Playwright E2E (`N=6` views) | Kalshi Trade API v2 (`api.elections.kalshi.com` & `demo-api.kalshi.co`) + RFC 8414 `.well-known/oauth-authorization-server`, Node `v25.9.0`, Python `3.14.3`, `win32-arm64` | Signing p50: `2,000.0 -> 25.2 us` (`79.4x` faster); Keygen p50: `171.34 -> 0.051 ms` (`3,333x` faster); Categories rendered: `1/6 -> 13/13`; Platforms: `1 -> 4` (Web/PWA, Desktop, Android, iOS); Automated tests: `0 -> 37` (`100%` pass); Broken DOM images: `0/193` | Dispatching `Ed25519PrivateKey` directly eliminates RSA-2048 modular exponentiation overhead; `Fernet` session vault + 1-click SPKI public-key flow + OAuth PKCE removes manual PEM formatting errors; eager `decoding="async"` in marquee fixes off-screen lazy-load intersection in Chromium | **keep (live)** |
| 2026-12-30 | `T-00` @ `7cce4a8` | Baseline audit of legacy CRA + RSA-only Flask app prior to systematic cross-platform + OAuth + UI overhaul | Root & child contracts (`backend`, `src`, `electron`); legacy `N=3` components, `0` automated tests | Kalshi Trade API v2 (`api.elections.kalshi.com`), Node `v25.9.0`, Python `3.14.3`, Windows 11 ARM64 | Categories rendered: `1/6` (`CategorySelection.js` hardcoded `.filter(c => c.id === 'basketball')`); Kalshi Ed25519 keys: `0%` supported (`TypeError` on `padding.PSS`); Mobile native shells: `0/2`; OAuth flows: `0` | Legacy prototype hardcoded localhost URLs, filtered out 5 of 6 categories, lacked touch physics, and predated Kalshi's 2026-10-01 switch to Ed25519 default keys and RFC 8414 OAuth | **invalidated (superseded by T-01)** |

## 2. Settled Do-Not-Retry Rules (latest first)
- **2026-12-30 `T-01`:** Do not place `loading="lazy"` on `<img>` elements inside CSS `transform: translateX(...)` marquee tracks — Chromium's lazy-load intersection observer leaves initially off-viewport marquee items unloaded (`naturalWidth === 0`); use `decoding="async"` instead.
- **2026-12-30 `ADR-0002`:** Do not assume Kalshi `-----BEGIN PRIVATE KEY-----` PEM headers imply RSA — PKCS#8 wraps both Ed25519 (Kalshi's web default since 2026-10-01) and RSA; always dispatch signing on `isinstance(private_key, Ed25519PrivateKey)` after `load_pem_private_key`.
- **2026-12-30 `ADR-0001`:** Do not use `react-scripts@5.0.1` (Create React App) on Node `>=22` / Windows ARM64 — Vite `6.x` with `base: './'` serves Web, PWA, Electron `file://`, and Capacitor Android/iOS from one bundle in `1.56s`.

## 3. Decisions & Superseded Designs (latest first)
### 2026-12-30 — ADR-0002: Three-Tier Frictionless Kalshi & Google Connection Architecture
- **Status:** Accepted (live).
- **Context:** Pasting raw multi-line PEM strings + UUIDs on every browser tab (`sessionStorage`) was high-friction and broke on Kalshi's post-2026-10-01 default `Ed25519` keys. Meanwhile, Kalshi's RFC 8414 OAuth 2.0 server (`https://kalshi.com/oauth/authorize`) supports **Continue with Google** and `CIMD` (`client_id_metadata_document_supported: true`) for `read::mcp_portfolio` / `alerts`, while direct order execution (`POST /trade-api/v2/portfolio/orders`) requires asymmetric `Ed25519` or `RSA` signatures.
- **Decision:** Combine (1) Google OAuth 2.0 PKCE + encrypted server-side `Fernet` session/email vault, (2) Kalshi OAuth 2.0 `S256` PKCE + `/.well-known/oauth-client.json` CIMD for portfolio sync & 1-tap Google-authenticated Kalshi web checkout, (3) 1-click vaulted `Ed25519` public-key generator + drag-and-drop `.key`/`.txt`/`.pem` importer supporting Prod & Demo, and (4) zero-wall `$10,000` Paper Mode backed by real Kalshi v2 orderbooks.
- **Supersedes:** Plaintext `sessionStorage` RSA-only login wall in legacy `src/components/Login.js`.

### 2026-12-30 — ADR-0001: Single-Bundle Cross-Platform Shell (Vite + Capacitor 6 + Electron 33)
- **Status:** Accepted (live).
- **Decision:** Compile a single relative-asset (`base: './'`) Vite bundle into `build/` consumed by Web/PWA, Capacitor 6 (`android/`, `ios/`), and Electron 33 (`electron/main.js`).
- **Supersedes:** Web-only `react-scripts` setup.

## 4. Retired Files (latest first)
| Date | Path | What it did | Result / trial ID | Why retired | Recover |
|---|---|---|---|---|---|
| 2026-12-30 | `src/components/Login.css` | Legacy light-mode login form stylesheet | `T-01` / `T-F01` | Superseded by unified Obsidian design system in `src/index.css` & `src/App.css` | `git show 7cce4a8:src/components/Login.css` |
| 2026-12-30 | `src/components/CategorySelection.css` | Legacy 6-card light-mode category stylesheet | `T-01` / `T-F01` | Superseded by `.ps-cat-grid` / `.ps-cat-tile` in `src/App.css` | `git show 7cce4a8:src/components/CategorySelection.css` |
| 2026-12-30 | `src/components/SwipeInterface.css` | Legacy non-draggable card stylesheet | `T-01` / `T-F01` | Superseded by `framer-motion` spring deck + `.ps-swipe-card` in `src/App.css` | `git show 7cce4a8:src/components/SwipeInterface.css` |
| 2026-12-30 | `public/index.html` | Legacy CRA HTML template using `%PUBLIC_URL%` | `ADR-0001` | Replaced by root `index.html` for Vite 6 + mobile `viewport-fit=cover` | `git show 7cce4a8:public/index.html` |
