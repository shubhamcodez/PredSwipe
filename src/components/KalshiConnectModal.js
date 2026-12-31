import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldCheck,
  KeyRound,
  Upload,
  ExternalLink,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  LogOut,
  Lock,
  ArrowRight,
} from 'lucide-react';
import { AUTH_BRAND_LOGOS } from '../data/logoRegistry';
import {
  fetchAuthProviders,
  saveOAuthConfig,
  startGoogleOAuth,
  googleQuickConnect,
  startKalshiOAuth,
  generateKalshiKeypair,
  connectKalshiKey,
  inspectCredentialTextClient,
  logoutSession,
} from '../services/apiClient';

function openCenteredPopup(url, name = 'predswipe_oauth') {
  if (typeof window === 'undefined') return null;
  const width = 540;
  const height = 680;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  return window.open(
    url,
    name,
    `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
  );
}

export default function KalshiConnectModal({
  isOpen = true,
  inline = false,
  onClose,
  sessionState,
  onSessionUpdated,
  onNotify,
}) {
  const [activeTab, setActiveTab] = useState('oauth');
  const [providers, setProviders] = useState(null);
  const [busyAction, setBusyAction] = useState('');
  const [statusMessage, setStatusMessage] = useState(null);

  // Tab 1: Google Quick-Connect & Custom OAuth Client Config
  const [googleName, setGoogleName] = useState('Alex Trader');
  const [googleEmail, setGoogleEmail] = useState('alex.trader@gmail.com');
  const [showCustomOAuthCfg, setShowCustomOAuthCfg] = useState(false);
  const [googleClientIdInput, setGoogleClientIdInput] = useState('');
  const [googleClientSecretInput, setGoogleClientSecretInput] = useState('');
  const [kalshiClientIdInput, setKalshiClientIdInput] = useState('');

  // Tab 2: 1-Click Ed25519 Keypair Wizard
  const [wizardEnv, setWizardEnv] = useState('prod');
  const [generatedKey, setGeneratedKey] = useState(null);
  const [copiedPubKey, setCopiedPubKey] = useState(false);
  const [wizardApiKeyUuid, setWizardApiKeyUuid] = useState('');

  // Tab 3: File Drop / Paste Keys
  const [dropEnv, setDropEnv] = useState('prod');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [privateKeyInput, setPrivateKeyInput] = useState('');
  const [verifyLiveBalance, setVerifyLiveBalance] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [droppedFileName, setDroppedFileName] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen && !inline) return undefined;
    let cancelled = false;
    fetchAuthProviders().then((res) => {
      if (!cancelled) setProviders(res);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, inline]);

  useEffect(() => {
    if (!isOpen || inline) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, inline, onClose]);

  if (!isOpen && !inline) return null;

  const clientInspection =
    privateKeyInput.trim().length > 0
      ? inspectCredentialTextClient(privateKeyInput, apiKeyInput)
      : null;

  const notify = (type, text) => {
    setStatusMessage({ type, text });
    if (onNotify) onNotify(type, text);
  };

  // --- Tab 1 Handlers ---
  const handleGoogleContinue = async () => {
    setBusyAction('google');
    setStatusMessage(null);
    try {
      if (providers?.google?.configured) {
        const res = await startGoogleOAuth({ popup: true, loginHint: googleEmail });
        if (res.ok && res.authUrl) {
          const popup = openCenteredPopup(res.authUrl, 'predswipe_google_oauth');
          if (!popup) {
            window.location.assign(res.authUrl);
            return;
          }
          notify('info', 'Complete Google Sign-In in the popup window...');
          return;
        }
      }

      const quick = await googleQuickConnect({
        name: googleName,
        email: googleEmail,
      });
      if (quick.ok && quick.session) {
        if (onSessionUpdated) onSessionUpdated(quick.session);
        const restoredMsg = quick.restoredKalshi
          ? 'Encrypted Kalshi vault automatically restored for this Google account!'
          : `Signed in as ${quick.session.user?.name || googleName}. Vault ready!`;
        notify('success', restoredMsg);
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveGoogleConfig = async (e) => {
    e.preventDefault();
    setBusyAction('save_cfg');
    try {
      const res = await saveOAuthConfig({
        google_client_id: googleClientIdInput.trim(),
        google_client_secret: googleClientSecretInput.trim(),
        kalshi_oauth_client_id: kalshiClientIdInput.trim(),
      });
      const refreshed = await fetchAuthProviders();
      setProviders(refreshed);
      if (res.ok) {
        notify('success', 'OAuth Client configuration saved to runtime.');
      } else {
        notify('info', 'OAuth Client ID cached locally.');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleKalshiOAuth = async () => {
    setBusyAction('kalshi_oauth');
    setStatusMessage(null);
    try {
      const res = await startKalshiOAuth({ popup: true });
      if (res.ok && res.authUrl) {
        const popup = openCenteredPopup(res.authUrl, 'predswipe_kalshi_oauth');
        if (!popup) {
          window.location.assign(res.authUrl);
          return;
        }
        notify(
          'info',
          'Kalshi OAuth 2.0 PKCE window opened — you can click "Continue with Google" on Kalshi!'
        );
      } else {
        // Direct user to official Kalshi OAuth / profile with clear message
        notify(
          'info',
          res.error ||
            'Start the PredSwipe Flask server (`python backend/server.py`) for live S256 PKCE exchange, or use 1-Click Keypair / Paper Mode.'
        );
      }
    } finally {
      setBusyAction('');
    }
  };

  // --- Tab 2 Handlers (1-Click Ed25519 Keypair Wizard) ---
  const handleGenerateKeypair = async () => {
    setBusyAction('keygen');
    setStatusMessage(null);
    try {
      const res = await generateKalshiKeypair({
        label: 'PredSwipe 1-Click Key',
        env: wizardEnv,
      });
      if (res.ok && res.publicKeyPem) {
        setGeneratedKey(res);
        if (res.session && onSessionUpdated) {
          onSessionUpdated(res.session);
        }
        notify(
          'success',
          `Ed25519 keypair generated in vault (SHA-256: ${res.fingerprint}). Copy the public key into Kalshi!`
        );
      } else {
        notify('error', res.error || 'Could not generate Ed25519 keypair.');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleCopyAndOpenKalshi = async () => {
    if (!generatedKey?.publicKeyPem) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(generatedKey.publicKeyPem);
      }
      setCopiedPubKey(true);
      setTimeout(() => setCopiedPubKey(false), 3000);
    } catch {
      // Ignore clipboard permission error
    }
    const targetUrl =
      wizardEnv === 'demo'
        ? 'https://demo.kalshi.co/account/profile'
        : 'https://kalshi.com/account/profile';
    if (typeof window !== 'undefined') {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleBindWizardKeyId = async (e) => {
    e.preventDefault();
    if (!wizardApiKeyUuid.trim()) {
      notify('error', 'Paste the UUID Key ID shown by Kalshi after saving your public key.');
      return;
    }
    setBusyAction('bind_wizard');
    setStatusMessage(null);
    try {
      const res = await connectKalshiKey({
        apiKey: wizardApiKeyUuid.trim(),
        usePendingKeypair: true,
        env: wizardEnv,
        label: '1-Click Ed25519 Vault Key',
        verify: true,
      });
      if (res.ok) {
        if (res.session && onSessionUpdated) {
          onSessionUpdated(res.session, res);
        }
        notify('success', 'Ed25519 key verified & encrypted in Fernet vault!');
        if (onClose && !inline) setTimeout(onClose, 550);
      } else {
        notify('error', res.error || 'Verification failed — check your Key ID and environment.');
      }
    } finally {
      setBusyAction('');
    }
  };

  // --- Tab 3 Handlers (Drop `.key` / `.txt` or Paste) ---
  const ingestFileObject = async (file) => {
    if (!file) return;
    setDroppedFileName(file.name);
    const text = await file.text();
    const inspected = inspectCredentialTextClient(text, apiKeyInput);
    if (inspected.apiKey && !apiKeyInput) {
      setApiKeyInput(inspected.apiKey);
    }
    if (inspected.env) {
      setDropEnv(inspected.env);
    }
    setPrivateKeyInput(inspected.valid ? inspected.privateKeyPem : text);
    if (inspected.valid) {
      notify(
        'success',
        `Detected ${inspected.keyAlgorithm.toUpperCase()} private key (${file.name}) • Fingerprint ${inspected.previewFingerprint}`
      );
    } else {
      notify('error', inspected.error);
    }
  };

  const handleFileDrop = async (e) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) await ingestFileObject(file);
  };

  const handleManualConnect = async (e) => {
    e.preventDefault();
    if (!apiKeyInput.trim() || !privateKeyInput.trim()) {
      notify('error', 'Both Kalshi API Key ID and Private Key PEM are required.');
      return;
    }
    setBusyAction('connect_manual');
    setStatusMessage(null);
    try {
      const res = await connectKalshiKey({
        apiKey: apiKeyInput.trim(),
        privateKeyPem: privateKeyInput.trim(),
        credentialBlob: privateKeyInput.trim(),
        env: dropEnv,
        label: droppedFileName || 'Imported Kalshi Key',
        verify: verifyLiveBalance,
      });
      if (res.ok) {
        if (res.session && onSessionUpdated) {
          onSessionUpdated(res.session, res);
        }
        notify(
          'success',
          `Connected ${String(res.keyAlgorithm || 'Ed25519').toUpperCase()} trading key!`
        );
        if (onClose && !inline) setTimeout(onClose, 500);
      } else {
        notify('error', res.error || 'Could not validate Kalshi key.');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleDisconnect = async () => {
    setBusyAction('logout');
    try {
      await logoutSession({ kalshiOnly: false });
      if (onSessionUpdated) {
        onSessionUpdated({
          authenticated: false,
          sessionToken: null,
          user: null,
          kalshi: { connected: false, connection_mode: 'none', direct_trading_enabled: false },
        });
      }
      notify('info', 'Disconnected session & cleared vault token.');
    } finally {
      setBusyAction('');
    }
  };

  const isConnected = Boolean(sessionState?.kalshi?.connected || sessionState?.user?.email);

  const cardBody = (
    <div
      className="ps-modal-card"
      style={inline ? { maxHeight: 'none', margin: '18px auto' } : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11.5, color: 'var(--yes-bright)', fontWeight: 700, marginBottom: 4 }}>
            <Lock size={13} />
            <span>FERNET AES-128-CBC + HMAC-SHA256 ENCRYPTED VAULT</span>
          </div>
          <h2 className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            Easier Kalshi Connection
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
            Sign in with Google, sync via Kalshi OAuth 2.0, or generate a 1-click Ed25519 keypair with zero PEM headaches.
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            className="ps-icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Connected Identity Bar */}
      {isConnected && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            borderRadius: 12,
            background: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.32)',
            marginBottom: 14,
          }}
        >
          <div style={{ fontSize: 12.5 }}>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
              {sessionState?.user?.name || 'Connected Trader'}
              {sessionState?.user?.email ? ` • ${sessionState.user.email}` : ''}
            </div>
            <div className="tabular-nums" style={{ color: 'var(--yes-bright)', fontSize: 11.5 }}>
              {sessionState?.kalshi?.direct_trading_enabled
                ? `Direct Trading Enabled (${String(
                    sessionState.kalshi.trading_key?.key_algorithm || 'ed25519'
                  ).toUpperCase()} • ${sessionState.kalshi.trading_key?.api_key_masked || 'Vaulted'})`
                : sessionState?.kalshi?.connection_mode === 'kalshi_oauth'
                  ? 'Kalshi OAuth 2.0 Portfolio Sync Active'
                  : 'Google Vault Identity Active • Add Kalshi OAuth or 1-Click Keypair below'}
            </div>
          </div>

          <button
            type="button"
            className="ps-btn-secondary"
            onClick={handleDisconnect}
            disabled={busyAction === 'logout'}
            style={{ minHeight: 36, padding: '0 11px', fontSize: 12 }}
          >
            <LogOut size={13} />
            <span>Disconnect</span>
          </button>
        </div>
      )}

      {/* 3-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Kalshi connection methods"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 6,
          padding: 5,
          borderRadius: 14,
          background: 'rgba(6, 8, 15, 0.8)',
          border: '1px solid var(--border-hairline)',
          marginBottom: 16,
        }}
      >
        {[
          { id: 'oauth', label: 'Google & OAuth', tag: 'Fastest' },
          { id: 'wizard', label: '1-Click Keypair', tag: 'Ed25519' },
          { id: 'drop', label: 'Drop .key / Paste', tag: 'Pro' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={activeTab === t.id}
            onClick={() => {
              setActiveTab(t.id);
              setStatusMessage(null);
            }}
            style={{
              minHeight: 44,
              padding: '6px 8px',
              borderRadius: 10,
              fontSize: 12.5,
              fontWeight: 700,
              background:
                activeTab === t.id
                  ? '#202026'
                  : 'transparent',
              border:
                activeTab === t.id
                  ? '1px solid var(--border-subtle)'
                  : '1px solid transparent',
              color: activeTab === t.id ? 'var(--text-primary)' : 'var(--text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
            }}
          >
            <span>{t.label}</span>
            <span style={{ fontSize: 10, color: 'var(--cyan)', fontFamily: 'var(--font-mono)' }}>
              {t.tag}
            </span>
          </button>
        ))}
      </div>

      {/* Status Alert */}
      {statusMessage && (
        <div
          role="status"
          style={{
            padding: '10px 13px',
            borderRadius: 12,
            marginBottom: 14,
            fontSize: 12.5,
            background:
              statusMessage.type === 'error'
                ? 'rgba(244, 63, 94, 0.14)'
                : statusMessage.type === 'success'
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'rgba(6, 182, 212, 0.14)',
            border: `1px solid ${
              statusMessage.type === 'error'
                ? 'rgba(244, 63, 94, 0.4)'
                : statusMessage.type === 'success'
                  ? 'rgba(16, 185, 129, 0.4)'
                  : 'rgba(6, 182, 212, 0.4)'
            }`,
            color: 'var(--text-primary)',
          }}
        >
          {statusMessage.text}
        </div>
      )}

      {/* TAB 1: GOOGLE & KALSHI OAUTH 2.0 */}
      {activeTab === 'oauth' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Google Card */}
          <div
            style={{
              padding: 16,
              borderRadius: 16,
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={AUTH_BRAND_LOGOS.google.src}
                  alt="Google"
                  style={{ width: 24, height: 24 }}
                />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>1. Identity & Encrypted Vault</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Automatically restores your vaulted Kalshi keys across sessions
                  </div>
                </div>
              </div>
              <span className="ps-brand-tag">
                {providers?.google?.configured ? 'PKCE LIVE' : '1-CLICK READY'}
              </span>
            </div>

            {!providers?.google?.configured && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input
                  type="text"
                  className="ps-input"
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  placeholder="Display name"
                  aria-label="Google display name"
                />
                <input
                  type="email"
                  className="ps-input"
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  aria-label="Google email address"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleContinue}
              disabled={busyAction === 'google'}
              style={{
                minHeight: 48,
                borderRadius: 13,
                background: '#ffffff',
                color: '#0f172a',
                fontWeight: 700,
                fontSize: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
              }}
            >
              <img
                src={AUTH_BRAND_LOGOS.google.src}
                alt=""
                style={{ width: 19, height: 19 }}
              />
              <span>
                {busyAction === 'google' ? 'Connecting Google...' : 'Continue with Google'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowCustomOAuthCfg((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12,
                color: 'var(--text-secondary)',
                alignSelf: 'flex-start',
              }}
            >
              {showCustomOAuthCfg ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>Use your own Google Cloud OAuth Client ID</span>
            </button>

            {showCustomOAuthCfg && (
              <form
                onSubmit={handleSaveGoogleConfig}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  paddingTop: 8,
                  borderTop: '1px solid var(--border-hairline)',
                }}
              >
                <input
                  type="text"
                  className="ps-input"
                  placeholder="GOOGLE_CLIENT_ID (e.g. 12345.apps.googleusercontent.com)"
                  value={googleClientIdInput}
                  onChange={(e) => setGoogleClientIdInput(e.target.value)}
                />
                <input
                  type="password"
                  className="ps-input"
                  placeholder="GOOGLE_CLIENT_SECRET (optional for PKCE public clients)"
                  value={googleClientSecretInput}
                  onChange={(e) => setGoogleClientSecretInput(e.target.value)}
                />
                <input
                  type="text"
                  className="ps-input"
                  placeholder="KALSHI_OAUTH_CLIENT_ID (optional override for CIMD URL)"
                  value={kalshiClientIdInput}
                  onChange={(e) => setKalshiClientIdInput(e.target.value)}
                />
                <button type="submit" className="ps-btn-secondary" disabled={busyAction === 'save_cfg'}>
                  Save Runtime OAuth Credentials
                </button>
              </form>
            )}
          </div>

          {/* Kalshi Official OAuth 2.0 PKCE Card */}
          <div
            style={{
              padding: 16,
              borderRadius: 14,
              background: '#0d0d10',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 11,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img
                src={AUTH_BRAND_LOGOS.kalshi.src}
                alt="Kalshi"
                style={{ width: 24, height: 24, borderRadius: 6 }}
              />
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  2. Official Kalshi OAuth 2.0 (S256 PKCE + CIMD)
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Supports <strong>&ldquo;Continue with Google&rdquo;</strong> on Kalshi. Syncs portfolio &amp; enables 1-tap checkout.
                </div>
              </div>
            </div>

            <button
              type="button"
              className="ps-btn-kalshi"
              onClick={handleKalshiOAuth}
              disabled={busyAction === 'kalshi_oauth'}
            >
              <img
                src={AUTH_BRAND_LOGOS.kalshi.src}
                alt=""
                style={{ width: 18, height: 18, borderRadius: 4 }}
              />
              <span>
                {busyAction === 'kalshi_oauth'
                  ? 'Launching Kalshi OAuth...'
                  : 'Connect Kalshi via OAuth 2.0'}
              </span>
              <ExternalLink size={14} />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: 1-CLICK ED25519 KEYPAIR WIZARD */}
      {activeTab === 'wizard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              padding: 15,
              borderRadius: 15,
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 11,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                Step 1 — Generate Vaulted Ed25519 Keypair (No File Download!)
              </div>
              <div className="ps-segmented" style={{ width: 170 }}>
                <button
                  type="button"
                  className={wizardEnv === 'prod' ? 'active' : ''}
                  onClick={() => setWizardEnv('prod')}
                >
                  Live
                </button>
                <button
                  type="button"
                  className={wizardEnv === 'demo' ? 'active' : ''}
                  onClick={() => setWizardEnv('demo')}
                >
                  Demo
                </button>
              </div>
            </div>

            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              PredSwipe generates an RFC 8032 <strong>Ed25519</strong> private key directly inside your encrypted Fernet vault and gives you only the public key to paste into Kalshi (where you can sign in with Google).
            </p>

            <button
              type="button"
              className="ps-btn-primary"
              onClick={handleGenerateKeypair}
              disabled={busyAction === 'keygen'}
            >
              <KeyRound size={16} />
              <span>
                {busyAction === 'keygen'
                  ? 'Generating Ed25519 Keypair...'
                  : 'Generate Secure Ed25519 Keypair'}
              </span>
            </button>

            {generatedKey && (
              <div
                style={{
                  marginTop: 4,
                  padding: 12,
                  borderRadius: 12,
                  background: 'rgba(6, 8, 15, 0.78)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--yes-bright)', fontWeight: 700 }}>
                    ED25519 SPKI PUBLIC KEY
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    SHA-256: {generatedKey.fingerprint}
                  </span>
                </div>
                <pre
                  style={{
                    fontSize: 11,
                    color: 'var(--text-primary)',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all',
                    background: 'rgba(255,255,255,0.03)',
                    padding: 8,
                    borderRadius: 8,
                  }}
                >
                  {generatedKey.publicKeyPem}
                </pre>
                <button
                  type="button"
                  className="ps-btn-secondary"
                  onClick={handleCopyAndOpenKalshi}
                >
                  {copiedPubKey ? <Check size={15} /> : <Copy size={15} />}
                  <span>
                    {copiedPubKey
                      ? 'Copied! Opening Kalshi Profile...'
                      : 'Copy Public Key & Open Kalshi Profile'}
                  </span>
                  <ExternalLink size={14} />
                </button>
              </div>
            )}
          </div>

          <form
            onSubmit={handleBindWizardKeyId}
            style={{
              padding: 15,
              borderRadius: 15,
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              Step 2 — Paste Your Kalshi Key ID (UUID Only)
            </div>
            <input
              type="text"
              className="ps-input tabular-nums"
              placeholder="e.g. a952bcbe-4d11-4f88-9b2a-1c3d5e7f9a0b"
              value={wizardApiKeyUuid}
              onChange={(e) => setWizardApiKeyUuid(e.target.value)}
              aria-label="Kalshi UUID Key ID"
            />
            <button
              type="submit"
              className="ps-btn-primary"
              disabled={busyAction === 'bind_wizard'}
            >
              <ShieldCheck size={16} />
              <span>
                {busyAction === 'bind_wizard'
                  ? 'Verifying & Vaulting...'
                  : 'Verify & Vault Encrypted'}
              </span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: DROP `.KEY` / `.TXT` FILE OR PASTE KEYS */}
      {activeTab === 'drop' && (
        <form onSubmit={handleManualConnect} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            className={`ps-dropzone ${isDraggingFile ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleFileDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".key,.txt,.pem,.json,.env"
              style={{ display: 'none' }}
              onChange={(e) => ingestFileObject(e.target.files?.[0])}
            />
            <Upload size={22} style={{ color: 'var(--cyan)', marginBottom: 6 }} />
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>
              {droppedFileName
                ? `Loaded: ${droppedFileName}`
                : 'Drop Kalshi .key / .txt / .pem / .json / .env file here'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              Auto-detects <strong>Ed25519</strong> (Oct 2026 default) &amp; <strong>RSA-2048</strong> PEM keys + UUIDs
            </div>
          </div>

          {clientInspection?.valid && (
            <div
              className="tabular-nums"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.34)',
                fontSize: 12,
                color: 'var(--yes-bright)',
              }}
            >
              <span>
                Detected: <strong>{clientInspection.keyAlgorithm.toUpperCase()}</strong>{' '}
                {clientInspection.keyAlgorithm === 'ed25519' ? '(RFC 8032)' : '(RSA-PSS)'}
              </span>
              <span>Fingerprint: {clientInspection.previewFingerprint}</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 150px', gap: 8 }}>
            <input
              type="text"
              className="ps-input tabular-nums"
              placeholder="Kalshi API Key ID (UUID)"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              aria-label="Kalshi API Key"
            />
            <div className="ps-segmented">
              <button
                type="button"
                className={dropEnv === 'prod' ? 'active' : ''}
                onClick={() => setDropEnv('prod')}
              >
                Live
              </button>
              <button
                type="button"
                className={dropEnv === 'demo' ? 'active' : ''}
                onClick={() => setDropEnv('demo')}
              >
                Demo
              </button>
            </div>
          </div>

          <textarea
            className="ps-textarea"
            placeholder="-----BEGIN PRIVATE KEY-----&#10;MC4CAQAwBQYDK2VwBCIEI...&#10;-----END PRIVATE KEY-----"
            value={privateKeyInput}
            onChange={(e) => setPrivateKeyInput(e.target.value)}
            aria-label="Kalshi Private Key PEM"
          />

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={verifyLiveBalance}
              onChange={(e) => setVerifyLiveBalance(e.target.checked)}
            />
            <span>Verify live Kalshi `/portfolio/balance` signature before vaulting</span>
          </label>

          <button
            type="submit"
            className="ps-btn-primary"
            disabled={busyAction === 'connect_manual'}
          >
            <ShieldCheck size={16} />
            <span>
              {busyAction === 'connect_manual' ? 'Verifying Key...' : 'Connect & Vault Key'}
            </span>
          </button>
        </form>
      )}

      {/* Footer Paper Mode Escape Hatch */}
      <div
        style={{
          marginTop: 16,
          paddingTop: 12,
          borderTop: '1px solid var(--border-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          fontSize: 12,
          color: 'var(--text-secondary)',
        }}
      >
        <span>
          Trade live Kalshi odds immediately with a <strong>$10,000 paper account</strong> if not yet connected.
        </span>
        {onClose && (
          <button
            type="button"
            className="ps-btn-secondary"
            onClick={onClose}
            style={{ minHeight: 34, padding: '0 12px', fontSize: 12 }}
          >
            <span>Continue to Swipe</span>
            <ArrowRight size={13} />
          </button>
        )}
      </div>
    </div>
  );

  if (inline) return cardBody;

  return (
    <div
      className="ps-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Easier Kalshi Connection"
      onClick={onClose}
    >
      {cardBody}
    </div>
  );
}
