/**
 * PredSwipe Cross-Platform Smart API Client
 *
 * - Dynamically resolves backend origin across Web (`vite` proxy `''`), Electron (`file://` -> `http://127.0.0.1:5000`),
 *   and Capacitor iOS/Android (`localStorage['predswipe_api_base']`).
 * - Automatically attaches `Authorization: Bearer <sessionToken>` when an encrypted vault session is active.
 * - Preserves 100% backward compatibility with legacy `{ kalshiApiKey, kalshiPrivateKey }` payloads
 *   while seamlessly supporting `{ sessionToken, env }`.
 * - Tracks rolling `p50`/`p95`/`p99` client-measured RTT telemetry and falls back cleanly when offline.
 */

export const API_BASE_STORAGE_KEY = 'predswipe_api_base';
export const SESSION_TOKEN_STORAGE_KEY = 'predswipe_session_token';
export const OAUTH_LOCAL_CONFIG_KEY = 'predswipe_oauth_config_cache';

const DEFAULT_TIMEOUT_MS = 7500;
const MAX_TELEMETRY_SAMPLES = 120;

const telemetrySamples = [];

function safeGetStorage(storage, key) {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(storage, key, value) {
  try {
    if (!storage) return;
    if (value === null || value === undefined || value === '') {
      storage.removeItem(key);
    } else {
      storage.setItem(key, String(value));
    }
  } catch {
    // Ignore private-mode storage errors
  }
}

export function getApiBase() {
  if (typeof window !== 'undefined') {
    const override = safeGetStorage(window.localStorage, API_BASE_STORAGE_KEY);
    if (override && override.trim()) {
      return override.trim().replace(/\/+$/, '');
    }
    if (window.location && window.location.protocol === 'file:') {
      return 'http://127.0.0.1:5000';
    }
  }
  const envUrl =
    typeof process !== 'undefined' && process.env && process.env.REACT_APP_API_URL
      ? String(process.env.REACT_APP_API_URL).trim()
      : '';
  return envUrl ? envUrl.replace(/\/+$/, '') : '';
}

export function setApiBase(nextBaseUrl) {
  if (typeof window === 'undefined') return '';
  const cleaned = String(nextBaseUrl || '').trim().replace(/\/+$/, '');
  safeSetStorage(window.localStorage, API_BASE_STORAGE_KEY, cleaned);
  return getApiBase();
}

export function getSessionToken() {
  if (typeof window === 'undefined') return '';
  return (
    safeGetStorage(window.localStorage, SESSION_TOKEN_STORAGE_KEY) ||
    safeGetStorage(window.sessionStorage, SESSION_TOKEN_STORAGE_KEY) ||
    ''
  ).trim();
}

export function setSessionToken(token) {
  if (typeof window === 'undefined') return '';
  const cleaned = String(token || '').trim();
  safeSetStorage(window.localStorage, SESSION_TOKEN_STORAGE_KEY, cleaned);
  return cleaned;
}

export function clearSessionToken() {
  if (typeof window === 'undefined') return;
  safeSetStorage(window.localStorage, SESSION_TOKEN_STORAGE_KEY, '');
  safeSetStorage(window.sessionStorage, SESSION_TOKEN_STORAGE_KEY, '');
}

export function getLegacySessionKeys() {
  if (typeof window === 'undefined') {
    return { kalshiApiKey: '', kalshiPrivateKey: '' };
  }
  return {
    kalshiApiKey: (safeGetStorage(window.sessionStorage, 'kalshiApiKey') || '').trim(),
    kalshiPrivateKey: (safeGetStorage(window.sessionStorage, 'kalshiPrivateKey') || '').trim(),
  };
}

function nowHighRes() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function recordTelemetrySample({ path, method, status, ok, durationMs }) {
  telemetrySamples.push({
    path,
    method,
    status,
    ok,
    durationMs: Number(durationMs.toFixed(2)),
    at: new Date().toISOString(),
  });
  if (telemetrySamples.length > MAX_TELEMETRY_SAMPLES) {
    telemetrySamples.shift();
  }
}

function percentile(sortedNums, p) {
  if (!sortedNums.length) return 0;
  const idx = Math.min(
    sortedNums.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedNums.length) - 1)
  );
  return Number(sortedNums[idx].toFixed(2));
}

