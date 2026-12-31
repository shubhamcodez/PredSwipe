# PredSwipe — Open Problems

> Closed in `T-01` on `2026-12-30` (recorded in [`ARCHIVE.md`](ARCHIVE.md)): `L-01` (`Ed25519` + `RSA` signing parity), `P-01` (Google & Kalshi OAuth 2.0 `S256` PKCE + 1-click `Ed25519` vault onboarding), and `P-02` (`13/13` sectors, `133` verified crests, Web Dev Studio, and `android/` + `ios/` Capacitor shells).

## Open Problems (latest first)
### 2026-12-30 — `R-01`: Public HTTPS Domain / Tunnel Required for Live External Kalshi CIMD OAuth Redirects
- **Where:** `backend/server.py::oauth_client_metadata`, `src/components/DevPlatformView.js`.
- **Evidence:** Kalshi's production OAuth authorization server (`https://kalshi.com/oauth/authorize`, `client_id_metadata_document_supported: true`) fetches the client's `/.well-known/oauth-client.json` metadata over public HTTPS unless a pre-registered `KALSHI_OAUTH_CLIENT_ID` is supplied. Local `http://127.0.0.1:5000` origins cannot be fetched by Kalshi's remote servers without an HTTPS tunnel (`PUBLIC_BASE_URL`).
- **Impact:** Local-only users without an HTTPS tunnel (Cloudflare Tunnel / ngrok) or registered `KALSHI_OAUTH_CLIENT_ID` use Google Quick-Connect + 1-Click Vaulted `Ed25519` Keypair or `.key` File Drop rather than live remote CIMD token exchange.
- **Blocked by / `retest_only_if`:** `retest_only_if`: Deployed behind a public HTTPS origin (`PREDSWIPE_PUBLIC_URL=https://...`) or issued a registered Kalshi partner `client_id`.
- **Acceptance:** End-to-end browser redirect against `https://kalshi.com/oauth/authorize` fetches `https://<domain>/.well-known/oauth-client.json` (`200 OK`) and completes `POST /v1/oauth/token` with live `read::mcp_portfolio` scopes.

### 2026-12-30 — `R-02`: App Store / Play Store & Desktop Code-Signing Distribution Pipelines
- **Where:** `android/`, `ios/`, `electron/main.js`.
- **Evidence:** Native Capacitor (`android/`, `ios/`) and Electron (`electron/`) shells are generated, synced, and verified locally (`npx cap sync` `0.347s`), while production store binaries (`.aab`, `.ipa`, Authenticode `.exe`, notarized `.dmg`) require Apple Developer, Google Play, and OS code-signing keys.
- **Impact:** Mobile and desktop builds run directly via Android Studio, Xcode, and `npm run desktop`, awaiting release signing credentials for public store submission.
- **Blocked by / `retest_only_if`:** `retest_only_if`: Apple Developer Team ID, Android keystore, and desktop signing certificates are provisioned in CI.
- **Acceptance:** Signed release artifacts pass Play Console / TestFlight / Windows SmartScreen validation on clean devices.
