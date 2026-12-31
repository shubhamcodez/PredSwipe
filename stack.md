# PredSwipe — Stack & Safety Invariants

> **Last verified:** 2026-12-30 @ `7cce4a8`

## 1. Allowed Languages & Runtimes
| Layer | Runtime / Language | Allowed Libraries | Forbidden Patterns |
|---|---|---|---|
| **Backend API & Auth Vault** | Python `>=3.11` (`3.14.3` verified) | `flask`, `flask-cors`, `requests`, `cryptography` (`Ed25519PrivateKey`, `RSAPrivateKey`, `Fernet`), `httpx`, `websockets`, `python-dotenv` | Storing plaintext private keys on disk; breaking legacy `POST /api/place_order`, `/api/balance`, `/api/markets` JSON contracts; blocking locks across network I/O |
| **Web, PWA & Dev Platform** | ES2022 / JSX on Node `>=20` (`v25.9.0` verified), Vite `^6.0`, React `^18.3` | `react-router-dom`, `framer-motion`, `lucide-react`, `canvas-confetti` | Hardcoded `http://localhost:5000` without configurable API base; layout shifts on tabular numerals; unverified external image hotlinks on cards |
| **Mobile Native Shells** | Capacitor `^6.2` (`android/`, `ios/`) | `@capacitor/core`, `@capacitor/android`, `@capacitor/ios`, `@capacitor/haptics`, `@capacitor/status-bar` | Missing `viewport-fit=cover` / `env(safe-area-inset-*)`; absolute `/` asset paths instead of `./` relative bundles |
| **Desktop Shell** | Electron `^33.2` (`win32-arm64` / cross-OS) | `electron` (`contextIsolation: true`, `nodeIntegration: false`) | Exposing raw Node.js `require` to renderer; leaving orphan Python processes on `will-quit` |

## 2. Global Architectural & Safety Invariants
1. **100% Backward-Compatible Order Placement Contract:** `POST /api/place_order`, `POST /api/balance`, and `POST /api/markets` MUST preserve full compatibility with `{ kalshiApiKey, kalshiPrivateKey, ticker, side, count, order_mode }` payloads while additionally accepting `{ sessionToken, env }` from the encrypted OAuth/Key vault.
2. **Dual-Algorithm Kalshi Signing Parity:** Every authenticated Kalshi Trade API v2 request MUST auto-detect `Ed25519PrivateKey` (Kalshi default since 2026-10-01; direct RFC 8032 signature over `timestamp_ms + METHOD + path_without_query`) vs `RSAPrivateKey` (RSA-PSS SHA-256 with `MGF1(SHA256)` and `PSS.DIGEST_LENGTH`).
3. **Honest OAuth Boundary:**
   - **Google OAuth 2.0 (`S256` PKCE + GIS)** authenticates user identity and unlocks the encrypted per-session credential vault.
   - **Kalshi OAuth 2.0 (`S256` PKCE + RFC draft CIMD `/.well-known/oauth-client.json`)** targets `https://kalshi.com/oauth/authorize` and `https://api.elections.kalshi.com/v1/oauth/token` for `read::mcp_portfolio`, `read::mcp_alerts`, and `write::mcp_alerts` plus verified `kalshi.com/markets/...` 1-tap Google-authenticated checkout handoff.
   - **In-App Direct Order Execution** uses asymmetric `Ed25519` or `RSA-2048` keys (simplified via 1-click in-app Ed25519 keypair generation + public-key copy OR drag-and-drop `.key`/`.txt`/`.pem` import), or runs in **Live Paper Mode** against real live Kalshi orderbooks when trading keys are not attached.
4. **Pure Core, Imperative Shell:** Payoff math, implied probability, fee/payout sizing, orderbook level extraction, category classification, and logo resolution are pure deterministic functions tested at `1x`/`10x`/`100x` scale; network I/O never holds cache locks.
5. **Asset Integrity:** Every logo in `public/assets/logos/` must be byte-verified (`>500 B` or valid `<svg` / magic header, `0` HTML error pages) and referenced via relative `./assets/logos/...` paths for Web, Electron `file://`, and Capacitor Android/iOS parity.