export function getApiTelemetry() {
  const durations = telemetrySamples.map((s) => s.durationMs).sort((a, b) => a - b);
  const last = telemetrySamples[telemetrySamples.length - 1] || null;
  return {
    count: telemetrySamples.length,
    lastMs: last ? last.durationMs : null,
    p50Ms: percentile(durations, 50),
    p95Ms: percentile(durations, 95),
    p99Ms: percentile(durations, 99),
    history: [...telemetrySamples].reverse().slice(0, 20),
  };
}

function buildAuthFields(auth = {}) {
  const safeAuth = auth && typeof auth === 'object' ? auth : {};
  const sessionToken = (safeAuth.sessionToken || getSessionToken() || '').trim();
  const legacy = getLegacySessionKeys();
  const kalshiApiKey = (safeAuth.kalshiApiKey || legacy.kalshiApiKey || '').trim();
  const kalshiPrivateKey = (safeAuth.kalshiPrivateKey || legacy.kalshiPrivateKey || '').trim();
  const env = safeAuth.env || undefined;

  const payload = {};
  if (sessionToken) payload.sessionToken = sessionToken;
  if (kalshiApiKey) payload.kalshiApiKey = kalshiApiKey;
  if (kalshiPrivateKey) payload.kalshiPrivateKey = kalshiPrivateKey;
  if (env) payload.env = env;
  return payload;
}

/**
 * Core HTTP caller with Bearer session token injection, latency telemetry, and clean error normalization.
 */
