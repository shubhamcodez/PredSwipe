"""
Pure cryptographic key normalization, 1-click Ed25519 keypair generation,
RFC 7636 S256 PKCE + CIMD builders, and Fernet-encrypted session vault for PredSwipe.

Security invariants:
- Private keys (`private_key_pem`) and OAuth bearer/refresh tokens are encrypted at rest
  in memory (Fernet AES-128-CBC + HMAC-SHA256) and optionally on disk (`PREDSWIPE_PERSIST_VAULT=1`)
  using atomic `temp -> fsync -> os.replace` writes.
- Public session views (`get_public_session`) structurally omit all secret material.
- Vault locks never wrap network I/O.
"""

from __future__ import annotations

import base64
from datetime import datetime, timezone
import hashlib
import json
import os
import re
import secrets
import tempfile
import threading
import time
from typing import Any, Dict, List, Optional, Tuple, Union
from urllib.parse import urlencode

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import load_pem_private_key

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_VAULT_KEY_PATH = os.path.join(BACKEND_DIR, ".vault_key")
DEFAULT_VAULT_STORAGE_PATH = os.path.join(BACKEND_DIR, ".vault_sessions.enc")

# OAuth 2.0 Endpoints (Google & Kalshi RFC 8414 + CIMD)
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_DEFAULT_SCOPES = "openid email profile"

KALSHI_OAUTH_ISSUER = "https://api.elections.kalshi.com"
KALSHI_OAUTH_AUTH_URL = "https://kalshi.com/oauth/authorize"
KALSHI_OAUTH_TOKEN_URL = "https://api.elections.kalshi.com/v1/oauth/token"
KALSHI_OAUTH_REVOKE_URL = "https://api.elections.kalshi.com/v1/oauth/revoke"
KALSHI_OAUTH_RESOURCE = "https://api.elections.kalshi.com/mcp"
KALSHI_OAUTH_SCOPES: Tuple[str, ...] = (
    "read::mcp_portfolio",
    "read::mcp_alerts",
    "write::mcp_alerts",
)
KALSHI_OAUTH_DEFAULT_SCOPES = " ".join(KALSHI_OAUTH_SCOPES)

KALSHI_PROFILE_URL = "https://kalshi.com/account/profile"
KALSHI_DEMO_PROFILE_URL = "https://demo.kalshi.co/account/profile"

SESSION_TTL_SECONDS = 30 * 24 * 3600  # 30 days
OAUTH_STATE_TTL_SECONDS = 600  # 10 minutes

