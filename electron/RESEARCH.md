# PredSwipe Desktop Shell (`electron/`) — Open Problems

## Open Problems (latest first)
### 2026-12-30 — `E-P01`: Code-Signed OS Installer Packaging (`electron-builder`)
- **Where:** `electron/main.js`, `package.json`.
- **Evidence:** `npm run desktop` launches the native `win32-arm64` Electron binary directly against `build/index.html`, but no `.exe`/`.dmg`/`.AppImage` code-signed installer target is configured yet.
- **Impact:** End-user desktop distribution outside developer checkouts requires manual Node/Python runtime presence.
- **Blocked by / `retest_only_if`:** `retest_only_if`: Windows Authenticode / Apple Developer signing certificates and bundled PyInstaller backend binary are provisioned.
- **Acceptance:** Signed `.exe` and `.dmg` artifacts launch cleanly on a fresh VM without pre-installed Python or Node.js.
