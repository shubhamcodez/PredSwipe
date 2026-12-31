import React, { useState, useEffect } from 'react';
import {
  Terminal,
  Cpu,
  Code2,
  Settings2,
  Play,
  Copy,
  Check,
  Activity,
} from 'lucide-react';
import {
  apiRequest,
  getApiBase,
  setApiBase,
  getApiTelemetry,
  fetchDevSpec,
  previewKalshiSignature,
  saveOAuthConfig,
} from '../services/apiClient';

const INSPECTOR_PRESETS = [
  { id: 'discover', label: 'GET /api/discover', path: '/api/discover?limit=12', method: 'GET' },
  { id: 'orderbook', label: 'GET /api/orderbook', path: '/api/orderbook?ticker=KXBTC-27MAR31-T125000', method: 'GET' },
  { id: 'providers', label: 'GET /api/auth/providers', path: '/api/auth/providers', method: 'GET' },
  { id: 'devspec', label: 'GET /api/dev/spec', path: '/api/dev/spec', method: 'GET' },
  { id: 'cimd', label: 'GET /.well-known/oauth-client.json', path: '/.well-known/oauth-client.json', method: 'GET' },
];

function generateSdkSnippet({ lang, ticker, side, count, mode, baseUrl }) {
  const host = baseUrl || 'http://127.0.0.1:5000';
  if (lang === 'python') {
    return `import requests
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

# Option A: Via PredSwipe Unified API (supports Fernet Vault Session OR Ed25519/RSA keys)
resp = requests.post(
    "${host}/api/place_order",
    headers={"Authorization": "Bearer <SESSION_TOKEN>"},
    json={
        "ticker": "${ticker}",
        "side": "${side}",
        "count": ${count},
        "order_mode": "${mode}",
    },
    timeout=8,
)
print(resp.status_code, resp.json())`;
  }

  if (lang === 'javascript') {
    return `// Browser / Node 20+ Fetch against PredSwipe Kalshi v2 Gateway
const response = await fetch("${host}/api/place_order", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": \`Bearer \${localStorage.getItem("predswipe_session_token") || ""}\`,
  },
  body: JSON.stringify({
    ticker: "${ticker}",
    side: "${side}",
    count: ${count},
    order_mode: "${mode}",
  }),
});

const execution = await response.json();
console.log("Kalshi v2 execution:", execution);`;
  }

  return `curl -X POST "${host}/api/place_order" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <SESSION_TOKEN>" \\
  -d '{"ticker":"${ticker}","side":"${side}","count":${count},"order_mode":"${mode}"}'`;
}

