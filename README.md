# PredSwipe — Cross-Platform Prediction Market Arena & Kalshi v2 Developer Platform

> **Status:** `production` | **Last verified:** 2026-12-30 @ `7cce4a8`
> **Live Method:** `predswipe-v2` — Single-bundle Cross-Platform Arena (Mobile Android/iOS via Capacitor 6, Responsive Web PWA, Web Developer Studio, and Electron 33 Desktop) + Three-Tier Frictionless Kalshi Connection (Google OAuth 2.0 + Kalshi OAuth 2.0 `S256` PKCE/CIMD + 1-Click Vaulted `Ed25519` / `RSA-2048` Signing)
> **Stack & Safety Invariants:** [`stack.md`](stack.md) | **History:** [`ARCHIVE.md`](ARCHIVE.md) | **Open problems:** [`RESEARCH.md`](RESEARCH.md)

![PredSwipe Desktop Live Arena](./public/assets/screenshots/desktop-arena.png)

---

## 1. Purpose & Live Architecture
- **Objective:** Deliver an institutional-grade yet tactile 60fps prediction-market trading & developer platform across **Mobile (iPhone/iOS & Android)**, **Web & PWA**, **Web Developer Studio**, and **Desktop (Electron)**, eliminating API-key onboarding friction while preserving 100% compatibility with live Kalshi Trade API v2 order execution (`POST /api/place_order`).
- **Explicit non-goals:**
  - Never gate live market discovery behind a login wall (`/` mounts the live Kalshi v2 Swipe Arena immediately with a `$10,000.00` paper bankroll marked to real Kalshi midpoints).
  - Never expose plaintext private keys or OAuth bearer tokens in `localStorage` or HTTP responses (all credentials reside in `backend/auth_vault.py::AuthVault` encrypted via `Fernet` AES-128-CBC + HMAC-SHA256).
  - Never misrepresent Kalshi OAuth (`read::mcp_portfolio`) as direct order entry: direct swipe execution uses vaulted `Ed25519` (Kalshi default since `2026-10-01`) or `RSA-2048` signing, while OAuth-only sessions sync live portfolios and hand off 1-tap web checkout to `kalshi.com/markets/...`.

### Visual Walkthrough Across Platforms & Flows

| Visual Walkthrough Across Platforms & Flows | |
|---|---|
| ![Tinder Swipe-to-Trade Drag Action](./public/assets/screenshots/tinder-swipe-drag.png) | ![Mobile iPhone Swipe-to-Trade](./public/assets/screenshots/mobile-iphone-arena.png) |
| ![Google & Kalshi OAuth](./public/assets/screenshots/kalshi-oauth-connect.png) | ![1-Click Ed25519 Keypair Wizard](./public/assets/screenshots/ed25519-wizard.png) |
| ![Sector Discovery Grid](./public/assets/screenshots/categories-grid.png) | ![Portfolio & Positions](./public/assets/screenshots/portfolio-view.png) |

---

## 2. Easier Kalshi Connection — Three Frictionless Paths

1. **Google Sign-In & Official Kalshi OAuth 2.0 (`S256` PKCE + CIMD):**
   - **Continue with Google** (`/api/auth/google/start`, `/api/auth/google/callback`, `/api/auth/google/quick_connect`): Authenticates user identity via Google OAuth 2.0 `S256` PKCE (or 1-click local dev Google session when `GOOGLE_CLIENT_ID` is unset) and automatically restores any encrypted Kalshi credentials previously bound to that email.
   - **Connect Kalshi via OAuth 2.0** (`/api/auth/kalshi/oauth/start` $\rightarrow$ `https://kalshi.com/oauth/authorize`, `/.well-known/oauth-client.json`): Uses Kalshi's official RFC 8414 + Client ID Metadata Document (`CIMD`) `S256` PKCE flow—where users can click **Continue with Google** on Kalshi—to grant `read::mcp_portfolio`, `read::mcp_alerts`, and `write::mcp_alerts` alongside 1-tap `kalshi.com` trade checkout.
2. **1-Click Vaulted `Ed25519` Keypair Wizard (`POST /api/auth/kalshi/generate_keypair`):**
   - Generates an RFC 8032 `Ed25519` keypair in `0.051 ms` p50 directly inside the encrypted `Fernet` vault. Users click **Copy Public Key & Open Kalshi Profile**, sign in to Kalshi with Google, paste the public key, and paste back **only the UUID Key ID**—zero `.key` files downloaded or formatted.
3. **Drag-and-Drop `.key` / `.txt` / `.pem` / `.json` / `.env` Importer (`Live` & `Demo`):**
   - Auto-detects **Ed25519** (`~80x` faster signing, Kalshi web default since `2026-10-01`) and **RSA-2048** (`PKCS#1` & `PKCS#8`), extracts embedded UUIDs, verifies live `/portfolio/balance` across `Environment.PROD` (`api.elections.kalshi.com`) or `Environment.DEMO` (`demo-api.kalshi.co`), and preserves 100% legacy `{ kalshiApiKey, kalshiPrivateKey }` compatibility.

---

