# PredSwipe Desktop Shell (`electron/`)

> **Status:** `production` | **Last verified:** 2026-12-30 @ `7cce4a8` (dirty)
> **Live Method:** `Electron 33 native desktop shell with auto-managed Flask Kalshi v2 backend + OAuth popup bridge`
> **History:** [`ARCHIVE.md`](ARCHIVE.md) | **Open problems:** [`RESEARCH.md`](RESEARCH.md) | **Parent:** [`../README.md`](../README.md)

## 1. Purpose & Live Method
- **Objective:** Wrap the cross-platform Vite production bundle (`../build/index.html`) or live dev server (`http://localhost:3000`) in a secure native desktop window (`win32-arm64`, `win32-x64`, `darwin`, `linux`) while automatically starting and tearing down `backend/server.py` (`127.0.0.1:5000`).
- **Non-goals:** Duplicating UI or Kalshi signing logic in Node.js (all cryptographic signing and Fernet vaulting remain single-sourced in `../backend/`).
- **Active specification:**
  - `BrowserWindow` (`1360x880`, min `390x680`, `#07090E` obsidian chrome, `contextIsolation: true`, `nodeIntegration: false`).
  - Health probe `GET http://127.0.0.1:5000/api/health` (`1200 ms` timeout); spawns `python backend/server.py` with `PREDSWIPE_NO_RELOAD=1` only if port `5000` is not already serving, and terminates managed child on `app.on('will-quit')`.
  - OAuth popup routing: permits child `BrowserWindow` popups for `accounts.google.com/o/oauth2`, `kalshi.com/oauth/authorize`, and `/api/auth/*` so `window.opener.postMessage` completes Google & Kalshi OAuth 2.0 PKCE flows natively; routes external web links (`kalshi.com/markets/...`, `kalshi.com/account/profile`) to the OS default browser via `shell.openExternal`.

## 2. Files & Symbols
| File | Symbols | Role |
|---|---|---|
| `main.js` | `::checkBackendHealth`, `::waitForBackendReady`, `::ensureBackendRunning`, `::stopManagedBackend`, `::createMainWindow` | Electron main-process lifecycle, backend process supervision, and OAuth/external window policy |
| `preload.js` | `window.predswipeDesktop` | Read-only `contextBridge` surface (`{ isDesktop: true, platform, version }`) |

## 3. Interfaces & Data
| Kind | Name | Contract |
|---|---|---|
| IPC / Bridge | `window.predswipeDesktop` | Frozen object `{ isDesktop: true, platform: string, version: string }` |
| HTTP Probe | `GET http://127.0.0.1:5000/api/health` | `200 OK` skips duplicate Python spawn; non-2xx triggers managed `spawn(python, ['backend/server.py'])` |

## 4. Scoring & Performance Contract (Frozen)
| Dimension | Specification |
|---|---|
| **Primary KPI(s)** | Cold boot to interactive renderer `< 2,500 ms`; `0` orphan Python child processes after window exit |
| **Control baseline** | Manual two-terminal startup (`python backend/server.py` + browser tab) |
| **Performance budgets** | Health check timeout `<= 1,200 ms`; backend readiness poll `250 ms` interval (`<= 6,000 ms` cap) |
| **Hard promotion gates** | `contextIsolation: true`, `nodeIntegration: false`, OAuth popup `window.opener` preserved, clean shutdown on `will-quit` |

## 5. Reproduce & Test
```powershell
npm run build
npm run desktop
# Or against live Vite dev server:
npm run desktop:dev
```

## 6. Child Folders
None (`electron/` is a leaf module).

## 7. Change Log (latest first)
| Date | Change | Commit |
|---|---|---|
| 2026-12-30 | Added selective child `BrowserWindow` allowance for Google & Kalshi OAuth 2.0 PKCE popups (`window.opener.postMessage`) while keeping external URLs on `shell.openExternal`; added Three-File Folder Contract | `working-tree` |
| 2026-12-30 | Initial Electron 33 desktop shell with managed `backend/server.py` startup/teardown and `preload.js` bridge | `working-tree` |