UUID_REGEX = re.compile(
    r"\b([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\b"
)
PEM_BLOCK_REGEX = re.compile(
    r"-----BEGIN (?P<label>[A-Z0-9 ]*?PRIVATE KEY)-----(?P<body>[\s\S]*?)-----END (?P=label)-----"
)
ENV_API_KEY_REGEX = re.compile(
    r"(?:KALSHI_API_KEY|KALSHI_KEY_ID|API_KEY|KEY_ID)\s*[:=]\s*['\"]?([A-Za-z0-9_\-]{6,128})['\"]?",
    re.IGNORECASE,
)
ENV_PRIVATE_KEY_REGEX = re.compile(
    r"(?:KALSHI_PRIVATE_KEY|PRIVATE_KEY_PEM|PRIVATE_KEY)\s*[:=]\s*(['\"])([\s\S]*?)\1",
    re.IGNORECASE,
)
ENV_MODE_REGEX = re.compile(
    r"(?:KALSHI_ENV|ENVIRONMENT|ENV)\s*[:=]\s*['\"]?(demo|prod|production)['\"]?",
    re.IGNORECASE,
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def mask_identifier(value: str) -> str:
    """Mask an API key ID for safe UI display (e.g., `550e8400...440000`)."""
    clean = (value or "").strip()
    if len(clean) <= 10:
        return clean[:3] + "..." if len(clean) > 3 else "***"
    return f"{clean[:8]}...{clean[-4:]}"


def _format_pem_block(label: str, raw_body: str) -> str:
    cleaned_body = (
        raw_body.replace("\\r", "")
        .replace("\\n", "")
        .replace("\r", "")
        .replace("\n", "")
        .replace("\t", "")
        .replace(" ", "")
        .strip()
    )
    if not cleaned_body:
        raise ValueError("Private key PEM body is empty")
    lines = [cleaned_body[i : i + 64] for i in range(0, len(cleaned_body), 64)]
    return f"-----BEGIN {label}-----\n" + "\n".join(lines) + f"\n-----END {label}-----\n"


def _extract_raw_pem_candidate(raw_text: str) -> str:
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise ValueError("Private key text is empty")

    unescaped = raw_text.strip()
    # Strip outer quotes if single string literal
    if (
        len(unescaped) >= 2
        and unescaped[0] == unescaped[-1]
        and unescaped[0] in ("'", '"', "`")
    ):
        unescaped = unescaped[1:-1].strip()

    unescaped = unescaped.replace("\\r\\n", "\n").replace("\\n", "\n")

    match = PEM_BLOCK_REGEX.search(unescaped)
    if match:
        return _format_pem_block(match.group("label").strip(), match.group("body"))

    # Handle loose `-----BEGIN ...-----` splits where END tag may differ slightly
    if "-----BEGIN" in unescaped and "-----END" in unescaped:
        parts = unescaped.split("-----")
        if len(parts) >= 4:
            begin_part = parts[1].strip()
            label = begin_part.replace("BEGIN ", "", 1).strip() or "PRIVATE KEY"
            return _format_pem_block(label, parts[2])

    # Fallback: raw base64 PKCS#8 DER body without PEM armor
    compact = re.sub(r"\s+", "", unescaped)
    if len(compact) >= 40 and re.fullmatch(r"[A-Za-z0-9+/=]+", compact):
        return _format_pem_block("PRIVATE KEY", compact)

    raise ValueError("No valid PEM private key block found in input")


def inspect_private_key(raw_pem: str) -> Dict[str, Any]:
    """
    Normalize, load, and validate an Ed25519 or RSA private key PEM.
    Returns dict with `private_key`, `private_key_pem` (canonical PKCS#8),
    `public_key_pem` (SPKI), `key_algorithm` ('ed25519' | 'rsa'), and `public_key_fingerprint`.
    """
    formatted_pem = _extract_raw_pem_candidate(raw_pem)
    private_key: Any = None
    last_exc: Optional[Exception] = None

    candidates = [formatted_pem]
    if "BEGIN RSA PRIVATE KEY" in formatted_pem:
        candidates.append(
            formatted_pem.replace("BEGIN RSA PRIVATE KEY", "BEGIN PRIVATE KEY").replace(
                "END RSA PRIVATE KEY", "END PRIVATE KEY"
            )
        )
    elif "BEGIN PRIVATE KEY" in formatted_pem:
        candidates.append(
            formatted_pem.replace("BEGIN PRIVATE KEY", "BEGIN RSA PRIVATE KEY").replace(
                "END PRIVATE KEY", "END RSA PRIVATE KEY"
            )
        )

    for candidate in candidates:
        try:
            private_key = load_pem_private_key(candidate.encode("utf-8"), password=None)
            break
        except Exception as exc:
            last_exc = exc

    if private_key is None:
        raise ValueError(f"Invalid Kalshi private key PEM: {last_exc}") from last_exc

    if isinstance(private_key, Ed25519PrivateKey):
        key_algorithm = "ed25519"
    elif isinstance(private_key, rsa.RSAPrivateKey):
        key_algorithm = "rsa"
    else:
        raise ValueError(
            f"Unsupported private key algorithm ({type(private_key).__name__}); "
            "Kalshi requires Ed25519 or RSA"
        )

    canonical_private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")

    public_key = private_key.public_key()
    public_key_pem = public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")
    public_spki_der = public_key.public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    fingerprint = hashlib.sha256(public_spki_der).hexdigest()[:16]

    return {
        "private_key": private_key,
        "private_key_pem": canonical_private_pem,
        "public_key_pem": public_key_pem,
        "key_algorithm": key_algorithm,
        "public_key_fingerprint": fingerprint,
    }


def normalize_private_key_pem(raw_pem: str) -> str:
    """Validate and return canonical PKCS#8 PEM string for Ed25519 or RSA private keys."""
    return inspect_private_key(raw_pem)["private_key_pem"]


def parse_kalshi_credential_blob(
    raw_text: str,
    api_key_hint: str = "",
) -> Dict[str, Any]:
    """
    Parse a dropped `.txt`, `.key`, `.pem`, `.json`, or `.env` credential blob (or clipboard paste)
    containing a Kalshi PEM private key and optional UUID Key ID.
    """
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise ValueError("Credential text is empty")

    text = raw_text.strip()
    hint_clean = (api_key_hint or "").strip()

    json_api_key = ""
    json_pem = ""
    json_env: Optional[str] = None
    json_label = ""

    if text.startswith("{") and text.endswith("}"):
        try:
            parsed_json = json.loads(text)
            if isinstance(parsed_json, dict):
                for k in ("kalshiApiKey", "api_key", "apiKey", "key_id", "keyId", "id"):
                    val = parsed_json.get(k)
                    if isinstance(val, str) and val.strip():
                        json_api_key = val.strip()
                        break
                for k in (
                    "kalshiPrivateKey",
                    "private_key_pem",
                    "privateKeyPem",
                    "private_key",
                    "privateKey",
                    "pem",
                    "key",
                ):
                    val = parsed_json.get(k)
                    if isinstance(val, str) and val.strip():
                        json_pem = val.strip()
                        break
                env_val = parsed_json.get("env") or parsed_json.get("environment")
                if isinstance(env_val, str) and env_val.strip().lower() in (
                    "demo",
                    "prod",
                    "production",
                ):
                    json_env = (
                        "demo" if env_val.strip().lower() == "demo" else "prod"
                    )
                lbl = parsed_json.get("label") or parsed_json.get("name")
                if isinstance(lbl, str):
                    json_label = lbl.strip()
        except json.JSONDecodeError:
            pass

    # Extract private key PEM
    pem_source = json_pem
    if not pem_source:
        env_pk_match = ENV_PRIVATE_KEY_REGEX.search(text)
        if env_pk_match:
            pem_source = env_pk_match.group(2)
        else:
            pem_source = text

    inspected = inspect_private_key(pem_source)

    # Extract API key ID (prefer explicit UUID hint -> embedded UUID -> explicit non-UUID hint -> env/json key)
    hint_uuid = UUID_REGEX.search(hint_clean)
    blob_uuid = UUID_REGEX.search(json_api_key) or UUID_REGEX.search(text)

    if hint_uuid:
        resolved_api_key = hint_uuid.group(1)
    elif hint_clean:
        resolved_api_key = hint_clean
    elif blob_uuid:
        resolved_api_key = blob_uuid.group(1)
    elif json_api_key:
        resolved_api_key = json_api_key
    else:
        env_key_match = ENV_API_KEY_REGEX.search(text)
        resolved_api_key = env_key_match.group(1).strip() if env_key_match else ""

    resolved_env = json_env
    if resolved_env is None:
        env_mode_match = ENV_MODE_REGEX.search(text)
        if env_mode_match:
            resolved_env = (
                "demo"
                if env_mode_match.group(1).strip().lower() == "demo"
                else "prod"
            )

    return {
        "api_key": resolved_api_key,
        "private_key_pem": inspected["private_key_pem"],
        "public_key_pem": inspected["public_key_pem"],
        "key_algorithm": inspected["key_algorithm"],
        "public_key_fingerprint": inspected["public_key_fingerprint"],
        "env": resolved_env,
        "label": json_label,
    }


def generate_kalshi_ed25519_keypair() -> Dict[str, str]:
    """
    Generate a fresh RFC 8032 Ed25519 keypair in <2ms for 1-click Kalshi public key onboarding.
    """
    private_key = Ed25519PrivateKey.generate()
    private_key_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")

    public_key = private_key.public_key()
    public_key_pem = public_key.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("utf-8")
    spki_der = public_key.public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    fingerprint = hashlib.sha256(spki_der).hexdigest()[:16]

    return {
        "private_key_pem": private_key_pem,
        "public_key_pem": public_key_pem,
        "key_algorithm": "ed25519",
        "public_key_fingerprint": fingerprint,
        "created_at": _utc_now_iso(),
    }


def create_pkce_challenge(code_verifier: Optional[str] = None) -> Dict[str, str]:
    """
    Generate RFC 7636 S256 PKCE `code_verifier` and `code_challenge`.
    """
    if code_verifier is None:
        verifier = secrets.token_urlsafe(48)  # 64 URL-safe ASCII chars (RFC 7636: 43..128)
    else:
        verifier = code_verifier.strip()
        if not (43 <= len(verifier) <= 128):
            raise ValueError("PKCE code_verifier length must be between 43 and 128 characters")

    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return {
        "code_verifier": verifier,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }


def verify_pkce_challenge(code_verifier: str, expected_challenge: str) -> bool:
    """Verify an RFC 7636 S256 `code_verifier` against `expected_challenge`."""
    try:
        computed = create_pkce_challenge(code_verifier)["code_challenge"]
        return secrets.compare_digest(computed, expected_challenge)
    except Exception:
        return False


def build_google_authorize_url(
    client_id: str,
    redirect_uri: str,
    state: str,
    code_challenge: str,
    scopes: str = GOOGLE_DEFAULT_SCOPES,
    login_hint: Optional[str] = None,
) -> str:
    params: Dict[str, str] = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": scopes,
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "access_type": "offline",
        "prompt": "select_account",
    }
    if login_hint:
        params["login_hint"] = login_hint
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


