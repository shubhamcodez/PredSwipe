from collections import deque
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import base64
import hashlib
import json
import os
import re
import secrets
import sys
import threading
import time
import traceback
from typing import Any, Deque, Dict, List, Optional, Tuple

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from flask import Flask, Response, g, jsonify, redirect, request
from flask_cors import CORS
import requests
from requests.adapters import HTTPAdapter
from requests.exceptions import HTTPError

# Add the backend directory to the path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from auth_vault import (
    GOOGLE_AUTH_URL,
    GOOGLE_TOKEN_URL,
    GOOGLE_TOKENINFO_URL,
    GOOGLE_USERINFO_URL,
    KALSHI_DEMO_PROFILE_URL,
    KALSHI_OAUTH_AUTH_URL,
    KALSHI_OAUTH_ISSUER,
    KALSHI_OAUTH_REVOKE_URL,
    KALSHI_OAUTH_SCOPES,
    KALSHI_OAUTH_TOKEN_URL,
    KALSHI_PROFILE_URL,
    UUID_REGEX,
    AuthVault,
    build_cimd_document,
    build_google_authorize_url,
    build_kalshi_authorize_url,
    inspect_private_key,
    parse_kalshi_credential_blob,
)
from client import Environment, KalshiHttpClient, sign_request

app = Flask(__name__)
CORS(
    app,
    allow_headers=["Content-Type", "Authorization", "Accept"],
    methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
)

KALSHI_PUBLIC_BASE_URL = "https://api.elections.kalshi.com/trade-api/v2"
PUBLIC_HTTP_TIMEOUT_SECONDS = 6
CACHE_TTL_SECONDS = 45.0

# Encrypted session & credential vault (.vault_key and .vault_sessions.enc are gitignored)
vault = AuthVault(persist=os.environ.get("PREDSWIPE_PERSIST_VAULT", "1") != "0")

# Thread-safe runtime OAuth & origin configuration
_CONFIG_LOCK = threading.RLock()
RUNTIME_OAUTH_CONFIG: Dict[str, str] = {
    "google_client_id": os.environ.get("GOOGLE_CLIENT_ID", "").strip(),
    "google_client_secret": os.environ.get("GOOGLE_CLIENT_SECRET", "").strip(),
    "kalshi_oauth_client_id": os.environ.get("KALSHI_OAUTH_CLIENT_ID", "").strip(),
    "public_base_url": os.environ.get("PREDSWIPE_PUBLIC_URL", "").strip().rstrip("/"),
    "frontend_origin": (
        os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000").strip().rstrip("/")
        or "http://localhost:3000"
    ),
}

# Lightweight ring-buffer telemetry for /api/dev/spec (last 500 API requests)
_TELEMETRY_LOCK = threading.Lock()
_TELEMETRY_RING: Deque[Dict[str, Any]] = deque(maxlen=500)
_TELEMETRY_TOTAL_REQUESTS: int = 0


def _get_runtime_oauth_config() -> Dict[str, str]:
    with _CONFIG_LOCK:
        return dict(RUNTIME_OAUTH_CONFIG)


def _update_runtime_oauth_config(updates: Dict[str, Optional[str]]) -> Dict[str, str]:
    with _CONFIG_LOCK:
        for key, val in updates.items():
            if key in RUNTIME_OAUTH_CONFIG and val is not None:
                cleaned = str(val).strip()
                if key in ("public_base_url", "frontend_origin"):
                    cleaned = cleaned.rstrip("/")
                RUNTIME_OAUTH_CONFIG[key] = cleaned
        if not RUNTIME_OAUTH_CONFIG["frontend_origin"]:
            RUNTIME_OAUTH_CONFIG["frontend_origin"] = "http://localhost:3000"
        return dict(RUNTIME_OAUTH_CONFIG)


def _percentile(sorted_values: List[float], pct: float) -> float:
    if not sorted_values:
        return 0.0
    if len(sorted_values) == 1:
        return round(sorted_values[0], 3)
    rank = (pct / 100.0) * (len(sorted_values) - 1)
    lo = int(rank)
    hi = min(lo + 1, len(sorted_values) - 1)
    frac = rank - lo
    interp = sorted_values[lo] + frac * (sorted_values[hi] - sorted_values[lo])
    return round(interp, 3)


def _get_telemetry_snapshot(recent_limit: int = 30) -> Dict[str, Any]:
    with _TELEMETRY_LOCK:
        entries = list(_TELEMETRY_RING)
        total = _TELEMETRY_TOTAL_REQUESTS

    durations = sorted(float(e.get("duration_ms") or 0.0) for e in entries)
    recent_calls = list(reversed(entries))[:recent_limit]
    return {
        "totalRequests": total,
        "windowSize": len(entries),
        "p50Ms": _percentile(durations, 50.0),
        "p95Ms": _percentile(durations, 95.0),
        "p99Ms": _percentile(durations, 99.0),
        "recentCalls": recent_calls,
    }


@app.before_request
def _telemetry_before_request() -> None:
    g._req_start_ns = time.perf_counter_ns()


