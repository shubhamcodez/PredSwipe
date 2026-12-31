# Credential security

- Set OAuth secrets and Kalshi credentials via server environment variables or the encrypted server vault. Never commit credential exports, PEM private keys, or vault files.
- Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FRONTEND_ORIGIN`, and (if needed) `KALSHI_OAUTH_CLIENT_ID` / `PREDSWIPE_PUBLIC_URL` on the server. Do not embed secrets in a frontend environment variable or bundle.
- Developer quick-connect and runtime OAuth configuration are disabled by default. Explicitly set `PREDSWIPE_ALLOW_DEV_AUTH=1` for loopback-only local development. A developer identity cannot restore saved credentials.
- Cross-session credential restoration requires a verified Google identity and matching Google subject. Previously saved profiles without verified ownership must be reconnected.
- If a credential may have been exposed, revoke and rotate it at its issuer, invalidate old sessions and investigate account activity. Removing a value from Git does not revoke it, and other clones/caches may retain old commits.
- Legacy plaintext browser credentials are cleared; use the current backend vault to reconnect.

