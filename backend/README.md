# PredSwipe Python Backend (`backend/`)

> **Status:** `production` | **Last verified:** 2026-12-30 @ `7cce4a8`
> **Live Method:** `predswipe-kalshi-v2` — Dual-algorithm Kalshi Trade API v2 signing (`Ed25519` RFC 8032 + `RSA-2048` PSS SHA-256), Fernet-encrypted session vault (`AuthVault`), Google & Kalshi OAuth 2.0 `S256` PKCE + CIMD, and 11-category market/orderbook engine
> **History:** [`ARCHIVE.md`](ARCHIVE.md) | **Open problems:** [`RESEARCH.md`](RESEARCH.md) | **Parent:** [`../README.md`](../README.md)

## 1. Purpose & Live Method
- **Objective:** Provide a stateless-core, thread-safe Flask HTTP API bridging Web, PWA, Electron desktop, and Capacitor Android/iOS shells to Kalshi Trade API v2 (`prod` and `demo`), Google OAuth 2.0, Kalshi OAuth 2.0 (`S256` PKCE + CIMD), and an interactive Web Developer Platform.
- **Explicit non-goals:**
  - Never expose raw private keys (`private_key_pem`) or OAuth bearer/refresh tokens in any HTTP response (`AuthVault._sanitize_session`).
  - Never hold `AuthVault._lock`, `_CONFIG_LOCK`, or `TTLCache._lock` across network I/O.
  - Never claim Kalshi OAuth (`read::mcp_portfolio`) places trades directly; fail closed with `403 KALSHI_OAUTH_READ_ONLY` + `checkout_url` when no asymmetric trading key is bound.
- **Active specification:**
  - **Kalshi Request Signature:** `base64(Sign(f"{timestamp_ms}{METHOD.upper()}{path.split('?')[0]}"))` using `Ed25519PrivateKey.sign(msg)` (`64 B` raw signature) or `RSAPrivateKey.sign(msg, PSS(MGF1(SHA256), PSS.DIGEST_LENGTH), SHA256())` (`256 B` raw signature).
  - **Unified Credential Priority (`server.py::_resolve_kalshi_auth`):**
    1. Explicit request payload `{ kalshiApiKey, kalshiPrivateKey, env }` (100% legacy backward compatibility).
    2. Encrypted `vault_trading_key` resolved via `Authorization: Bearer <sessionToken>`, `payload.sessionToken`, or `?sessionToken=`.
    3. Encrypted `kalshi_oauth` bearer token (`read::mcp_portfolio`) for `/api/balance` and `/api/portfolio`.
  - **Implied Binary Orderbook Conservation (`server.py::build_orderbook_summary`):** `yes_ask = 100 - max(no_bids)` cents, `no_ask = 100 - max(yes_bids)` cents, `spread = yes_ask - yes_bid` cents (`1..99` cent bounds).

## 2. Files & Symbols
| File | Symbols | Role |
|---|---|---|
| `server.py` | `::app`, `::vault`, `::RUNTIME_OAUTH_CONFIG`, `::create_client`, `::_resolve_kalshi_auth`, `::extract_orderbook_levels`, `::build_orderbook_summary`, `::classify_predswipe_category`, `::normalize_and_rank_discover_events` | Flask HTTP server, unified 3-tier credential resolver, Google/Kalshi OAuth PKCE callbacks, 1-click Ed25519 key onboarding, order execution, 500-call latency ring buffer, and `/api/dev/*` platform routes |
| `client.py` | `::Environment`, `::detect_key_algorithm`, `::sign_request`, `::KalshiBaseClient`, `::KalshiHttpClient`, `::KalshiWebSocketClient` | Kalshi Trade API v2 sync/WS client supporting both `Ed25519PrivateKey` and `RSAPrivateKey` across `Environment.PROD` (`https://api.elections.kalshi.com`) and `Environment.DEMO` (`https://demo-api.kalshi.co`) |
| `auth_vault.py` | `::AuthVault`, `::OAuthStateStore`, `::inspect_private_key`, `::parse_kalshi_credential_blob`, `::generate_kalshi_ed25519_keypair`, `::create_pkce_challenge`, `::verify_pkce_challenge`, `::build_cimd_document` | Pure PKCS#8/PKCS#1 PEM normalizer, `.txt`/`.key`/`.json`/`.env` credential parser, RFC 7636 `S256` PKCE + CIMD builders, and Fernet (`AES-128-CBC + HMAC-SHA256`) session/email vault with atomic `temp -> fsync -> os.replace` persistence |
| `benchmark_backend.py` | `::run_benchmarks`, `::_measure_samples_us` | Deterministic Control (`RSA-2048`) vs Challenger (`Ed25519`) signing/keygen benchmark and `1x`/`10x`/`100x` orderbook + market discovery scaling suite |
| `tests/test_backend.py` | `::BackendCryptoAndVaultTests`, `::BackendServerApiTests` | `25` unit and integration tests covering Ed25519/RSA verification, credential blob parsing, PKCE/CIMD, vault encryption, OAuth callbacks, legacy/vaulted order placement, and dev platform telemetry |