@app.after_request
def _telemetry_after_request(response: Response) -> Response:
    global _TELEMETRY_TOTAL_REQUESTS
    if request.method != "OPTIONS" and (
        request.path.startswith("/api/") or request.path.startswith("/.well-known/")
    ):
        start_ns = getattr(g, "_req_start_ns", None)
        duration_ms = (
            round((time.perf_counter_ns() - start_ns) / 1_000_000.0, 3)
            if start_ns is not None
            else 0.0
        )
        entry = {
            "route": request.path,
            "method": request.method,
            "status": int(response.status_code),
            "duration_ms": duration_ms,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        with _TELEMETRY_LOCK:
            _TELEMETRY_TOTAL_REQUESTS += 1
            _TELEMETRY_RING.append(entry)
    return response


PREDSWIPE_CATEGORIES = (
    "football",
    "basketball",
    "nfl",
    "tennis",
    "motorsport",
    "crypto",
    "stocks",
    "macro",
    "ai_tech",
    "politics",
    "culture",
)

# Targeted supplemental series (kept <= 9 so total burst stays under Kalshi's 10 req/s public limit)
DISCOVER_SUPPLEMENTAL_SERIES = (
    "KXNBAGAME",
    "KXNFLGAME",
    "KXEPLGAME",
    "KXATPMATCH",
    "KXWTAMATCH",
    "KXF1",
    "KXBTC",
    "KXETH",
    "KXINXU",
)

_THREAD_LOCAL = threading.local()


def _get_public_session() -> requests.Session:
    session = getattr(_THREAD_LOCAL, "session", None)
    if session is None:
        session = requests.Session()
        adapter = HTTPAdapter(pool_connections=4, pool_maxsize=4)
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        session.headers.update({"Accept": "application/json"})
        _THREAD_LOCAL.session = session
    return session


class TTLCache:
    """Thread-safe in-memory TTL cache."""

    def __init__(self, default_ttl: float = CACHE_TTL_SECONDS, max_entries: int = 512):
        self.default_ttl = float(default_ttl)
        self.max_entries = max_entries
        self._lock = threading.RLock()
        self._store: Dict[Any, Tuple[float, Any]] = {}

    def get(self, key: Any) -> Optional[Any]:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if now >= expires_at:
                self._store.pop(key, None)
                return None
            return value

    def set(self, key: Any, value: Any, ttl: Optional[float] = None) -> None:
        effective_ttl = self.default_ttl if ttl is None else float(ttl)
        now = time.monotonic()
        with self._lock:
            if len(self._store) >= self.max_entries:
                expired = [k for k, (exp, _) in self._store.items() if now >= exp]
                for k in expired:
                    self._store.pop(k, None)
                if len(self._store) >= self.max_entries:
                    oldest_key = min(self._store.items(), key=lambda item: item[1][0])[0]
                    self._store.pop(oldest_key, None)
            self._store[key] = (now + effective_ttl, value)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()


api_cache = TTLCache(default_ttl=CACHE_TTL_SECONDS)


def create_client(
    api_key: str,
    private_key_pem: str,
    env: str = "prod",
) -> KalshiHttpClient:
    """Create an authenticated KalshiHttpClient supporting both Ed25519 and RSA-PSS across Prod & Demo."""
    inspected = inspect_private_key(private_key_pem)
    target_env = (
        Environment.DEMO
        if str(env or "prod").strip().lower() == "demo"
        else Environment.PROD
    )
    return KalshiHttpClient(
        key_id=api_key.strip(),
        private_key=inspected["private_key"],
        environment=target_env,
    )


def _get_request_payload() -> Dict[str, Any]:
    """Extract merged query params and JSON body safely across GET and POST."""
    merged: Dict[str, Any] = {}
    if request.args:
        for k, v in request.args.items():
            merged[k] = v
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        body = request.get_json(silent=True)
        if isinstance(body, dict):
            merged.update(body)
    return merged


def _extract_session_token(payload: Optional[Dict[str, Any]] = None) -> Optional[str]:
    """Extract PredSwipe session token from Bearer header, JSON payload, or query string."""
    auth_header = (request.headers.get("Authorization") or "").strip()
    if auth_header.lower().startswith("bearer "):
        bearer_tok = auth_header[7:].strip()
        if bearer_tok:
            return bearer_tok
    if isinstance(payload, dict):
        tok = payload.get("sessionToken")
        if isinstance(tok, str) and tok.strip():
            return tok.strip()
    arg_tok = request.args.get("sessionToken")
    if isinstance(arg_tok, str) and arg_tok.strip():
        return arg_tok.strip()
    return None


def _resolve_kalshi_auth(payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Unified credential resolver:
      1. Explicit `{ kalshiApiKey, kalshiPrivateKey, env }` (100% legacy backward compatibility)
      2. Fernet-encrypted `vault_trading_key` via `sessionToken`
      3. Fernet-encrypted `kalshi_oauth` bearer token via `sessionToken`
    """
    data = payload if isinstance(payload, dict) else {}
    session_token = _extract_session_token(data)

    explicit_api_key = data.get("kalshiApiKey")
    explicit_private_key = data.get("kalshiPrivateKey")
    if (
        isinstance(explicit_api_key, str)
        and explicit_api_key.strip()
        and isinstance(explicit_private_key, str)
        and explicit_private_key.strip()
    ):
        raw_env = str(data.get("env") or "prod").strip().lower()
        norm_env = "demo" if raw_env == "demo" else "prod"
        client = create_client(
            explicit_api_key.strip(),
            explicit_private_key,
            env=norm_env,
        )
        return {
            "mode": "explicit_key",
            "client": client,
            "api_key": explicit_api_key.strip(),
            "env": norm_env,
            "key_algorithm": getattr(client, "key_algorithm", "ed25519"),
            "session_token": session_token,
        }

    cred = vault.get_kalshi_credentials(session_token)
    mode = cred.get("mode", "none")

    if mode == "vault_trading_key":
        raw_env = str(data.get("env") or cred.get("env") or "prod").strip().lower()
        norm_env = "demo" if raw_env == "demo" else "prod"
        client = create_client(
            cred["api_key"],
            cred["private_key_pem"],
            env=norm_env,
        )
        return {
            "mode": "vault_trading_key",
            "client": client,
            "api_key": cred["api_key"],
            "env": norm_env,
            "key_algorithm": cred.get("key_algorithm", "ed25519"),
            "session_token": cred.get("session_token") or session_token,
        }

    if mode == "kalshi_oauth":
        return {
            "mode": "kalshi_oauth",
            "access_token": cred["access_token"],
            "scopes": cred.get("scopes", []),
            "env": "prod",
            "session_token": cred.get("session_token") or session_token,
        }

    return {
        "mode": "none",
        "session_token": session_token,
    }


def _kalshi_oauth_get(
    subpath: str,
    access_token: str,
    params: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Perform an OAuth Bearer GET against Kalshi Trade API v2 portfolio routes."""
    url = f"{KALSHI_PUBLIC_BASE_URL}{subpath}"
    resp = requests.get(
        url,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/json",
        },
        params=params if params is not None else {},
        timeout=PUBLIC_HTTP_TIMEOUT_SECONDS,
    )
    resp.raise_for_status()
    data = resp.json()
    return data if isinstance(data, dict) else {}


def _get_public_base_url() -> str:
    cfg = _get_runtime_oauth_config()
    if cfg["public_base_url"]:
        return cfg["public_base_url"].rstrip("/")
    return request.url_root.rstrip("/")


def _resolve_frontend_origin(payload: Optional[Dict[str, Any]] = None) -> str:
    cfg = _get_runtime_oauth_config()
    if not _local_dev_auth_enabled():
        return cfg["frontend_origin"]
    if isinstance(payload, dict):
        explicit = (payload.get("frontendOrigin") or "").strip().rstrip("/")
        if explicit:
            return explicit
    req_origin = (request.headers.get("Origin") or "").strip().rstrip("/")
    if req_origin and req_origin.startswith(("http://", "https://")):
        return req_origin
    return cfg["frontend_origin"] or "http://localhost:3000"


def _local_dev_auth_enabled() -> bool:
    # Explicit opt-in only. Do not trust forwarded headers to establish locality.
    return (os.environ.get("PREDSWIPE_ALLOW_DEV_AUTH") == "1"
            and request.remote_addr in {"127.0.0.1", "::1"}
            and request.headers.get("Origin", "") in {
                "", "http://localhost:3000", "http://127.0.0.1:3000",
                _get_runtime_oauth_config()["frontend_origin"],
            })


def _build_providers_status() -> Dict[str, Any]:
    cfg = _get_runtime_oauth_config()
    public_base_url = _get_public_base_url()
    cimd_url = f"{public_base_url}/.well-known/oauth-client.json"
    google_client_id = cfg["google_client_id"]
    kalshi_client_id = cfg["kalshi_oauth_client_id"]

    return {
        "google": {
            "configured": bool(google_client_id),
            "client_id": google_client_id,
            "authorize_url": GOOGLE_AUTH_URL,
            "quick_connect_available": _local_dev_auth_enabled(),
        },
        "kalshi_oauth": {
            "configured": True,
            "cimd_supported": True,
            "cimd_url": cimd_url,
            "public_https_required_for_cimd": not cimd_url.startswith("https://"),
            "client_id": kalshi_client_id or cimd_url,
            "authorization_endpoint": KALSHI_OAUTH_AUTH_URL,
            "token_endpoint": KALSHI_OAUTH_TOKEN_URL,
            "scopes": list(KALSHI_OAUTH_SCOPES),
            "google_login_on_kalshi": True,
        },
        "kalshi_trading_key": {
            "ed25519_supported": True,
            "rsa_supported": True,
            "environments": ["prod", "demo"],
            "profile_url": KALSHI_PROFILE_URL,
            "demo_profile_url": KALSHI_DEMO_PROFILE_URL,
        },
        "public_base_url": public_base_url,
        "frontend_origin": cfg["frontend_origin"],
    }


def _render_oauth_popup_html(
    provider: str,
    ok: bool,
    payload: Dict[str, Any],
    target_origin: str = "*",
) -> Response:
    event_body: Dict[str, Any] = {
        "type": "PREDSWIPE_OAUTH_COMPLETE",
        "provider": provider,
        "ok": ok,
        **payload,
    }
    safe_json = json.dumps(event_body).replace("</", "<\\/")
    safe_origin = json.dumps(target_origin or "*")
    title = "Connected to PredSwipe" if ok else "Connection Error"
    status_line = (
        "Authentication complete. This window will close automatically."
        if ok
        else f"Authentication error: {payload.get('error', 'Unknown error')}"
    )
    html = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{title}</title>
  <style>
    body {{
      font-family: system-ui, -apple-system, sans-serif;
      background: #0b0e14;
      color: #f3f4f6;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 24px;
      text-align: center;
    }}
    .card {{
      max-width: 380px;
      padding: 24px;
      border-radius: 16px;
      background: #131822;
      border: 1px solid rgba(255,255,255,0.1);
    }}
  </style>
</head>
<body>
  <div class="card">
    <h3>{title}</h3>
    <p>{status_line}</p>
  </div>
  <script>
    (function() {{
      var msg = {safe_json};
      var origin = {safe_origin};
      try {{
        if (window.opener && !window.opener.closed) {{
          window.opener.postMessage(msg, origin);
        }}
      }} catch (e) {{
        try {{
          if (window.opener && !window.opener.closed) {{
            window.opener.postMessage(msg, "*");
          }}
        }} catch (_) {{}}
      }}
      setTimeout(function() {{ window.close(); }}, 180);
    }})();
  </script>
</body>
</html>"""
    return Response(html, status=200 if ok else 400, mimetype="text/html")


def _dollars_to_cents(value: Any) -> Optional[int]:
    if value is None or value == "":
        return None
    try:
        return int(round(float(value) * 100))
    except (TypeError, ValueError):
        return None


def _parse_cents_field(
    obj: Dict[str, Any], cents_key: str, dollars_key: str
) -> Optional[int]:
    raw_cents = obj.get(cents_key)
    if raw_cents is not None and raw_cents != "":
        try:
            return int(round(float(raw_cents)))
        except (TypeError, ValueError):
            pass
    return _dollars_to_cents(obj.get(dollars_key))


def _parse_numeric_field(
    obj: Dict[str, Any], *keys: str, default: float = 0.0
) -> float:
    for key in keys:
        val = obj.get(key)
        if val is not None and val != "":
            try:
                num = float(val)
                return int(num) if num.is_integer() else round(num, 2)
            except (TypeError, ValueError):
                continue
    return int(default) if float(default).is_integer() else default


def _enrich_legacy_market_fields(market: Dict[str, Any]) -> Dict[str, Any]:
    """Ensure standard cent/numeric fields exist even on fixed-point v2 responses."""
    if not isinstance(market, dict):
        return market

    yes_bid = _parse_cents_field(market, "yes_bid", "yes_bid_dollars")
    yes_ask = _parse_cents_field(market, "yes_ask", "yes_ask_dollars")
    no_bid = _parse_cents_field(market, "no_bid", "no_bid_dollars")
    no_ask = _parse_cents_field(market, "no_ask", "no_ask_dollars")
    last_price = _parse_cents_field(market, "last_price", "last_price_dollars")

    if market.get("yes_bid") is None and yes_bid is not None:
        market["yes_bid"] = yes_bid
    if market.get("yes_ask") is None and yes_ask is not None:
        market["yes_ask"] = yes_ask
    if market.get("no_bid") is None and no_bid is not None:
        market["no_bid"] = no_bid
    if market.get("no_ask") is None and no_ask is not None:
        market["no_ask"] = no_ask
    if market.get("last_price") is None and last_price is not None:
        market["last_price"] = last_price
    if market.get("volume") is None:
        market["volume"] = _parse_numeric_field(market, "volume", "volume_fp", default=0)
    if market.get("volume_24h") is None:
        market["volume_24h"] = _parse_numeric_field(
            market, "volume_24h", "volume_24h_fp", default=0
        )
    if market.get("open_interest") is None:
        market["open_interest"] = _parse_numeric_field(
            market, "open_interest", "open_interest_fp", default=0
        )
    if market.get("liquidity") is None:
        liq = _parse_numeric_field(market, "liquidity", "liquidity_dollars", default=0)
        if not liq:
            bid_sz = _parse_numeric_field(market, "yes_bid_size_fp", default=0)
            ask_sz = _parse_numeric_field(market, "yes_ask_size_fp", default=0)
            liq = round(bid_sz + ask_sz, 2)
            if float(liq).is_integer():
                liq = int(liq)
        market["liquidity"] = liq

    return market


def extract_orderbook_levels(
    market_data: Dict[str, Any],
) -> Tuple[List[List[Any]], List[List[Any]]]:
    """
    Extract (yes_bids, no_bids) as [[price_cents, quantity], ...] sorted best-bid-first.
    Supports both legacy `orderbook` (integer cents) and `orderbook_fp` (dollar strings).
    """
    if not isinstance(market_data, dict):
        return [], []

    orderbook = market_data.get("orderbook")
    orderbook_fp = market_data.get("orderbook_fp")

    def _parse_cent_levels(raw_levels: Any) -> List[List[Any]]:
        if not isinstance(raw_levels, list):
            return []
        parsed: List[List[Any]] = []
        for entry in raw_levels:
            if not isinstance(entry, (list, tuple)) or len(entry) < 2:
                continue
            try:
                price_c = int(round(float(entry[0])))
                qty_f = float(entry[1])
            except (TypeError, ValueError):
                continue
            if 1 <= price_c <= 99 and qty_f > 0:
                qty_val: Any = int(qty_f) if qty_f.is_integer() else round(qty_f, 2)
                parsed.append([price_c, qty_val])
        parsed.sort(key=lambda item: item[0], reverse=True)
        return parsed

    def _parse_dollar_levels(raw_levels: Any) -> List[List[Any]]:
        if not isinstance(raw_levels, list):
            return []
        aggregated: Dict[int, float] = {}
        for entry in raw_levels:
            if not isinstance(entry, (list, tuple)) or len(entry) < 2:
                continue
            price_c = _dollars_to_cents(entry[0])
            try:
                qty_f = float(entry[1])
            except (TypeError, ValueError):
                continue
            if price_c is not None and 1 <= price_c <= 99 and qty_f > 0:
                aggregated[price_c] = aggregated.get(price_c, 0.0) + qty_f
        parsed: List[List[Any]] = []
        for price_c in sorted(aggregated.keys(), reverse=True):
            total_q = aggregated[price_c]
            qty_val: Any = int(total_q) if total_q.is_integer() else round(total_q, 2)
            parsed.append([price_c, qty_val])
        return parsed

    yes_bids: List[List[Any]] = []
    no_bids: List[List[Any]] = []

    if isinstance(orderbook, dict):
        if "yes" in orderbook or "no" in orderbook:
            yes_bids = _parse_cent_levels(orderbook.get("yes"))
            no_bids = _parse_cent_levels(orderbook.get("no"))
        elif "yes_dollars" in orderbook or "no_dollars" in orderbook:
            yes_bids = _parse_dollar_levels(orderbook.get("yes_dollars"))
            no_bids = _parse_dollar_levels(orderbook.get("no_dollars"))

    if not yes_bids and not no_bids and isinstance(orderbook_fp, dict):
        yes_bids = _parse_dollar_levels(orderbook_fp.get("yes_dollars"))
        no_bids = _parse_dollar_levels(orderbook_fp.get("no_dollars"))

    return yes_bids, no_bids


def build_orderbook_summary(ticker: str, market_data: Dict[str, Any]) -> Dict[str, Any]:
    """Construct structured orderbook payload with implied asks and spread."""
    yes_bids, no_bids = extract_orderbook_levels(market_data)

    yes_bid = max((b[0] for b in yes_bids), default=None)
    no_bid = max((b[0] for b in no_bids), default=None)
    yes_ask = (100 - no_bid) if no_bid is not None else None
    no_ask = (100 - yes_bid) if yes_bid is not None else None
    spread = (
        (yes_ask - yes_bid)
        if (yes_ask is not None and yes_bid is not None)
        else None
    )
    mid_price = (
        round((yes_bid + yes_ask) / 2.0, 2)
        if (yes_ask is not None and yes_bid is not None)
        else None
    )

    return {
        "ticker": ticker,
        "yes": yes_bids,
        "no": no_bids,
        "yes_levels": [{"price": p, "quantity": q} for p, q in yes_bids],
        "no_levels": [{"price": p, "quantity": q} for p, q in no_bids],
        "orderbook": {"yes": yes_bids, "no": no_bids},
        "yes_bid": yes_bid,
        "no_bid": no_bid,
        "yes_ask": yes_ask,
        "no_ask": no_ask,
        "spread": spread,
        "mid_price": mid_price,
    }


def _fetch_single_market_ask(
    client: Any, ticker: str, side: str
) -> Optional[int]:
    """
    Fallback helper to read `yes_ask` or `no_ask` (in cents 1..99) from single market endpoint
    when the corresponding side of the orderbook is empty.
    """
    market_payload: Any = None
    if hasattr(client, "get_market") and callable(getattr(client, "get_market")):
        market_payload = client.get_market(ticker)
    elif hasattr(client, "get") and hasattr(client, "markets_url"):
        market_payload = client.get(f"{client.markets_url}/{ticker}")

    if not isinstance(market_payload, dict):
        return None

    market_obj = (
        market_payload.get("market")
        if isinstance(market_payload.get("market"), dict)
        else market_payload
    )

    if side == "yes":
        ask_cents = _parse_cents_field(market_obj, "yes_ask", "yes_ask_dollars")
    else:
        ask_cents = _parse_cents_field(market_obj, "no_ask", "no_ask_dollars")

    if ask_cents is not None and 1 <= ask_cents <= 99:
        return ask_cents
    return None


# Compiled word-boundary category classifiers to avoid substring false positives
_TICKER_CATEGORY_PREFIXES: Tuple[Tuple[str, Tuple[str, ...]], ...] = (
    ("nfl", ("KXNFL", "KXSB", "KXSUPERBOWL", "KXNCAAF", "KXCFB")),
    ("basketball", ("KXNBA", "KXWNBA", "KXNCAAB", "KXMARCHMADNESS", "KXEUROLEAGUE", "KXCBB")),
    (
        "football",
        (
            "KXEPL",
            "KXUCL",
            "KXLALIGA",
            "KXSERIEA",
            "KXBUNDESLIGA",
            "KXMLS",
            "KXFIFA",
            "KXWC",
            "KXWORLDCUP",
            "KXSOCCER",
            "KXEURO",
            "KXCOPA",
            "KXLIGUE1",
            "KXNFOOTBALL",
        ),
    ),
    (
        "tennis",
        (
            "KXATP",
            "KXWTA",
            "KXTENNIS",
            "KXNTENNIS",
            "KXWIMBLEDON",
            "KXUSOPEN",
            "KXUSO",
            "KXAO",
            "KXFO",
            "KXROLANDGARROS",
        ),
    ),
    ("motorsport", ("KXF1", "KXFORMULA1", "KXNASCAR", "KXINDY", "KXMOTOGP", "KXDAYTONA")),
    (
        "crypto",
        (
            "KXBTC",
            "KXETH",
            "KXSOL",
            "KXDOGE",
            "KXXRP",
            "KXADA",
            "KXCRYPTO",
            "KXNCRYPTO",
            "KXBNB",
            "KXAVAX",
            "KXLINK",
        ),
    ),
    (
        "macro",
        (
            "KXFED",
            "KXFOMC",
            "KXCPI",
            "KXUSCPI",
            "KXPCE",
            "KXGDP",
            "KXNOMGDP",
            "KXU3",
            "KXPAYROLL",
            "KXJOBS",
            "KXRECESSION",
            "KXTARIFF",
        ),
    ),
    (
        "stocks",
        (
            "KXINX",
            "KXSP500",
            "KXSPY",
            "KXNASDAQ",
            "KXQQQ",
            "KXDJA",
            "KXDOW",
            "KXAAPL",
            "KXTSLA",
            "KXNVDA",
            "KXMSFT",
            "KXAMZN",
            "KXGOOG",
            "KXMETA",
            "KXIPO",
            "KXRAMP",
            "KXDEEL",
            "KXNEWROLEJP",
            "KXNEWROLEGS",
            "KXNSTOCKS",
        ),
    ),
    (
        "ai_tech",
        (
            "KXLLM",
            "KXAI",
            "KXOAI",
            "KXOPENAI",
            "KXGPT",
            "KXCLAUDE",
            "KXGEMINI",
            "KXGROK",
            "KXAGI",
            "KXELONMARS",
            "KXMARSVRAIL",
            "KXCOLONIZEMARS",
            "KXSPACEX",
            "KXSTARSHIP",
        ),
    ),
    (
        "politics",
        (
            "KXPRES",
            "KXPERSONPRES",
            "KXSENATE",
            "KXHOUSE",
            "KXGOV",
            "KXNEWPOPE",
            "KXXISUCCESSOR",
            "KXNEXTNATO",
            "KXNEXTUK",
            "KXISRAELPM",
            "KXNEXTDNC",
            "KXNEXTRNC",
            "KXSCOTUS",
        ),
    ),
    (
        "culture",
        (
            "KXOSCAR",
            "KXGRAMMY",
            "KXEMMY",
            "KXGTA",
            "KXPERFORMBOND",
            "KXJOHNNYDEPP",
            "KXACTOR",
            "KXBOXOFFICE",
            "KXSPOTIFY",
            "KXBILLBOARD",
        ),
    ),
)

_CATEGORY_REGEXES: Tuple[Tuple[str, re.Pattern], ...] = (
    (
        "nfl",
        re.compile(
            r"\b(nfl|super bowl|ncaaf|afc|nfc|touchdown|quarterback|heisman|"
            r"chiefs|ravens|bills|bengals|eagles|cowboys|49ers|packers|lions|texans|steelers)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "basketball",
        re.compile(
            r"\b(nba|wnba|ncaab|march madness|euroleague|basketball|"
            r"lakers|celtics|warriors|knicks|bucks|nuggets|suns|mavericks|thunder|cavaliers|lebron)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "motorsport",
        re.compile(
            r"\b(f1|formula 1|formula one|grand prix|nascar|indycar|indy 500|motogp|"
            r"verstappen|hamilton|leclerc|norris|ferrari|mclaren|red bull racing)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "tennis",
        re.compile(
            r"\b(tennis|atp|wta|wimbledon|roland garros|french open|australian open|"
            r"grand slam|djokovic|alcaraz|sinner|medvedev|sabalenka|swiatek|gauff)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "football",
        re.compile(
            r"\b(premier league|champions league|la liga|laliga|serie a|bundesliga|ligue 1|"
            r"mls|fifa|world cup|uefa|ballon d'or|soccer|arsenal|liverpool|manchester|"
            r"chelsea|tottenham|everton|real madrid|barcelona|atletico|bayern|dortmund|"
            r"juventus|inter milan|ac milan|psg|mbappe|messi|haaland|salah)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "crypto",
        re.compile(
            r"\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|xrp|ripple|cardano|"
            r"crypto|cryptocurrency|blockchain|defi|stablecoin|memecoin|coinbase|binance|satoshi)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "ai_tech",
        re.compile(
            r"\b(ai|artificial intelligence|openai|chatgpt|gpt-4|gpt-5|claude|anthropic|"
            r"gemini|grok|xai|deepseek|llm|arena ai|agi|spacex|starship|mars|nasa|"
            r"quantum|robotics|semiconductor|autonomous|self-driving)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "macro",
        re.compile(
            r"\b(fed|federal reserve|fomc|fed funds|interest rate|rate cut|rate hike|"
            r"cpi|pce|inflation|gdp|unemployment|nonfarm|payrolls|recession|tariff|"
            r"treasury yield|debt ceiling|central bank)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "stocks",
        re.compile(
            r"\b(s&p|s&p 500|sp500|nasdaq|nasdaq-100|dow jones|russell 2000|ipo|"
            r"stock|shares|market cap|earnings|dividend|jpmorgan|goldman sachs|"
            r"apple|tesla|nvidia|microsoft|amazon|alphabet|meta platforms|ramp|brex|deel|rippling)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "politics",
        re.compile(
            r"\b(president|presidential|senate|senator|congress|house of representatives|"
            r"governor|mayor|prime minister|parliament|supreme court|election|electoral|"
            r"democrat|republican|dnc|rnc|nato|united nations|pope|ceasefire|treaty|"
            r"trump|vance|newsom|xi jinping)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "culture",
        re.compile(
            r"\b(oscar|oscars|academy award|grammy|grammys|emmy|emmys|golden globe|"
            r"box office|rotten tomatoes|movie|film|album|billboard|spotify|"
            r"grand theft auto|gta|james bond|taylor swift)\b",
            re.IGNORECASE,
        ),
    ),
)

_KALSHI_CATEGORY_FALLBACK: Dict[str, str] = {
    "crypto": "crypto",
    "economics": "macro",
    "financials": "stocks",
    "companies": "stocks",
    "politics": "politics",
    "elections": "politics",
    "world": "politics",
    "science and technology": "ai_tech",
    "tech & science": "ai_tech",
    "entertainment": "culture",
    "culture": "culture",
    "climate and weather": "culture",
    "mentions": "culture",
    "sports": "culture",
}


def classify_predswipe_category(
    kalshi_category: str,
    ticker: str = "",
    event_ticker: str = "",
    series_ticker: str = "",
    title: str = "",
    subtitle: str = "",
    event_title: str = "",
) -> str:
    """Map Kalshi event/market metadata into one of PredSwipe's 11 category slugs."""
    upper_codes = [
        c.upper()
        for c in (series_ticker, event_ticker, ticker)
        if isinstance(c, str) and c
    ]
    for slug, prefixes in _TICKER_CATEGORY_PREFIXES:
        for code in upper_codes:
            if any(code.startswith(prefix) for prefix in prefixes):
                return slug

    combined_text = " ".join(
        part
        for part in (event_title, title, subtitle, kalshi_category)
        if isinstance(part, str) and part
    )
    for slug, pattern in _CATEGORY_REGEXES:
        if pattern.search(combined_text):
            return slug

    raw_cat_key = (kalshi_category or "").strip().lower()
    return _KALSHI_CATEGORY_FALLBACK.get(raw_cat_key, "culture")


def _normalize_discover_market(
    market: Dict[str, Any],
    event: Optional[Dict[str, Any]] = None,
) -> Optional[Dict[str, Any]]:
    """Normalize a raw Kalshi market + optional parent event into PredSwipe schema."""
    if not isinstance(market, dict):
        return None

    ticker = market.get("ticker") or ""
    if not ticker:
        return None

    # Skip multivariate combo parlays to keep swipe cards clean single binary markets
    if market.get("mve_collection_ticker") or market.get("mve_selected_legs"):
        return None

    status = str(market.get("status") or "open").lower()
    if status not in ("open", "active", ""):
        return None

    event_dict = event if isinstance(event, dict) else {}
    event_ticker = market.get("event_ticker") or event_dict.get("event_ticker") or ""
    series_ticker = (
        market.get("series_ticker")
        or event_dict.get("series_ticker")
        or (event_ticker.split("-")[0] if event_ticker else ticker.split("-")[0])
    )
    kalshi_category = (
        event_dict.get("category")
        or market.get("category")
        or ""
    )
    event_title = event_dict.get("title") or ""
    event_subtitle = event_dict.get("sub_title") or event_dict.get("subtitle") or ""

    title = market.get("title") or event_title or ticker
    subtitle = market.get("subtitle") or market.get("sub_title") or event_subtitle or ""
    yes_sub_title = market.get("yes_sub_title") or ""
    no_sub_title = market.get("no_sub_title") or ""

    yes_bid = _parse_cents_field(market, "yes_bid", "yes_bid_dollars")
    yes_ask = _parse_cents_field(market, "yes_ask", "yes_ask_dollars")
    no_bid = _parse_cents_field(market, "no_bid", "no_bid_dollars")
    no_ask = _parse_cents_field(market, "no_ask", "no_ask_dollars")
    last_price = _parse_cents_field(market, "last_price", "last_price_dollars")

    # Derive complementary asks if one representation is present
    if yes_ask is None and no_bid is not None and 0 <= no_bid <= 100:
        yes_ask = 100 - no_bid
    if no_ask is None and yes_bid is not None and 0 <= yes_bid <= 100:
        no_ask = 100 - yes_bid

    yes_bid_out = yes_bid if yes_bid is not None else 0
    yes_ask_out = yes_ask if yes_ask is not None else 0
    no_bid_out = no_bid if no_bid is not None else 0
    no_ask_out = no_ask if no_ask is not None else 0
    last_price_out = last_price if last_price is not None else 0

    # Determine representative probability (0.01..0.99) for UI cards
    if 1 <= yes_ask_out <= 99 and 1 <= yes_bid_out <= 99:
        prob_cents = round((yes_bid_out + yes_ask_out) / 2.0, 1)
    elif 1 <= last_price_out <= 99:
        prob_cents = float(last_price_out)
    elif 1 <= yes_ask_out <= 99:
        prob_cents = float(yes_ask_out)
    elif 1 <= yes_bid_out <= 99:
        prob_cents = float(yes_bid_out)
    else:
        prob_cents = 50.0

    volume = _parse_numeric_field(market, "volume", "volume_fp", default=0)
    volume_24h = _parse_numeric_field(market, "volume_24h", "volume_24h_fp", default=0)
    open_interest = _parse_numeric_field(
        market, "open_interest", "open_interest_fp", default=0
    )
    liquidity = _parse_numeric_field(
        market, "liquidity", "liquidity_dollars", default=0
    )
    if not liquidity:
        bid_sz = _parse_numeric_field(market, "yes_bid_size_fp", default=0)
        ask_sz = _parse_numeric_field(market, "yes_ask_size_fp", default=0)
        liquidity = round(bid_sz + ask_sz, 2)
        if float(liquidity).is_integer():
            liquidity = int(liquidity)

    category_slug = classify_predswipe_category(
        kalshi_category=kalshi_category,
        ticker=ticker,
        event_ticker=event_ticker,
        series_ticker=series_ticker,
        title=title,
        subtitle=subtitle or yes_sub_title,
        event_title=event_title,
    )

    return {
        "ticker": ticker,
        "event_ticker": event_ticker,
        "series_ticker": series_ticker,
        "category": category_slug,
        "kalshi_category": kalshi_category,
        "event_title": event_title,
        "title": title,
        "subtitle": subtitle,
        "yes_sub_title": yes_sub_title,
        "no_sub_title": no_sub_title,
        "yes_bid": yes_bid_out,
        "yes_ask": yes_ask_out,
        "no_bid": no_bid_out,
        "no_ask": no_ask_out,
        "last_price": last_price_out,
        "price": round(prob_cents / 100.0, 4),
        "volume": volume,
        "volume_24h": volume_24h,
        "liquidity": liquidity,
        "open_interest": open_interest,
        "close_time": market.get("close_time") or market.get("expected_expiration_time") or "",
        "rules_primary": market.get("rules_primary") or "",
        "status": market.get("status") or "open",
        "is_live_kalshi": True,
    }


def _public_get_json(path: str, params: Dict[str, Any]) -> Dict[str, Any]:
    url = f"{KALSHI_PUBLIC_BASE_URL}{path}"
    session = _get_public_session()
    for attempt in range(3):
        resp = session.get(
            url,
            params=params,
            timeout=PUBLIC_HTTP_TIMEOUT_SECONDS,
        )
        if resp.status_code == 429 and attempt < 2:
            time.sleep(0.35 * (attempt + 1))
            continue
        resp.raise_for_status()
        data = resp.json()
        return data if isinstance(data, dict) else {}
    return {}


def _fetch_live_discover_pool(
    client: Optional[KalshiHttpClient] = None,
    series_ticker_filter: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], bool]:
    """
    Fetch open Kalshi events (with nested markets) + high-interest category series,
    deduplicating by ticker. Returns (markets, any_fetch_succeeded).
    """
    collected_events: List[Dict[str, Any]] = []
    standalone_markets: List[Dict[str, Any]] = []
    any_success = False

    if series_ticker_filter:
        params = {
            "limit": 100,
            "status": "open",
            "with_nested_markets": "true",
            "series_ticker": series_ticker_filter,
        }
        try:
            if client is not None:
                data = client.get("/trade-api/v2/events", params=params)
            else:
                data = _public_get_json("/events", params)
            if isinstance(data, dict):
                collected_events.extend(data.get("events") or [])
                any_success = True
        except Exception as exc:
            print(f"[discover] series events fetch warning ({series_ticker_filter}): {exc}")

        if not collected_events:
            m_params = {
                "limit": 100,
                "status": "open",
                "series_ticker": series_ticker_filter,
            }
            try:
                if client is not None:
                    m_data = client.get("/trade-api/v2/markets", params=m_params)
                else:
                    m_data = _public_get_json("/markets", m_params)
                if isinstance(m_data, dict):
                    standalone_markets.extend(m_data.get("markets") or [])
                    any_success = True
            except Exception as exc:
                print(f"[discover] series markets fetch warning ({series_ticker_filter}): {exc}")
    else:
        # 1. Primary call: top 100 open events with nested markets
        base_params = {
            "limit": 100,
            "status": "open",
            "with_nested_markets": "true",
        }
        if client is not None:
            try:
                primary = client.get("/trade-api/v2/events", params=base_params)
                if isinstance(primary, dict):
                    collected_events.extend(primary.get("events") or [])
                    any_success = True
            except Exception as exc:
                print(f"[discover] authenticated events fetch failed, falling back to public: {exc}")
                client = None

        if client is not None:
            # Authenticated supplemental fetches (respecting client rate limiter)
            for st in DISCOVER_SUPPLEMENTAL_SERIES:
                try:
                    s_data = client.get(
                        "/trade-api/v2/events",
                        params={
                            "limit": 12,
                            "status": "open",
                            "with_nested_markets": "true",
                            "series_ticker": st,
                        },
                    )
                    if isinstance(s_data, dict):
                        collected_events.extend(s_data.get("events") or [])
                        any_success = True
                except Exception:
                    continue
        else:
            # Public concurrent fetch for primary open events + targeted category series
            tasks: List[Tuple[str, str, Dict[str, Any]]] = [
                ("events", "/events", base_params),
            ]
            for st in DISCOVER_SUPPLEMENTAL_SERIES:
                tasks.append(
                    (
                        "events",
                        "/events",
                        {
                            "limit": 12,
                            "status": "open",
                            "with_nested_markets": "true",
                            "series_ticker": st,
                        },
                    )
                )

            with ThreadPoolExecutor(max_workers=3) as pool:
                future_map = {
                    pool.submit(_public_get_json, path, params): kind
                    for kind, path, params in tasks
                }
                for fut in as_completed(future_map):
                    kind = future_map[fut]
                    try:
                        payload = fut.result()
                        if kind == "events":
                            evs = payload.get("events")
                            if isinstance(evs, list):
                                collected_events.extend(evs)
                                any_success = True
                        else:
                            mkts = payload.get("markets")
                            if isinstance(mkts, list):
                                standalone_markets.extend(mkts)
                                any_success = True
                    except Exception:
                        continue

    return normalize_and_rank_discover_events(
        collected_events,
        standalone_markets,
        series_ticker_filter=series_ticker_filter,
    ), any_success


