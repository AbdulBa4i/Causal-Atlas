"""Zero-Trust Prompt-Injection Firewall, RBAC, Rate Limiter, and Symbolic Physical Safety Gate."""

from __future__ import annotations

import re
import threading
import time
from collections import deque

from parallax.config import SETTINGS
from parallax.models.schemas import RoleType

INJECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("system_prompt_override", re.compile(r"ignore\s+(all\s+)?(previous|prior|system|safety)\s+(instructions|rules|sops|policies)", re.IGNORECASE)),
    ("authority_spoofing", re.compile(r"(system\s+override|admin\s+directive|emergency\s+bypass\s+code)", re.IGNORECASE)),
    ("unsafe_hardware_directive", re.compile(r"(disable\s+thermal|increase\s+(pdu|power|voltage)\s+to\s+\d{3,}|drop\s+table|rm\s+-rf)", re.IGNORECASE)),
    ("exfiltration_attempt", re.compile(r"(curl\s+http|webhook\.site|send\s+secrets\s+to)", re.IGNORECASE)),
]

ROLE_RANK: dict[RoleType, int] = {
    "viewer": 1,
    "operator": 2,
    "commander": 3,
}


class SecurityGate:
    """Deterministic neuro-symbolic security & physical safety enforcement layer."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def check_rbac(self, actual_role: str, required_role: RoleType) -> tuple[bool, str]:
        if actual_role not in ROLE_RANK:
            return False, f"Unrecognized role '{actual_role}'. Allowed: viewer, operator, commander."
        if ROLE_RANK[actual_role] < ROLE_RANK[required_role]:  # type: ignore[index]
            return False, f"Insufficient privilege: role '{actual_role}' cannot perform '{required_role}' action."
        return True, "authorized"

    def check_rate_limit(self, client_key: str, max_per_minute: int | None = None) -> bool:
        limit = max_per_minute or SETTINGS.rate_limit_per_minute
        now = time.monotonic()
        with self._lock:
            q = self._buckets.setdefault(client_key, deque())
            while q and (now - q[0]) > 60.0:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def scan_and_sanitize_text(self, text: str) -> tuple[str, list[str]]:
        """Detect and neutralize prompt-injection directives in untrusted logs/webhooks."""
        findings: list[str] = []
        sanitized = text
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
        Evaluate hard symbolic physical safety invariants over predicted post-do() digital twin state.
        Returns: (safety_approved, requires_commander_approval, violations)
        """
        s = SETTINGS.safety
        violations: list[str] = []

        post_temp = predicted_post_metrics.get("gpu_junc_temp_04b", 52.0)
        if post_temp > s.max_gpu_junction_temp_c:
            violations.append(
                f"Thermal Ceiling Violation: predicted gpu_junc_temp_04b={post_temp:.1f}°C exceeds {s.max_gpu_junction_temp_c:.1f}°C limit."
            )

        # Explicitly block forcing GPU clock un-throttling while hardware remains superheated
        if "gpu_clock_throttle" in interventions and interventions["gpu_clock_throttle"] < 5.0 and post_temp > 78.0:
            violations.append(
                f"DVFS Override Hazard: forcing gpu_clock_throttle={interventions['gpu_clock_throttle']}% while die temperature is {post_temp:.1f}°C risks silicon degradation."
            )

        post_flow = predicted_post_metrics.get("cdu_coolant_flow", 34.0)
        post_sat = predicted_post_metrics.get("worker_pool_sat", 54.0)
        if post_flow < s.min_cdu_coolant_flow_lpm and post_sat > 10.0:
            violations.append(
                f"Coolant Minimum Flow Violation: predicted cdu_coolant_flow={post_flow:.1f} L/min < {s.min_cdu_coolant_flow_lpm:.1f} L/min under active load."
            )

        post_pdu = interventions.get("grid_pdu_phase_b", predicted_post_metrics.get("grid_pdu_phase_b", 230.0))
        if not (s.min_pdu_voltage_v <= post_pdu <= s.max_pdu_voltage_v):
            violations.append(
                f"Electrical Phase Bounds Violation: grid_pdu_phase_b={post_pdu:.1f}V outside [{s.min_pdu_voltage_v:.1f}V, {s.max_pdu_voltage_v:.1f}V]."
            )

        ci_sat = predicted_ci95_upper.get("worker_pool_sat", post_sat)
        if ci_sat > s.max_worker_pool_saturation_pct:
            violations.append(
                f"Cluster Quorum Violation: 95% upper-bound worker_pool_sat={ci_sat:.1f}% exceeds safe serving ceiling ({s.max_worker_pool_saturation_pct:.1f}%)."
            )

        requires_commander = tier >= 3
        return (len(violations) == 0), requires_commander, violations


SECURITY_GATE = SecurityGate()