export default function DevPlatformView({ markets = [], onNotify }) {
  const [selectedEndpoint, setSelectedEndpoint] = useState(INSPECTOR_PRESETS[0].path);
  const [inspectorMethod, setInspectorMethod] = useState('GET');
  const [inspectorOutput, setInspectorOutput] = useState(null);
  const [inspectorBusy, setInspectorBusy] = useState(false);
  const [telemetry, setTelemetry] = useState(() => getApiTelemetry());

  // Signature Workbench State
  const [sigAlgo, setSigAlgo] = useState('ed25519');
  const [sigMethod, setSigMethod] = useState('POST');
  const [sigPath, setSigPath] = useState('/trade-api/v2/portfolio/orders');
  const [sigResult, setSigResult] = useState(null);
  const [sigBusy, setSigBusy] = useState(false);

  // SDK Generator State
  const defaultTicker = markets[0]?.ticker || 'KXNBAGAME-27JAN02LALBOS-LAL';
  const [sdkLang, setSdkLang] = useState('python');
  const [sdkTicker, setSdkTicker] = useState(defaultTicker);
  const [sdkSide, setSdkSide] = useState('yes');
  const [sdkCount, setSdkCount] = useState(5);
  const [copiedCode, setCopiedCode] = useState(false);

  // Cross-Platform Endpoint & OAuth Config
  const [apiBaseInput, setApiBaseInput] = useState(() => getApiBase());
  const [googleClientId, setGoogleClientId] = useState('');
  const [kalshiClientId, setKalshiClientId] = useState('');
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [devSpecSummary, setDevSpecSummary] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchDevSpec().then((res) => {
      if (!cancelled) {
        setDevSpecSummary(res.spec);
        setTelemetry(getApiTelemetry());
      }
    });
    previewKalshiSignature({
      algorithm: 'ed25519',
      method: 'POST',
      path: '/trade-api/v2/portfolio/orders',
    }).then((res) => {
      if (!cancelled) {
        setSigResult(res);
        setTelemetry(getApiTelemetry());
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const runEndpointCall = async (overridePath, overrideMethod) => {
    const targetPath = overridePath || selectedEndpoint;
    const targetMethod = overrideMethod || inspectorMethod;
    setInspectorBusy(true);
    try {
      const res = await apiRequest(targetPath, { method: targetMethod });
      setInspectorOutput({
        path: targetPath,
        status: res.status,
        ok: res.ok,
        durationMs: res.durationMs,
        payload: res.data ?? { error: res.error },
      });
      setTelemetry(getApiTelemetry());
    } finally {
      setInspectorBusy(false);
    }
  };

  const runSignaturePreview = async (algoOverride) => {
    const chosenAlgo = algoOverride || sigAlgo;
    setSigAlgo(chosenAlgo);
    setSigBusy(true);
    try {
      const res = await previewKalshiSignature({
        algorithm: chosenAlgo,
        method: sigMethod,
        path: sigPath,
      });
      setSigResult(res);
      setTelemetry(getApiTelemetry());
    } finally {
      setSigBusy(false);
    }
  };

  const snippet = generateSdkSnippet({
    lang: sdkLang,
    ticker: sdkTicker,
    side: sdkSide,
    count: sdkCount,
    mode: 'market',
    baseUrl: apiBaseInput,
  });

  const handleCopySnippet = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(snippet);
      }
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleSavePlatformConfig = async (e) => {
    e.preventDefault();
    const updatedBase = setApiBase(apiBaseInput);
    setApiBaseInput(updatedBase);
    if (googleClientId || kalshiClientId || publicBaseUrl) {
      await saveOAuthConfig({
        google_client_id: googleClientId,
        kalshi_oauth_client_id: kalshiClientId,
        public_base_url: publicBaseUrl,
      });
    }
    setTelemetry(getApiTelemetry());
    if (onNotify) {
      onNotify(
        'success',
        `Saved API Endpoint (${updatedBase || 'relative Vite proxy'}) & OAuth config.`
      );
    }
  };

  return (
    <section aria-label="PredSwipe Developer Studio" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header + Latency Telemetry Cards */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <div className="ps-brand-tag" style={{ display: 'inline-block', marginBottom: 6 }}>
            PREDSWIPE WEB DEVELOPER PLATFORM • KALSHI TRADE API v2
          </div>
          <h1 className="font-display" style={{ fontSize: 'clamp(1.45rem, 2.8vw, 2rem)', fontWeight: 700 }}>
            PredSwipe Developer Studio
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginTop: 3 }}>
            Inspect live Kalshi v2 endpoints, benchmark RFC 8032 Ed25519 vs RSA-PSS signatures, and generate multi-language SDK code.
          </p>
        </div>

        {/* p50 / p95 / p99 Telemetry Strip */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { label: 'Last RTT', value: telemetry.lastMs !== null ? `${telemetry.lastMs} ms` : '--' },
            { label: 'p50', value: `${telemetry.p50Ms} ms` },
            { label: 'p95', value: `${telemetry.p95Ms} ms` },
            { label: 'p99', value: `${telemetry.p99Ms} ms` },
          ].map((metric) => (
            <div
              key={metric.label}
              style={{
                padding: '8px 12px',
                borderRadius: 12,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-hairline)',
                minWidth: 88,
              }}
            >
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{metric.label}</div>
              <div className="tabular-nums" style={{ fontSize: 14, fontWeight: 700, color: 'var(--cyan)' }}>
                {metric.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18 }}>
        {/* 1. LIVE ENDPOINT INSPECTOR */}
        <div className="ps-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ps-panel-header" style={{ marginBottom: 0 }}>
            <span className="ps-panel-title">
              <Terminal size={15} style={{ color: 'var(--yes-bright)' }} />
              <span>Live Endpoint Inspector</span>
            </span>
            <Activity size={15} style={{ color: 'var(--cyan)' }} />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {INSPECTOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="ps-btn-secondary"
                style={{
                  minHeight: 34,
                  padding: '0 10px',
                  fontSize: 11.5,
                  borderColor: selectedEndpoint === preset.path ? 'var(--cyan)' : undefined,
                }}
                onClick={() => {
                  setSelectedEndpoint(preset.path);
                  setInspectorMethod(preset.method);
                  runEndpointCall(preset.path, preset.method);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="ps-input mono"
              value={selectedEndpoint}
              onChange={(e) => setSelectedEndpoint(e.target.value)}
              aria-label="API endpoint path"
            />
            <button
              type="button"
              className="ps-btn-primary"
              onClick={() => runEndpointCall()}
              disabled={inspectorBusy}
            >
              <Play size={14} />
              <span>{inspectorBusy ? 'Running' : 'Send'}</span>
            </button>
          </div>

          <pre
            className="mono"
            style={{
              maxHeight: 280,
              overflow: 'auto',
              padding: 12,
              borderRadius: 12,
              background: 'rgba(5, 7, 13, 0.9)',
              border: '1px solid var(--border-hairline)',
              fontSize: 11.5,
              color: '#cbd5e1',
              lineHeight: 1.45,
            }}
          >
            {inspectorOutput
              ? `// HTTP ${inspectorOutput.status} • ${inspectorOutput.durationMs} ms\n${JSON.stringify(
                  inspectorOutput.payload,
                  null,
                  2
                )}`
              : JSON.stringify(devSpecSummary || { ready: true, hint: 'Click Send or choose an endpoint above' }, null, 2)}
          </pre>
        </div>

        {/* 2. CRYPTOGRAPHIC SIGNATURE WORKBENCH */}
        <div className="ps-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ps-panel-header" style={{ marginBottom: 0 }}>
            <span className="ps-panel-title">
              <Cpu size={15} style={{ color: 'var(--violet)' }} />
              <span>Cryptographic Signature Workbench</span>
            </span>
          </div>

          <div className="ps-segmented">
            <button
              type="button"
              className={sigAlgo === 'ed25519' ? 'active' : ''}
              onClick={() => runSignaturePreview('ed25519')}
            >
              Ed25519 (RFC 8032 Default)
            </button>
            <button
              type="button"
              className={sigAlgo === 'rsa' ? 'active' : ''}
              onClick={() => runSignaturePreview('rsa')}
            >
              RSA-PSS (SHA-256)
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: 8 }}>
            <select
              className="ps-input mono"
              value={sigMethod}
              onChange={(e) => setSigMethod(e.target.value)}
              aria-label="HTTP method for signing"
            >
              <option value="POST">POST</option>
              <option value="GET">GET</option>
              <option value="DELETE">DELETE</option>
            </select>
            <input
              type="text"
              className="ps-input mono"
              value={sigPath}
              onChange={(e) => setSigPath(e.target.value)}
              aria-label="Kalshi path for signing"
            />
          </div>

          <button
            type="button"
            className="ps-btn-secondary"
            onClick={() => runSignaturePreview(sigAlgo)}
            disabled={sigBusy}
          >
            {sigBusy ? 'Computing Signature...' : 'Generate KALSHI-ACCESS-* Headers'}
          </button>

          {sigResult && (
            <div
              className="mono"
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'rgba(5, 7, 13, 0.9)',
                border: '1px solid var(--border-hairline)',
                fontSize: 11.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--yes-bright)' }}>
                <span>Algorithm: {String(sigResult.algorithm || sigAlgo).toUpperCase()}</span>
                <span className="tabular-nums">
                  Sign Latency: {sigResult.signing_latency_us ?? sigResult.latency_us ?? '--'} µs
                </span>
              </div>
              <div style={{ color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                Pre-sign: <span style={{ color: 'var(--text-primary)' }}>{sigResult.prehash_message || sigResult.message}</span>
              </div>
              <div style={{ color: 'var(--cyan)', wordBreak: 'break-all' }}>
                KALSHI-ACCESS-SIGNATURE:{' '}
                {sigResult.headers?.['KALSHI-ACCESS-SIGNATURE'] || sigResult.signature || '--'}
              </div>
            </div>
          )}
        </div>

        {/* 3. MULTI-LANGUAGE SDK SNIPPET GENERATOR */}
        <div className="ps-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ps-panel-header" style={{ marginBottom: 0 }}>
            <span className="ps-panel-title">
              <Code2 size={15} style={{ color: 'var(--cyan)' }} />
              <span>Multi-Language SDK Snippet Generator</span>
            </span>
            <button
              type="button"
              className="ps-btn-secondary"
              onClick={handleCopySnippet}
              style={{ minHeight: 34, padding: '0 10px', fontSize: 11.5 }}
            >
              {copiedCode ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 80px', gap: 8 }}>
            <select
              className="ps-input mono"
              value={sdkTicker}
              onChange={(e) => setSdkTicker(e.target.value)}
              aria-label="Select market ticker"
            >
              {markets.slice(0, 20).map((m) => (
                <option key={m.ticker} value={m.ticker}>
                  {m.ticker}
                </option>
              ))}
            </select>
            <select
              className="ps-input mono"
              value={sdkSide}
              onChange={(e) => setSdkSide(e.target.value)}
              aria-label="Select order side"
            >
              <option value="yes">YES</option>
              <option value="no">NO</option>
            </select>
            <input
              type="number"
              min={1}
              max={1000}
              className="ps-input tabular-nums"
              value={sdkCount}
              onChange={(e) => setSdkCount(Math.max(1, Number(e.target.value) || 1))}
              aria-label="Contract count"
            />
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {[
              { id: 'python', label: 'Python' },
              { id: 'javascript', label: 'JavaScript (Fetch)' },
              { id: 'curl', label: 'cURL' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="ps-btn-secondary"
                style={{
                  minHeight: 34,
                  padding: '0 12px',
                  fontSize: 12,
                  borderColor: sdkLang === tab.id ? 'var(--yes)' : undefined,
                }}
                onClick={() => setSdkLang(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <pre
            className="mono"
            style={{
              overflow: 'auto',
              padding: 12,
              borderRadius: 12,
              background: 'rgba(5, 7, 13, 0.9)',
              border: '1px solid var(--border-hairline)',
              fontSize: 11.5,
              color: '#a7f3d0',
              lineHeight: 1.5,
            }}
          >
            {snippet}
          </pre>
        </div>

        {/* 4. CROSS-PLATFORM ENDPOINT & OAUTH RUNTIME CONFIG */}
        <form
          onSubmit={handleSavePlatformConfig}
          className="ps-panel"
          style={{ display: 'flex', flexDirection: 'column', gap: 11 }}
        >
          <div className="ps-panel-header" style={{ marginBottom: 0 }}>
            <span className="ps-panel-title">
              <Settings2 size={15} style={{ color: 'var(--amber)' }} />
              <span>Cross-Platform Endpoint &amp; OAuth Config</span>
            </span>
          </div>

          <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Backend API Base URL (Blank = Vite proxy; set LAN IP for Capacitor iOS/Android)
            <input
              type="text"
              className="ps-input mono"
              style={{ marginTop: 5 }}
              placeholder="e.g. http://192.168.1.50:5000"
              value={apiBaseInput}
              onChange={(e) => setApiBaseInput(e.target.value)}
            />
          </label>

          <input
            type="text"
            className="ps-input mono"
            placeholder="GOOGLE_CLIENT_ID (optional runtime override)"
            value={googleClientId}
            onChange={(e) => setGoogleClientId(e.target.value)}
          />
          <input
            type="text"
            className="ps-input mono"
            placeholder="KALSHI_OAUTH_CLIENT_ID (optional CIMD override)"
            value={kalshiClientId}
            onChange={(e) => setKalshiClientId(e.target.value)}
          />
          <input
            type="text"
            className="ps-input mono"
            placeholder="PUBLIC_BASE_URL (for public CIMD callback tunneling)"
            value={publicBaseUrl}
            onChange={(e) => setPublicBaseUrl(e.target.value)}
          />

          <button type="submit" className="ps-btn-primary">
            Apply Endpoint &amp; OAuth Settings
          </button>
        </form>
      </div>
    </section>
  );
}