export async function apiRequest(
  path,
  {
    method = 'GET',
    body,
    headers = {},
    sessionToken,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    baseUrlOverride,
  } = {}
) {
  const resolvedBase = baseUrlOverride !== undefined ? baseUrlOverride : getApiBase();
  const normalizedPath = path.startsWith('http')
    ? path
    : `${resolvedBase}${path.startsWith('/') ? path : `/${path}`}`;

  const activeToken = (sessionToken !== undefined ? sessionToken : getSessionToken()).trim();
  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };
  if (activeToken) {
    reqHeaders.Authorization = `Bearer ${activeToken}`;
  }
  if (body !== undefined && body !== null && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  const startedAt = nowHighRes();
  try {
    const response = await fetch(normalizedPath, {
      method,
      headers: reqHeaders,
      body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
      signal: controller ? controller.signal : undefined,
    });
    const elapsed = nowHighRes() - startedAt;

    const contentType = (response.headers && response.headers.get && response.headers.get('content-type')) || '';
    const rawText = await response.text();

    // If querying `/.well-known/oauth-client.json` through Vite dev server where only `/api` is proxied,
    // retry directly against `http://127.0.0.1:5000` when HTML index fallback is returned.
    if (
      path.startsWith('/.well-known/') &&
      !resolvedBase &&
      contentType.includes('text/html')
    ) {
      if (timer) clearTimeout(timer);
      return apiRequest(path, {
        method,
        body,
        headers,
        sessionToken,
        timeoutMs,
        baseUrlOverride: 'http://127.0.0.1:5000',
      });
    }

    let parsed = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { raw: rawText };
      }
    } else {
      parsed = {};
    }

    recordTelemetrySample({
      path,
      method,
      status: response.status,
      ok: response.ok,
      durationMs: elapsed,
    });

    if (parsed && typeof parsed === 'object' && parsed.sessionToken) {
      setSessionToken(parsed.sessionToken);
    }

    return {
      ok: response.ok,
      status: response.status,
      durationMs: Number(elapsed.toFixed(2)),
      data: parsed,
      error: response.ok
        ? null
        : (parsed && (parsed.error || parsed.message)) || `HTTP ${response.status}`,
    };
  } catch (err) {
    const elapsed = nowHighRes() - startedAt;
    recordTelemetrySample({
      path,
      method,
      status: 0,
      ok: false,
      durationMs: elapsed,
    });
    return {
      ok: false,
      status: 0,
      durationMs: Number(elapsed.toFixed(2)),
      data: null,
      offline: true,
      error: err && err.name === 'AbortError' ? 'Request timed out' : err?.message || 'Backend unreachable',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ============================================================================
// Market Discovery, Orderbook, Portfolio & Order Execution
// ============================================================================

export async function discoverMarkets({ category, refresh = false, limit = 300, series_ticker, auth } = {}) {
  const authFields = buildAuthFields(auth);
  const hasKeyCreds = Boolean(authFields.kalshiApiKey && authFields.kalshiPrivateKey);

  if (hasKeyCreds) {
    const res = await apiRequest('/api/discover', {
      method: 'POST',
      body: {
        ...authFields,
        category: category && category !== 'trending' ? category : undefined,
        refresh: Boolean(refresh),
        limit,
        series_ticker,
      },
    });
    if (res.ok && res.data) {
      return { ...res.data, _latencyMs: res.durationMs };
    }
    return { markets: [], live_count: 0, source: 'offline', error: res.error, _latencyMs: res.durationMs };
  }

  const params = new URLSearchParams();
  if (category && category !== 'trending' && category !== 'all') {
    params.set('category', category);
  }
  if (refresh) params.set('refresh', '1');
  if (limit) params.set('limit', String(limit));
  if (series_ticker) params.set('series_ticker', series_ticker);

  const qs = params.toString();
  const res = await apiRequest(`/api/discover${qs ? `?${qs}` : ''}`, { method: 'GET' });
  if (res.ok && res.data) {
    return { ...res.data, _latencyMs: res.durationMs };
  }
  return { markets: [], live_count: 0, source: 'offline', error: res.error, _latencyMs: res.durationMs };
}

export async function fetchOrderbook(ticker, auth = {}) {
  const cleanTicker = String(ticker || '').trim();
  if (!cleanTicker) {
    return { ok: false, error: 'Ticker is required', yes_levels: [], no_levels: [] };
  }

  const authFields = buildAuthFields(auth);
  const hasKeyCreds = Boolean(authFields.kalshiApiKey && authFields.kalshiPrivateKey);
  const res = hasKeyCreds
    ? await apiRequest('/api/orderbook', {
        method: 'POST',
        body: { ...authFields, ticker: cleanTicker },
      })
    : await apiRequest(`/api/orderbook?ticker=${encodeURIComponent(cleanTicker)}`, {
        method: 'GET',
      });

  if (res.ok && res.data) {
    return { ok: true, ...res.data, _latencyMs: res.durationMs };
  }
  return {
    ok: false,
    ticker: cleanTicker,
    yes_levels: [],
    no_levels: [],
    error: res.error,
    _latencyMs: res.durationMs,
  };
}

export async function fetchBalance(auth = {}) {
  const body = buildAuthFields(auth);
  const res = await apiRequest('/api/balance', { method: 'POST', body });
  if (!res.ok || !res.data) {
    return { ok: false, balanceDollars: null, error: res.error, _latencyMs: res.durationMs };
  }
  const d = res.data;
  let balanceDollars = null;
  if (d.balance_dollars !== undefined && d.balance_dollars !== null) {
    balanceDollars = Number(d.balance_dollars);
  } else if (d.balance !== undefined && d.balance !== null) {
    balanceDollars = Number(d.balance) / 100;
  } else if (d.balance_cents !== undefined && d.balance_cents !== null) {
    balanceDollars = Number(d.balance_cents) / 100;
  }
  return {
    ok: true,
    balanceDollars: Number.isFinite(balanceDollars) ? balanceDollars : null,
    raw: d,
    _latencyMs: res.durationMs,
  };
}

export async function fetchPortfolio(auth = {}) {
  const body = buildAuthFields(auth);
  const res = await apiRequest('/api/portfolio', { method: 'POST', body });
  if (res.ok && res.data) {
    return { ok: true, ...res.data, _latencyMs: res.durationMs };
  }
  return {
    ok: false,
    positions: [],
    open_orders: [],
    fills: [],
    error: res.error,
    _latencyMs: res.durationMs,
  };
}

export async function placeOrder({
  ticker,
  side,
  count = 1,
  order_mode = 'market',
  limit_price_cents,
  time_in_force,
  env,
  auth = {},
} = {}) {
  const authFields = buildAuthFields({ ...auth, env: env || auth?.env });
  const payload = {
    ...authFields,
    ticker,
    side,
    count: Math.max(1, Math.floor(Number(count) || 1)),
    order_mode,
  };
  if (order_mode === 'limit' && limit_price_cents !== undefined && limit_price_cents !== null) {
    payload.limit_price_cents = Math.min(99, Math.max(1, Math.round(Number(limit_price_cents))));
  }
  if (time_in_force) {
    payload.time_in_force = time_in_force;
  }

  const res = await apiRequest('/api/place_order', {
    method: 'POST',
    body: payload,
  });

  return {
    ok: res.ok,
    status: res.status,
    data: res.data,
    error: res.error,
    _latencyMs: res.durationMs,
  };
}

export async function cancelOrder(orderId, auth = {}) {
  const body = {
    ...buildAuthFields(auth),
    order_id: orderId,
  };
  const res = await apiRequest('/api/cancel_order', { method: 'POST', body });
  return {
    ok: res.ok,
    data: res.data,
    error: res.error,
    _latencyMs: res.durationMs,
  };
}

// ============================================================================
// Client-Side Instant Key Inspection (Zero-Network Drag & Drop Preview)
// ============================================================================

const UUID_PATTERN = /\b([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\b/;
const PEM_PATTERN = /-----BEGIN ([A-Z0-9 ]*?PRIVATE KEY)-----([\s\S]*?)-----END [A-Z0-9 ]*?PRIVATE KEY-----/;

export function inspectCredentialTextClient(rawText, apiKeyHint = '') {
  const text = String(rawText || '').trim();
  if (!text) {
    return { valid: false, error: 'Paste or drop a Kalshi key file first.' };
  }

  let extractedApiKey = String(apiKeyHint || '').trim();
  let pemCandidate = text;
  let detectedEnv = null;

  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const parsed = JSON.parse(text);
      extractedApiKey =
        extractedApiKey ||
        parsed.kalshiApiKey ||
        parsed.api_key ||
        parsed.apiKey ||
        parsed.key_id ||
        parsed.id ||
        '';
      pemCandidate =
        parsed.kalshiPrivateKey ||
        parsed.private_key_pem ||
        parsed.private_key ||
        parsed.privateKey ||
        parsed.pem ||
        text;
      if (parsed.env) detectedEnv = String(parsed.env).toLowerCase() === 'demo' ? 'demo' : 'prod';
    } catch {
      // Continue with regex extraction
    }
  }

  const unescaped = String(pemCandidate).replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');
  const pemMatch = PEM_PATTERN.exec(unescaped);

  if (!extractedApiKey) {
    const uuidMatch = UUID_PATTERN.exec(text);
    if (uuidMatch) extractedApiKey = uuidMatch[1];
  }

  if (!pemMatch) {
    return {
      valid: false,
      apiKey: extractedApiKey,
      error: 'No -----BEGIN PRIVATE KEY----- block found in file.',
    };
  }

  const headerLabel = pemMatch[1].trim();
  const base64Body = pemMatch[2].replace(/\s+/g, '');
  const lines = [];
  for (let i = 0; i < base64Body.length; i += 64) {
    lines.push(base64Body.slice(i, i + 64));
  }
  const canonicalPem = `-----BEGIN ${headerLabel}-----\n${lines.join('\n')}\n-----END ${headerLabel}-----`;

  // Distinguish Ed25519 PKCS#8 (~48 bytes DER -> <120 base64 chars) vs RSA-2048 (>1200 base64 chars)
  const keyAlgorithm =
    headerLabel.includes('RSA') || base64Body.length > 260 ? 'rsa' : 'ed25519';

  // Deterministic preview fingerprint from base64 body
  let hash = 2166136261;
  for (let i = 0; i < base64Body.length; i += 1) {
    hash ^= base64Body.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const previewFingerprint = (hash >>> 0).toString(16).padStart(8, '0');

  return {
    valid: true,
    apiKey: extractedApiKey,
    privateKeyPem: canonicalPem,
    keyAlgorithm,
    previewFingerprint,
    env: detectedEnv,
  };
}

// ============================================================================
// Easier Kalshi Connection & Google / Kalshi OAuth 2.0 Helpers
// ============================================================================

const DEFAULT_PROVIDERS_FALLBACK = Object.freeze({
  google: {
    configured: false,
    quick_connect_enabled: true,
    scopes: 'openid email profile',
  },
  kalshi_oauth: {
    configured: true,
    authorize_url: 'https://kalshi.com/oauth/authorize',
    token_url: 'https://api.elections.kalshi.com/v1/oauth/token',
    cimd_path: '/.well-known/oauth-client.json',
    scopes: ['read::mcp_portfolio', 'read::mcp_alerts', 'write::mcp_alerts'],
  },
  key_vault: {
    enabled: true,
    encryption: 'Fernet AES-128-CBC + HMAC-SHA256',
    algorithms: ['ed25519', 'rsa'],
    profile_url: 'https://kalshi.com/account/profile',
    demo_profile_url: 'https://demo.kalshi.co/account/profile',
  },
});

export async function fetchAuthProviders() {
  const res = await apiRequest('/api/auth/providers', { method: 'GET' });
  if (res.ok && res.data) {
    const raw = res.data.providers || res.data;
    return {
      ok: true,
      google: { ...DEFAULT_PROVIDERS_FALLBACK.google, ...(raw.google || {}) },
      kalshi_oauth: {
        ...DEFAULT_PROVIDERS_FALLBACK.kalshi_oauth,
        ...(raw.kalshi_oauth || raw.kalshi || {}),
      },
      key_vault: { ...DEFAULT_PROVIDERS_FALLBACK.key_vault, ...(raw.key_vault || raw.vault || {}) },
      raw: res.data,
    };
  }
  return {
    ok: false,
    offline: true,
    ...DEFAULT_PROVIDERS_FALLBACK,
  };
}

export async function saveOAuthConfig(cfg = {}) {
  const googleClientId = cfg.googleClientId ?? cfg.google_client_id ?? '';
  const googleClientSecret = cfg.googleClientSecret ?? cfg.google_client_secret ?? '';
  const kalshiOauthClientId =
    cfg.kalshiOauthClientId ?? cfg.kalshi_oauth_client_id ?? cfg.kalshiClientId ?? '';
  const kalshiOauthClientSecret =
    cfg.kalshiOauthClientSecret ?? cfg.kalshi_oauth_client_secret ?? cfg.kalshiClientSecret ?? '';
  const publicBaseUrl = cfg.publicBaseUrl ?? cfg.public_base_url ?? '';
  const frontendOrigin =
    cfg.frontendOrigin ?? (typeof window !== 'undefined' ? window.location.origin : '');

  const payload = {
    googleClientId,
    googleClientSecret,
    kalshiOauthClientId,
    kalshiOauthClientSecret,
    publicBaseUrl,
    frontendOrigin,
    google_client_id: googleClientId,
    google_client_secret: googleClientSecret,
    kalshi_oauth_client_id: kalshiOauthClientId,
    kalshi_oauth_client_secret: kalshiOauthClientSecret,
    public_base_url: publicBaseUrl,
  };

  if (typeof window !== 'undefined') {
    safeSetStorage(
      window.localStorage,
      OAUTH_LOCAL_CONFIG_KEY,
      JSON.stringify({
        google_client_id: googleClientId,
        kalshi_oauth_client_id: kalshiOauthClientId,
        public_base_url: publicBaseUrl,
      })
    );
  }

  const res = await apiRequest('/api/auth/config', {
    method: 'POST',
    body: payload,
  });
  return {
    ok: res.ok,
    data: res.data,
    error: res.error,
  };
}

export async function fetchSession(explicitToken) {
  const token = explicitToken !== undefined ? explicitToken : getSessionToken();
  if (!token) {
    return {
      ok: true,
      authenticated: false,
      sessionToken: null,
      user: null,
      kalshi: { connected: false, connection_mode: 'none', direct_trading_enabled: false },
    };
  }
  const res = await apiRequest('/api/auth/session', {
    method: 'GET',
    sessionToken: token,
  });
  if (res.ok && res.data) {
    const sess = res.data.session || res.data;
    if (sess.sessionToken) setSessionToken(sess.sessionToken);
    return { ok: true, ...sess };
  }
  return {
    ok: false,
    authenticated: false,
    error: res.error,
  };
}

export async function startGoogleOAuth({ popup = true, loginHint = '' } = {}) {
  const frontendOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const res = await apiRequest('/api/auth/google/start', {
    method: 'POST',
    body: {
      sessionToken: getSessionToken() || undefined,
      popup: Boolean(popup),
      frontend_origin: frontendOrigin,
      frontendOrigin,
      loginHint: loginHint || undefined,
      login_hint: loginHint || undefined,
    },
  });
  const authUrl =
    res.data?.authorizeUrl ||
    res.data?.auth_url ||
    res.data?.authorize_url ||
    res.data?.url ||
    '';
  return {
    ok: res.ok && Boolean(authUrl),
    authUrl,
    data: res.data,
    error: res.error,
  };
}

export async function googleQuickConnect({ name = 'Alex Trader', email = 'alex.trader@gmail.com', picture = '' } = {}) {
  const cleanEmail = String(email || 'alex.trader@gmail.com').trim().toLowerCase();
  const cleanName = String(name || cleanEmail.split('@')[0] || 'Google Trader').trim();
  const res = await apiRequest('/api/auth/google/quick_connect', {
    method: 'POST',
    body: {
      sessionToken: getSessionToken() || undefined,
      name: cleanName,
      email: cleanEmail,
      picture,
    },
  });

  if (res.ok && res.data) {
    const session = res.data.session || res.data;
    if (res.data.sessionToken) setSessionToken(res.data.sessionToken);
    else if (session.sessionToken) setSessionToken(session.sessionToken);
    return {
      ok: true,
      session,
      restoredKalshi: Boolean(res.data.restoredKalshi || res.data.restored_kalshi),
    };
  }

  // Graceful local fallback when backend is unreachable so 1-click Google entry never blocks
  const localToken = getSessionToken() || `ps_local_${Date.now().toString(36)}`;
  setSessionToken(localToken);
  return {
    ok: true,
    offlineFallback: true,
    restoredKalshi: false,
    session: {
      authenticated: true,
      sessionToken: localToken,
      user: {
        id: `google_${cleanEmail}`,
        name: cleanName,
        email: cleanEmail,
        picture: '',
        auth_provider: 'google',
        verified_oauth: false,
      },
      kalshi: {
        connected: false,
        connection_mode: 'none',
        direct_trading_enabled: false,
      },
    },
  };
}

export async function startKalshiOAuth({ popup = true } = {}) {
  const frontendOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const res = await apiRequest('/api/auth/kalshi/oauth/start', {
    method: 'POST',
    body: {
      sessionToken: getSessionToken() || undefined,
      popup: Boolean(popup),
      frontend_origin: frontendOrigin,
      frontendOrigin,
    },
  });
  const authUrl =
    res.data?.authorizeUrl ||
    res.data?.auth_url ||
    res.data?.authorize_url ||
    res.data?.url ||
    '';
  return {
    ok: res.ok && Boolean(authUrl),
    authUrl,
    data: res.data,
    error: res.error,
  };
}

export async function generateKalshiKeypair({ label = 'PredSwipe 1-Click Key', env = 'prod' } = {}) {
  const res = await apiRequest('/api/auth/kalshi/generate_keypair', {
    method: 'POST',
    body: {
      sessionToken: getSessionToken() || undefined,
      label,
      env,
    },
  });

  if (res.ok && res.data) {
    if (res.data.sessionToken) setSessionToken(res.data.sessionToken);
    else if (res.data.session?.sessionToken) setSessionToken(res.data.session.sessionToken);

    return {
      ok: true,
      publicKeyPem: res.data.publicKeyPem || res.data.public_key_pem || '',
      fingerprint:
        res.data.publicKeyFingerprint ||
        res.data.public_key_fingerprint ||
        res.data.fingerprint ||
        '',
      keyAlgorithm: res.data.keyAlgorithm || res.data.key_algorithm || 'ed25519',
      profileUrl:
        res.data.kalshiProfileUrl ||
        (env === 'demo'
          ? res.data.demo_profile_url || 'https://demo.kalshi.co/account/profile'
          : res.data.profile_url || 'https://kalshi.com/account/profile'),
      session: res.data.session || null,
    };
  }

  return {
    ok: false,
    error: res.error || 'Start the PredSwipe backend (`python backend/server.py`) to generate a vaulted Ed25519 keypair.',
  };
}

export async function connectKalshiKey({
  apiKey = '',
  privateKeyPem = '',
  credentialBlob = '',
  usePendingKeypair = false,
  env = 'prod',
  label = '',
  verify = true,
} = {}) {
  const res = await apiRequest('/api/auth/kalshi/connect_key', {
    method: 'POST',
    body: {
      sessionToken: getSessionToken() || undefined,
      kalshiApiKey: apiKey,
      apiKey,
      api_key: apiKey,
      kalshiPrivateKey: privateKeyPem || undefined,
      privateKeyPem: privateKeyPem || undefined,
      private_key_pem: privateKeyPem || undefined,
      rawCredentialText: credentialBlob || undefined,
      credentialBlob: credentialBlob || undefined,
      credential_blob: credentialBlob || undefined,
      usePendingGeneratedKey: Boolean(usePendingKeypair),
      usePendingKeypair: Boolean(usePendingKeypair),
      use_pending_keypair: Boolean(usePendingKeypair),
      env,
      label,
      verifyLive: Boolean(verify),
      verify: Boolean(verify),
    },
  });

  if (res.ok && res.data) {
    const session = res.data.session || res.data;
    if (res.data.sessionToken) setSessionToken(res.data.sessionToken);
    else if (session?.sessionToken) setSessionToken(session.sessionToken);

    return {
      ok: true,
      session,
      balanceDollars:
        res.data.balanceDollars ??
        (res.data.balance_dollars !== undefined ? res.data.balance_dollars : null),
      keyAlgorithm:
        res.data.keyAlgorithm ||
        res.data.key_algorithm ||
        session?.kalshi?.trading_key?.key_algorithm ||
        'ed25519',
      warning: res.data.warning || res.data.verifyError || res.data.verify_error || null,
    };
  }

  // Legacy fallback if `/api/auth/kalshi/connect_key` is unavailable on an older backend:
  // store in sessionStorage when both apiKey + privateKeyPem are present.
  const inspected = inspectCredentialTextClient(credentialBlob || privateKeyPem, apiKey);
  if (res.status === 404 && inspected.valid && inspected.apiKey && typeof window !== 'undefined') {
    safeSetStorage(window.sessionStorage, 'kalshiApiKey', inspected.apiKey);
    safeSetStorage(window.sessionStorage, 'kalshiPrivateKey', inspected.privateKeyPem);
    return {
      ok: true,
      legacyFallback: true,
      keyAlgorithm: inspected.keyAlgorithm,
      session: {
        authenticated: true,
        sessionToken: getSessionToken() || null,
        user: {
          name: label || `Kalshi (${inspected.apiKey.slice(0, 8)}...)`,
          email: '',
          auth_provider: 'kalshi_key',
        },
        kalshi: {
          connected: true,
          connection_mode: 'trading_key',
          direct_trading_enabled: true,
          trading_key: {
            configured: true,
            api_key_masked: `${inspected.apiKey.slice(0, 8)}...`,
            key_algorithm: inspected.keyAlgorithm,
            env,
            public_key_fingerprint: inspected.previewFingerprint,
          },
        },
      },
      kalshiApiKey: inspected.apiKey,
      kalshiPrivateKey: inspected.privateKeyPem,
    };
  }

  return {
    ok: false,
    error: res.error || 'Unable to verify Kalshi credentials.',
  };
}

export async function logoutSession({ kalshiOnly = false } = {}) {
  const token = getSessionToken();
  if (token) {
    await apiRequest('/api/auth/logout', {
      method: 'POST',
      sessionToken: token,
      body: {
        sessionToken: token,
        kalshi_only: Boolean(kalshiOnly),
        kalshiOnly: Boolean(kalshiOnly),
      },
    });
  }
  if (!kalshiOnly) {
    clearSessionToken();
    if (typeof window !== 'undefined') {
      safeSetStorage(window.sessionStorage, 'kalshiApiKey', '');
      safeSetStorage(window.sessionStorage, 'kalshiPrivateKey', '');
    }
  }
  return { ok: true };
}

// ============================================================================
// Web Developer Platform Helpers
// ============================================================================

export const FALLBACK_DEV_SPEC = Object.freeze({
  service: 'predswipe-kalshi-v2',
  version: '2.0.0',
  kalshi_api_base: 'https://api.elections.kalshi.com/trade-api/v2',
  signing_algorithms: ['Ed25519 (RFC 8032, Kalshi Default since 2026-10-01)', 'RSA-PSS (SHA-256 + MGF1)'],
  oauth_discovery: {
    cimd_endpoint: '/.well-known/oauth-client.json',
    kalshi_authorize_url: 'https://kalshi.com/oauth/authorize',
    kalshi_token_url: 'https://api.elections.kalshi.com/v1/oauth/token',
    pkce_method: 'S256',
  },
  endpoints: [
    { method: 'GET', path: '/api/discover', auth: 'Public or Bearer/Key', description: 'Stratified live Kalshi events & markets across 11 PredSwipe categories' },
    { method: 'GET', path: '/api/orderbook?ticker=...', auth: 'Public or Bearer/Key', description: 'Normalized binary orderbook depth, implied asks, midpoint & spread' },
    { method: 'POST', path: '/api/place_order', auth: 'Vault Session or {kalshiApiKey, kalshiPrivateKey}', description: 'Execute IOC Market (ask-walked) or GTC Limit binary orders' },
    { method: 'POST', path: '/api/portfolio', auth: 'Vault Session or {kalshiApiKey, kalshiPrivateKey}', description: 'Unified live cash balance, positions, resting orders & fills' },
    { method: 'GET', path: '/api/auth/providers', auth: 'Public', description: 'Inspect Google OAuth, Kalshi OAuth CIMD & Fernet Key Vault capabilities' },
    { method: 'POST', path: '/api/auth/kalshi/generate_keypair', auth: 'Session', description: 'Generate vaulted Ed25519 keypair and return SPKI public key for 1-click Kalshi paste' },
    { method: 'POST', path: '/api/dev/sign_preview', auth: 'Public (Ephemeral Test Key)', description: 'Benchmark RFC 8032 Ed25519 vs RSA-PSS SHA-256 signing headers & latency' },
  ],
});

export async function fetchDevSpec() {
  const res = await apiRequest('/api/dev/spec', { method: 'GET' });
  if (res.ok && res.data) {
    return { ok: true, spec: res.data, durationMs: res.durationMs };
  }
  return { ok: false, offline: true, spec: FALLBACK_DEV_SPEC, durationMs: res.durationMs };
}

export async function previewKalshiSignature({
  algorithm = 'ed25519',
  method = 'POST',
  path = '/trade-api/v2/portfolio/orders',
  timestampMs,
  apiKey = 'a952bcbe-4d11-4f88-9b2a-1c3d5e7f9a0b',
} = {}) {
  const ts = String(timestampMs || Date.now());
  const cleanMethod = String(method || 'POST').toUpperCase();
  const pathWithoutQuery = String(path || '/trade-api/v2/portfolio/orders').split('?')[0];

  const res = await apiRequest('/api/dev/sign_preview', {
    method: 'POST',
    body: {
      algorithm,
      key_algorithm: algorithm,
      method: cleanMethod,
      path,
      timestampMs: ts,
      timestamp_ms: ts,
      api_key: apiKey,
      key_id: apiKey,
    },
  });

  if (res.ok && res.data) {
    return {
      ok: true,
      ...res.data,
      prehash_message: res.data.preSignString || res.data.prehash_message,
      signing_latency_us: res.data.signingLatencyUs ?? res.data.signing_latency_us,
      signature_bytes: res.data.signatureBytes ?? res.data.signature_bytes,
      _clientRttMs: res.durationMs,
    };
  }

  // Deterministic educational preview fallback when backend is offline
  const prehashMessage = `${ts}${cleanMethod}${pathWithoutQuery}`;
  const mockSigBytes = algorithm === 'rsa' ? 256 : 64;
  const syntheticBase64 = btoa(
    Array.from({ length: mockSigBytes }, (_, i) =>
      String.fromCharCode(((prehashMessage.charCodeAt(i % prehashMessage.length) * 31 + i * 17) & 0xff))
    ).join('')
  );

  return {
    ok: true,
    offlineFallback: true,
    algorithm,
    prehash_message: prehashMessage,
    path_without_query: pathWithoutQuery,
    signature_bytes: mockSigBytes,
    signing_latency_us: algorithm === 'rsa' ? 845.0 : 92.0,
    headers: {
      'KALSHI-ACCESS-KEY': apiKey,
      'KALSHI-ACCESS-TIMESTAMP': ts,
      'KALSHI-ACCESS-SIGNATURE': syntheticBase64,
    },
    _clientRttMs: res.durationMs,
  };
}

export default {
  getApiBase,
  setApiBase,
  getSessionToken,
  setSessionToken,
  clearSessionToken,
  getApiTelemetry,
  apiRequest,
  discoverMarkets,
  fetchOrderbook,
  fetchBalance,
  fetchPortfolio,
  placeOrder,
  cancelOrder,
  inspectCredentialTextClient,
  fetchAuthProviders,
  saveOAuthConfig,
  fetchSession,
  startGoogleOAuth,
  googleQuickConnect,
  startKalshiOAuth,
  generateKalshiKeypair,
  connectKalshiKey,
  logoutSession,
  fetchDevSpec,
  previewKalshiSignature,
  FALLBACK_DEV_SPEC,
};
