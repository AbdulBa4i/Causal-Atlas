"""Official Model Context Protocol (MCP v2.3) Server exposing PARALLAX Causal & Digital Twin Tools."""

from __future__ import annotations

import json
from typing import Any

from mcp.server import MCPServer

from parallax.core.knowledge_store import KNOWLEDGE_STORE
from parallax.core.topology import get_cluster_topology
from parallax.db.database import DB
from parallax.db.ledger import LEDGER
from parallax.evaluation.benchmark import run_comparative_benchmark
from parallax.execution.scenarios import INCIDENT_SERVICE
from parallax.models.schemas import TriggerIncidentRequest

mcp_server = MCPServer(
    "parallax-causal-twin",
    instructions=(
        "PARALLAX Neuro-Symbolic Multimodal Causal Digital Twin Server. "
        "Use these tools to inspect cluster topology, run multimodal root-cause attribution, "
        "simulate Pearl do(X := x) counterfactual interventions, and verify cryptographic audit chains."
    ),
)


@mcp_server.resource("parallax://topology/cluster-titan-west")
def resource_cluster_topology() -> str:
    """Return the 14-node Cyber-Physical DAG specification for Cluster-Titan-West."""
    return get_cluster_topology().model_dump_json(indent=2)


@mcp_server.tool()
def get_topology_summary() -> dict[str, Any]:
    """List all 14 cyber-physical DAG nodes, layers, safety bounds, and causal edges."""
    topo = get_cluster_topology()
    return {
        "cluster_id": topo.cluster_id,
        "node_count": len(topo.nodes),
        "edge_count": len(topo.edges),
        "nodes": [n.model_dump() for n in topo.nodes],
        "edges": [e.model_dump() for e in topo.edges],
    }


@mcp_server.tool()
async def run_causal_diagnosis(
    scenario_key: str = "scenario_1_thermal_cascade",
    inject_prompt_attack: bool = False,
) -> dict[str, Any]:
    """
    Execute a full multimodal neuro-symbolic root-cause investigation and return
    Shapley attributions, visual anomaly findings, contradictions, and verified counterfactual plans.
    """
    DB.initialize()
    KNOWLEDGE_STORE.ensure_seeded()
    detail = await INCIDENT_SERVICE.trigger_incident(
        TriggerIncidentRequest(
            scenario_key=scenario_key,
            inject_prompt_attack=inject_prompt_attack,
        ),
        actor_role="operator",
        use_live_llm=False,
    )
    return {
        "incident_id": detail.incident_id,
        "root_cause_node": detail.root_cause_node,
        "calibrated_confidence": detail.calibrated_confidence,
        "causal_path": detail.causal_analysis.causal_path,
        "top_attributions": [a.model_dump() for a in detail.causal_analysis.attributions[:4]],
        "contradictions_resolved": len(detail.contradiction_report.conflicts),
        "security_alerts": detail.security_alerts,
        "recommended_plan": detail.counterfactual_plans[0].model_dump(),
    }


@mcp_server.tool()
def simulate_counterfactual_do(incident_id: str, interventions_json: str) -> dict[str, Any]:
    """
    Execute a Pearl do(X := x) counterfactual intervention on an investigated incident's fitted Digital Twin.
    Pass `interventions_json` as a JSON object mapping node_id to target float value, e.g. '{"valve_pos_rack04b": 92.0}'.
    """
    interventions = {str(k): float(v) for k, v in json.loads(interventions_json).items()}
    return INCIDENT_SERVICE.simulate_custom_counterfactual(incident_id, interventions)


@mcp_server.tool()
def verify_provenance_ledger() -> dict[str, Any]:
    """Cryptographically verify every SHA-256 hash link in the PARALLAX audit ledger."""
    DB.initialize()
    return LEDGER.verify_chain()


@mcp_server.tool()
def run_empirical_benchmark() -> dict[str, Any]:
    """Run the 12-case comparative benchmark across Correlation, Symptom-Log, Tabular-SCM, and PARALLAX."""
    return run_comparative_benchmark()


if __name__ == "__main__":
    mcp_server.run()