## 3. Global Sharp Edges & Invariants
- **Kalshi `-----BEGIN PRIVATE KEY-----` Disambiguation:** PKCS#8 PEM armor wraps both `Ed25519` and `RSA` private keys. Always dispatch via `isinstance(key, Ed25519PrivateKey)` (`backend/client.py::detect_key_algorithm`), never by PEM header substring.
- **Query-Parameter Stripping on Signatures:** Kalshi v2 pre-hash strings (`timestamp_ms + METHOD + path`) MUST strip `?query=...` before signing (`backend/client.py::KalshiBaseClient.request_headers`).
- **Relative Bundle Paths (`base: './'`):** Asset paths in `src/data/logoRegistry.js` MUST stay `./assets/logos/...` so Web (`http://localhost:3000`), Electron (`file://`), and Capacitor Android/iOS (`https://localhost`) resolve all `133` logos identically.
- **Kalshi OAuth CIMD Origin Requirement:** Kalshi's production OAuth server fetches `client_id` metadata over public HTTPS (`/.well-known/oauth-client.json`) unless a pre-registered `KALSHI_OAUTH_CLIENT_ID` is configured; when running on `localhost`, set `PUBLIC_BASE_URL` (e.g., Cloudflare Tunnel / ngrok) in the **Dev Platform** tab for live external CIMD callbacks.

---

## 4. Scoring & Performance Contract (Frozen)
| Dimension | Specification & Measured Result (`2026-12-30`) |
|---|---|
| **Automated Test Suites** | Backend: **`25/25` passed** (`python -m unittest discover -s backend/tests -v`, `3.68s`); Frontend: **`12/12` passed** (`npm test`, `0` warnings) |
| **Cryptographic Signing (`N=500`)** | Control `RSA-2048`: p50 `2,000.0 us` / p99 `2,531.2 us` (`256 B` sig) $\rightarrow$ Challenger `Ed25519`: **p50 `25.2 us` / p99 `40.6 us`** (`64 B` sig, **`79.4x` faster p50**) |
| **Backend Scaling (`1x=100 / 10x=1k / 100x=10k`)** | Orderbook extraction: p50 `0.062 / 0.444 / 3.896 ms` (`9.55 KiB` peak); Market discovery ranking: p50 `1.184 / 15.369 / 156.275 ms` (`10.84 MiB` peak) |
| **Frontend Core Scaling (`1x=50 / 10x=500 / 100x=5k`)** | Logo + binary math + 24-pt sparkline pipeline: total `1.73 / 8.03 / 57.70 ms` (**p50 `11.5 us/market`**, p99 `29.1 us/market` at `5,000` markets) |
| **Bundle & Visual Gates** | Vite build `1.56s` (`155.65 kB` gzip JS, `4.94 kB` gzip CSS); `133/133` logos byte-verified; Playwright E2E `0` console/page errors & `0` broken images across Desktop (`1440×900`) and iPhone (`393×852`) |

---

## 5. Reproduce, Run & Build Across All Platforms

```powershell
# 1. Install Python & Node dependencies
pip install -r requirements.txt
npm install

# 2. Start the Kalshi v2 + OAuth + Vault Backend (Port 5000)
python backend/server.py

# 3. Start Web & Web Developer Platform (Port 3000, proxies /api & /.well-known -> :5000)
npm run dev

# 4. Launch Native Desktop App (Electron 33; auto-spawns backend/server.py if needed)
npm run build
npm run desktop

# 5. Sync & Open Native Mobile Apps (Capacitor 6 Android & iOS)
npm run cap:sync
npx cap open android
npx cap open ios

# 6. Run Full Verification & Benchmarks
python -m unittest discover -s backend/tests -v
python backend/benchmark_backend.py
npm test
```

---

## 6. Child Folder Router
| Folder | Docs | Responsibility |
|---|---|---|
| [`backend/`](backend/README.md) | [`README`](backend/README.md) · [`ARCHIVE`](backend/ARCHIVE.md) · [`RESEARCH`](backend/RESEARCH.md) | Flask Kalshi Trade API v2 gateway, `Ed25519` + `RSA-2048` client, `Fernet` `AuthVault`, Google & Kalshi OAuth 2.0 `S256` PKCE + CIMD, `/api/dev/*` studio endpoints, `25` tests & `1x/10x/100x` benchmarks |
| [`src/`](src/README.md) | [`README`](src/README.md) · [`ARCHIVE`](src/ARCHIVE.md) · [`RESEARCH`](src/RESEARCH.md) | React 18 cross-platform Swipe Arena, 3-tab `KalshiConnectModal`, 13-tile Sector Explorer, live/paper `PortfolioView`, `DevPlatformView` API Studio, `logoRegistry.js`, and `12` Vitest specs |
| [`electron/`](electron/README.md) | [`README`](electron/README.md) · [`ARCHIVE`](electron/ARCHIVE.md) · [`RESEARCH`](electron/RESEARCH.md) | Electron 33 desktop shell with managed Python backend supervision and OAuth popup `window.opener` bridge |
| `android/` & `ios/` | Generated via `npx cap sync` | Capacitor 6 native mobile shells (`com.predswipe.app`) configured with `@capacitor/haptics`, `@capacitor/status-bar`, and `predswipe://auth/callback` OAuth deep-links |

---

## 7. Change Log (latest first)
| Date | Change | Commit |
|---|---|---|
| 2026-12-30 | Refined UI to a serious matte-carbon institutional Tinder swipe-to-trade architecture (`#09090B` matte surfaces, single centered 3-card physical stack, angled `YES`/`NO` drag stamps, circular Tinder control dock, on-demand orderbook/limit drawer, zero neon gradients/confetti/sidebars; CSS `-21%` to `3.99 kB` gzip) (`T-02`) | `working-tree` |
| 2026-12-30 | Delivered cross-platform Mobile (`android/`, `ios/` Capacitor 6), Web PWA + Web Developer Studio (`/dev`), Electron 33 Desktop, Easier Kalshi Connection (Google OAuth + Kalshi OAuth 2.0 `S256` PKCE/CIMD + 1-Click `Ed25519` Keygen + `.key` File Drop), `133` byte-verified team/asset logos, `37` total automated backend+frontend tests, `1x/10x/100x` benchmarks, and Three-File Folder Contracts (`T-01`) | `working-tree` |
