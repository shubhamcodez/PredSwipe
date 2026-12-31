# PredSwipe Backend (`backend/`) — Open Problems

> **Note:** Root problems `L-01` (Ed25519 private key rejection in `client.py` / `server.py`) and the backend scope of `P-01` (Google & Kalshi OAuth PKCE + CIMD + 1-click Ed25519 keygen + encrypted `AuthVault`) were resolved and verified on `2026-12-30` in [`ARCHIVE.md`](ARCHIVE.md) (`T-B01`).

## Open Problems (latest first)
### 2026-12-30 — `B-01`: Kalshi OAuth CIMD Requires Public `https://` Origin During Localhost Development
- **Where:** `backend/server.py::kalshi_oauth_start`, `backend/auth_vault.py::build_cimd_document`, `GET /.well-known/oauth-client.json`.
- **Evidence:** Per Kalshi's RFC draft Client ID Metadata Document (`client_id_metadata_document_supported: true`), Kalshi's authorization server (`https://kalshi.com/oauth/authorize`) fetches `client_id` over public HTTPS when no pre-registered `KALSHI_OAUTH_CLIENT_ID` is supplied. On `http://localhost:5000`, `GET /api/auth/providers` reports `public_https_required_for_cimd: true` and `POST /api/auth/kalshi/oauth/start` sets `isLocalhostWarning: true` (`test_16_kalshi_oauth_pkce_cimd_portfolio_and_readonly_order_guard`).
- **Impact:** End-to-end live browser redirects against `kalshi.com/oauth/authorize` from a developer laptop without an HTTPS tunnel (`cloudflared` / `ngrok` passed via `PREDSWIPE_PUBLIC_URL` or `POST /api/auth/config`) cannot have their `/.well-known/oauth-client.json` fetched by Kalshi's remote server, requiring users on bare localhost to use the 1-Click Ed25519 Key Generator or `.key`/`.txt` import instead.
- **Blocked by / `retest_only_if`:** `retest_only_if`: a public HTTPS tunnel URL is configured in `PREDSWIPE_PUBLIC_URL` or Kalshi issues a static public native-app `KALSHI_OAUTH_CLIENT_ID` permitting `http://127.0.0.1` loopback redirects (RFC 8252).
- **Acceptance:** Live redirect round-trip against `https://kalshi.com/oauth/authorize` returns an authorization code to `/api/auth/kalshi/oauth/callback` with `isLocalhostWarning == False`.

### 2026-12-30 — `B-02`: Upstream Kalshi OAuth Token Scope (`read::mcp_portfolio`) Does Not Grant Direct Order Placement
- **Where:** `backend/server.py::place_order`, `backend/server.py::cancel_order`, `backend/auth_vault.py::KALSHI_OAUTH_SCOPES`.
- **Evidence:** Kalshi's OAuth 2.0 metadata currently exposes scopes `read::mcp_portfolio`, `read::mcp_alerts`, and `write::mcp_alerts` without a `write::orders` or `trade` OAuth scope. `POST /api/place_order` under `mode == "kalshi_oauth"` fails closed with `403` `KALSHI_OAUTH_READ_ONLY` (`test_16_kalshi_oauth_pkce_cimd_portfolio_and_readonly_order_guard`).
- **Impact:** Users who connect *only* via Kalshi OAuth can sync live balances, positions, resting orders, and fills, and launch 1-tap Kalshi.com checkout, but must complete 1-click Ed25519 public-key binding (`POST /api/auth/kalshi/generate_keypair` -> `connect_key`) for in-app swipe execution.
- **Blocked by / `retest_only_if`:** `retest_only_if`: Kalshi adds an order-execution scope (e.g., `write::portfolio_orders` or `write::mcp_orders`) to `https://api.elections.kalshi.com/.well-known/oauth-authorization-server`.
- **Acceptance:** OAuth bearer token exchange includes the upstream trading scope and `POST /api/place_order` executes an IOC order on Demo/Prod without requiring an asymmetric keypair.

### 2026-12-30 — `B-03`: Regex Fallback Cost in `classify_predswipe_category` at `100x` (`10,000` Markets)
- **Where:** `backend/server.py::classify_predswipe_category`, `backend/server.py::normalize_and_rank_discover_events`.
- **Evidence:** `python backend/benchmark_backend.py` (`2026-12-30` @ `7cce4a8`) measures `normalize_and_rank_discover_events` p50 at `1.184 ms` (`1x=100`), `15.369 ms` (`10x=1,000`), and `156.275 ms` / p99 `166.594 ms` (`100x=10,000`, `peak_kib = 11,101.76 KiB`). While well inside the `500 ms` p99 gate and cached for `45 s` in `TTLCache`, markets without a recognized `KX*` prefix evaluate up to `11` compiled regexes per market.
- **Impact:** Cold uncached normalization of `>= 10,000` non-prefixed markets spends ~155 ms on the Python GIL thread.
- **Blocked by / `retest_only_if`:** `retest_only_if`: live `/api/discover` pagination expands beyond `2,500` uncached markets per refresh or p99 latency exceeds `100 ms` in production telemetry (`GET /api/dev/spec`).
- **Acceptance:** Single combined alternation regex with named capture groups (`(?P<nfl>...)`) or series-level memoization reduces `100x` (`10,000` items) p99 in `benchmark_backend.py` below `60.0 ms` with `0` category classification regressions across `test_backend.py`.