## 3. Interfaces & Data
| Kind | Name | Contract |
|---|---|---|
| HTTP | `GET /api/health` | Returns `200` `{ status: "ok", service: "predswipe-kalshi-v2", capabilities }` |
| HTTP | `GET /.well-known/oauth-client.json`, `GET /api/auth/kalshi/cimd.json` | Returns RFC draft OAuth Client ID Metadata Document (`client_id`, `redirect_uris`, `S256`) |
| HTTP | `GET /api/auth/providers` | Returns Google OAuth, Kalshi OAuth (CIMD), and Ed25519/RSA trading key capability status |
| HTTP | `POST /api/auth/config` | Mutates `RUNTIME_OAUTH_CONFIG` (`googleClientId`, `googleClientSecret`, `kalshiOauthClientId`, `publicBaseUrl`, `frontendOrigin`) and returns updated provider status |
| HTTP | `GET,POST /api/auth/session` | Returns sanitized public session (`authenticated`, `user`, `kalshi`); `0` secret fields |
| HTTP | `POST /api/auth/google/start`, `GET /api/auth/google/callback` | Google OAuth 2.0 `S256` PKCE redirect/popup flow (`PREDSWIPE_OAUTH_COMPLETE`) or `dev_quick_connect_ready` fallback |
| HTTP | `POST /api/auth/google/verify_credential`, `POST /api/auth/google/quick_connect` | Verifies GIS `id_token`/`accessToken` or signs in dev Google profile, restoring vaulted Kalshi keys matched by email |
| HTTP | `POST /api/auth/kalshi/oauth/start`, `GET /api/auth/kalshi/oauth/callback` | Kalshi OAuth 2.0 `S256` PKCE + CIMD exchange against `https://kalshi.com/oauth/authorize` and `https://api.elections.kalshi.com/v1/oauth/token` |
| HTTP | `POST /api/auth/kalshi/generate_keypair` | Vaults a fresh `Ed25519` private key (`51 us` p50) and returns SPKI `publicKeyPem` + `kalshiProfileUrl` |
| HTTP | `POST /api/auth/kalshi/connect_key` | Binds `usePendingGeneratedKey`, `rawCredentialText` (`.txt`/`.key`/`.json`/`.env`), or `kalshiApiKey` + `kalshiPrivateKey`; optional non-fatal `verifyLive` balance check |
| HTTP | `POST /api/auth/logout` | Clears full session or Kalshi binding only (`kalshiOnly: true`) |
| HTTP | `GET,POST /api/discover` | Returns stratified live Kalshi binary markets across 11 categories (`45s` `TTLCache`, graceful degraded mode offline) |
| HTTP | `GET,POST /api/orderbook` | Returns normalized cent & `orderbook_fp` bids, implied asks, `spread`, and `mid_price` |
| HTTP | `GET,POST /api/balance`, `GET,POST /api/portfolio`, `GET,POST /api/markets` | Supports explicit keys, vaulted `Ed25519`/`RSA` keys, and `kalshi_oauth` Bearer token; `400` when unauthenticated |
| HTTP | `POST /api/place_order`, `POST /api/cancel_order` | Executes Market (`IOC` at implied ask with single-market ask fallback) or Limit (`GTC`, `1..99`¢) orders; returns `403 KALSHI_OAUTH_READ_ONLY` when authenticated solely via Kalshi OAuth |
| HTTP | `GET /api/dev/spec`, `POST /api/dev/sign_preview` | Endpoint catalog, `curl`/`python`/`javascript` snippets, live `p50Ms`/`p95Ms`/`p99Ms` ring-buffer telemetry, and microsecond `Ed25519` vs `RSA` live signature benchmark |
| Encrypted Store | `backend/.vault_key`, `backend/.vault_sessions.enc` | Gitignored Fernet key (`0o600` best-effort) and outer-encrypted JSON envelope written via atomic `tempfile.mkstemp -> fsync -> os.replace` when `PREDSWIPE_PERSIST_VAULT != "0"` |

