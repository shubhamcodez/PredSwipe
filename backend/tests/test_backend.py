"""
Comprehensive unit & integration tests for PredSwipe Python backend (`backend/`).

Covers:
1. Ed25519 (RFC 8032) & RSA-2048 (PSS SHA-256) request signing and cryptographic verification
2. `.txt`, `.key`, `.json`, `.env`, and escaped single-line PEM credential normalization
3. 1-click Ed25519 keypair generation -> vault binding -> vaulted `/api/place_order`
4. Legacy `{kalshiApiKey, kalshiPrivateKey}` backward-compatible Market IOC & Limit GTC orders
5. Google OAuth 2.0 S256 PKCE (`start` + `callback`), GIS `verify_credential`, & `quick_connect` email vault restore
6. Kalshi OAuth 2.0 S256 PKCE + CIMD (`/.well-known/oauth-client.json`), OAuth portfolio/balance, & 403 read-only order guard
7. Structural zero-secret-leakage invariant on `/api/auth/session` + Fernet disk persistence + logout
8. Web Developer Platform endpoints (`/api/dev/spec` live telemetry + `/api/dev/sign_preview`)
"""

from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs, urlparse

# Disable workspace vault disk writes before importing server so tests never touch repo state
os.environ["PREDSWIPE_PERSIST_VAULT"] = "0"

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import load_pem_public_key

import auth_vault
from auth_vault import (
    AuthVault,
    build_cimd_document,
    create_pkce_challenge,
    generate_kalshi_ed25519_keypair,
    inspect_private_key,
    parse_kalshi_credential_blob,
    verify_pkce_challenge,
)
from client import Environment, KalshiHttpClient, detect_key_algorithm, sign_request
import server


def _make_ed25519_pem() -> str:
    priv = Ed25519PrivateKey.generate()
    return priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")


def _make_rsa_pkcs8_pem() -> str:
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")


def _make_rsa_pkcs1_pem() -> str:
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.TraditionalOpenSSL,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")


def _mock_http_response(payload: dict, status_code: int = 200) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = payload
    if status_code >= 400:
        from requests.exceptions import HTTPError

        err = HTTPError(f"HTTP {status_code}", response=resp)
        resp.raise_for_status.side_effect = err
    else:
        resp.raise_for_status.return_value = None
    return resp


