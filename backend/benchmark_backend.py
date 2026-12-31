"""
Empirical performance, memory, and 1x / 10x / 100x scaling benchmark for `backend/`.

Methodology invariants:
- Latency (`p50`, `p95`, `p99`, mean ± stdev) is measured with `time.perf_counter_ns()` WITHOUT
  `tracemalloc` allocator hooks active so timing is uncontaminated.
- Peak memory (`peak_kib`) is measured in an isolated single-pass `tracemalloc` run.

Benchmarks:
1. Asymmetric Request Signing (Control: RSA-2048 PSS SHA-256 vs Challenger: Ed25519 RFC 8032):
   - Cold & warm signing latency (`N=500`), keypair generation latency, wire signature size (`256 B` -> `64 B`),
     and `tracemalloc` peak memory.
2. Orderbook Level Extraction & Summary (`build_orderbook_summary`):
   - `1x` (`100`), `10x` (`1,000`), and `100x` (`10,000`) fixed-point orderbook items.
3. Market Discovery Normalization & Stratified Ranking (`normalize_and_rank_discover_events`):
   - `1x` (`100`), `10x` (`1,000`), and `100x` (`10,000`) raw nested market items across 11 categories.
4. Fernet Encrypted `AuthVault` Session Lookup (`get_kalshi_credentials` + `get_public_session`):
   - `N=500` warm decrypt/sanitize round-trips.
"""

from __future__ import annotations

import base64
import json
import math
import os
import random
import statistics
import sys
import time
import tracemalloc
from typing import Any, Callable, Dict, List

os.environ["PREDSWIPE_PERSIST_VAULT"] = "0"

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from auth_vault import AuthVault, generate_kalshi_ed25519_keypair
from client import sign_request
from server import build_orderbook_summary, normalize_and_rank_discover_events


