# PredSwipe Desktop Shell (`electron/`) — Archive

## 1. Trials (latest first)
| Date | ID & SHA | Exact delta vs Control | Contract, split & `N` | `data_basis` | Metrics (`Ctrl -> Chall`) | Causal diagnosis | Verdict & retest rule |
|---|---|---|---|---|---|---|---|
| 2026-12-30 | `E-01` @ `7cce4a8` | Added `electron/main.js` + `electron/preload.js` with auto-managed `backend/server.py` health probe and OAuth child-window bridge vs manual 2-terminal browser setup | `electron/README.md` contract; `N=3` window open routing classes (OAuth popup, external HTTPS, non-HTTP) | Electron `33.2.1` (`win32-arm64`), Node `v25.9.0`, Python `3.14.3` | Manual terminals required: `2 -> 0` (`npm run desktop`); OAuth popup `window.opener` retention: `0% (denied) -> 100% (isolated child BrowserWindow)` | Selective `setWindowOpenHandler` preserves `window.opener` for PKCE callbacks while preventing arbitrary navigation inside the main renderer | **keep (live)** |

## 2. Settled Do-Not-Retry Rules (latest first)
- **2026-12-30 `E-01`:** Never deny `accounts.google.com/o/oauth2` or `kalshi.com/oauth/authorize` in `setWindowOpenHandler` — opening OAuth popups via `shell.openExternal` severs `window.opener`, breaking `postMessage` session handoff in `file://` desktop builds.

## 3. Decisions & Superseded Designs (latest first)
### 2026-12-30 — ADR-E001: Pre-Spawn Port 5000 Health Check Before Child Spawn
- **Status:** Accepted (live).
- **Decision:** Poll `http://127.0.0.1:5000/api/health` before spawning `python backend/server.py` so developers running Flask manually in a separate terminal never hit `EADDRINUSE` port collisions.

## 4. Retired Files (latest first)
None.