class BackendCryptoAndVaultTests(unittest.TestCase):
    """Pure cryptographic signing, credential parsing, PKCE, and Fernet vault tests."""

    def test_01_ed25519_signing_and_header_query_stripping(self) -> None:
        pem = _make_ed25519_pem()
        inspected = inspect_private_key(pem)
        self.assertEqual(inspected["key_algorithm"], "ed25519")
        self.assertEqual(detect_key_algorithm(inspected["private_key"]), "ed25519")

        client = KalshiHttpClient(
            key_id="550e8400-e29b-41d4-a716-446655440000",
            private_key=inspected["private_key"],
            environment=Environment.PROD,
        )
        headers = client.request_headers(
            "get", "/trade-api/v2/portfolio/orders?status=open&limit=50"
        )
        ts = headers["KALSHI-ACCESS-TIMESTAMP"]
        sig_bytes = base64.b64decode(headers["KALSHI-ACCESS-SIGNATURE"])
        self.assertEqual(len(sig_bytes), 64)

        # Verify signature was computed over path WITHOUT query string
        expected_msg = f"{ts}GET/trade-api/v2/portfolio/orders".encode("utf-8")
        pub = load_pem_public_key(inspected["public_key_pem"].encode("utf-8"))
        pub.verify(sig_bytes, expected_msg)

    def test_02_rsa_pss_sha256_signing_and_verification(self) -> None:
        pem = _make_rsa_pkcs1_pem()
        inspected = inspect_private_key(pem)
        self.assertEqual(inspected["key_algorithm"], "rsa")
        self.assertEqual(detect_key_algorithm(inspected["private_key"]), "rsa")

        msg = "1735600000000POST/trade-api/v2/portfolio/orders"
        sig_b64 = sign_request(inspected["private_key"], msg)
        sig_bytes = base64.b64decode(sig_b64)
        self.assertEqual(len(sig_bytes), 256)

        pub = load_pem_public_key(inspected["public_key_pem"].encode("utf-8"))
        pub.verify(
            sig_bytes,
            msg.encode("utf-8"),
            padding.PSS(
                mgf=padding.MGF1(hashes.SHA256()),
                salt_length=padding.PSS.DIGEST_LENGTH,
            ),
            hashes.SHA256(),
        )

    def test_03_single_line_escaped_pem_normalization(self) -> None:
        ed_pem = _make_ed25519_pem()
        escaped_one_line = '"' + ed_pem.strip().replace("\n", "\\n") + '"'
        inspected = inspect_private_key(escaped_one_line)
        self.assertEqual(inspected["key_algorithm"], "ed25519")
        self.assertIn("-----BEGIN PRIVATE KEY-----", inspected["private_key_pem"])

    def test_04_parse_credential_blobs_txt_json_and_dotenv(self) -> None:
        ed_pem = _make_ed25519_pem()
        rsa_pem = _make_rsa_pkcs8_pem()
        uuid_key = "123e4567-e89b-12d3-a456-426614174000"

        # 1. Dropped .txt / .key file with header text + UUID + PEM
        txt_blob = f"Kalshi Key ID: {uuid_key}\nEnvironment: demo\n\n{ed_pem}"
        parsed_txt = parse_kalshi_credential_blob(txt_blob)
        self.assertEqual(parsed_txt["api_key"], uuid_key)
        self.assertEqual(parsed_txt["key_algorithm"], "ed25519")
        self.assertEqual(parsed_txt["env"], "demo")

        # 2. Dropped .json credential export
        json_blob = json.dumps(
            {
                "kalshiApiKey": uuid_key,
                "kalshiPrivateKey": rsa_pem,
                "env": "prod",
                "label": "Desk RSA",
            }
        )
        parsed_json = parse_kalshi_credential_blob(json_blob)
        self.assertEqual(parsed_json["api_key"], uuid_key)
        self.assertEqual(parsed_json["key_algorithm"], "rsa")
        self.assertEqual(parsed_json["env"], "prod")
        self.assertEqual(parsed_json["label"], "Desk RSA")

        # 3. Dropped .env snippet
        escaped_ed = ed_pem.strip().replace("\n", "\\n")
        dotenv_blob = (
            f"KALSHI_API_KEY={uuid_key}\n"
            f'KALSHI_PRIVATE_KEY="{escaped_ed}"\n'
            "KALSHI_ENV=demo\n"
        )
        parsed_env = parse_kalshi_credential_blob(dotenv_blob)
        self.assertEqual(parsed_env["api_key"], uuid_key)
        self.assertEqual(parsed_env["key_algorithm"], "ed25519")
        self.assertEqual(parsed_env["env"], "demo")

    def test_05_pkce_s256_vector_and_cimd_document(self) -> None:
        # RFC 7636 Appendix B test vector
        rfc_verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        rfc_expected_challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        pkce = create_pkce_challenge(rfc_verifier)
        self.assertEqual(pkce["code_challenge"], rfc_expected_challenge)
        self.assertEqual(pkce["code_challenge_method"], "S256")
        self.assertTrue(verify_pkce_challenge(rfc_verifier, rfc_expected_challenge))
        self.assertFalse(verify_pkce_challenge("wrong_" + rfc_verifier, rfc_expected_challenge))

        cimd = build_cimd_document("https://predswipe.app/")
        self.assertEqual(cimd["client_id"], "https://predswipe.app/.well-known/oauth-client.json")
        self.assertIn(
            "https://predswipe.app/api/auth/kalshi/oauth/callback",
            cimd["redirect_uris"],
        )
        self.assertEqual(cimd["token_endpoint_auth_method"], "none")
        self.assertIn("S256", cimd["code_challenge_methods_supported"])

    def test_06_fernet_vault_encryption_in_memory_and_atomic_disk_persistence(self) -> None:
        ed_kp = generate_kalshi_ed25519_keypair()
        uuid_key = "987e6543-e21b-12d3-a456-426614174999"

        with tempfile.TemporaryDirectory() as tmpdir:
            key_path = os.path.join(tmpdir, ".vault_key")
            enc_path = os.path.join(tmpdir, ".vault_sessions.enc")

            v1 = AuthVault(persist=True, key_path=key_path, storage_path=enc_path)
            tok, pub_view = v1.bind_trading_key(
                None,
                api_key=uuid_key,
                private_key_pem=ed_kp["private_key_pem"],
                env="demo",
                label="Persisted Key",
            )

            # In-memory ciphertext never contains plaintext PEM header
            raw_cipher = v1._encrypted_sessions[tok]
            self.assertNotIn(b"BEGIN PRIVATE KEY", raw_cipher)
            self.assertNotIn(uuid_key.encode("utf-8"), raw_cipher)

            # Disk file never contains plaintext PEM header
            with open(enc_path, "rb") as f:
                disk_bytes = f.read()
            self.assertNotIn(b"BEGIN PRIVATE KEY", disk_bytes)
            self.assertNotIn(uuid_key.encode("utf-8"), disk_bytes)

            # Reload into fresh AuthVault instance and verify decryption
            v2 = AuthVault(persist=True, key_path=key_path, storage_path=enc_path)
            cred = v2.get_kalshi_credentials(tok)
            self.assertEqual(cred["mode"], "vault_trading_key")
            self.assertEqual(cred["api_key"], uuid_key)
            self.assertEqual(cred["env"], "demo")
            self.assertEqual(pub_view["kalshi"]["trading_key"]["key_algorithm"], "ed25519")