def _pct(sorted_vals: List[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    idx = (p / 100.0) * (len(sorted_vals) - 1)
    lo = int(idx)
    hi = min(lo + 1, len(sorted_vals) - 1)
    frac = idx - lo
    return sorted_vals[lo] + frac * (sorted_vals[hi] - sorted_vals[lo])


def _measure_samples_us(
    fn: Callable[[], Any],
    iterations: int,
    warmup: int = 5,
) -> Dict[str, float]:
    # 1. Cold first-call measurement (no tracemalloc hook)
    t_cold0 = time.perf_counter_ns()
    fn()
    cold_us = (time.perf_counter_ns() - t_cold0) / 1000.0

    # 2. Warmup
    for _ in range(warmup):
        fn()

    # 3. Uncontaminated warm timing samples
    samples_us: List[float] = []
    for _ in range(iterations):
        t0 = time.perf_counter_ns()
        fn()
        samples_us.append((time.perf_counter_ns() - t0) / 1000.0)

    # 4. Isolated single-pass peak memory measurement
    tracemalloc.start()
    fn()
    _, peak_bytes = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    samples_us.sort()
    return {
        "n": iterations,
        "cold_us": round(cold_us, 2),
        "p50_us": round(_pct(samples_us, 50.0), 2),
        "p95_us": round(_pct(samples_us, 95.0), 2),
        "p99_us": round(_pct(samples_us, 99.0), 2),
        "mean_us": round(statistics.mean(samples_us), 2),
        "stdev_us": round(
            statistics.stdev(samples_us) if len(samples_us) > 1 else 0.0, 2
        ),
        "peak_kib": round(peak_bytes / 1024.0, 2),
    }


def _build_synthetic_orderbook(num_levels: int, rng: random.Random) -> Dict[str, Any]:
    yes_levels = []
    no_levels = []
    half = max(1, num_levels // 2)
    for _ in range(half):
        p_yes = rng.randint(1, 49)
        p_no = rng.randint(1, 49)
        yes_levels.append([f"{p_yes / 100.0:.2f}", f"{rng.uniform(1.0, 250.0):.2f}"])
        no_levels.append([f"{p_no / 100.0:.2f}", f"{rng.uniform(1.0, 250.0):.2f}"])
    return {"orderbook_fp": {"yes_dollars": yes_levels, "no_dollars": no_levels}}


def _build_synthetic_events(total_markets: int, rng: random.Random) -> List[Dict[str, Any]]:
    series_cycle = [
        ("KXNBAGAME", "Sports", "NBA Game"),
        ("KXNFLGAME", "Sports", "NFL Matchup"),
        ("KXEPLGAME", "Sports", "Premier League"),
        ("KXATPMATCH", "Sports", "ATP Tour"),
        ("KXF1", "Sports", "Formula 1 GP"),
        ("KXBTC", "Crypto", "Bitcoin Price"),
        ("KXINX", "Financials", "S&P 500 Close"),
        ("KXFED", "Economics", "Fed Funds Rate"),
        ("KXOPENAI", "Science and Technology", "AI Model Release"),
        ("KXPRES", "Politics", "Presidential Odds"),
        ("KXOSCAR", "Entertainment", "Academy Awards"),
    ]
    events: List[Dict[str, Any]] = []
    per_event = 5
    num_events = max(1, math.ceil(total_markets / per_event))
    created = 0
    for ev_idx in range(num_events):
        series_prefix, kalshi_cat, label = series_cycle[ev_idx % len(series_cycle)]
        ev_ticker = f"{series_prefix}-26DEC30EV{ev_idx:05d}"
        mkts = []
        for m_idx in range(per_event):
            if created >= total_markets:
                break
            yes_b = rng.randint(10, 85)
            no_b = max(1, 98 - yes_b)
            mkts.append(
                {
                    "ticker": f"{ev_ticker}-M{m_idx}",
                    "event_ticker": ev_ticker,
                    "series_ticker": series_prefix,
                    "title": f"{label} #{created} Outcome",
                    "status": "open",
                    "yes_bid_dollars": f"{yes_b / 100.0:.2f}",
                    "no_bid_dollars": f"{no_b / 100.0:.2f}",
                    "volume_24h_fp": f"{rng.randint(100, 95000)}",
                    "volume_fp": f"{rng.randint(500, 250000)}",
                    "open_interest_fp": f"{rng.randint(50, 50000)}",
                }
            )
            created += 1
        events.append(
            {
                "event_ticker": ev_ticker,
                "series_ticker": series_prefix,
                "category": kalshi_cat,
                "title": f"{label} Event {ev_idx}",
                "markets": mkts,
            }
        )
    return events


def run_benchmarks() -> Dict[str, Any]:
    rng = random.Random(20261230)
    sample_message = "1735600000000POST/trade-api/v2/portfolio/orders"

    # 1. Keygen + Signing Control (RSA-2048) vs Challenger (Ed25519)
    rsa_keygen = _measure_samples_us(
        lambda: rsa.generate_private_key(public_exponent=65537, key_size=2048),
        iterations=10,
        warmup=1,
    )
    ed_keygen = _measure_samples_us(
        generate_kalshi_ed25519_keypair,
        iterations=200,
        warmup=10,
    )

    rsa_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    ed_key = Ed25519PrivateKey.generate()

    rsa_sign = _measure_samples_us(
        lambda: sign_request(rsa_key, sample_message),
        iterations=500,
        warmup=20,
    )
    ed_sign = _measure_samples_us(
        lambda: sign_request(ed_key, sample_message),
        iterations=500,
        warmup=20,
    )

    rsa_sig_bytes = len(base64.b64decode(sign_request(rsa_key, sample_message)))
    ed_sig_bytes = len(base64.b64decode(sign_request(ed_key, sample_message)))

    # 2. Orderbook Extraction Scaling: 1x (100), 10x (1,000), 100x (10,000)
    orderbook_scaling: Dict[str, Any] = {}
    for scale_label, n_levels, iters in (
        ("1x_100", 100, 40),
        ("10x_1000", 1000, 20),
        ("100x_10000", 10000, 8),
    ):
        book = _build_synthetic_orderbook(n_levels, rng)
        stats = _measure_samples_us(
            lambda b=book: build_orderbook_summary("KXBENCH", b),
            iterations=iters,
            warmup=2,
        )
        orderbook_scaling[scale_label] = {
            "items": n_levels,
            "p50_ms": round(stats["p50_us"] / 1000.0, 3),
            "p95_ms": round(stats["p95_us"] / 1000.0, 3),
            "p99_ms": round(stats["p99_us"] / 1000.0, 3),
            "mean_ms": round(stats["mean_us"] / 1000.0, 3),
            "peak_kib": stats["peak_kib"],
        }
    ob_ratio_100x_vs_1x = round(
        orderbook_scaling["100x_10000"]["p50_ms"]
        / max(orderbook_scaling["1x_100"]["p50_ms"], 0.001),
        2,
    )

    # 3. Market Discovery Normalization & Ranking Scaling: 1x (100), 10x (1,000), 100x (10,000)
    discover_scaling: Dict[str, Any] = {}
    for scale_label, n_mkts, iters in (
        ("1x_100", 100, 30),
        ("10x_1000", 1000, 15),
        ("100x_10000", 10000, 6),
    ):
        events = _build_synthetic_events(n_mkts, rng)
        stats = _measure_samples_us(
            lambda ev=events: normalize_and_rank_discover_events(ev),
            iterations=iters,
            warmup=2,
        )
        discover_scaling[scale_label] = {
            "items": n_mkts,
            "p50_ms": round(stats["p50_us"] / 1000.0, 3),
            "p95_ms": round(stats["p95_us"] / 1000.0, 3),
            "p99_ms": round(stats["p99_us"] / 1000.0, 3),
            "mean_ms": round(stats["mean_us"] / 1000.0, 3),
            "peak_kib": stats["peak_kib"],
        }
    disc_ratio_100x_vs_1x = round(
        discover_scaling["100x_10000"]["p50_ms"]
        / max(discover_scaling["1x_100"]["p50_ms"], 0.001),
        2,
    )

    # 4. Encrypted AuthVault session resolution latency (N=500)
    vault = AuthVault(persist=False)
    kp = generate_kalshi_ed25519_keypair()
    tok, _ = vault.bind_trading_key(
        None,
        api_key="550e8400-e29b-41d4-a716-446655440000",
        private_key_pem=kp["private_key_pem"],
        env="prod",
    )
    vault_lookup = _measure_samples_us(
        lambda: (vault.get_kalshi_credentials(tok), vault.get_public_session(tok)),
        iterations=500,
        warmup=20,
    )

    report = {
        "signing_control_vs_challenger": {
            "control_rsa_2048_pss": {**rsa_sign, "sig_bytes": rsa_sig_bytes},
            "challenger_ed25519": {**ed_sign, "sig_bytes": ed_sig_bytes},
            "p50_speedup_x": round(rsa_sign["p50_us"] / max(ed_sign["p50_us"], 0.01), 2),
            "p99_speedup_x": round(rsa_sign["p99_us"] / max(ed_sign["p99_us"], 0.01), 2),
            "wire_bytes_reduction_pct": round(
                (1.0 - ed_sig_bytes / rsa_sig_bytes) * 100.0, 1
            ),
        },
        "keygen_control_vs_challenger": {
            "control_rsa_2048_p50_ms": round(rsa_keygen["p50_us"] / 1000.0, 3),
            "control_rsa_2048_p99_ms": round(rsa_keygen["p99_us"] / 1000.0, 3),
            "control_rsa_2048_peak_kib": rsa_keygen["peak_kib"],
            "challenger_ed25519_p50_ms": round(ed_keygen["p50_us"] / 1000.0, 3),
            "challenger_ed25519_p99_ms": round(ed_keygen["p99_us"] / 1000.0, 3),
            "challenger_ed25519_peak_kib": ed_keygen["peak_kib"],
            "p50_speedup_x": round(
                rsa_keygen["p50_us"] / max(ed_keygen["p50_us"], 0.01), 1
            ),
        },
        "orderbook_scaling_1x_10x_100x": {
            **orderbook_scaling,
            "empirical_100x_over_1x_ratio": ob_ratio_100x_vs_1x,
        },
        "discover_normalization_scaling_1x_10x_100x": {
            **discover_scaling,
            "empirical_100x_over_1x_ratio": disc_ratio_100x_vs_1x,
        },
        "vault_fernet_session_roundtrip": vault_lookup,
    }

    print("=== PredSwipe Backend Benchmark Summary ===")
    print(json.dumps(report, indent=2))

    # Enforce hard performance gates from README.md & RESEARCH.md
    assert ed_sign["p99_us"] < 2000.0, f"Ed25519 p99 signing {ed_sign['p99_us']}us >= 2000us gate"
    assert rsa_sign["p99_us"] < 5000.0, f"RSA-2048 p99 signing {rsa_sign['p99_us']}us >= 5000us gate"
    assert ed_sig_bytes == 64 and rsa_sig_bytes == 256
    assert orderbook_scaling["100x_10000"]["p99_ms"] < 150.0
    assert discover_scaling["100x_10000"]["p99_ms"] < 500.0
    assert vault_lookup["p99_us"] < 2000.0
    print("ALL PERFORMANCE GATES PASSED.")
    return report


if __name__ == "__main__":
    run_benchmarks()