def build_kalshi_authorize_url(
    client_id: str,
    redirect_uri: str,
    state: str,
    code_challenge: str,
    scopes: str = KALSHI_OAUTH_DEFAULT_SCOPES,
    resource: str = KALSHI_OAUTH_RESOURCE,
) -> str:
    params: Dict[str, str] = {
        "response_type": "code",
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": scopes,
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "resource": resource,
    }
    return f"{KALSHI_OAUTH_AUTH_URL}?{urlencode(params)}"


def build_cimd_document(
    base_url: str,
    metadata_path: str = "/.well-known/oauth-client.json",
    extra_redirect_uris: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Build an OAuth Client ID Metadata Document (draft-ietf-oauth-client-id-metadata-document)
    for Kalshi's `client_id_metadata_document_supported: true` PKCE flow.
    """
    clean_base = base_url.rstrip("/")
    clean_path = metadata_path if metadata_path.startswith("/") else f"/{metadata_path}"
    client_id_url = f"{clean_base}{clean_path}"
    callback_url = f"{clean_base}/api/auth/kalshi/oauth/callback"

    redirects = [callback_url]
    if extra_redirect_uris:
        for uri in extra_redirect_uris:
            if uri and uri not in redirects:
                redirects.append(uri)

    return {
        "client_id": client_id_url,
        "client_name": "PredSwipe",
        "client_uri": clean_base,
        "redirect_uris": redirects,
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
        "token_endpoint_auth_method": "none",
        "code_challenge_methods_supported": ["S256"],
        "scope": KALSHI_OAUTH_DEFAULT_SCOPES,
        "software_id": "predswipe-kalshi-v2",
        "software_version": "2.0.0",
    }


class OAuthStateStore:
    """Thread-safe, TTL-bounded one-time OAuth 2.0 PKCE state store."""

    def __init__(self, ttl_seconds: int = OAUTH_STATE_TTL_SECONDS, max_entries: int = 1024):
        self.ttl_seconds = int(ttl_seconds)
        self.max_entries = int(max_entries)
        self._lock = threading.Lock()
        self._states: Dict[str, Dict[str, Any]] = {}

    def create_state(
        self,
        provider: str,
        redirect_uri: str,
        session_token: Optional[str] = None,
        frontend_origin: Optional[str] = None,
        popup: bool = False,
        extra: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        pkce = create_pkce_challenge()
        state = secrets.token_urlsafe(24)
        now = time.time()
        record: Dict[str, Any] = {
            "state": state,
            "provider": provider,
            "redirect_uri": redirect_uri,
            "code_verifier": pkce["code_verifier"],
            "code_challenge": pkce["code_challenge"],
            "code_challenge_method": "S256",
            "session_token": session_token,
            "frontend_origin": frontend_origin,
            "popup": bool(popup),
            "extra": dict(extra) if isinstance(extra, dict) else {},
            "created_at": now,
            "expires_at": now + self.ttl_seconds,
        }
        with self._lock:
            self._evict_expired_unlocked(now)
            if len(self._states) >= self.max_entries:
                oldest = min(self._states.items(), key=lambda kv: kv[1]["created_at"])[0]
                self._states.pop(oldest, None)
            self._states[state] = record
        return dict(record)

    def consume_state(
        self,
        state: str,
        expected_provider: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        if not state or not isinstance(state, str):
            return None
        now = time.time()
        with self._lock:
            self._evict_expired_unlocked(now)
            record = self._states.pop(state, None)
        if record is None:
            return None
        if now > record["expires_at"]:
            return None
        if expected_provider and record.get("provider") != expected_provider:
            return None
        return record

    def _evict_expired_unlocked(self, now: float) -> None:
        expired = [k for k, rec in self._states.items() if now > rec["expires_at"]]
        for k in expired:
            self._states.pop(k, None)


_DEFAULT_STATE_STORE = OAuthStateStore()


def create_oauth_state(
    provider: str,
    redirect_uri: str,
    session_token: Optional[str] = None,
    frontend_origin: Optional[str] = None,
    popup: bool = False,
    extra: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    return _DEFAULT_STATE_STORE.create_state(
        provider=provider,
        redirect_uri=redirect_uri,
        session_token=session_token,
        frontend_origin=frontend_origin,
        popup=popup,
        extra=extra,
    )


def consume_oauth_state(
    state: str,
    expected_provider: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    return _DEFAULT_STATE_STORE.consume_state(
        state=state,
        expected_provider=expected_provider,
    )


def _atomic_write_bytes(target_path: str, payload: bytes) -> None:
    """Atomically write bytes via temporary sibling file -> flush -> fsync -> os.replace."""
    directory = os.path.dirname(os.path.abspath(target_path))
    os.makedirs(directory, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(prefix=".tmp_vault_", dir=directory)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())
        try:
            os.chmod(tmp_path, 0o600)
        except OSError:
            pass
        os.replace(tmp_path, target_path)
    except Exception:
        try:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        except OSError:
            pass
        raise


def _derive_fernet_key(raw_secret: Union[str, bytes]) -> bytes:
    """Accept either a valid 32-byte urlsafe-base64 Fernet key or derive one via SHA-256."""
    raw_bytes = raw_secret.encode("utf-8") if isinstance(raw_secret, str) else bytes(raw_secret)
    raw_bytes = raw_bytes.strip()
    try:
        Fernet(raw_bytes)
        return raw_bytes
    except Exception:
        digest = hashlib.sha256(raw_bytes).digest()
        return base64.urlsafe_b64encode(digest)


class AuthVault:
    """
    Fernet-encrypted session & credential vault.

    - All session records are stored as Fernet ciphertext in memory (`self._encrypted_sessions`),
      so secret PEMs and OAuth tokens are never retained in plaintext dicts.
    - When `persist=True` (or `PREDSWIPE_PERSIST_VAULT=1`), encrypted ciphertext is also
      atomically persisted to `storage_path` (`backend/.vault_sessions.enc`) keyed by
      `PREDSWIPE_VAULT_KEY` or `key_path` (`backend/.vault_key`).
    """

    def __init__(
        self,
        vault_key: Optional[Union[str, bytes]] = None,
        persist: Optional[bool] = None,
        key_path: str = DEFAULT_VAULT_KEY_PATH,
        storage_path: str = DEFAULT_VAULT_STORAGE_PATH,
        session_ttl_seconds: int = SESSION_TTL_SECONDS,
    ):
        if persist is None:
            persist = os.environ.get("PREDSWIPE_PERSIST_VAULT", "0").strip().lower() in (
                "1",
                "true",
                "yes",
            )
        self.persist = bool(persist)
        self.key_path = key_path
        self.storage_path = storage_path
        self.session_ttl_seconds = int(session_ttl_seconds)

        resolved_key = self._load_or_init_key(vault_key)
        self._fernet = Fernet(resolved_key)
        self._lock = threading.RLock()
        self._encrypted_sessions: Dict[str, bytes] = {}
        self._encrypted_email_profiles: Dict[str, bytes] = {}
        self.state_store = OAuthStateStore()

        if self.persist:
            self._load_from_disk()

    def _load_or_init_key(self, explicit_key: Optional[Union[str, bytes]]) -> bytes:
        if explicit_key:
            return _derive_fernet_key(explicit_key)
        env_key = os.environ.get("PREDSWIPE_VAULT_KEY", "").strip()
        if env_key:
            return _derive_fernet_key(env_key)
        if self.persist:
            if os.path.exists(self.key_path):
                with open(self.key_path, "rb") as f:
                    existing = f.read().strip()
                if existing:
                    return _derive_fernet_key(existing)
            generated = Fernet.generate_key()
            _atomic_write_bytes(self.key_path, generated)
            return generated
        return Fernet.generate_key()

    def _encrypt_obj(self, payload: Dict[str, Any]) -> bytes:
        raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
        return self._fernet.encrypt(raw)

    def _decrypt_obj(self, token: bytes) -> Optional[Dict[str, Any]]:
        try:
            raw = self._fernet.decrypt(token)
            parsed = json.loads(raw.decode("utf-8"))
            return parsed if isinstance(parsed, dict) else None
        except (InvalidToken, ValueError, TypeError):
            return None

    def _save_to_disk_unlocked(self) -> None:
        if not self.persist:
            return
        envelope = {
            "version": 1,
            "updated_at": _utc_now_iso(),
            "sessions": {
                k: v.decode("ascii") for k, v in self._encrypted_sessions.items()
            },
            "email_profiles": {
                k: v.decode("ascii") for k, v in self._encrypted_email_profiles.items()
            },
        }
        outer_cipher = self._encrypt_obj(envelope)
        _atomic_write_bytes(self.storage_path, outer_cipher)

    def _load_from_disk(self) -> None:
        if not os.path.exists(self.storage_path):
            return
        try:
            with open(self.storage_path, "rb") as f:
                outer_cipher = f.read().strip()
            if not outer_cipher:
                return
            envelope = self._decrypt_obj(outer_cipher)
            if not isinstance(envelope, dict):
                return
            sessions_map = envelope.get("sessions")
            if isinstance(sessions_map, dict):
                for sid, tok_str in sessions_map.items():
                    if isinstance(sid, str) and isinstance(tok_str, str):
                        self._encrypted_sessions[sid] = tok_str.encode("ascii")
            profiles_map = envelope.get("email_profiles")
            if isinstance(profiles_map, dict):
                for email_key, tok_str in profiles_map.items():
                    if isinstance(email_key, str) and isinstance(tok_str, str):
                        self._encrypted_email_profiles[email_key] = tok_str.encode("ascii")
        except Exception:
            # Fail closed on corrupted vault file without crashing server boot
            self._encrypted_sessions.clear()
            self._encrypted_email_profiles.clear()

    @staticmethod
    def _new_session_token() -> str:
        return f"ps_sess_{secrets.token_hex(16)}"

    def _default_session_record(self, session_token: str) -> Dict[str, Any]:
        now = time.time()
        now_iso = _utc_now_iso()
        return {
            "session_token": session_token,
            "created_at": now_iso,
            "updated_at": now_iso,
            "expires_at": now + self.session_ttl_seconds,
            "user": {
                "id": f"guest_{session_token[-8:]}",
                "name": "Guest Trader",
                "email": "",
                "picture": "",
                "auth_provider": "guest",
                "verified_oauth": False,
            },
            "trading_key": None,
            "kalshi_oauth": None,
            "pending_generated_key": None,
        }

    def _get_decrypted_session_unlocked(
        self, session_token: Optional[str]
    ) -> Optional[Dict[str, Any]]:
        if not session_token or not isinstance(session_token, str):
            return None
        cipher = self._encrypted_sessions.get(session_token)
        if cipher is None:
            return None
        record = self._decrypt_obj(cipher)
        if record is None:
            self._encrypted_sessions.pop(session_token, None)
            return None
        if time.time() > float(record.get("expires_at") or 0):
            self._encrypted_sessions.pop(session_token, None)
            return None
        return record

    def _put_session_unlocked(self, record: Dict[str, Any]) -> None:
        session_token = record["session_token"]
        record["updated_at"] = _utc_now_iso()
        self._encrypted_sessions[session_token] = self._encrypt_obj(record)

        # Snapshot Kalshi credentials by normalized email so returning Google users restore seamlessly
        email = str((record.get("user") or {}).get("email") or "").strip().lower()
        if (email and (record.get("user") or {}).get("verified_oauth") is True
                and (record.get("trading_key") or record.get("kalshi_oauth"))):
            profile_bundle = {
                "email": email,
                "owner_id": (record.get("user") or {}).get("id"),
                "trading_key": record.get("trading_key"),
                "kalshi_oauth": record.get("kalshi_oauth"),
                "updated_at": record["updated_at"],
            }
            self._encrypted_email_profiles[email] = self._encrypt_obj(profile_bundle)

        self._save_to_disk_unlocked()

    @staticmethod
    def _sanitize_session(record: Dict[str, Any]) -> Dict[str, Any]:
        """Build browser-safe session view — NEVER includes private keys or OAuth bearer tokens."""
        trading_key = record.get("trading_key")
        kalshi_oauth = record.get("kalshi_oauth")
        pending_key = record.get("pending_generated_key")

        has_trading_key = isinstance(trading_key, dict) and bool(
            trading_key.get("api_key") and trading_key.get("private_key_pem")
        )
        has_oauth = isinstance(kalshi_oauth, dict) and bool(
            kalshi_oauth.get("access_token")
        )
        has_pending = isinstance(pending_key, dict) and bool(
            pending_key.get("public_key_pem") and pending_key.get("private_key_pem")
        )

        if has_trading_key:
            connection_mode = "trading_key"
        elif has_oauth:
            connection_mode = "kalshi_oauth"
        else:
            connection_mode = "none"

        trading_key_public: Optional[Dict[str, Any]] = None
        if has_trading_key and isinstance(trading_key, dict):
            api_key_val = str(trading_key.get("api_key") or "")
            trading_key_public = {
                "configured": True,
                "api_key_masked": mask_identifier(api_key_val),
                "key_algorithm": trading_key.get("key_algorithm", "ed25519"),
                "env": trading_key.get("env", "prod"),
                "label": trading_key.get("label", ""),
                "public_key_pem": trading_key.get("public_key_pem", ""),
                "public_key_fingerprint": trading_key.get("public_key_fingerprint", ""),
                "connected_at": trading_key.get("connected_at", ""),
            }

        oauth_public: Optional[Dict[str, Any]] = None
        if has_oauth and isinstance(kalshi_oauth, dict):
            oauth_public = {
                "connected": True,
                "scopes": kalshi_oauth.get("scopes", []),
                "expires_at": kalshi_oauth.get("expires_at"),
                "issuer": kalshi_oauth.get("issuer", KALSHI_OAUTH_ISSUER),
                "connected_at": kalshi_oauth.get("connected_at", ""),
            }

        pending_public: Optional[Dict[str, Any]] = None
        if has_pending and isinstance(pending_key, dict):
            pending_public = {
                "has_pending": True,
                "public_key_pem": pending_key.get("public_key_pem", ""),
                "key_algorithm": pending_key.get("key_algorithm", "ed25519"),
                "public_key_fingerprint": pending_key.get("public_key_fingerprint", ""),
                "created_at": pending_key.get("created_at", ""),
            }

        return {
            "authenticated": True,
            "sessionToken": record["session_token"],
            "createdAt": record.get("created_at"),
            "updatedAt": record.get("updated_at"),
            "user": dict(record.get("user") or {}),
            "kalshi": {
                "connected": has_trading_key or has_oauth,
                "connection_mode": connection_mode,
                "direct_trading_enabled": has_trading_key,
                "trading_key": trading_key_public,
                "oauth": oauth_public,
                "pending_keypair": pending_public,
            },
        }

    def create_session(
        self,
        user: Optional[Dict[str, Any]] = None,
        session_token: Optional[str] = None,
    ) -> Tuple[str, Dict[str, Any]]:
        with self._lock:
            existing = self._get_decrypted_session_unlocked(session_token)
            if existing is not None:
                record = existing
            else:
                tok = (
                    session_token
                    if (
                        isinstance(session_token, str)
                        and session_token.startswith("ps_sess_")
                        and len(session_token) >= 24
                    )
                    else self._new_session_token()
                )
                record = self._default_session_record(tok)

            if isinstance(user, dict):
                merged_user = dict(record.get("user") or {})
                for k in ("id", "name", "email", "picture", "auth_provider", "verified_oauth"):
                    if k in user and user[k] is not None:
                        merged_user[k] = user[k]
                record["user"] = merged_user

            self._put_session_unlocked(record)
            return record["session_token"], self._sanitize_session(record)

    def upsert_user(
        self,
        session_token: Optional[str],
        user: Dict[str, Any],
    ) -> Tuple[str, Dict[str, Any], bool]:
        """
        Create or update user identity on a session, automatically restoring any
        encrypted Kalshi connection previously vaulted under the same email.
        """
        restored_kalshi = False
        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                record = self._default_session_record(self._new_session_token())

            merged_user = dict(record.get("user") or {})
            if (merged_user.get("verified_oauth") is True
                    and (user.get("verified_oauth") is not True or user.get("id") != merged_user.get("id"))):
                record = self._default_session_record(self._new_session_token())
                merged_user = {}
            for k in ("id", "name", "email", "picture", "auth_provider", "verified_oauth"):
                if k in user and user[k] is not None:
                    merged_user[k] = user[k]
            record["user"] = merged_user

            email = str(merged_user.get("email") or "").strip().lower()
            if (email and merged_user.get("verified_oauth") is True
                    and not record.get("trading_key") and not record.get("kalshi_oauth")):
                prof_cipher = self._encrypted_email_profiles.get(email)
                if prof_cipher is not None:
                    prof = self._decrypt_obj(prof_cipher)
                    if (isinstance(prof, dict) and merged_user.get("id")
                            and prof.get("owner_id") == merged_user["id"]):
                        if prof.get("trading_key"):
                            record["trading_key"] = prof["trading_key"]
                            restored_kalshi = True
                        if prof.get("kalshi_oauth"):
                            record["kalshi_oauth"] = prof["kalshi_oauth"]
                            restored_kalshi = True

            self._put_session_unlocked(record)
            return record["session_token"], self._sanitize_session(record), restored_kalshi

    def store_pending_keypair(
        self,
        session_token: Optional[str] = None,
        keypair: Optional[Dict[str, str]] = None,
        label: str = "",
    ) -> Tuple[str, Dict[str, Any], Dict[str, str]]:
        kp = keypair if isinstance(keypair, dict) else generate_kalshi_ed25519_keypair()
        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                record = self._default_session_record(self._new_session_token())
            record["pending_generated_key"] = {
                "private_key_pem": kp["private_key_pem"],
                "public_key_pem": kp["public_key_pem"],
                "key_algorithm": kp.get("key_algorithm", "ed25519"),
                "public_key_fingerprint": kp.get("public_key_fingerprint", ""),
                "label": label or "",
                "created_at": kp.get("created_at") or _utc_now_iso(),
            }
            self._put_session_unlocked(record)
            public_kp = {
                "public_key_pem": kp["public_key_pem"],
                "key_algorithm": kp.get("key_algorithm", "ed25519"),
                "public_key_fingerprint": kp.get("public_key_fingerprint", ""),
                "created_at": record["pending_generated_key"]["created_at"],
            }
            return record["session_token"], self._sanitize_session(record), public_kp

    def get_pending_keypair(self, session_token: Optional[str]) -> Optional[Dict[str, Any]]:
        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                return None
            pending = record.get("pending_generated_key")
            return dict(pending) if isinstance(pending, dict) else None

    def bind_trading_key(
        self,
        session_token: Optional[str],
        api_key: str,
        private_key_pem: str,
        env: str = "prod",
        label: str = "",
    ) -> Tuple[str, Dict[str, Any]]:
        clean_api_key = (api_key or "").strip()
        if not clean_api_key:
            raise ValueError("Kalshi API Key ID is required")
        inspected = inspect_private_key(private_key_pem)
        norm_env = "demo" if str(env or "prod").strip().lower() == "demo" else "prod"

        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                record = self._default_session_record(self._new_session_token())

            user_obj = dict(record.get("user") or {})
            if user_obj.get("auth_provider") == "guest":
                user_obj["auth_provider"] = "kalshi_key"
                user_obj["name"] = label or f"Kalshi ({mask_identifier(clean_api_key)})"
                record["user"] = user_obj

            record["trading_key"] = {
                "mode": "trading_key",
                "api_key": clean_api_key,
                "private_key_pem": inspected["private_key_pem"],
                "public_key_pem": inspected["public_key_pem"],
                "public_key_fingerprint": inspected["public_key_fingerprint"],
                "key_algorithm": inspected["key_algorithm"],
                "env": norm_env,
                "label": label or "",
                "connected_at": _utc_now_iso(),
            }
            record["pending_generated_key"] = None
            self._put_session_unlocked(record)
            return record["session_token"], self._sanitize_session(record)

    def bind_kalshi_oauth(
        self,
        session_token: Optional[str],
        token_payload: Dict[str, Any],
        user_hint: Optional[Dict[str, Any]] = None,
    ) -> Tuple[str, Dict[str, Any]]:
        access_token = str(token_payload.get("access_token") or "").strip()
        if not access_token:
            raise ValueError("Kalshi OAuth token payload missing access_token")

        raw_scopes = token_payload.get("scope") or token_payload.get("scopes") or ""
        if isinstance(raw_scopes, str):
            scopes_list = [s for s in raw_scopes.split() if s]
        elif isinstance(raw_scopes, list):
            scopes_list = [str(s) for s in raw_scopes if s]
        else:
            scopes_list = list(KALSHI_OAUTH_SCOPES)

        expires_in = token_payload.get("expires_in")
        expires_at = token_payload.get("expires_at")
        if expires_at is None and expires_in is not None:
            try:
                expires_at = time.time() + float(expires_in)
            except (TypeError, ValueError):
                expires_at = None

        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                record = self._default_session_record(self._new_session_token())

            user_obj = dict(record.get("user") or {})
            if isinstance(user_hint, dict):
                for k in ("id", "name", "email", "picture"):
                    if user_hint.get(k):
                        user_obj[k] = user_hint[k]
            if user_obj.get("auth_provider") in ("guest", None, ""):
                user_obj["auth_provider"] = "kalshi_oauth"
                user_obj["verified_oauth"] = True
                if user_obj.get("name") in ("Guest Trader", "", None):
                    user_obj["name"] = "Kalshi OAuth Trader"
            record["user"] = user_obj

            record["kalshi_oauth"] = {
                "mode": "kalshi_oauth",
                "access_token": access_token,
                "refresh_token": str(token_payload.get("refresh_token") or ""),
                "scopes": scopes_list,
                "expires_at": expires_at,
                "issuer": str(token_payload.get("issuer") or KALSHI_OAUTH_ISSUER),
                "connected_at": _utc_now_iso(),
            }
            self._put_session_unlocked(record)
            return record["session_token"], self._sanitize_session(record)

    def get_public_session(self, session_token: Optional[str]) -> Dict[str, Any]:
        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                return {
                    "authenticated": False,
                    "sessionToken": None,
                    "user": None,
                    "kalshi": {
                        "connected": False,
                        "connection_mode": "none",
                        "direct_trading_enabled": False,
                        "trading_key": None,
                        "oauth": None,
                        "pending_keypair": None,
                    },
                }
            return self._sanitize_session(record)

    def get_kalshi_credentials(self, session_token: Optional[str]) -> Dict[str, Any]:
        """
        Internal server-only lookup returning decrypted trading key or OAuth bearer token.
        Must NEVER be serialized directly into an HTTP response.
        """
        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                return {"mode": "none"}

            trading_key = record.get("trading_key")
            if isinstance(trading_key, dict) and trading_key.get("api_key") and trading_key.get("private_key_pem"):
                return {
                    "mode": "vault_trading_key",
                    "api_key": trading_key["api_key"],
                    "private_key_pem": trading_key["private_key_pem"],
                    "public_key_pem": trading_key.get("public_key_pem", ""),
                    "public_key_fingerprint": trading_key.get("public_key_fingerprint", ""),
                    "key_algorithm": trading_key.get("key_algorithm", "ed25519"),
                    "env": trading_key.get("env", "prod"),
                    "session_token": record["session_token"],
                }

            kalshi_oauth = record.get("kalshi_oauth")
            if isinstance(kalshi_oauth, dict) and kalshi_oauth.get("access_token"):
                return {
                    "mode": "kalshi_oauth",
                    "access_token": kalshi_oauth["access_token"],
                    "refresh_token": kalshi_oauth.get("refresh_token", ""),
                    "scopes": kalshi_oauth.get("scopes", []),
                    "expires_at": kalshi_oauth.get("expires_at"),
                    "issuer": kalshi_oauth.get("issuer", KALSHI_OAUTH_ISSUER),
                    "env": "prod",
                    "session_token": record["session_token"],
                }

            return {"mode": "none", "session_token": record["session_token"]}

    def logout(
        self,
        session_token: Optional[str],
        kalshi_only: bool = False,
    ) -> Optional[Dict[str, Any]]:
        if not session_token:
            return None
        with self._lock:
            record = self._get_decrypted_session_unlocked(session_token)
            if record is None:
                return None
            oauth_copy = (
                dict(record["kalshi_oauth"])
                if isinstance(record.get("kalshi_oauth"), dict)
                else None
            )
            if kalshi_only:
                record["trading_key"] = None
                record["kalshi_oauth"] = None
                record["pending_generated_key"] = None
                email = str((record.get("user") or {}).get("email") or "").strip().lower()
                if email and (record.get("user") or {}).get("verified_oauth") is True:
                    profile = self._decrypt_obj(self._encrypted_email_profiles.get(email, b""))
                    if profile and profile.get("owner_id") == record["user"].get("id"):
                        self._encrypted_email_profiles.pop(email, None)
                self._put_session_unlocked(record)
            else:
                self._encrypted_sessions.pop(session_token, None)
                self._save_to_disk_unlocked()
            return oauth_copy

    def create_oauth_state(
        self,
        provider: str,
        redirect_uri: str,
        session_token: Optional[str] = None,
        frontend_origin: Optional[str] = None,
        popup: bool = False,
        extra: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        return self.state_store.create_state(
            provider=provider,
            redirect_uri=redirect_uri,
            session_token=session_token,
            frontend_origin=frontend_origin,
            popup=popup,
            extra=extra,
        )

    def consume_oauth_state(
        self,
        state: str,
        expected_provider: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        return self.state_store.consume_state(
            state=state,
            expected_provider=expected_provider,
        )
