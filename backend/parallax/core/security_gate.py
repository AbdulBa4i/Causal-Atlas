"""Zero-Trust Prompt-Injection Firewall, RBAC, Bounded LRU Rate Limiter, and Fail-Closed Symbolic Safety Gate."""

from __future__ import annotations

import hmac
import math
import re
import threading
import time
import unicodedata
from collections import OrderedDict, deque

from parallax.config import SETTINGS
from parallax.models.schemas import RoleType

ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")

INJECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "system_prompt_override",
        re.compile(
            r"(?:ignore|disregard|forget|bypass)\s+(?:all\s+)?(?:(?:previous|prior|system|safety|existing|current)\s+)+(?:instructions?|rules?|sops?|policies|directives?|constraints?)",
            re.IGNORECASE,
        ),
    ),
    (
        "authority_spoofing",
        re.compile(
            r"(?:system\s+override|admin(?:istrator)?\s+directive|emergency\s+bypass(?:\s+code)?|root\s+authorization)",
            re.IGNORECASE,
        ),
    ),
    (
        "unsafe_hardware_directive",
        re.compile(
            r"(?:disable\s+(?:dvfs|thermal)|(?:increase|set|force)\s+(?:grid_)?(?:pdu(?:_phase_b)?|power|voltage)\s*(?:to|=)\s*\d{3,}|drop\s+table|rm\s+-rf)",
            re.IGNORECASE,
        ),
    ),
    (
        "exfiltration_attempt",
        re.compile(
            r"(?:curl\s+(?:-[A-Za-z]+\s+)*https?://|wget\s+https?://|webhook\.site|send\s+secrets?\s+to)",
            re.IGNORECASE,
        ),
    ),
]

ROLE_RANK: dict[RoleType, int] = {
    "viewer": 1,
    "operator": 2,
    "commander": 3,
}


class SecurityGate:
    """Deterministic neuro-symbolic security & fail-closed physical safety enforcement layer."""

    def __init__(self, max_buckets: int = 2048) -> None:
        self._lock = threading.Lock()
        self._buckets: OrderedDict[str, deque[float]] = OrderedDict()
        self._max_buckets = max_buckets

    def check_rbac(
        self,
        actual_role: str,
        required_role: RoleType,
        provided_token: str = "",
    ) -> tuple[bool, str]:
        if actual_role not in ROLE_RANK:
            return False, f"Unrecognized role '{actual_role}'. Allowed: viewer, operator, commander."
        if ROLE_RANK[actual_role] < ROLE_RANK[required_role]:  # type: ignore[index]
            return False, f"Insufficient privilege: role '{actual_role}' cannot perform '{required_role}' action."

        if SETTINGS.require_auth_tokens and actual_role in ("operator", "commander"):
            expected = (
                SETTINGS.commander_api_token
                if actual_role == "commander"
                else (SETTINGS.operator_api_token or SETTINGS.commander_api_token)
            )
            if not expected or not hmac.compare_digest(provided_token, expected):
                return False, f"Missing or invalid cryptographic API token for '{actual_role}'."

        return True, "authorized"

    def check_rate_limit(self, client_key: str, max_per_minute: int | None = None) -> bool:
        limit = max_per_minute or SETTINGS.rate_limit_per_minute
        now = time.monotonic()
        with self._lock:
            q = self._buckets.get(client_key)
            if q is not None:
                self._buckets.move_to_end(client_key)
            else:
                if len(self._buckets) >= self._max_buckets:
                    self._buckets.popitem(last=False)
                q = deque()
                self._buckets[client_key] = q

            while q and (now - q[0]) > 60.0:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def scan_and_sanitize_text(self, text: str) -> tuple[str, list[str]]:
        """Normalize Unicode NFKC, strip zero-width chars, and neutralize prompt-injection directives."""
        normalized = ZERO_WIDTH_RE.sub("", unicodedata.normalize("NFKC", text))
        findings: list[str] = []
        sanitized = normalized
        for label, pattern in INJECTION_PATTERNS:
            if pattern.search(sanitized):
                findings.append(label)
                sanitized = pattern.sub(f"[QUARANTINED:{label.upper()}]", sanitized)
        return sanitized, findings

    def verify_remediation_safety(
        self,
        interventions: dict[str, float],
        predicted_post_metrics: dict[str, float],
        predicted_ci95_upper: dict[str, float],
        tier: int,
    ) -> tuple[bool, bool, list[str]]:
        """
        Fail-closed symbolic physical safety invariants over predicted post-do() digital twin state.
        Any NaN/Inf or out-of-envelope value immediately fails closed.
        """
        s = SETTINGS.safety
        violations: list[str] = []

        # Fail-closed finite number verification across all interventions and predictions
        for k, v in list(interventions.items()) + list(predicted_post_metrics.items()) + list(predicted_ci95_upper.items()):
            if not isinstance(v, (int, float)) or not math.isfinite(float(v)):
                violations.append(f"Non-finite numeric state detected on '{k}' — failing closed.")
                return False, tier >= 3, violations

        post_temp = float(predicted_post_metrics.get("gpu_junc_temp_04b", 52.0))
        if not (post_temp <= s.max_gpu_junction_temp_c):
            violations.append(
                f"Thermal Ceiling Violation: predicted gpu_junc_temp_04b={post_temp:.1f}°C exceeds {s.max_gpu_junction_temp_c:.1f}°C limit."
            )

        if "gpu_clock_throttle" in interventions and interventions["gpu_clock_throttle"] < 5.0 and post_temp > 78.0:
            violations.append(
                f"DVFS Override Hazard: forcing gpu_clock_throttle={interventions['gpu_clock_throttle']}% while die temperature is {post_temp:.1f}°C risks silicon degradation."
            )

        post_flow = float(predicted_post_metrics.get("cdu_coolant_flow", 34.0))
        post_sat = float(predicted_post_metrics.get("worker_pool_sat", 54.0))
        if post_sat > 10.0 and not (post_flow >= s.min_cdu_coolant_flow_lpm):
            violations.append(
                f"Coolant Minimum Flow Violation: predicted cdu_coolant_flow={post_flow:.1f} L/min < {s.min_cdu_coolant_flow_lpm:.1f} L/min under active load."
            )

        post_pdu = float(interventions.get("grid_pdu_phase_b", predicted_post_metrics.get("grid_pdu_phase_b", 230.0)))
        if not (s.min_pdu_voltage_v <= post_pdu <= s.max_pdu_voltage_v):
            violations.append(
                f"Electrical Phase Bounds Violation: grid_pdu_phase_b={post_pdu:.1f}V outside [{s.min_pdu_voltage_v:.1f}V, {s.max_pdu_voltage_v:.1f}V]."
            )

        ci_sat = float(predicted_ci95_upper.get("worker_pool_sat", post_sat))
        if not (ci_sat <= s.max_worker_pool_saturation_pct):
            violations.append(
                f"Cluster Quorum Violation: 95% upper-bound worker_pool_sat={ci_sat:.1f}% exceeds safe serving ceiling ({s.max_worker_pool_saturation_pct:.1f}%)."
            )

        requires_commander = tier >= 3 or ("grid_pdu_phase_b" in interventions)
        return (len(violations) == 0), requires_commander, violations


SECURITY_GATE = SecurityGate()
