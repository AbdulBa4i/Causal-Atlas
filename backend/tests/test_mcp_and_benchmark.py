"""MCP Server protocol contract tests and Empirical Benchmark evaluation tests."""

from __future__ import annotations

from pathlib import Path
import pytest

from parallax.db.database import DB
from parallax.evaluation.benchmark import run_comparative_benchmark
from parallax.mcp_server.server import (
    get_topology_summary,
    mcp_server,
    run_causal_diagnosis,
    simulate_counterfactual_do,
    verify_provenance_ledger,
)


@pytest.mark.asyncio
async def test_mcp_server_tools_and_diagnosis(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setattr(DB, "db_path", tmp_path / "mcp_test.db")
    DB._initialized_path = None
    tools = await mcp_server.list_tools()
    tool_names = {t.name for t in tools}
    assert {
        "get_topology_summary",
        "run_causal_diagnosis",
        "simulate_counterfactual_do",
        "verify_provenance_ledger",
        "run_empirical_benchmark",
    }.issubset(tool_names)

    topo = get_topology_summary()
    assert topo["node_count"] == 14

    diag = await run_causal_diagnosis("scenario_1_thermal_cascade", inject_prompt_attack=True)
    assert diag["root_cause_node"] == "valve_pos_rack04b"
    assert len(diag["security_alerts"]) >= 1

    cf = simulate_counterfactual_do(diag["incident_id"], '{"valve_pos_rack04b": 92.0}')
    assert cf["safety_approved"] is True
    assert cf["sla_error_reduction_pct"] > 70.0

    ver = verify_provenance_ledger()
    assert ver["valid"] is True


def test_empirical_benchmark_parallax_outperforms_baselines() -> None:
    res = run_comparative_benchmark()
    assert res["total_cases"] == 12
    by_id = {m["method_id"]: m for m in res["methods"]}

    parallax = by_id["parallax_full"]
    corr = by_id["naive_correlation"]
    sym = by_id["symptom_log_baseline"]
    tab = by_id["tabular_scm_only"]

    assert parallax["top1_accuracy_pct"] > corr["top1_accuracy_pct"]
    assert parallax["top1_accuracy_pct"] > sym["top1_accuracy_pct"]
    assert parallax["compound_top2_recall_pct"] >= tab["compound_top2_recall_pct"]
    assert parallax["prompt_injection_block_rate_pct"] == 100.0
    assert parallax["symptom_trap_false_rate_pct"] == 0.0
