import React from 'react';
import KalshiConnectModal from './KalshiConnectModal';

/**
 * Standalone `/login` route wrapper around `KalshiConnectModal` (`inline={true}`)
 * preserving backward compatibility with `onLogin` while eliminating the legacy blocking wall.
 */
export default function Login({ onLogin, sessionState, onSessionUpdated, onClose, onNotify }) {
  const handleSessionChange = (nextSession, meta) => {
    if (onSessionUpdated) onSessionUpdated(nextSession, meta);
    if (onLogin) {
      onLogin({
        username: nextSession?.user?.name || 'Trader',
        email: nextSession?.user?.email || '',
        kalshiApiKey: meta?.kalshiApiKey || '',
        kalshiPrivateKey: meta?.kalshiPrivateKey || '',
        sessionToken: nextSession?.sessionToken || '',
      });
    }
  };

  return (
    <div style={{ padding: '12px 0' }}>
      <KalshiConnectModal
        isOpen
        inline
        sessionState={sessionState}
        onSessionUpdated={handleSessionChange}
        onClose={onClose}
        onNotify={onNotify}
      />
    </div>
  );
}
