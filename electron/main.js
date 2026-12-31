const { app, BrowserWindow, shell } = require('electron');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');
const BACKEND_HEALTH_URL = 'http://127.0.0.1:5000/api/health';
const IS_DEV = process.argv.includes('--dev') || Boolean(process.env.ELECTRON_START_URL);

let mainWindow = null;
let backendProcess = null;

function checkBackendHealth(timeoutMs = 1200) {
  return new Promise((resolve) => {
    const req = http.get(BACKEND_HEALTH_URL, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 300);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForBackendReady(maxWaitMs = 6000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    // eslint-disable-next-line no-await-in-loop
    const healthy = await checkBackendHealth(800);
    if (healthy) {
      return true;
    }
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function stopManagedBackend() {
  if (!backendProcess) {
    return;
  }
  const proc = backendProcess;
  backendProcess = null;
  try {
    if (!proc.killed) {
      proc.kill();
    }
  } catch {
    // Ignore cleanup errors during shutdown
  }
}

async function ensureBackendRunning() {
  const alreadyUp = await checkBackendHealth();
  if (alreadyUp) {
    return;
  }

  const pythonCmd = process.env.PYTHON_EXECUTABLE || 'python';
  const serverScript = path.join('backend', 'server.py');

  try {
    const child = spawn(pythonCmd, [serverScript], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        PREDSWIPE_NO_RELOAD: '1',
        PYTHONUNBUFFERED: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    backendProcess = child;

    child.on('error', (err) => {
      console.warn('[PredSwipe Desktop] Backend spawn warning:', err.message);
      if (backendProcess === child) {
        backendProcess = null;
      }
    });

    child.on('exit', () => {
      if (backendProcess === child) {
        backendProcess = null;
      }
    });

    await waitForBackendReady(5000);
  } catch (err) {
    console.warn('[PredSwipe Desktop] Unable to start backend automatically:', err.message);
  }
}

function createMainWindow() {
  const windowOptions = {
    width: 1360,
    height: 880,
    minWidth: 390,
    minHeight: 680,
    backgroundColor: '#07090E',
    titleBarStyle: 'hiddenInset',
    titleBarOverlay: {
      color: '#07090E',
      symbolColor: '#E2E8F0',
      height: 36,
    },
    autoHideMenuBar: true,
    darkTheme: true,
    icon: path.join(__dirname, '../public/logo512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  };

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const isOAuthPopup =
      url.includes('accounts.google.com/o/oauth2') ||
      url.includes('kalshi.com/oauth/authorize') ||
      url.includes('/api/auth/');

    if (isOAuthPopup) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 540,
          height: 700,
          backgroundColor: '#07090E',
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
          },
        },
      };
    }

    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const startUrl =
    process.env.ELECTRON_START_URL || (IS_DEV ? 'http://localhost:3000' : null);

  if (startUrl) {
    mainWindow.loadURL(startUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../build/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await ensureBackendRunning();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  stopManagedBackend();
});