## 4. Scoring & Performance Contract (Frozen)
| Dimension | Specification |
|---|---|
| **Primary KPI(s)** | (1) Automated test pass rate (`100%`, `>= 20` tests); (2) Cryptographic signing p99 latency (`< 2,000 us` Ed25519, `< 5,000 us` RSA-2048); (3) Zero plaintext secret exposure in RAM/disk/HTTP |
| **Control baseline** | `RSA-2048 PSS SHA-256` (`T-00` @ `7cce4a8` legacy signing path) |
| **Sample sizes (`N`)** | Signing & Vault: `N=500` warm + cold + isolated `tracemalloc` pass; Scaling: `1x` (`100`), `10x` (`1,000`), `100x` (`10,000`) items (`seed=20261230`) |
| **Performance budgets** | Ed25519 sign p99 `< 2.0 ms` (measured `0.041 ms`); Orderbook `100x` (`10,000` levels) p99 `< 150 ms` (measured `4.600 ms`); Market normalization `100x` (`10,000` markets) p99 `< 500 ms` (measured `166.594 ms`); Vault lookup p99 `< 2.0 ms` (measured `0.083 ms`) |
| **Hard promotion gates** | `25/25` unit/integration tests green; `0` plaintext private keys in `_encrypted_sessions`, `.vault_sessions.enc`, or `/api/auth/session`; 100% legacy `{kalshiApiKey, kalshiPrivateKey}` backward compatibility |

### Measured Benchmark Summary (`2026-12-30` @ `7cce4a8`, Python `3.14.3`, `win32-arm64`)
| Workload | Control (`RSA-2048`) | Challenger (`Ed25519` / v2 Engine) | Measured Delta |
|---|---|---|---|
| **Single Request Sign (`N=500`)** | p50 `2,000.0 us`, p99 `2,531.24 us`, `256 B` sig, `1.16 KiB` | p50 `25.2 us`, p99 `40.61 us`, `64 B` sig, `0.42 KiB` | **`79.37x` faster p50**, **`62.33x` faster p99**, **`-75.0%` wire bytes** |
| **Keypair Generation** | p50 `171.337 ms`, p99 `317.796 ms` (`N=10`) | p50 `0.051 ms`, p99 `0.098 ms` (`N=200`) | **`3,333.4x` faster p50** |
| **Orderbook Summary (`1x / 10x / 100x`)** | — | p50 `0.062 / 0.444 / 3.896 ms` (`4.600 ms` p99 @ `10k`), peak `9.55 KiB` | Sub-linear `62.84x` for `100x` items (`<=99` cent bucket cap) |
| **Discover Ranking (`1x / 10x / 100x`)** | — | p50 `1.184 / 15.369 / 156.275 ms` (`166.594 ms` p99 @ `10k`), peak `10.84 MiB` | Empirical `O(N log N)` (`131.99x` for `100x` items) |
| **Fernet Vault Lookup (`N=500`)** | Plaintext `sessionStorage` | p50 `41.5 us`, p99 `82.63 us`, peak `6.62 KiB` | Sub-`0.1 ms` encrypted session resolution |

## 5. Reproduce & Test
```powershell
python -m unittest discover -s backend/tests -v
python backend/benchmark_backend.py
```

## 6. Child Folders
| Folder | Purpose |
|---|---|
| `tests/` | Automated `unittest` + `unittest.mock` cryptographic, OAuth PKCE, vault, and Flask route suite (`test_backend.py`) |

## 7. Change Log (latest first)
| Date | Change | Commit |
|---|---|---|
| 2026-12-30 | Wired `AuthVault`, Google & Kalshi OAuth 2.0 `S256` PKCE + CIMD (`/.well-known/oauth-client.json`), 1-click `Ed25519` keygen/connect, 3-tier `_resolve_kalshi_auth` across Prod & Demo, 500-request latency telemetry, `/api/dev/spec` + `/api/dev/sign_preview`, `25` automated tests, and `1x`/`10x`/`100x` benchmark suite (`T-B01`) | `7cce4a8` |