class BackendServerApiTests(unittest.TestCase):
    """Flask API route integration tests across auth, trading, OAuth, and dev platform."""

    def setUp(self) -> None:
        server.app.config["TESTING"] = True
        self.dev_auth = patch.dict(os.environ, {"PREDSWIPE_ALLOW_DEV_AUTH": "1"})
        self.dev_auth.start()
        self.addCleanup(self.dev_auth.stop)
        server.vault = AuthVault(persist=False)
        server.api_cache.clear()
        server._update_runtime_oauth_config(
            {
                "google_client_id": "",
                "google_client_secret": "",
                "kalshi_oauth_client_id": "",
                "public_base_url": "",
                "frontend_origin": "http://localhost:3000",
            }
        )
        self.client = server.app.test_client()
        self.ed_pem = _make_ed25519_pem()
        self.rsa_pem = _make_rsa_pkcs8_pem()
        self.api_key = "550e8400-e29b-41d4-a716-446655440000"

    def test_07_health_and_cimd_well_known_endpoints(self) -> None:
        h_res = self.client.get("/api/health")
        self.assertEqual(h_res.status_code, 200)
        h_json = h_res.get_json()
        self.assertEqual(h_json["status"], "ok")
        self.assertTrue(h_json["capabilities"]["ed25519"])

        # Configure HTTPS public base URL and check both CIMD routes
        self.client.post(
            "/api/auth/config",
            json={"publicBaseUrl": "https://trade.predswipe.io"},
        )
        for path in ("/.well-known/oauth-client.json", "/api/auth/kalshi/cimd.json"):
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200)
            doc = res.get_json()
            self.assertEqual(
                doc["client_id"],
                "https://trade.predswipe.io/.well-known/oauth-client.json",
            )
            self.assertEqual(
                doc["redirect_uris"],
                ["https://trade.predswipe.io/api/auth/kalshi/oauth/callback"],
            )

    def test_08_auth_providers_and_runtime_config_mutation(self) -> None:
        res0 = self.client.get("/api/auth/providers")
        self.assertEqual(res0.status_code, 200)
        p0 = res0.get_json()
        self.assertFalse(p0["google"]["configured"])
        self.assertTrue(p0["google"]["quick_connect_available"])
        self.assertTrue(p0["kalshi_oauth"]["cimd_supported"])
        self.assertTrue(p0["kalshi_oauth"]["public_https_required_for_cimd"])
        self.assertTrue(p0["kalshi_trading_key"]["ed25519_supported"])
        self.assertTrue(p0["kalshi_trading_key"]["rsa_supported"])

        res1 = self.client.post(
            "/api/auth/config",
            json={
                "googleClientId": "12345-abc.apps.googleusercontent.com",
                "publicBaseUrl": "https://app.predswipe.io",
            },
        )
        self.assertEqual(res1.status_code, 200)
        p1 = res1.get_json()
        self.assertTrue(p1["google"]["configured"])
        self.assertEqual(
            p1["google"]["client_id"], "12345-abc.apps.googleusercontent.com"
        )
        self.assertFalse(p1["kalshi_oauth"]["public_https_required_for_cimd"])
        self.assertEqual(
            p1["kalshi_oauth"]["cimd_url"],
            "https://app.predswipe.io/.well-known/oauth-client.json",
        )

    @patch("client.requests.post")
    @patch("client.requests.get")
    def test_09_one_click_ed25519_keygen_bind_and_vaulted_place_order(
        self, mock_client_get: MagicMock, mock_client_post: MagicMock
    ) -> None:
        # Step 1: Generate 1-click Ed25519 keypair in vault
        gen_res = self.client.post(
            "/api/auth/kalshi/generate_keypair",
            json={"env": "demo", "label": "1-Click Demo"},
        )
        self.assertEqual(gen_res.status_code, 200)
        gen_data = gen_res.get_json()
        session_token = gen_data["sessionToken"]
        self.assertTrue(session_token.startswith("ps_sess_"))
        self.assertEqual(gen_data["keyAlgorithm"], "ed25519")
        self.assertIn("-----BEGIN PUBLIC KEY-----", gen_data["publicKeyPem"])
        self.assertEqual(gen_data["kalshiProfileUrl"], auth_vault.KALSHI_DEMO_PROFILE_URL)
        self.assertNotIn("PRIVATE KEY", json.dumps(gen_data))

        # Step 2: Bind generated keypair with Kalshi Key ID + live balance verification
        mock_client_get.return_value = _mock_http_response({"balance": 25000})
        bind_res = self.client.post(
            "/api/auth/kalshi/connect_key",
            json={
                "sessionToken": session_token,
                "usePendingGeneratedKey": True,
                "kalshiApiKey": self.api_key,
                "env": "demo",
                "verifyLive": True,
            },
        )
        self.assertEqual(bind_res.status_code, 200)
        bind_data = bind_res.get_json()
        self.assertTrue(bind_data["verifiedLive"])
        self.assertEqual(bind_data["balanceDollars"], 250.0)
        self.assertEqual(bind_data["env"], "demo")

        # Step 3: Place market swipe order using ONLY Authorization: Bearer <sessionToken>
        mock_client_get.return_value = _mock_http_response(
            {"orderbook": {"yes": [[58, 25]], "no": [[40, 30]]}}
        )
        mock_client_post.return_value = _mock_http_response(
            {"order": {"order_id": "ord_ed25519_001", "status": "executed"}}
        )

        order_res = self.client.post(
            "/api/place_order",
            headers={"Authorization": f"Bearer {session_token}"},
            json={
                "ticker": "KXNBAGAME-26DEC30BOSLAL-LAL",
                "side": "yes",
                "count": 3,
                "order_mode": "market",
            },
        )
        self.assertEqual(order_res.status_code, 200)
        order_json = order_res.get_json()
        self.assertEqual(order_json["order"]["order_id"], "ord_ed25519_001")

        # Confirm Demo host + Ed25519 64-byte signature + implied ask (100 - 40 = 60c)
        post_url = mock_client_post.call_args[0][0]
        post_kwargs = mock_client_post.call_args[1]
        self.assertTrue(post_url.startswith("https://demo-api.kalshi.co/"))
        self.assertEqual(post_kwargs["json"]["yes_price"], 60)
        self.assertEqual(post_kwargs["json"]["time_in_force"], "IOC")
        sig_raw = base64.b64decode(post_kwargs["headers"]["KALSHI-ACCESS-SIGNATURE"])
        self.assertEqual(len(sig_raw), 64)

    @patch("client.requests.get")
    def test_10_connect_key_graceful_offline_verification_capture(
        self, mock_client_get: MagicMock
    ) -> None:
        mock_client_get.side_effect = ConnectionError("Network unreachable")
        raw_blob = f"{self.api_key}\n{self.ed_pem}"

        res = self.client.post(
            "/api/auth/kalshi/connect_key",
            json={"rawCredentialText": raw_blob, "verifyLive": True},
        )
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertFalse(body["verifiedLive"])
        self.assertIn("Network unreachable", body["verificationError"])
        # Key must still be bound in vault despite offline verification error
        self.assertTrue(body["session"]["kalshi"]["direct_trading_enabled"])

    @patch("client.requests.post")
    @patch("client.requests.get")
    def test_11_legacy_direct_keys_market_ioc_and_fallback_ask(
        self, mock_client_get: MagicMock, mock_client_post: MagicMock
    ) -> None:
        # Empty opposite orderbook triggers single-market ask fallback
        mock_client_get.side_effect = [
            _mock_http_response({"orderbook": {"yes": [[45, 10]], "no": []}}),
            _mock_http_response({"market": {"ticker": "KXBTC-26DEC31", "yes_ask_dollars": "0.53"}}),
        ]
        mock_client_post.return_value = _mock_http_response(
            {"order": {"order_id": "ord_legacy_ioc", "status": "executed"}}
        )

        res = self.client.post(
            "/api/place_order",
            json={
                "kalshiApiKey": self.api_key,
                "kalshiPrivateKey": self.rsa_pem,
                "ticker": "KXBTC-26DEC31",
                "side": "yes",
                "count": 2,
                "order_mode": "market",
            },
        )
        self.assertEqual(res.status_code, 200)
        sent_body = mock_client_post.call_args[1]["json"]
        self.assertEqual(sent_body["yes_price"], 53)
        self.assertEqual(sent_body["time_in_force"], "IOC")
        # RSA-2048 signature is 256 bytes
        sig_raw = base64.b64decode(
            mock_client_post.call_args[1]["headers"]["KALSHI-ACCESS-SIGNATURE"]
        )
        self.assertEqual(len(sig_raw), 256)

    @patch("client.requests.post")
    def test_12_legacy_direct_keys_explicit_limit_gtc_order(
        self, mock_client_post: MagicMock
    ) -> None:
        mock_client_post.return_value = _mock_http_response(
            {"order": {"order_id": "ord_limit_gtc", "status": "resting"}}
        )
        res = self.client.post(
            "/api/place_order",
            json={
                "kalshiApiKey": self.api_key,
                "kalshiPrivateKey": self.ed_pem,
                "ticker": "KXFED-27JAN",
                "side": "no",
                "count": 4,
                "order_mode": "limit",
                "limit_price_cents": 37,
            },
        )
        self.assertEqual(res.status_code, 200)
        sent_body = mock_client_post.call_args[1]["json"]
        self.assertEqual(sent_body["no_price"], 37)
        self.assertEqual(sent_body["time_in_force"], "GTC")
        self.assertEqual(sent_body["count"], 4)

    def test_13_google_oauth_unconfigured_fallback_cannot_restore_keys(self) -> None:
        # 1. Without GOOGLE_CLIENT_ID, /start signals dev_quick_connect_ready
        start_res = self.client.post("/api/auth/google/start", json={})
        self.assertEqual(start_res.status_code, 200)
        self.assertEqual(start_res.get_json()["mode"], "dev_quick_connect_ready")

        # 2. Quick connect with default Alex Morgan identity + bind Kalshi Ed25519 key
        qc1 = self.client.post("/api/auth/google/quick_connect", json={}).get_json()
        self.assertEqual(qc1["session"]["user"]["email"], "alex.morgan@gmail.com")
        tok1 = qc1["sessionToken"]

        self.client.post(
            "/api/auth/kalshi/connect_key",
            json={
                "sessionToken": tok1,
                "kalshiApiKey": self.api_key,
                "kalshiPrivateKey": self.ed_pem,
            },
        )

        # 3. An unverified login claiming the same email must never restore credentials.
        qc2 = self.client.post(
            "/api/auth/google/quick_connect",
            json={"email": "alex.morgan@gmail.com", "name": "Alex Morgan"},
        ).get_json()
        self.assertNotEqual(qc2["sessionToken"], tok1)
        self.assertFalse(qc2["restoredKalshi"])
        self.assertFalse(qc2["session"]["kalshi"]["direct_trading_enabled"])

    def test_verified_identity_only_can_restore_vault_keys(self) -> None:
        identity = {"id": "google_verified_owner", "email": "owner@example.com",
                    "auth_provider": "google", "verified_oauth": True}
        token, _, _ = server.vault.upsert_user(None, identity)
        server.vault.bind_trading_key(token, api_key=self.api_key,
                                      private_key_pem=self.ed_pem, env="demo")
        _, session, restored = server.vault.upsert_user(None, {**identity,
            "id": "google_dev_impersonator", "verified_oauth": False})
        self.assertFalse(restored)
        self.assertFalse(session["kalshi"]["direct_trading_enabled"])
        _, session, restored = server.vault.upsert_user(None, {**identity,
            "id": "google_other_verified_subject"})
        self.assertFalse(restored)
        self.assertFalse(session["kalshi"]["direct_trading_enabled"])
        _, session, restored = server.vault.upsert_user(None, identity)
        self.assertTrue(restored)
        self.assertTrue(session["kalshi"]["direct_trading_enabled"])

    def test_developer_auth_disabled_by_default(self) -> None:
        with patch.dict(os.environ, {"PREDSWIPE_ALLOW_DEV_AUTH": "0"}):
            self.assertEqual(self.client.post("/api/auth/google/quick_connect", json={}).status_code, 403)
            self.assertEqual(self.client.post("/api/auth/config", json={}).status_code, 403)

    @patch("server.requests.get")
    @patch("server.requests.post")
    def test_14_google_oauth_pkce_start_and_popup_callback_flow(
        self, mock_srv_post: MagicMock, mock_srv_get: MagicMock
    ) -> None:
        self.client.post(
            "/api/auth/config",
            json={
                "googleClientId": "gid-999.apps.googleusercontent.com",
                "googleClientSecret": "gsec-xyz",
                "publicBaseUrl": "https://predswipe.example.com",
            },
        )
        start_res = self.client.post(
            "/api/auth/google/start",
            json={"popup": True, "frontendOrigin": "https://predswipe.example.com"},
        )
        self.assertEqual(start_res.status_code, 200)
        start_json = start_res.get_json()
        self.assertEqual(start_json["mode"], "oauth_redirect")
        parsed_auth = urlparse(start_json["authorizeUrl"])
        qs = parse_qs(parsed_auth.query)
        state = start_json["state"]
        sent_challenge = qs["code_challenge"][0]
        self.assertEqual(qs["code_challenge_method"][0], "S256")

        mock_srv_post.return_value = _mock_http_response(
            {"access_token": "goog_at_123", "expires_in": 3600}
        )
        mock_srv_get.return_value = _mock_http_response(
            {
                "sub": "10987654321",
                "email_verified": True,
                "email": "trader@predswipe.io",
                "name": "Jane Trader",
                "picture": "https://example.com/jane.png",
            }
        )

        cb_res = self.client.get(
            f"/api/auth/google/callback?code=authcode_abc&state={state}"
        )
        self.assertEqual(cb_res.status_code, 200)
        html = cb_res.get_data(as_text=True)
        self.assertIn("PREDSWIPE_OAUTH_COMPLETE", html)
        self.assertIn("trader@predswipe.io", html)

        # Verify S256 PKCE code_verifier sent to Google token endpoint matches initial code_challenge
        sent_verifier = mock_srv_post.call_args[1]["data"]["code_verifier"]
        self.assertTrue(verify_pkce_challenge(sent_verifier, sent_challenge))

        # Replaying consumed state must fail closed with 400
        replay_res = self.client.get(
            f"/api/auth/google/callback?code=authcode_abc&state={state}"
        )
        self.assertEqual(replay_res.status_code, 400)

    @patch("server.requests.get")
    def test_15_google_gis_verify_credential(self, mock_srv_get: MagicMock) -> None:
        self.client.post(
            "/api/auth/config",
            json={"googleClientId": "gis-client.apps.googleusercontent.com"},
        )
        mock_srv_get.return_value = _mock_http_response(
            {
                "sub": "gis_sub_42",
                "email_verified": True,
                "aud": "gis-client.apps.googleusercontent.com",
                "email": "gis.user@gmail.com",
                "name": "GIS User",
            }
        )
        res = self.client.post(
            "/api/auth/google/verify_credential",
            json={"credential": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.mock"},
        )
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertTrue(body["session"]["user"]["verified_oauth"])
        self.assertEqual(body["session"]["user"]["email"], "gis.user@gmail.com")

    @patch("server.requests.get")
    @patch("server.requests.post")
    def test_16_kalshi_oauth_pkce_cimd_portfolio_and_readonly_order_guard(
        self, mock_srv_post: MagicMock, mock_srv_get: MagicMock
    ) -> None:
        # Localhost HTTP emits isLocalhostWarning=True when using CIMD client_id
        local_start = self.client.post("/api/auth/kalshi/oauth/start", json={}).get_json()
        self.assertTrue(local_start["isLocalhostWarning"])
        self.assertTrue(local_start["kalshiGoogleSignInHint"])

        # Configure HTTPS public URL -> isLocalhostWarning becomes False
        self.client.post(
            "/api/auth/config",
            json={"publicBaseUrl": "https://predswipe.io"},
        )
        start_res = self.client.post(
            "/api/auth/kalshi/oauth/start",
            json={"popup": False, "frontendOrigin": "https://predswipe.io"},
        )
        start_json = start_res.get_json()
        self.assertFalse(start_json["isLocalhostWarning"])
        self.assertEqual(
            start_json["cimdUrl"], "https://predswipe.io/.well-known/oauth-client.json"
        )
        qs = parse_qs(urlparse(start_json["authorizeUrl"]).query)
        self.assertEqual(
            qs["client_id"][0], "https://predswipe.io/.well-known/oauth-client.json"
        )

        mock_srv_post.return_value = _mock_http_response(
            {
                "access_token": "kalshi_mcp_bearer_xyz",
                "refresh_token": "kalshi_rt_xyz",
                "scope": "read::mcp_portfolio read::mcp_alerts",
                "expires_in": 3600,
            }
        )
        cb_res = self.client.get(
            f"/api/auth/kalshi/oauth/callback?code=k_code_1&state={start_json['state']}"
        )
        self.assertEqual(cb_res.status_code, 302)
        loc = cb_res.headers["Location"]
        cb_qs = parse_qs(urlparse(loc).query)
        session_token = cb_qs["auth_session"][0]
        self.assertEqual(cb_qs["provider"][0], "kalshi")

        # Balance & Portfolio work via Kalshi OAuth Bearer token
        mock_srv_get.side_effect = [
            _mock_http_response({"balance": 14250, "portfolio_value": 31000}),
            _mock_http_response({"balance": 14250, "portfolio_value": 31000}),
            _mock_http_response({"market_positions": [{"ticker": "KXNBAGAME-BOSLAL", "position": 5}]}),
            _mock_http_response({"orders": []}),
            _mock_http_response({"fills": []}),
        ]
        bal_res = self.client.post(
            "/api/balance",
            headers={"Authorization": f"Bearer {session_token}"},
        )
        self.assertEqual(bal_res.status_code, 200)
        self.assertEqual(bal_res.get_json()["balance"], 14250)

        port_res = self.client.post(
            "/api/portfolio",
            headers={"Authorization": f"Bearer {session_token}"},
        )
        self.assertEqual(port_res.status_code, 200)
        port_json = port_res.get_json()
        self.assertEqual(port_json["balance_dollars"], 142.5)
        self.assertEqual(port_json["connection_mode"], "kalshi_oauth")
        self.assertEqual(len(port_json["positions"]), 1)

        # Direct order execution returns 403 KALSHI_OAUTH_READ_ONLY + Kalshi.com checkout URL
        ord_res = self.client.post(
            "/api/place_order",
            headers={"Authorization": f"Bearer {session_token}"},
            json={
                "ticker": "KXNBAGAME-26DEC30BOSLAL-LAL",
                "side": "yes",
                "count": 1,
            },
        )
        self.assertEqual(ord_res.status_code, 403)
        ord_err = ord_res.get_json()
        self.assertEqual(ord_err["code"], "KALSHI_OAUTH_READ_ONLY")
        self.assertEqual(
            ord_err["checkout_url"], "https://kalshi.com/markets/kxnbagame"
        )

    def test_17_zero_secret_leakage_in_session_and_logout_modes(self) -> None:
        connect_res = self.client.post(
            "/api/auth/kalshi/connect_key",
            json={
                "kalshiApiKey": self.api_key,
                "kalshiPrivateKey": self.ed_pem,
                "label": "Leak Audit",
            },
        )
        tok = connect_res.get_json()["sessionToken"]

        # Attach Google user as well
        self.client.post(
            "/api/auth/google/quick_connect",
            json={"sessionToken": tok, "email": "audit@predswipe.io", "name": "Auditor"},
        )

        sess_res = self.client.get(
            "/api/auth/session",
            headers={"Authorization": f"Bearer {tok}"},
        )
        raw_text = sess_res.get_data(as_text=True)
        self.assertNotIn("BEGIN PRIVATE KEY", raw_text)
        self.assertNotIn("private_key_pem", raw_text)
        self.assertNotIn("access_token", raw_text)
        self.assertNotIn(self.api_key, raw_text)  # Full UUID masked in public session

        # kalshiOnly=True disconnects Kalshi but keeps Google user logged in
        lo_kalshi = self.client.post(
            "/api/auth/logout",
            json={"sessionToken": tok, "kalshiOnly": True},
        ).get_json()
        self.assertTrue(lo_kalshi["session"]["authenticated"])
        self.assertFalse(lo_kalshi["session"]["kalshi"]["connected"])
        self.assertEqual(lo_kalshi["session"]["user"]["email"], "audit@predswipe.io")

        # Full logout destroys session
        lo_full = self.client.post(
            "/api/auth/logout",
            json={"sessionToken": tok, "kalshiOnly": False},
        ).get_json()
        self.assertFalse(lo_full["session"]["authenticated"])

    def test_18_dev_sign_preview_ed25519_and_rsa_verification(self) -> None:
        # Ed25519 sign preview
        ed_res = self.client.post(
            "/api/dev/sign_preview",
            json={
                "method": "post",
                "path": "/trade-api/v2/portfolio/orders?test=1",
                "algorithm": "ed25519",
                "timestampMs": 1735600000123,
            },
        )
        self.assertEqual(ed_res.status_code, 200)
        ed_body = ed_res.get_json()
        self.assertEqual(ed_body["algorithm"], "ed25519")
        self.assertEqual(ed_body["pathSigned"], "/trade-api/v2/portfolio/orders")
        self.assertEqual(
            ed_body["preSignString"],
            "1735600000123POST/trade-api/v2/portfolio/orders",
        )
        self.assertEqual(ed_body["signatureBytes"], 64)
        self.assertGreaterEqual(ed_body["signingLatencyUs"], 0.0)
        ed_pub = load_pem_public_key(ed_body["publicKeyPem"].encode("utf-8"))
        ed_pub.verify(
            base64.b64decode(ed_body["headers"]["KALSHI-ACCESS-SIGNATURE"]),
            ed_body["preSignString"].encode("utf-8"),
        )

        # RSA-2048 sign preview
        rsa_res = self.client.post(
            "/api/dev/sign_preview",
            json={
                "method": "GET",
                "path": "/trade-api/v2/portfolio/balance",
                "algorithm": "rsa",
                "timestampMs": 1735600000456,
            },
        )
        self.assertEqual(rsa_res.status_code, 200)
        rsa_body = rsa_res.get_json()
        self.assertEqual(rsa_body["algorithm"], "rsa")
        self.assertEqual(rsa_body["signatureBytes"], 256)
        rsa_pub = load_pem_public_key(rsa_body["publicKeyPem"].encode("utf-8"))
        rsa_pub.verify(
            base64.b64decode(rsa_body["headers"]["KALSHI-ACCESS-SIGNATURE"]),
            rsa_body["preSignString"].encode("utf-8"),
            padding.PSS(
                mgf=padding.MGF1(hashes.SHA256()),
                salt_length=padding.PSS.DIGEST_LENGTH,
            ),
            hashes.SHA256(),
        )

    def test_19_dev_spec_catalog_snippets_and_live_telemetry(self) -> None:
        # Trigger a couple of API calls so telemetry ring has live entries
        self.client.get("/api/health")
        self.client.get("/api/auth/providers")

        spec_res = self.client.get("/api/dev/spec")
        self.assertEqual(spec_res.status_code, 200)
        spec = spec_res.get_json()
        self.assertGreaterEqual(len(spec["endpoints"]), 10)
        self.assertGreaterEqual(len(spec["authSchemas"]), 3)
        for lang in ("curl", "python", "javascript"):
            self.assertIn(lang, spec["snippets"])
            self.assertTrue(len(spec["snippets"][lang]) > 40)
        self.assertGreaterEqual(spec["totalRequests"], 2)
        self.assertIn("p50Ms", spec)
        self.assertIn("p95Ms", spec)
        self.assertIn("p99Ms", spec)
        self.assertTrue(len(spec["recentCalls"]) >= 2)
        self.assertIn("duration_ms", spec["recentCalls"][0])

    def test_20_orderbook_fixed_point_and_cent_conservation_invariants(self) -> None:
        fp_book = {
            "orderbook_fp": {
                "yes_dollars": [["0.42", "12.5"], ["0.42", "7.5"], ["0.39", "5.0"]],
                "no_dollars": [["0.55", "30.0"]],
            }
        }
        summary = server.build_orderbook_summary("KXINX-TEST", fp_book)
        self.assertEqual(summary["yes_bid"], 42)
        self.assertEqual(summary["no_bid"], 55)
        self.assertEqual(summary["yes_ask"], 45)  # 100 - 55
        self.assertEqual(summary["no_ask"], 58)   # 100 - 42
        self.assertEqual(summary["spread"], 3)    # 45 - 42
        self.assertEqual(summary["yes"][0], [42, 20])  # Aggregated 12.5 + 7.5 = 20

    @patch("server._public_get_json")
    def test_21_discover_mve_parlay_filtering_and_category_stratification(
        self, mock_pub_get: MagicMock
    ) -> None:
        mock_pub_get.return_value = {
            "events": [
                {
                    "event_ticker": "KXNBAGAME-26DEC30BOSLAL",
                    "category": "Sports",
                    "title": "Boston Celtics vs Los Angeles Lakers",
                    "markets": [
                        {
                            "ticker": "KXNBAGAME-26DEC30BOSLAL-LAL",
                            "title": "Lakers to win",
                            "status": "open",
                            "yes_bid_dollars": "0.54",
                            "no_bid_dollars": "0.44",
                            "volume_24h_fp": "15200",
                        },
                        {
                            "ticker": "KXMVE-PARLAY-1",
                            "title": "Combo Parlay",
                            "status": "open",
                            "mve_collection_ticker": "KXMVE",
                        },
                    ],
                }
            ]
        }
        res = self.client.get("/api/discover?refresh=1")
        self.assertEqual(res.status_code, 200)
        body = res.get_json()
        self.assertEqual(body["source"], "kalshi_live")
        tickers = [m["ticker"] for m in body["markets"]]
        self.assertIn("KXNBAGAME-26DEC30BOSLAL-LAL", tickers)
        self.assertNotIn("KXMVE-PARLAY-1", tickers)
        nba_mkt = body["markets"][0]
        self.assertEqual(nba_mkt["category"], "basketball")
        self.assertEqual(nba_mkt["yes_ask"], 56)  # 100 - 44

    @patch("client.requests.delete")
    @patch("client.requests.get")
    def test_22_vaulted_markets_orderbook_and_cancel_order_routes(
        self, mock_client_get: MagicMock, mock_client_del: MagicMock
    ) -> None:
        bind = self.client.post(
            "/api/auth/kalshi/connect_key",
            json={"kalshiApiKey": self.api_key, "kalshiPrivateKey": self.ed_pem},
        ).get_json()
        tok = bind["sessionToken"]
        headers = {"Authorization": f"Bearer {tok}"}

        mock_client_get.return_value = _mock_http_response(
            {"markets": [{"ticker": "KXBTC-100K", "yes_bid_dollars": "0.61", "yes_ask_dollars": "0.63"}]}
        )
        m_res = self.client.post("/api/markets", headers=headers, json={"series_ticker": "KXBTC"})
        self.assertEqual(m_res.status_code, 200)
        self.assertEqual(m_res.get_json()["markets"][0]["yes_bid"], 61)

        mock_client_get.return_value = _mock_http_response(
            {"orderbook": {"yes": [[61, 10]], "no": [[37, 15]]}}
        )
        ob_res = self.client.get("/api/orderbook?ticker=KXBTC-100K", headers=headers)
        self.assertEqual(ob_res.status_code, 200)
        self.assertEqual(ob_res.get_json()["yes_ask"], 63)

        mock_client_del.return_value = _mock_http_response({"order": {"order_id": "ord_99", "status": "canceled"}})
        c_res = self.client.post("/api/cancel_order", headers=headers, json={"order_id": "ord_99"})
        self.assertEqual(c_res.status_code, 200)
        self.assertEqual(c_res.get_json()["order"]["status"], "canceled")

    @patch("client.requests.get")
    def test_23_priority_explicit_keys_override_vault_credentials(
        self, mock_client_get: MagicMock
    ) -> None:
        # Vault is bound to DEMO
        bind = self.client.post(
            "/api/auth/kalshi/connect_key",
            json={
                "kalshiApiKey": self.api_key,
                "kalshiPrivateKey": self.ed_pem,
                "env": "demo",
            },
        ).get_json()
        tok = bind["sessionToken"]

        # Explicit keys in request body specify env='prod' + RSA key -> must override vault
        override_key = "11111111-2222-3333-4444-555555555555"
        mock_client_get.return_value = _mock_http_response({"balance": 9900})
        res = self.client.post(
            "/api/balance",
            headers={"Authorization": f"Bearer {tok}"},
            json={
                "kalshiApiKey": override_key,
                "kalshiPrivateKey": self.rsa_pem,
                "env": "prod",
            },
        )
        self.assertEqual(res.status_code, 200)
        called_url = mock_client_get.call_args[0][0]
        called_headers = mock_client_get.call_args[1]["headers"]
        self.assertTrue(called_url.startswith("https://api.elections.kalshi.com/"))
        self.assertEqual(called_headers["KALSHI-ACCESS-KEY"], override_key)
        self.assertEqual(
            len(base64.b64decode(called_headers["KALSHI-ACCESS-SIGNATURE"])), 256
        )

    @patch("server.requests.get")
    @patch("server.requests.post")
    def test_24_google_redirect_callback_and_kalshi_popup_callback(
        self, mock_srv_post: MagicMock, mock_srv_get: MagicMock
    ) -> None:
        self.client.post(
            "/api/auth/config",
            json={
                "googleClientId": "gid-redir.apps.googleusercontent.com",
                "publicBaseUrl": "https://predswipe.io",
            },
        )
        # Non-popup Google start -> 302 redirect callback
        g_start = self.client.post(
            "/api/auth/google/start",
            json={"popup": False, "frontendOrigin": "http://localhost:3000"},
        ).get_json()
        mock_srv_post.return_value = _mock_http_response({"access_token": "gat_redir"})
        mock_srv_get.return_value = _mock_http_response(
            {"sub": "sub_redir", "email_verified": True, "email": "redir@predswipe.io", "name": "Redir User"}
        )
        g_cb = self.client.get(
            f"/api/auth/google/callback?code=c1&state={g_start['state']}"
        )
        self.assertEqual(g_cb.status_code, 302)
        self.assertIn("provider=google", g_cb.headers["Location"])

        # Popup Kalshi OAuth start -> postMessage HTML callback
        k_start = self.client.post(
            "/api/auth/kalshi/oauth/start",
            json={"popup": True, "frontendOrigin": "https://predswipe.io"},
        ).get_json()
        mock_srv_post.return_value = _mock_http_response(
            {"access_token": "kat_popup", "scope": "read::mcp_portfolio"}
        )
        k_cb = self.client.get(
            f"/api/auth/kalshi/oauth/callback?code=kc1&state={k_start['state']}"
        )
        self.assertEqual(k_cb.status_code, 200)
        self.assertIn("PREDSWIPE_OAUTH_COMPLETE", k_cb.get_data(as_text=True))

    def test_25_unauthenticated_and_validation_guards_fail_closed(self) -> None:
        for route, body in (
            ("/api/balance", {}),
            ("/api/portfolio", {}),
            ("/api/markets", {}),
            ("/api/place_order", {"ticker": "KXBTC", "side": "yes"}),
            ("/api/cancel_order", {"order_id": "ord_1"}),
        ):
            res = self.client.post(route, json=body)
            self.assertEqual(res.status_code, 400, f"Expected 400 on unauthenticated {route}")

        bad_alg = self.client.post("/api/dev/sign_preview", json={"algorithm": "dsa"})
        self.assertEqual(bad_alg.status_code, 400)


if __name__ == "__main__":
    unittest.main()
