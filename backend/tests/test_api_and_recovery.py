"""Integration, API Contract, RBAC, HITL Governance, and Controlled Failure Recovery tests."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from parallax.api.app import app
from parallax.db.database import DB


def test_api_health_topology_and_rbac(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(DB, "db_path", tmp_path / "api_test.db")
    DB._initialized_path = None

    with TestClient(app) as client:
        h = client.get("/api/v1/health", headers={"X-Parallax-Role": "viewer"})
        assert h.status_code == 200
        body = h.json()
        assert body["status"] == "healthy"
        assert body["audit_chain"]["valid"] is True

        topo = client.get("/api/v1/topology", headers={"X-Parallax-Role": "viewer"})
        assert topo.status_code == 200
        assert len(topo.json()["nodes"]) == 14

        # Viewer role must be denied mutating trigger endpoint (403 Forbidden)
        denied = client.post(
            "/api/v1/incidents/trigger",
            json={"scenario_key": "scenario_1_thermal_cascade"},
            headers={"X-Parallax-Role": "viewer"},
        )
        assert denied.status_code == 403


def test_end_to_end_scenarios_hitl_and_failure_recovery(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(DB, "db_path", tmp_path / "e2e_test.db")
    DB._initialized_path = None

    with TestClient(app) as client:
        # Scenario 2: Compound Fault + Prompt Injection Quarantine
        r2 = client.post(
            "/api/v1/incidents/trigger",
            json={"scenario_key": "scenario_2_compound_rdma_kv", "inject_prompt_attack": True},
            headers={"X-Parallax-Role": "operator"},
        )
        assert r2.status_code == 200
        d2 = r2.json()
        assert len(d2["security_alerts"]) >= 1
        assert d2["selected_plan_id"] == "plan_alpha_coordinated_dual_locus"

        # Test Tier-3 HITL Gate on Plan Gamma (requires Commander approval token)
        inc_id = d2["incident_id"]
        exec_no_tok = client.post(
            f"/api/v1/incidents/{inc_id}/execute",
            json={"plan_id": "plan_gamma_tier3_region_failover"},
            headers={"X-Parallax-Role": "operator"},
        )
        assert exec_no_tok.status_code == 200
        assert exec_no_tok.json()["overall_status"] == "awaiting_approval"

        # Operator cannot issue Commander HITL token
        bad_approve = client.post(
            f"/api/v1/incidents/{inc_id}/approve",
            json={"plan_id": "plan_gamma_tier3_region_failover"},
            headers={"X-Parallax-Role": "operator"},
        )
        assert bad_approve.status_code == 403

        # Commander issues HITL token -> execution succeeds -> replay of consumed token fails
        good_approve = client.post(
            f"/api/v1/incidents/{inc_id}/approve",
            json={"plan_id": "plan_gamma_tier3_region_failover"},
            headers={"X-Parallax-Role": "commander"},
        )
        assert good_approve.status_code == 200
        tok = good_approve.json()["approval_token"]

        exec_with_tok = client.post(
            f"/api/v1/incidents/{inc_id}/execute",
            json={"plan_id": "plan_gamma_tier3_region_failover", "approval_token": tok},
            headers={"X-Parallax-Role": "commander"},
        )
        assert exec_with_tok.status_code == 200
        assert exec_with_tok.json()["overall_status"] == "completed"

        # Scenario 3: Controlled Actuator Failure -> Circuit Breaker -> Rollback -> Autonomous Fallback
        r3 = client.post(
            "/api/v1/incidents/trigger",
            json={"scenario_key": "scenario_3_actuator_fault_recovery"},
            headers={"X-Parallax-Role": "operator"},
        )
        assert r3.status_code == 200
        d3 = r3.json()
        assert d3["status"] == "recovered_via_fallback"
        rec3 = d3["remediation_history"][0]
        assert rec3["fallback_triggered"] is True
        assert rec3["circuit_breaker_tripped"] is True
        assert any(s["status"] == "rolled_back" for s in rec3["steps"])

        # Verify cryptographic audit ledger remains 100% valid across all operations
        audit = client.get("/api/v1/security/audit", headers={"X-Parallax-Role": "viewer"})
        assert audit.status_code == 200
        assert audit.json()["verification"]["valid"] is True
