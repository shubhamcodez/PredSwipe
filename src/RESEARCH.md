# PredSwipe Frontend (`src/`) — Open Problems

## Open Problems (latest first)
### 2026-12-30 — `P-F01`: Live WebSocket Orderbook Delta Streaming in `SwipeArena`
- **Where:** `src/components/SwipeArena.js` (`useEffect` polling `fetchOrderbook(currentMarket.ticker)`), `src/services/apiClient.js::fetchOrderbook`.
- **Evidence:** Active card orderbook depth currently hydrates via HTTP `GET/POST /api/orderbook` on card focus (`1` request per card transition, `45s` backend `TTLCache`), rather than subscribing to continuous sub-second Kalshi WebSocket `orderbook_delta` frames while a user lingers on a fast-moving live sports market.
- **Impact:** Spread and top-of-book depth on a stationary card only update on card change or manual refresh (`RefreshCw` button) rather than ticking intra-second during live in-game play.
- **Blocked by / `retest_only_if`:** `retest_only_if`: backend exposes a multiplexed SSE/WebSocket fan-out endpoint (e.g., `/api/stream/orderbook?ticker=...`) so browser clients do not require raw Kalshi signing keys in renderer memory.
- **Acceptance:** End-to-end test proves live `orderbook_delta` updates mutate `SwipeArena` depth bars within `< 250 ms` with `0` secret material in browser memory and `< 1%` idle CPU overhead.

### 2026-12-30 — `P-F02`: Public HTTPS Tunnel Automation for Localhost Kalshi OAuth CIMD
- **Where:** `src/components/KalshiConnectModal.js`, `src/components/DevPlatformView.js` (`PUBLIC_BASE_URL` input).
- **Evidence:** Kalshi's RFC draft Client ID Metadata Document (`client_id_metadata_document_supported: true`) requires `client_id` to be a publicly reachable `https://` URL serving `/.well-known/oauth-client.json` unless an explicit registered `KALSHI_OAUTH_CLIENT_ID` is configured. On raw `http://localhost:3000` without a tunnel or registered client ID, users must paste a `PUBLIC_BASE_URL` (e.g., Cloudflare Tunnel / ngrok) in `DevPlatformView` or use the 1-Click Ed25519 Keypair / Google Quick-Connect tabs.
- **Impact:** Localhost developers testing Kalshi OAuth PKCE without a registered `client_id` need an external HTTPS tunnel URL.
- **Blocked by / `retest_only_if`:** `retest_only_if`: a hosted `https://` CIMD endpoint or automated local tunnel helper is added to dev startup scripts.
- **Acceptance:** Clicking `Connect Kalshi via OAuth 2.0` from a fresh localhost checkout completes full `kalshi.com/oauth/authorize` round-trip with `0` manual URL configuration.
