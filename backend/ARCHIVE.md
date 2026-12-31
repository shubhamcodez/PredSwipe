# PredSwipe Backend (`backend/`) — Archive

## 1. Trials (latest first)
| Date | ID & SHA | Exact delta vs Control | Contract, split & `N` | `data_basis` | Metrics (`Ctrl -> Chall`) | Causal diagnosis | Verdict & retest rule |
|---|---|---|---|---|---|---|---|
| 2026-12-30 | `T-B01` @ `7cce4a8` | `vs T-00` RSA-only `server.py`: added dual `Ed25519` (RFC 8032) + `RSA-PSS` signing, Fernet `AuthVault`, Google & Kalshi `S256` PKCE + CIMD (`/.well-known/oauth-client.json`), 1-click Ed25519 keygen + `.txt`/`.key`/`.json`/`.env` parser, 3-tier `_resolve_kalshi_auth`, and `/api/dev/*` telemetry/signing endpoints | `backend/README.md` frozen contract; `backend/tests/test_backend.py` (`N=25` tests) + `backend/benchmark_backend.py` (`N=500` signing/vault, `1x=100` / `10x=1,000` / `100x=10,000` scaling, `seed=20261230`) | Kalshi Trade API v2 (`api.elections.kalshi.com` & `demo-api.kalshi.co`), RFC 7636 PKCE, RFC 8032 Ed25519, Python `3.14.3`, `cryptography`, Windows 11 ARM64 (`win32-arm64`) | Ed25519 key support `0% -> 100%`; tests `0 -> 25/25` pass; request signing p50 `2,000.0 us -> 25.2 us` (`79.37x` faster), p99 `2,531.24 us -> 40.61 us` (`62.33x` faster), wire sig `256 B -> 64 B`, peak mem `1.16 -> 0.42 KiB`; keygen p50 `171.337 -> 0.051 ms` (`3,333.4x`); orderbook `1x/10x/100x` p50 `0.062 / 0.444 / 3.896 ms` (`9.55 KiB`); discover `1x/10x/100x` p50 `1.184 / 15.369 / 156.275 ms` (`10.84 MiB`); Fernet lookup p50 `41.5 us`, p99 `82.63 us` | Curve25519 deterministic Schnorr signing eliminates 2048-bit modular exponentiation and PSS salt hashing; cent-bucket dict aggregation bounds orderbook memory to `<=99` integer keys regardless of input depth; single-pass `inspect_private_key` inside `create_client` avoids duplicate PEM parsing | **keep (live)** |
| 2026-12-30 | `T-B00` @ `7cce4a8` | Initial benchmark harness wrapped `tracemalloc.start()` around inner `perf_counter_ns()` loop across `80,000` RSA-2048 signatures | `backend/benchmark_backend.py`; `N=2,000` + `100x` (`10,000` x `8` passes) | Python `3.14.3` `tracemalloc` C-allocator hook on `win32-arm64` | Benchmark wall time `> 60 s` (vs `7.08 s` after fix) and allocator hook overhead inflated microsecond latency samples | `tracemalloc` intercepts every `PyMem_Malloc`, contaminating sub-100us timing loops and multiplying 50k+ OpenSSL call runtime | **invalidated (by benchmark harness fix on 2026-12-30: separated pure `perf_counter_ns()` timing from isolated single-pass `tracemalloc` peak memory) — superseded by T-B01** |

## 2. Settled Do-Not-Retry Rules (latest first)
- **2026-12-30 `T-B00`:** Do not wrap `tracemalloc.start()` around microsecond `time.perf_counter_ns()` benchmark loops — Python's C-allocator hook distorts sub-millisecond latency measurements; always run timing unhooked and measure `peak_kib` in a separate single pass.
- **2026-12-30 `ADR-B001`:** Do not dispatch Kalshi signing based on PEM header strings (`BEGIN PRIVATE KEY` vs `BEGIN RSA PRIVATE KEY`) — PKCS#8 `BEGIN PRIVATE KEY` wraps both `Ed25519PrivateKey` and `RSAPrivateKey`; always load via `load_pem_private_key` and branch on `isinstance(private_key, Ed25519PrivateKey)`.
- **2026-12-30 `ADR-B002`:** Do not include URL query strings (`?status=open&limit=50`) in the Kalshi pre-sign message — Kalshi Trade API v2 verifies `timestamp_ms + METHOD + path.split('?')[0]` and rejects query-suffixed signatures with `401`.

## 3. Decisions & Superseded Designs (latest first)
### 2026-12-30 — ADR-B002: Encrypted Session Vault & Three-Tier Credential Resolution
- **Status:** Accepted (live in `auth_vault.py` & `server.py`).
- **Context:** Storing raw PEM private keys in browser `sessionStorage` required manual multi-line pasting per tab and exposed secret material to browser memory. At the same time, existing API callers and scripts rely on `{ kalshiApiKey, kalshiPrivateKey }` POST bodies, and Kalshi OAuth 2.0 (`read::mcp_portfolio`) provides read-only portfolio tokens without order-execution scopes.
- **Decision:**
  1. Encrypt all session records as Fernet (`AES-128-CBC + HMAC-SHA256`) ciphertext both in RAM (`AuthVault._encrypted_sessions`) and optionally on disk (`backend/.vault_sessions.enc` via atomic `mkstemp -> fsync -> os.replace`), indexed by `ps_sess_<32-hex>` tokens and normalized user email for cross-session Google sign-in restore.
  2. Resolve credentials in `_resolve_kalshi_auth` with strict priority: (1) explicit `{ kalshiApiKey, kalshiPrivateKey, env }`, (2) vaulted asymmetric trading key (`vault_trading_key`), (3) vaulted `kalshi_oauth` bearer token (permitted on `/api/balance`, `/api/portfolio`, `/api/markets`; guarded with `403 KALSHI_OAUTH_READ_ONLY` + `checkout_url` on `/api/place_order` and `/api/cancel_order`).
- **Supersedes:** Stateless RSA-only `{ kalshiApiKey, kalshiPrivateKey }` requirement on every route in `server.py`.

### 2026-12-30 — ADR-B001: Dual Asymmetric Signing (`Ed25519` RFC 8032 + `RSA-2048` PSS SHA-256)
- **Status:** Accepted (live in `client.py`, `auth_vault.py`, and `server.py`).
- **Context:** Kalshi switched web-generated API keys to `Ed25519` by default on 2026-10-01 while continuing to accept legacy `RSA-2048` PSS keys.
- **Decision:** Normalize PKCS#8, PKCS#1, escaped single-line `\n`, `.txt`, `.key`, `.json`, and `.env` inputs via `auth_vault.inspect_private_key`, auto-detect `Ed25519PrivateKey` vs `RSAPrivateKey` in `client.sign_request`, and provide 1-click server-side Ed25519 keypair generation (`POST /api/auth/kalshi/generate_keypair`) returning only the SPKI public key PEM to the browser.
- **Supersedes:** Legacy RSA-PSS-only `sign_pss_text` and manual PEM string splitting in `server.py::create_client`.

## 4. Retired Files (latest first)
No tracked files in `backend/` were deleted as of `2026-12-30` (`client.py`, `auth_vault.py`, and `server.py` were evolved in place).