def normalize_and_rank_discover_events(
    collected_events: List[Dict[str, Any]],
    standalone_markets: Optional[List[Dict[str, Any]]] = None,
    series_ticker_filter: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Pure deterministic deduplication, normalization, and category-stratified ranking
    of raw Kalshi events & standalone markets.
    """
    by_ticker: Dict[str, Dict[str, Any]] = {}
    max_per_event = 6 if not series_ticker_filter else 25

    for event in collected_events:
        if not isinstance(event, dict):
            continue
        raw_nested = event.get("markets") or []
        if not isinstance(raw_nested, list) or not raw_nested:
            continue

        normalized_for_event: List[Dict[str, Any]] = []
        for raw_m in raw_nested:
            norm = _normalize_discover_market(raw_m, event=event)
            if norm is not None:
                normalized_for_event.append(norm)

        normalized_for_event.sort(
            key=lambda m: (
                float(m.get("volume_24h") or 0),
                float(m.get("volume") or 0),
                float(m.get("open_interest") or 0),
            ),
            reverse=True,
        )
        for norm in normalized_for_event[:max_per_event]:
            tkr = norm["ticker"]
            if tkr not in by_ticker:
                by_ticker[tkr] = norm

    for raw_m in standalone_markets or []:
        norm = _normalize_discover_market(raw_m, event=None)
        if norm is not None and norm["ticker"] not in by_ticker:
            by_ticker[norm["ticker"]] = norm

    def _market_rank_key(m: Dict[str, Any]) -> Tuple[int, float, float, float]:
        return (
            1 if (1 <= int(m.get("yes_ask") or 0) <= 99) else 0,
            float(m.get("volume_24h") or 0),
            float(m.get("volume") or 0),
            float(m.get("open_interest") or 0),
        )

    # Stratify top markets across all 11 PredSwipe categories so default slices cover every category
    by_category: Dict[str, List[Dict[str, Any]]] = {slug: [] for slug in PREDSWIPE_CATEGORIES}
    for m in by_ticker.values():
        by_category.setdefault(m["category"], []).append(m)
    for cat_markets in by_category.values():
        cat_markets.sort(key=_market_rank_key, reverse=True)

    prioritized: List[Dict[str, Any]] = []
    overflow: List[Dict[str, Any]] = []
    per_cat_quota = 15
    for slug in PREDSWIPE_CATEGORIES:
        cat_list = by_category.get(slug, [])
        prioritized.extend(cat_list[:per_cat_quota])
        overflow.extend(cat_list[per_cat_quota:])

    prioritized.sort(key=_market_rank_key, reverse=True)
    overflow.sort(key=_market_rank_key, reverse=True)
    return prioritized + overflow


# ==============================================================================
# Health & Auth / Easier Kalshi Connection Endpoints
# ==============================================================================


@app.route("/api/health", methods=["GET"])
def health_check():
    """Health check endpoint for PredSwipe Kalshi v2 backend."""
    return (
        jsonify(
            {
                "status": "ok",
                "service": "predswipe-kalshi-v2",
                "version": "2.0.0",
                "capabilities": {
                    "ed25519": True,
                    "rsa_pss": True,
                    "google_oauth": True,
                    "kalshi_oauth_cimd": True,
                    "encrypted_vault": True,
                },
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        ),
        200,
    )


@app.route("/.well-known/oauth-client.json", methods=["GET"])
@app.route("/api/auth/kalshi/cimd.json", methods=["GET"])
def oauth_cimd_document():
    """Serve OAuth Client ID Metadata Document (CIMD) for Kalshi PKCE authorization."""
    public_base_url = _get_public_base_url()
    return jsonify(build_cimd_document(public_base_url)), 200


@app.route("/api/auth/providers", methods=["GET"])
def auth_providers():
    """Return structured status for Google OAuth, Kalshi OAuth (CIMD), and Ed25519/RSA keys."""
    return jsonify(_build_providers_status()), 200


@app.route("/api/auth/config", methods=["POST"])
def update_auth_config():
    """Update runtime OAuth config in explicitly enabled local development only."""
    if not _local_dev_auth_enabled():
        return jsonify({"error": "Configure OAuth via server environment variables"}), 403
    data = request.get_json(silent=True) or {}
    updates: Dict[str, Optional[str]] = {}
    if "googleClientId" in data:
        updates["google_client_id"] = data.get("googleClientId")
    if "googleClientSecret" in data:
        updates["google_client_secret"] = data.get("googleClientSecret")
    if "kalshiOauthClientId" in data:
        updates["kalshi_oauth_client_id"] = data.get("kalshiOauthClientId")
    if "publicBaseUrl" in data:
        updates["public_base_url"] = data.get("publicBaseUrl")
    if "frontendOrigin" in data:
        updates["frontend_origin"] = data.get("frontendOrigin")

    _update_runtime_oauth_config(updates)
    status_payload = _build_providers_status()
    status_payload["ok"] = True
    return jsonify(status_payload), 200


@app.route("/api/auth/session", methods=["GET", "POST"])
def get_auth_session():
    """Return sanitized browser-safe session view (never exposes private keys or tokens)."""
    payload = _get_request_payload()
    session_token = _extract_session_token(payload)
    return jsonify(vault.get_public_session(session_token)), 200


@app.route("/api/auth/google/start", methods=["POST"])
def google_oauth_start():
    """Start Google OAuth 2.0 S256 PKCE redirect or signal 1-Click Quick Connect availability."""
    data = request.get_json(silent=True) or {}
    session_token = _extract_session_token(data)
    cfg = _get_runtime_oauth_config()
    google_client_id = cfg["google_client_id"]

    if not google_client_id:
        if not _local_dev_auth_enabled():
            return jsonify({"error": "Google OAuth is not configured"}), 503
        return (
            jsonify(
                {
                    "mode": "dev_quick_connect_ready",
                    "configured": False,
                    "message": (
                        "Configure GOOGLE_CLIENT_ID for Google Cloud redirect "
                        "or use 1-Click Google Quick Connect."
                    ),
                }
            ),
            200,
        )

    public_base_url = _get_public_base_url()
    redirect_uri = f"{public_base_url}/api/auth/google/callback"
    frontend_origin = _resolve_frontend_origin(data)
    popup = bool(data.get("popup", False))
    login_hint = (data.get("loginHint") or "").strip() or None

    state_rec = vault.create_oauth_state(
        provider="google",
        redirect_uri=redirect_uri,
        session_token=session_token,
        frontend_origin=frontend_origin,
        popup=popup,
        extra={"client_id": google_client_id},
    )
    authorize_url = build_google_authorize_url(
        client_id=google_client_id,
        redirect_uri=redirect_uri,
        state=state_rec["state"],
        code_challenge=state_rec["code_challenge"],
        login_hint=login_hint,
    )
    return (
        jsonify(
            {
                "mode": "oauth_redirect",
                "configured": True,
                "authorizeUrl": authorize_url,
                "state": state_rec["state"],
                "redirectUri": redirect_uri,
            }
        ),
        200,
    )


@app.route("/api/auth/google/callback", methods=["GET"])
def google_oauth_callback():
    """Complete Google OAuth 2.0 PKCE code exchange and bind user identity into encrypted vault."""
    state = (request.args.get("state") or "").strip()
    code = (request.args.get("code") or "").strip()
    oauth_error = (request.args.get("error") or "").strip()

    state_rec = vault.consume_oauth_state(state, expected_provider="google")
    if oauth_error:
        if state_rec and state_rec.get("popup"):
            return _render_oauth_popup_html(
                "google",
                False,
                {"error": oauth_error},
                target_origin=state_rec.get("frontend_origin") or "*",
            )
        return jsonify({"error": f"Google OAuth error: {oauth_error}"}), 400

    if not state_rec or not code:
        return (
            jsonify({"error": "Invalid or expired Google OAuth state or missing code"}),
            400,
        )

    try:
        cfg = _get_runtime_oauth_config()
        client_id = (
            state_rec.get("extra", {}).get("client_id") or cfg["google_client_id"]
        )
        token_req: Dict[str, str] = {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": state_rec["redirect_uri"],
            "client_id": client_id,
            "code_verifier": state_rec["code_verifier"],
        }
        if cfg["google_client_secret"]:
            token_req["client_secret"] = cfg["google_client_secret"]

        token_resp = requests.post(GOOGLE_TOKEN_URL, data=token_req, timeout=10)
        token_resp.raise_for_status()
        token_data = token_resp.json()

        access_token = (token_data.get("access_token") or "").strip()
        if not access_token:
            return jsonify({"error": "Google token response missing access_token"}), 400

        userinfo_resp = requests.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
        userinfo_resp.raise_for_status()
        profile = userinfo_resp.json()

        if not profile.get("sub") or str(profile.get("email_verified", "")).lower() != "true":
            return jsonify({"error": "Google identity is not verified"}), 401
        sub = str(profile["sub"])
        email = str(profile.get("email") or "").strip().lower()
        name = str(profile.get("name") or email or "Google Trader").strip()
        picture = str(profile.get("picture") or "").strip()

        session_token, session_view, restored_kalshi = vault.upsert_user(
            state_rec.get("session_token"),
            {
                "id": f"google_{sub}",
                "name": name,
                "email": email,
                "picture": picture,
                "auth_provider": "google",
                "verified_oauth": True,
            },
        )

        frontend_origin = (
            state_rec.get("frontend_origin")
            or cfg["frontend_origin"]
            or "http://localhost:3000"
        ).rstrip("/")

        if state_rec.get("popup"):
            return _render_oauth_popup_html(
                "google",
                True,
                {
                    "sessionToken": session_token,
                    "session": session_view,
                    "restoredKalshi": restored_kalshi,
                },
                target_origin=frontend_origin,
            )

        return redirect(f"{frontend_origin}/?auth_session={session_token}&provider=google")

    except Exception as exc:
        if state_rec and state_rec.get("popup"):
            return _render_oauth_popup_html(
                "google",
                False,
                {"error": str(exc)},
                target_origin=state_rec.get("frontend_origin") or "*",
            )
        return jsonify({"error": f"Google OAuth exchange failed: {exc}"}), 502


@app.route("/api/auth/google/verify_credential", methods=["POST"])
def google_verify_credential():
    """Verify a Google ID token issued to this app."""
    data = request.get_json(silent=True) or {}
    session_token = _extract_session_token(data)
    id_token = (data.get("credential") or data.get("idToken") or "").strip()

    if not id_token:
        return (
            jsonify({"error": "Google credential (id_token) is required"}),
            400,
        )

    try:
        cfg = _get_runtime_oauth_config()
        resp = requests.get(
            GOOGLE_TOKENINFO_URL,
            params={"id_token": id_token},
            timeout=10,
        )
        resp.raise_for_status()
        profile = resp.json()
        if not cfg["google_client_id"] or profile.get("aud") != cfg["google_client_id"]:
            return jsonify({"error": "Google credential audience mismatch"}), 401

        if not profile.get("sub") or str(profile.get("email_verified", "")).lower() != "true":
            return jsonify({"error": "Google identity is not verified"}), 401
        sub = str(profile["sub"])
        email = str(profile.get("email") or "").strip().lower()
        name = str(profile.get("name") or email or "Google Trader").strip()
        picture = str(profile.get("picture") or "").strip()

        session_token, session_view, restored_kalshi = vault.upsert_user(
            session_token,
            {
                "id": f"google_{sub}",
                "name": name,
                "email": email,
                "picture": picture,
                "auth_provider": "google",
                "verified_oauth": True,
            },
        )
        return (
            jsonify(
                {
                    "sessionToken": session_token,
                    "session": session_view,
                    "restoredKalshi": restored_kalshi,
                }
            ),
            200,
        )
    except HTTPError as http_err:
        status_code = (
            http_err.response.status_code
            if getattr(http_err, "response", None) is not None
            else 401
        )
        return jsonify({"error": "Google verification failed"}), status_code
    except Exception as exc:
        return jsonify({"error": "Google verification error"}), 500


@app.route("/api/auth/google/quick_connect", methods=["POST"])
def google_quick_connect():
    """Unverified local demo identity; never restores stored credentials."""
    if not _local_dev_auth_enabled():
        return jsonify({"error": "Developer authentication is disabled"}), 403
    data = request.get_json(silent=True) or {}
    session_token = _extract_session_token(data)

    raw_name = str(data.get("name") or "").strip()
    raw_email = str(data.get("email") or "").strip().lower()
    name = raw_name or "Alex Morgan"
    email = raw_email or "alex.morgan@gmail.com"
    picture = str(data.get("picture") or "").strip()
    uid_digest = hashlib.sha256(email.encode("utf-8")).hexdigest()[:12]

    session_token, session_view, restored_kalshi = vault.upsert_user(
        session_token,
        {
            "id": f"google_dev_{uid_digest}",
            "name": name,
            "email": email,
            "picture": picture,
            "auth_provider": "google_dev",
            "verified_oauth": False,
        },
    )
    return (
        jsonify(
            {
                "sessionToken": session_token,
                "session": session_view,
                "restoredKalshi": restored_kalshi,
            }
        ),
        200,
    )


@app.route("/api/auth/kalshi/oauth/start", methods=["POST"])
def kalshi_oauth_start():
    """Start Kalshi OAuth 2.0 S256 PKCE + CIMD authorization flow."""
    data = request.get_json(silent=True) or {}
    session_token = _extract_session_token(data)
    cfg = _get_runtime_oauth_config()
    public_base_url = _get_public_base_url()
    cimd_url = f"{public_base_url}/.well-known/oauth-client.json"

    explicit_client_id = (
        str(data.get("clientId") or "").strip() or cfg["kalshi_oauth_client_id"]
    )
    effective_client_id = explicit_client_id or cimd_url
    redirect_uri = f"{public_base_url}/api/auth/kalshi/oauth/callback"
    frontend_origin = _resolve_frontend_origin(data)
    popup = bool(data.get("popup", False))

    state_rec = vault.create_oauth_state(
        provider="kalshi",
        redirect_uri=redirect_uri,
        session_token=session_token,
        frontend_origin=frontend_origin,
        popup=popup,
        extra={"client_id": effective_client_id},
    )
    authorize_url = build_kalshi_authorize_url(
        client_id=effective_client_id,
        redirect_uri=redirect_uri,
        state=state_rec["state"],
        code_challenge=state_rec["code_challenge"],
    )
    is_localhost_warning = (not cimd_url.startswith("https://")) and (
        not explicit_client_id
    )

    return (
        jsonify(
            {
                "authorizeUrl": authorize_url,
                "state": state_rec["state"],
                "redirectUri": redirect_uri,
                "cimdUrl": cimd_url,
                "clientId": effective_client_id,
                "isLocalhostWarning": is_localhost_warning,
                "kalshiGoogleSignInHint": True,
            }
        ),
        200,
    )


@app.route("/api/auth/kalshi/oauth/callback", methods=["GET"])
def kalshi_oauth_callback():
    """Consume PKCE state, exchange authorization code at Kalshi OAuth token endpoint, and bind vault."""
    state = (request.args.get("state") or "").strip()
    code = (request.args.get("code") or "").strip()
    oauth_error = (request.args.get("error") or "").strip()

    state_rec = vault.consume_oauth_state(state, expected_provider="kalshi")
    if oauth_error:
        if state_rec and state_rec.get("popup"):
            return _render_oauth_popup_html(
                "kalshi",
                False,
                {"error": oauth_error},
                target_origin=state_rec.get("frontend_origin") or "*",
            )
        return jsonify({"error": f"Kalshi OAuth error: {oauth_error}"}), 400

    if not state_rec or not code:
        return (
            jsonify({"error": "Invalid or expired Kalshi OAuth state or missing code"}),
            400,
        )

    try:
        cfg = _get_runtime_oauth_config()
        public_base_url = _get_public_base_url()
        client_id = (
            state_rec.get("extra", {}).get("client_id")
            or cfg["kalshi_oauth_client_id"]
            or f"{public_base_url}/.well-known/oauth-client.json"
        )
        token_req = {
            "grant_type": "authorization_code",
            "code": code,
            "client_id": client_id,
            "redirect_uri": state_rec["redirect_uri"],
            "code_verifier": state_rec["code_verifier"],
        }
        token_resp = requests.post(KALSHI_OAUTH_TOKEN_URL, data=token_req, timeout=10)
        token_resp.raise_for_status()
        token_payload = token_resp.json()

        session_token, session_view = vault.bind_kalshi_oauth(
            state_rec.get("session_token"),
            token_payload,
        )

        frontend_origin = (
            state_rec.get("frontend_origin")
            or cfg["frontend_origin"]
            or "http://localhost:3000"
        ).rstrip("/")

        if state_rec.get("popup"):
            return _render_oauth_popup_html(
                "kalshi",
                True,
                {
                    "sessionToken": session_token,
                    "session": session_view,
                },
                target_origin=frontend_origin,
            )

        return redirect(f"{frontend_origin}/?auth_session={session_token}&provider=kalshi")

    except Exception as exc:
        if state_rec and state_rec.get("popup"):
            return _render_oauth_popup_html(
                "kalshi",
                False,
                {"error": str(exc)},
                target_origin=state_rec.get("frontend_origin") or "*",
            )
        return jsonify({"error": f"Kalshi OAuth token exchange failed: {exc}"}), 502


@app.route("/api/auth/kalshi/generate_keypair", methods=["POST"])
def kalshi_generate_keypair():
    """Generate a fresh RFC 8032 Ed25519 keypair in vault and return SPKI public key for Kalshi paste."""
    data = request.get_json(silent=True) or {}
    session_token = _extract_session_token(data)
    env = "demo" if str(data.get("env") or "prod").strip().lower() == "demo" else "prod"
    label = str(data.get("label") or "").strip()

    session_token, session_view, public_kp = vault.store_pending_keypair(
        session_token=session_token,
        label=label,
    )
    return (
        jsonify(
            {
                "sessionToken": session_token,
                "session": session_view,
                "publicKeyPem": public_kp["public_key_pem"],
                "keyAlgorithm": "ed25519",
                "publicKeyFingerprint": public_kp["public_key_fingerprint"],
                "env": env,
                "kalshiProfileUrl": (
                    KALSHI_DEMO_PROFILE_URL if env == "demo" else KALSHI_PROFILE_URL
                ),
            }
        ),
        200,
    )


@app.route("/api/auth/kalshi/connect_key", methods=["POST"])
def kalshi_connect_key():
    """
    Bind a Kalshi Ed25519 or RSA trading key into the encrypted session vault via:
      1. `usePendingGeneratedKey` + `kalshiApiKey`
      2. `rawCredentialText` (`.txt` / `.key` / `.pem` / `.json` / `.env` drop or clipboard paste)
      3. Explicit `kalshiApiKey` + `kalshiPrivateKey`
    """
    data = request.get_json(silent=True) or {}
    session_token = _extract_session_token(data)

    raw_credential_text = str(data.get("rawCredentialText") or "").strip()
    api_key_input = str(data.get("kalshiApiKey") or "").strip()
    private_key_input = str(data.get("kalshiPrivateKey") or "").strip()
    use_pending = bool(data.get("usePendingGeneratedKey", False))
    explicit_env = str(data.get("env") or "").strip().lower()
    label = str(data.get("label") or "").strip()
    verify_live = bool(data.get("verifyLive", False))

    try:
        if use_pending or (
            api_key_input
            and not private_key_input
            and not raw_credential_text
            and vault.get_pending_keypair(session_token) is not None
        ):
            pending = vault.get_pending_keypair(session_token)
            if not pending:
                return (
                    jsonify(
                        {
                            "error": (
                                "No pending generated Ed25519 keypair found for this session. "
                                "Call /api/auth/kalshi/generate_keypair first."
                            )
                        }
                    ),
                    400,
                )
            resolved_api_key = api_key_input
            if not resolved_api_key and raw_credential_text:
                uuid_match = UUID_REGEX.search(raw_credential_text)
                resolved_api_key = (
                    uuid_match.group(1) if uuid_match else raw_credential_text
                )
            if not resolved_api_key:
                return (
                    jsonify(
                        {
                            "error": "Kalshi API Key ID is required to complete 1-click keypair binding"
                        }
                    ),
                    400,
                )
            resolved_private_pem = pending["private_key_pem"]
            resolved_env = "demo" if explicit_env == "demo" else "prod"
            resolved_label = label or pending.get("label") or ""

        elif raw_credential_text:
            parsed = parse_kalshi_credential_blob(
                raw_credential_text,
                api_key_hint=api_key_input,
            )
            resolved_api_key = parsed["api_key"]
            if not resolved_api_key:
                return (
                    jsonify(
                        {
                            "error": (
                                "Private key validated, but Kalshi API Key ID (UUID) was not found "
                                "in the dropped credential text. Please supply kalshiApiKey."
                            )
                        }
                    ),
                    400,
                )
            resolved_private_pem = parsed["private_key_pem"]
            if explicit_env in ("demo", "prod", "production"):
                resolved_env = "demo" if explicit_env == "demo" else "prod"
            else:
                resolved_env = parsed.get("env") or "prod"
            resolved_label = label or parsed.get("label") or ""

        elif api_key_input and private_key_input:
            inspected = inspect_private_key(private_key_input)
            resolved_api_key = api_key_input
            resolved_private_pem = inspected["private_key_pem"]
            resolved_env = "demo" if explicit_env == "demo" else "prod"
            resolved_label = label

        else:
            return (
                jsonify(
                    {
                        "error": (
                            "Provide rawCredentialText, kalshiApiKey + kalshiPrivateKey, "
                            "or usePendingGeneratedKey + kalshiApiKey"
                        )
                    }
                ),
                400,
            )

        session_token, session_view = vault.bind_trading_key(
            session_token=session_token,
            api_key=resolved_api_key,
            private_key_pem=resolved_private_pem,
            env=resolved_env,
            label=resolved_label,
        )
        trading_meta = (session_view.get("kalshi") or {}).get("trading_key") or {}
        key_algorithm = trading_meta.get("key_algorithm", "ed25519")

        verified_live = False
        balance_dollars: Optional[float] = None
        verification_error: Optional[str] = None

        if verify_live:
            try:
                client = create_client(
                    resolved_api_key,
                    resolved_private_pem,
                    env=resolved_env,
                )
                bal = client.get_balance()
                verified_live = True
                if isinstance(bal, dict):
                    raw_c = (
                        bal.get("balance")
                        if bal.get("balance") is not None
                        else bal.get("balance_cents")
                    )
                    if raw_c is not None:
                        balance_dollars = round(float(raw_c) / 100.0, 2)
            except Exception as verify_exc:
                verification_error = str(verify_exc)

        return (
            jsonify(
                {
                    "sessionToken": session_token,
                    "session": session_view,
                    "keyAlgorithm": key_algorithm,
                    "env": resolved_env,
                    "verifiedLive": verified_live,
                    "balanceDollars": balance_dollars,
                    "verificationError": verification_error,
                }
            ),
            200,
        )

    except ValueError as val_err:
        return jsonify({"error": str(val_err)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/auth/logout", methods=["POST"])
def auth_logout():
    """Clear full session or disconnect Kalshi credentials only (`kalshiOnly=True`)."""
    data = request.get_json(silent=True) or {}
    session_token = _extract_session_token(data)
    kalshi_only = bool(data.get("kalshiOnly", False))

    revoked_oauth = vault.logout(session_token, kalshi_only=kalshi_only)
    if (
        revoked_oauth
        and revoked_oauth.get("access_token")
        and bool(data.get("revokeRemote", False))
    ):
        try:
            requests.post(
                KALSHI_OAUTH_REVOKE_URL,
                data={"token": revoked_oauth["access_token"]},
                timeout=4,
            )
        except Exception:
            pass

    return (
        jsonify(
            {
                "ok": True,
                "session": vault.get_public_session(session_token),
            }
        ),
        200,
    )


# ==============================================================================
# Web Developer Platform Endpoints (/api/dev/*)
# ==============================================================================


@app.route("/api/dev/spec", methods=["GET"])
def dev_platform_spec():
    """Return full API endpoint catalog, auth schemas, code snippets, and live p50/p95/p99 telemetry."""
    base_url = _get_public_base_url()
    telemetry = _get_telemetry_snapshot()

    auth_schemas = [
        {
            "id": "vault_session_bearer",
            "name": "PredSwipe Encrypted Vault Session (Ed25519 / RSA-PSS)",
            "header": "Authorization: Bearer ps_sess_<32-hex>",
            "capabilities": ["discover", "orderbook", "portfolio", "balance", "place_order", "cancel_order"],
            "encryption": "Fernet AES-128-CBC + HMAC-SHA256 in memory & atomic disk vault",
        },
        {
            "id": "kalshi_oauth_pkce",
            "name": "Kalshi OAuth 2.0 PKCE (S256 + RFC CIMD)",
            "authorizeEndpoint": KALSHI_OAUTH_AUTH_URL,
            "tokenEndpoint": KALSHI_OAUTH_TOKEN_URL,
            "cimdEndpoint": f"{base_url}/.well-known/oauth-client.json",
            "scopes": list(KALSHI_OAUTH_SCOPES),
            "capabilities": ["discover", "orderbook", "portfolio", "balance", "kalshi_web_checkout_handoff"],
        },
        {
            "id": "legacy_direct_keys",
            "name": "Direct Kalshi Asymmetric Key Payload (Ed25519 & RSA-2048)",
            "bodyFields": ["kalshiApiKey", "kalshiPrivateKey", "env"],
            "signatureFormat": "base64(Sign(timestamp_ms + METHOD + path_without_query))",
            "capabilities": ["discover", "orderbook", "portfolio", "balance", "markets", "place_order", "cancel_order"],
        },
    ]

    endpoints = [
        {
            "id": "discover",
            "category": "Markets",
            "method": "GET",
            "path": "/api/discover",
            "authRequired": False,
            "summary": "Fetch live Kalshi markets stratified across 11 PredSwipe categories.",
            "sampleRequest": {"category": "basketball", "limit": 20},
        },
        {
            "id": "orderbook",
            "category": "Markets",
            "method": "GET",
            "path": "/api/orderbook",
            "authRequired": False,
            "summary": "Fetch structured cent & fixed-point orderbook levels with implied asks and spread.",
            "sampleRequest": {"ticker": "KXNBAGAME-26DEC30BOSLAL-LAL"},
        },
        {
            "id": "place_order",
            "category": "Trading",
            "method": "POST",
            "path": "/api/place_order",
            "authRequired": True,
            "summary": "Execute an IOC market swipe order (at implied ask) or explicit GTC limit order.",
            "sampleRequest": {
                "ticker": "KXNBAGAME-26DEC30BOSLAL-LAL",
                "side": "yes",
                "count": 5,
                "order_mode": "market",
            },
        },
        {
            "id": "portfolio",
            "category": "Portfolio",
            "method": "POST",
            "path": "/api/portfolio",
            "authRequired": True,
            "summary": "Unified balance, positions, resting orders, and fills with fault isolation.",
            "sampleRequest": {},
        },
        {
            "id": "balance",
            "category": "Portfolio",
            "method": "POST",
            "path": "/api/balance",
            "authRequired": True,
            "summary": "Retrieve Kalshi account balance via Vault Trading Key, Kalshi OAuth, or direct keys.",
            "sampleRequest": {},
        },
        {
            "id": "cancel_order",
            "category": "Trading",
            "method": "POST",
            "path": "/api/cancel_order",
            "authRequired": True,
            "summary": "Cancel a resting limit order by order_id.",
            "sampleRequest": {"order_id": "ord_123456"},
        },
        {
            "id": "generate_keypair",
            "category": "Auth & Vault",
            "method": "POST",
            "path": "/api/auth/kalshi/generate_keypair",
            "authRequired": False,
            "summary": "1-click RFC 8032 Ed25519 keypair generation; vaults private key and returns public PEM.",
            "sampleRequest": {"env": "prod", "label": "PredSwipe Web"},
        },
        {
            "id": "connect_key",
            "category": "Auth & Vault",
            "method": "POST",
            "path": "/api/auth/kalshi/connect_key",
            "authRequired": False,
            "summary": "Bind pending Ed25519 keypair, dropped .key/.txt/.json/.env file, or RSA/Ed25519 PEM.",
            "sampleRequest": {"usePendingGeneratedKey": True, "kalshiApiKey": "550e8400-e29b-41d4-a716-446655440000"},
        },
        {
            "id": "kalshi_oauth_start",
            "category": "Auth & Vault",
            "method": "POST",
            "path": "/api/auth/kalshi/oauth/start",
            "authRequired": False,
            "summary": "Initiate Kalshi OAuth 2.0 S256 PKCE + CIMD authorization.",
            "sampleRequest": {"popup": True},
        },
        {
            "id": "cimd",
            "category": "Auth & Vault",
            "method": "GET",
            "path": "/.well-known/oauth-client.json",
            "authRequired": False,
            "summary": "OAuth Client ID Metadata Document (draft-ietf-oauth-client-id-metadata-document).",
            "sampleRequest": {},
        },
        {
            "id": "sign_preview",
            "category": "Developer Tools",
            "method": "POST",
            "path": "/api/dev/sign_preview",
            "authRequired": False,
            "summary": "Benchmark and inspect live Ed25519 vs RSA-PSS Kalshi v2 request signatures.",
            "sampleRequest": {
                "method": "POST",
                "path": "/trade-api/v2/portfolio/orders?dry_run=1",
                "algorithm": "ed25519",
            },
        },
    ]

    snippets = {
        "curl": (
            f"# 1. Discover live markets\n"
            f'curl -s "{base_url}/api/discover?category=basketball&limit=5" | jq .\n\n'
            f"# 2. Generate 1-click Ed25519 keypair in encrypted vault\n"
            f'curl -s -X POST "{base_url}/api/auth/kalshi/generate_keypair" \\\n'
            f'  -H "Content-Type: application/json" -d \'{{"env":"prod"}}\' | jq .\n\n'
            f"# 3. Execute swipe order with vaulted session token\n"
            f'curl -s -X POST "{base_url}/api/place_order" \\\n'
            f'  -H "Authorization: Bearer $PREDSWIPE_SESSION" \\\n'
            f'  -H "Content-Type: application/json" \\\n'
            f'  -d \'{{"ticker":"KXNBAGAME-26DEC30BOSLAL-LAL","side":"yes","count":5,"order_mode":"market"}}\''
        ),
        "python": (
            "import base64, time, requests\n"
            "from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey\n"
            "from cryptography.hazmat.primitives.serialization import load_pem_private_key\n\n"
            "def kalshi_ed25519_headers(key_id: str, pem: str, method: str, path: str) -> dict:\n"
            "    priv = load_pem_private_key(pem.encode('utf-8'), password=None)\n"
            "    ts = str(int(time.time() * 1000))\n"
            "    msg = f\"{ts}{method.upper()}{path.split('?')[0]}\".encode('utf-8')\n"
            "    sig = base64.b64encode(priv.sign(msg)).decode('ascii')\n"
            "    return {\n"
            "        'KALSHI-ACCESS-KEY': key_id,\n"
            "        'KALSHI-ACCESS-TIMESTAMP': ts,\n"
            "        'KALSHI-ACCESS-SIGNATURE': sig,\n"
            "    }\n"
        ),
        "javascript": (
            f'const API_BASE = "{base_url}";\n\n'
            "export async function executeSwipeOrder(sessionToken, ticker, side, count = 1) {\n"
            "  const res = await fetch(`${API_BASE}/api/place_order`, {\n"
            '    method: "POST",\n'
            "    headers: {\n"
            '      "Content-Type": "application/json",\n'
            "      Authorization: `Bearer ${sessionToken}`,\n"
            "    },\n"
            '    body: JSON.stringify({ ticker, side, count, order_mode: "market" }),\n'
            "  });\n"
            "  return res.json();\n"
            "}\n"
        ),
    }

    return (
        jsonify(
            {
                "service": "predswipe-kalshi-v2",
                "version": "2.0.0",
                "baseUrl": base_url,
                "authSchemas": auth_schemas,
                "endpoints": endpoints,
                "snippets": snippets,
                "codeSnippets": snippets,
                "telemetry": telemetry,
                "totalRequests": telemetry["totalRequests"],
                "p50Ms": telemetry["p50Ms"],
                "p95Ms": telemetry["p95Ms"],
                "p99Ms": telemetry["p99Ms"],
                "recentCalls": telemetry["recentCalls"],
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        ),
        200,
    )


@app.route("/api/dev/sign_preview", methods=["POST"])
def dev_sign_preview():
    """
    Generate an ephemeral Ed25519 or RSA-2048 keypair in memory, sign a Kalshi Trade API v2
    pre-sign message (`timestamp_ms + METHOD + path_without_query`), and report latency in us.
    """
    data = request.get_json(silent=True) or {}
    method = str(data.get("method") or "POST").strip().upper()
    raw_path = str(data.get("path") or "/trade-api/v2/portfolio/orders").strip()
    if not raw_path.startswith("/"):
        raw_path = "/" + raw_path
    path_signed = raw_path.split("?")[0]

    raw_alg = str(data.get("algorithm") or "ed25519").strip().lower()
    if raw_alg == "ed25519":
        norm_alg = "ed25519"
        private_key: Any = Ed25519PrivateKey.generate()
    elif raw_alg in ("rsa", "rsa-pss", "rsa-2048"):
        norm_alg = "rsa"
        private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    else:
        return (
            jsonify({"error": "algorithm must be 'ed25519' or 'rsa'"}),
            400,
        )

    if data.get("timestampMs") is not None and str(data.get("timestampMs")).strip() != "":
        try:
            timestamp_ms = str(int(data["timestampMs"]))
        except (TypeError, ValueError):
            return jsonify({"error": "timestampMs must be an integer millisecond epoch"}), 400
    else:
        timestamp_ms = str(int(time.time() * 1000))

    pre_sign_string = f"{timestamp_ms}{method}{path_signed}"

    t0 = time.perf_counter_ns()
    signature_b64 = sign_request(private_key, pre_sign_string)
    t1 = time.perf_counter_ns()
    signing_latency_us = round((t1 - t0) / 1000.0, 3)

    signature_bytes = len(base64.b64decode(signature_b64))
    public_key_pem = (
        private_key.public_key()
        .public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode("utf-8")
    )

    headers = {
        "Content-Type": "application/json",
        "KALSHI-ACCESS-KEY": "ephemeral-preview-key-id",
        "KALSHI-ACCESS-TIMESTAMP": timestamp_ms,
        "KALSHI-ACCESS-SIGNATURE": signature_b64,
    }

    return (
        jsonify(
            {
                "algorithm": norm_alg,
                "method": method,
                "path": raw_path,
                "pathSigned": path_signed,
                "timestampMs": timestamp_ms,
                "preSignString": pre_sign_string,
                "headers": headers,
                "signature": signature_b64,
                "signatureBytes": signature_bytes,
                "signingLatencyUs": signing_latency_us,
                "publicKeyPem": public_key_pem,
            }
        ),
        200,
    )


# ==============================================================================
# Market Discovery, Orderbook, Portfolio & Order Execution Endpoints
# ==============================================================================


@app.route("/api/discover", methods=["GET", "POST"])
def discover_markets():
    """
    Discover live open Kalshi events & markets normalized into PredSwipe categories.
    Works both without credentials (public v2 API) and with vaulted or explicit Kalshi credentials.
    Never crashes when offline or rate-limited.
    """
    try:
        payload = _get_request_payload()
        category_filter = (payload.get("category") or "").strip().lower()
        series_ticker_filter = (payload.get("series_ticker") or "").strip() or None
        force_refresh = str(payload.get("refresh", "")).lower() in ("1", "true", "yes")

        try:
            limit = int(payload.get("limit", 300))
            limit = max(1, min(limit, 1000))
        except (TypeError, ValueError):
            limit = 300

        client: Optional[KalshiHttpClient] = None
        auth_scope = "public"
        try:
            auth = _resolve_kalshi_auth(payload)
            if auth["mode"] in ("explicit_key", "vault_trading_key"):
                client = auth["client"]
                auth_scope = f"auth:{str(auth['api_key'])[:8]}:{auth['env']}"
        except Exception as exc:
            print(f"[discover] Invalid credentials supplied, using public mode: {exc}")
            client = None

        cache_key = ("discover", auth_scope, series_ticker_filter or "*")
        cached_entry = None if force_refresh else api_cache.get(cache_key)

        if cached_entry is not None:
            all_markets, any_success = cached_entry
            is_cached = True
        else:
            all_markets, any_success = _fetch_live_discover_pool(
                client=client,
                series_ticker_filter=series_ticker_filter,
            )
            is_cached = False
            if any_success and all_markets:
                api_cache.set(cache_key, (all_markets, True))

        category_counts: Dict[str, int] = {slug: 0 for slug in PREDSWIPE_CATEGORIES}
        for m in all_markets:
            cat = m.get("category", "culture")
            category_counts[cat] = category_counts.get(cat, 0) + 1

        if category_filter and category_filter not in ("all", "random"):
            filtered = [m for m in all_markets if m.get("category") == category_filter]
        else:
            filtered = list(all_markets)

        sliced = filtered[:limit]
        source = "kalshi_live" if (any_success and len(all_markets) > 0) else "degraded"

        return (
            jsonify(
                {
                    "markets": sliced,
                    "live_count": len(sliced),
                    "total_discovered": len(all_markets),
                    "categories": category_counts,
                    "source": source,
                    "cached": is_cached,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            ),
            200,
        )
    except Exception as exc:
        print(f"[discover] Degraded fallback due to unexpected error: {exc}")
        return (
            jsonify(
                {
                    "markets": [],
                    "live_count": 0,
                    "source": "degraded",
                    "error": str(exc),
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            ),
            200,
        )


@app.route("/api/orderbook", methods=["GET", "POST"])
def get_orderbook():
    """Fetch structured market orderbook (authenticated if vaulted/explicit keys supplied, public GET otherwise)."""
    try:
        payload = _get_request_payload()
        ticker = (payload.get("ticker") or "").strip()
        if not ticker:
            return jsonify({"error": "Ticker is required"}), 400

        force_refresh = str(payload.get("refresh", "")).lower() in ("1", "true", "yes")
        auth = _resolve_kalshi_auth(payload)
        has_trading_client = auth["mode"] in ("explicit_key", "vault_trading_key")

        auth_scope = (
            f"auth:{str(auth['api_key'])[:8]}:{auth['env']}"
            if has_trading_client
            else "public"
        )
        cache_key = ("orderbook", auth_scope, ticker)
        if not force_refresh:
            cached = api_cache.get(cache_key)
            if cached is not None:
                result = dict(cached)
                result["cached"] = True
                return jsonify(result), 200

        if has_trading_client:
            raw_orderbook = auth["client"].get_market_orderbook(ticker)
        else:
            raw_orderbook = _public_get_json(f"/markets/{ticker}/orderbook", {})

        summary = build_orderbook_summary(ticker, raw_orderbook)
        api_cache.set(cache_key, summary)
        out = dict(summary)
        out["cached"] = False
        return jsonify(out), 200

    except ValueError as val_err:
        return jsonify({"error": str(val_err)}), 400
    except HTTPError as http_err:
        status_code = (
            http_err.response.status_code
            if getattr(http_err, "response", None) is not None
            else 502
        )
        return jsonify({"error": str(http_err), "ticker": request.args.get("ticker")}), status_code
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/balance", methods=["GET", "POST"])
def get_balance():
    """Get user balance from Kalshi API via explicit key, vault trading key, or Kalshi OAuth token."""
    try:
        data = _get_request_payload()
        auth = _resolve_kalshi_auth(data)

        if auth["mode"] == "none":
            return (
                jsonify(
                    {
                        "error": "API key and private key or active Kalshi sessionToken are required"
                    }
                ),
                400,
            )

        if auth["mode"] == "kalshi_oauth":
            balance_response = _kalshi_oauth_get(
                "/portfolio/balance",
                auth["access_token"],
            )
            return jsonify(balance_response), 200

        balance_response = auth["client"].get_balance()
        return jsonify(balance_response), 200

    except ValueError as val_err:
        return jsonify({"error": str(val_err)}), 400
    except HTTPError as http_err:
        status_code = (
            http_err.response.status_code
            if getattr(http_err, "response", None) is not None
            else 502
        )
        return jsonify({"error": str(http_err)}), status_code
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/markets", methods=["GET", "POST"])
def get_markets():
    """Get markets from Kalshi API by series ticker."""
    try:
        data = _get_request_payload()
        series_ticker = data.get("series_ticker", "KXNBAGAME")
        limit = data.get("limit", 100)

        auth = _resolve_kalshi_auth(data)
        if auth["mode"] == "none":
            return (
                jsonify(
                    {
                        "error": "API key and private key or active Kalshi sessionToken are required"
                    }
                ),
                400,
            )

        params: Dict[str, Any] = {"limit": limit, "series_ticker": series_ticker}
        if data.get("status"):
            params["status"] = data["status"]

        if auth["mode"] == "kalshi_oauth":
            markets_response = _public_get_json("/markets", params)
        else:
            client = auth["client"]
            markets_response = client.get(client.markets_url, params=params)

        if isinstance(markets_response, dict) and isinstance(
            markets_response.get("markets"), list
        ):
            markets_response["markets"] = [
                _enrich_legacy_market_fields(m) for m in markets_response["markets"]
            ]

        return jsonify(markets_response), 200

    except ValueError as val_err:
        return jsonify({"error": str(val_err)}), 400
    except Exception as e:
        print(f"Error fetching markets: {str(e)}")
        return jsonify({"error": str(e)}), 500


@app.route("/api/place_order", methods=["POST"])
def place_order():
    """Place a market (IOC limit at orderbook ask) or explicit limit order on Kalshi API."""
    try:
        data = request.get_json(silent=True) or {}
        ticker = data.get("ticker")
        side = data.get("side")  # 'yes' or 'no'
        count = data.get("count", 1)
        order_mode = data.get("order_mode", "market")  # 'market' or 'limit'
        limit_price_cents = data.get("limit_price_cents")

        auth = _resolve_kalshi_auth(data)

        if auth["mode"] == "kalshi_oauth":
            ticker_str = str(ticker or "").strip()
            series_slug = ticker_str.split("-")[0].lower() if ticker_str else ""
            checkout_url = (
                f"https://kalshi.com/markets/{series_slug}"
                if series_slug
                else "https://kalshi.com/markets"
            )
            return (
                jsonify(
                    {
                        "error": (
                            "Kalshi OAuth grants read::mcp_portfolio access only. "
                            "Bind a 1-click Ed25519 key for instant swipe execution "
                            "or complete checkout on Kalshi.com."
                        ),
                        "code": "KALSHI_OAUTH_READ_ONLY",
                        "checkout_url": checkout_url,
                    }
                ),
                403,
            )

        if auth["mode"] == "none":
            return (
                jsonify(
                    {
                        "error": "API key and private key or active Kalshi sessionToken are required"
                    }
                ),
                400,
            )

        if not ticker or not side:
            return jsonify({"error": "Ticker and side are required"}), 400

        if side not in ["yes", "no"]:
            return jsonify({'error': 'Side must be "yes" or "no"'}), 400

        if order_mode not in ["market", "limit"]:
            return jsonify({'error': 'order_mode must be "market" or "limit"'}), 400

        try:
            count = int(count)
            if count < 1:
                return jsonify({"error": "Count must be at least 1"}), 400
        except (TypeError, ValueError):
            return jsonify({"error": "Count must be a valid integer"}), 400

        client = auth["client"]

        # Optional explicit limit order support when order_mode == 'limit' and limit_price_cents is passed
        if order_mode == "limit" and limit_price_cents is not None:
            try:
                price_cents = int(limit_price_cents)
            except (TypeError, ValueError):
                return jsonify({"error": "limit_price_cents must be an integer between 1 and 99"}), 400

            if price_cents < 1 or price_cents > 99:
                return jsonify({"error": "limit_price_cents must be between 1 and 99"}), 400

            time_in_force = data.get("time_in_force", "GTC")
            print(
                f"Placing explicit LIMIT {side} order on {ticker} at {price_cents} cents "
                f"(time_in_force={time_in_force})"
            )
            order_response = client.place_order(
                ticker=ticker,
                side=side,
                action="buy",
                count=count,
                order_type="limit",
                price_cents=price_cents,
                time_in_force=time_in_force,
            )
            return jsonify(order_response), 200

        # Default market-mode execution: IOC limit order priced at orderbook-derived ask
        market_data = client.get_market_orderbook(ticker)
        yes_bids, no_bids = extract_orderbook_levels(market_data)

        if side == "yes":
            if no_bids:
                no_bid = max(bid[0] for bid in no_bids)
                yes_bid = max(bid[0] for bid in yes_bids) if yes_bids else 0
                yes_ask = 100 - no_bid
                market_price = yes_ask
                print(
                    f"YES market - Bid: {yes_bid}¢, Ask: {yes_ask}¢ "
                    f"(calculated from NO bid: {no_bid}¢)"
                )
            else:
                fallback_ask = _fetch_single_market_ask(client, ticker, "yes")
                if fallback_ask is None:
                    return jsonify({"error": "No NO bids available in orderbook"}), 400
                market_price = fallback_ask
                print(f"YES market - Fallback ask from market endpoint: {market_price}¢")
        else:
            if yes_bids:
                yes_bid = max(bid[0] for bid in yes_bids)
                no_bid = max(bid[0] for bid in no_bids) if no_bids else 0
                no_ask = 100 - yes_bid
                market_price = no_ask
                print(
                    f"NO market - Bid: {no_bid}¢, Ask: {no_ask}¢ "
                    f"(calculated from YES bid: {yes_bid}¢)"
                )
            else:
                fallback_ask = _fetch_single_market_ask(client, ticker, "no")
                if fallback_ask is None:
                    return jsonify({"error": "No YES bids available in orderbook"}), 400
                market_price = fallback_ask
                print(f"NO market - Fallback ask from market endpoint: {market_price}¢")

        time_in_force = data.get("time_in_force", "IOC")
        print(f"Placing LIMIT {side} order at {market_price} cents")

        order_response = client.place_order(
            ticker=ticker,
            side=side,
            action="buy",
            count=count,
            order_type="limit",
            price_cents=market_price,
            time_in_force=time_in_force,
        )

        return jsonify(order_response), 200

    except ValueError as val_err:
        return jsonify({"error": str(val_err)}), 400
    except Exception as e:
        error_trace = traceback.format_exc()
        print(f"Error placing order: {str(e)}")
        print(f"Full traceback:\n{error_trace}")
        return jsonify({"error": str(e), "traceback": error_trace}), 500


@app.route("/api/portfolio", methods=["GET", "POST"])
def get_portfolio():
    """
    Return unified live Kalshi portfolio state (balance, positions, open orders, fills).
    Supports explicit trading keys, vaulted Ed25519/RSA keys, and Kalshi OAuth bearer tokens.
    Sub-call errors are isolated so partial failures do not break the overall response.
    """
    try:
        data = _get_request_payload()
        auth = _resolve_kalshi_auth(data)

        if auth["mode"] == "none":
            return (
                jsonify(
                    {
                        "error": "API key and private key or active Kalshi sessionToken are required"
                    }
                ),
                400,
            )

        sub_errors: Dict[str, str] = {}
        balance_data: Dict[str, Any] = {}
        positions_list: List[Dict[str, Any]] = []
        event_positions_list: List[Dict[str, Any]] = []
        open_orders_list: List[Dict[str, Any]] = []
        fills_list: List[Dict[str, Any]] = []

        if auth["mode"] == "kalshi_oauth":
            access_token = auth["access_token"]
            try:
                balance_data = _kalshi_oauth_get("/portfolio/balance", access_token)
            except Exception as exc:
                sub_errors["balance"] = str(exc)

            try:
                raw_pos = _kalshi_oauth_get(
                    "/portfolio/positions", access_token, params={"limit": 100}
                )
                positions_list = (
                    raw_pos.get("market_positions")
                    if "market_positions" in raw_pos
                    else raw_pos.get("positions", [])
                ) or []
                event_positions_list = raw_pos.get("event_positions") or []
            except Exception as exc:
                sub_errors["positions"] = str(exc)

            try:
                try:
                    raw_orders = _kalshi_oauth_get(
                        "/portfolio/orders",
                        access_token,
                        params={"status": "open", "limit": 50},
                    )
                except HTTPError as http_err:
                    if (
                        getattr(http_err, "response", None) is not None
                        and http_err.response.status_code == 400
                    ):
                        raw_orders = _kalshi_oauth_get(
                            "/portfolio/orders",
                            access_token,
                            params={"status": "resting", "limit": 50},
                        )
                    else:
                        raise
                open_orders_list = raw_orders.get("orders") or []
            except Exception as exc:
                sub_errors["orders"] = str(exc)

            try:
                raw_fills = _kalshi_oauth_get(
                    "/portfolio/fills", access_token, params={"limit": 30}
                )
                fills_list = raw_fills.get("fills") or []
            except Exception as exc:
                sub_errors["fills"] = str(exc)
        else:
            client = auth["client"]

            # 1. Balance
            try:
                raw_bal = client.get_balance()
                if isinstance(raw_bal, dict):
                    balance_data = raw_bal
            except Exception as exc:
                sub_errors["balance"] = str(exc)

            # 2. Positions (limit=100; handle client.py signature gracefully)
            try:
                try:
                    raw_pos = client.get_positions(limit=100)
                except TypeError:
                    if hasattr(client, "portfolio_url") and hasattr(client, "get"):
                        raw_pos = client.get(
                            client.portfolio_url + "/positions", params={"limit": 100}
                        )
                    else:
                        raw_pos = client.get_positions()
                if isinstance(raw_pos, dict):
                    positions_list = (
                        raw_pos.get("market_positions")
                        if "market_positions" in raw_pos
                        else raw_pos.get("positions", [])
                    ) or []
                    event_positions_list = raw_pos.get("event_positions") or []
            except Exception as exc:
                sub_errors["positions"] = str(exc)

            # 3. Open orders (limit=50, fallback to status='resting' if Kalshi v2 rejects 'open')
            try:
                try:
                    raw_orders = client.get_orders(status="open", limit=50)
                except HTTPError as http_err:
                    if (
                        getattr(http_err, "response", None) is not None
                        and http_err.response.status_code == 400
                    ):
                        raw_orders = client.get_orders(status="resting", limit=50)
                    else:
                        raise
                if isinstance(raw_orders, dict):
                    open_orders_list = raw_orders.get("orders") or []
            except Exception as exc:
                sub_errors["orders"] = str(exc)

            # 4. Recent fills (limit=30)
            try:
                raw_fills = client.get_fills(limit=30)
                if isinstance(raw_fills, dict):
                    fills_list = raw_fills.get("fills") or []
            except Exception as exc:
                sub_errors["fills"] = str(exc)

        balance_cents: Optional[float] = None
        if "balance" in balance_data and balance_data["balance"] is not None:
            try:
                balance_cents = float(balance_data["balance"])
            except (TypeError, ValueError):
                balance_cents = None
        elif "balance_cents" in balance_data and balance_data["balance_cents"] is not None:
            try:
                balance_cents = float(balance_data["balance_cents"])
            except (TypeError, ValueError):
                balance_cents = None

        portfolio_value_cents: Optional[float] = None
        if "portfolio_value" in balance_data and balance_data["portfolio_value"] is not None:
            try:
                portfolio_value_cents = float(balance_data["portfolio_value"])
            except (TypeError, ValueError):
                portfolio_value_cents = None

        balance_cents_out: Any = (
            int(balance_cents)
            if (balance_cents is not None and balance_cents.is_integer())
            else balance_cents
        )
        portfolio_cents_out: Any = (
            int(portfolio_value_cents)
            if (portfolio_value_cents is not None and portfolio_value_cents.is_integer())
            else portfolio_value_cents
        )

        return (
            jsonify(
                {
                    "balance": balance_cents_out,
                    "balance_cents": balance_cents_out,
                    "balance_dollars": (
                        round(balance_cents / 100.0, 2)
                        if balance_cents is not None
                        else None
                    ),
                    "portfolio_value_cents": portfolio_cents_out,
                    "portfolio_value_dollars": (
                        round(portfolio_value_cents / 100.0, 2)
                        if portfolio_value_cents is not None
                        else None
                    ),
                    "raw_balance": balance_data,
                    "positions": positions_list,
                    "market_positions": positions_list,
                    "event_positions": event_positions_list,
                    "open_orders": open_orders_list,
                    "orders": open_orders_list,
                    "fills": fills_list,
                    "connection_mode": auth["mode"],
                    "errors": sub_errors,
                    "partial": len(sub_errors) > 0,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
            ),
            200,
        )

    except ValueError as val_err:
        return jsonify({"error": str(val_err)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/cancel_order", methods=["POST"])
def cancel_order():
    """Cancel an open order on Kalshi API."""
    try:
        data = request.get_json(silent=True) or {}
        order_id = data.get("order_id")
        auth = _resolve_kalshi_auth(data)

        if auth["mode"] == "kalshi_oauth":
            return (
                jsonify(
                    {
                        "error": (
                            "Kalshi OAuth grants read::mcp_portfolio access only. "
                            "Bind a 1-click Ed25519 key to cancel orders directly."
                        ),
                        "code": "KALSHI_OAUTH_READ_ONLY",
                    }
                ),
                403,
            )

        if auth["mode"] == "none":
            return (
                jsonify(
                    {
                        "error": "API key and private key or active Kalshi sessionToken are required"
                    }
                ),
                400,
            )

        if not order_id:
            return jsonify({"error": "order_id is required"}), 400

        cancel_response = auth["client"].cancel_order(order_id)
        return jsonify(cancel_response), 200

    except ValueError as val_err:
        return jsonify({"error": str(val_err)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    no_reload = os.environ.get("PREDSWIPE_NO_RELOAD") == "1"
    debug_enabled = os.environ.get("FLASK_DEBUG", "1") != "0"
    app.run(
        host=os.environ.get("HOST", "127.0.0.1"),
        port=port,
        debug=debug_enabled,
        use_reloader=not no_reload,
    )
