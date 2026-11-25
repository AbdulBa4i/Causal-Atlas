"""Typed Pydantic v2 domain models, API contracts, agent messages, and stream schemas."""

from __future__ import annotations

import math
from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator

RoleType = Literal["viewer", "operator", "commander"]
LayerType = Literal["facility", "hardware", "compute", "service"]
SeverityType = Literal["low", "medium", "high", "critical"]


class TopologyNode(BaseModel):
    id: str
    label: str
    layer: LayerType
    unit: str
    nominal_mean: float
    nominal_std: float
    lower_bound: float
    upper_bound: float
    visual_anchor: str | None = None
    actuatable: bool = False
    description: str = ""


class TopologyEdge(BaseModel):
    source: str
    target: str
    mechanism_hint: str
    expected_sign: int = 1
    lag_steps: int = 0


class ClusterTopology(BaseModel):
    cluster_id: str
    nodes: list[TopologyNode]
    edges: list[TopologyEdge]


class TraceSpanRecord(BaseModel):
    span_id: str
    trace_id: str
    parent_span_id: str | None = None
    service: str
    node_id: str
    duration_ms: float
    status_code: str
    log_message: str
    trust_level: Literal["trusted_internal", "untrusted_external"] = "trusted_internal"
    injection_flagged: bool = False
    sanitized_message: str = ""


class HotspotROI(BaseModel):
    roi_id: str
    bbox_norm: tuple[float, float, float, float]
    centroid_norm: tuple[float, float]
    area_fraction: float
    peak_estimated_temp_c: float | None = None
    mean_intensity: float
    mapped_node_id: str
    classification: str


class VisualInspectionReport(BaseModel):
    inspection_id: str
    modality: Literal["thermal_ir", "optical_rgb"]
    asset_url: str
    image_width: int
    image_height: int
    target_node: str
    peak_temp_c: float | None = None
    baseline_temp_c: float | None = None
    anomaly_score: float = Field(ge=0.0, le=1.0)
    hotspots: list[HotspotROI]
    isotherm_levels_c: list[float] = Field(default_factory=list)
    diagnostic_notes: str


class NodeAttribution(BaseModel):
    node_id: str
    label: str
    layer: LayerType
    observed_value: float
    nominal_mean: float
    unit: str
    z_score: float
    exogenous_shock_z: float
    shapley_score: float
    granger_lead_score: float
    composite_causal_score: float
    is_symptom_trap: bool = False
    sensor_frozen: bool = False


class CausalAnalysisResult(BaseModel):
    target_sla_node: str
    top_root_cause_node: str
    co_root_nodes: list[str] = Field(default_factory=list)
    attributions: list[NodeAttribution]
    causal_path: list[str]
    structural_r2_mean: float
    computation_ms: float


class KnowledgeHit(BaseModel):
    doc_id: str
    doc_type: Literal["sop", "postmortem", "architecture"]
    title: str
    rrf_score: float
    bm25_rank: int | None = None
    vector_similarity: float
    matched_nodes: list[str]
    excerpt: str
    sha256_hash: str


class ContradictionFinding(BaseModel):
    conflict_id: str
    naive_hypothesis_node: str
    naive_claim: str
    naive_source: str
    verified_root_cause_node: str
    refutation_evidence: list[str]
    divergence_score: float = Field(ge=0.0, le=1.0)


class ContradictionReport(BaseModel):
    epistemic_uncertainty: float = Field(ge=0.0, le=1.0)
    calibrated_confidence: float = Field(ge=0.0, le=1.0)
    consensus_status: Literal["unanimous", "reconciled_conflict", "high_uncertainty"]
    modality_agreement: dict[str, float]
    conflicts: list[ContradictionFinding]
    resolution_summary: str


class RemediationStepSpec(BaseModel):
    step_order: int
    actuator: str
    action: str
    target_node: str
    parameters: dict[str, Any]
    idempotency_key_prefix: str
    reversible: bool = True
    rollback_action: str = "restore_previous_setpoint"


class CounterfactualPlan(BaseModel):
    plan_id: str
    title: str
    tier: Literal[1, 2, 3]
    interventions: dict[str, float]
    steps: list[RemediationStepSpec]
    predicted_post_metrics: dict[str, float]
    predicted_ci95_upper: dict[str, float]
    sla_error_reduction_pct: float
    latency_reduction_pct: float
    thermal_margin_gain_c: float
    risk_score: float = Field(ge=0.0, le=1.0)
    safety_approved: bool
    requires_commander_approval: bool = False
    safety_violations: list[str] = Field(default_factory=list)
    utility_score: float
    rationale: str


class AgentExecutionRecord(BaseModel):
    execution_id: str
    agent_id: str
    role_title: str
    wave: int
    status: Literal["completed", "degraded_fallback", "blocked"]
    inference_mode: Literal["ollama_gpu", "deterministic_symbolic", "hybrid_neuro_symbolic"]
    model_name: str
    latency_ms: float
    tools_invoked: list[str]
    summary: str
    structured_output: dict[str, Any]


class ExecutedStepReceipt(BaseModel):
    step_order: int
    actuator: str
    action: str
    idempotency_key: str
    status: Literal["succeeded", "failed", "rolled_back", "skipped"]
    detail: str
    duration_ms: float


class RemediationReceipt(BaseModel):
    execution_id: str
    incident_id: str
    requested_plan_id: str
    executed_plan_id: str
    approval_status: Literal["auto_approved", "commander_approved", "awaiting_commander_approval", "rejected_unsafe"]
    approved_by: str
    overall_status: Literal["completed", "recovered_via_fallback", "awaiting_approval", "blocked"]
    fallback_triggered: bool = False
    circuit_breaker_tripped: bool = False
    steps: list[ExecutedStepReceipt]
    post_execution_telemetry: dict[str, float] = Field(default_factory=dict)
    webhook_signature: str = ""
    audit_entry_hash: str = ""


class IncidentDetail(BaseModel):
    incident_id: str
    scenario_key: str
    title: str
    severity: SeverityType
    status: str
    created_at: str
    root_cause_node: str
    calibrated_confidence: float
    executive_summary: str
    security_alerts: list[str]
    telemetry_latest: dict[str, float]
    telemetry_series: dict[str, list[float]]
    timestamps: list[str]
    trace_spans: list[TraceSpanRecord]
    visual_inspections: list[VisualInspectionReport]
    causal_analysis: CausalAnalysisResult
    knowledge_hits: list[KnowledgeHit]
    contradiction_report: ContradictionReport
    agent_council_trace: list[AgentExecutionRecord]
    counterfactual_plans: list[CounterfactualPlan]
    selected_plan_id: str
    remediation_history: list[RemediationReceipt] = Field(default_factory=list)


class TriggerIncidentRequest(BaseModel):
    scenario_key: str = "scenario_1_thermal_cascade"
    inject_prompt_attack: bool = False
    auto_execute_remediation: bool = False
    simulate_actuator_failure: bool = False


class CustomIngestRequest(BaseModel):
    title: str = Field(min_length=4, max_length=160)
    severity: SeverityType = "high"
    telemetry_series: dict[str, list[float]]
    trace_spans: list[TraceSpanRecord] = Field(default_factory=list)
    thermal_active: bool = False
    valve_fault_active: bool = False

    @field_validator("telemetry_series")
    @classmethod
    def _validate_telemetry(cls, val: dict[str, list[float]]) -> dict[str, list[float]]:
        if not val:
            raise ValueError("telemetry_series cannot be empty.")
        for k, series in val.items():
            if len(series) < 20:
                raise ValueError(f"Node '{k}' requires at least 20 time steps.")
            for x in series:
                if not math.isfinite(x):
                    raise ValueError(f"Non-finite float detected in node '{k}'.")
        return val


class CounterfactualSimRequest(BaseModel):
    interventions: dict[str, float]

    @field_validator("interventions")
    @classmethod
    def _validate_interventions(cls, val: dict[str, float]) -> dict[str, float]:
        if not val:
            raise ValueError("At least one do(X := x) intervention must be specified.")
        cleaned: dict[str, float] = {}
        for k, num in val.items():
            if not isinstance(num, (int, float)) or isinstance(num, bool) or not math.isfinite(float(num)):
                raise ValueError(f"Intervention for '{k}' must be a finite numeric value.")
            if abs(float(num)) > 10000.0:
                raise ValueError(f"Intervention value {num} for '{k}' exceeds physical domain envelope.")
            cleaned[str(k)] = float(num)
        return cleaned


class ExecutePlanRequest(BaseModel):
    plan_id: str
    simulate_actuator_failure: bool = False
    approval_token: str | None = None


class ApprovePlanRequest(BaseModel):
    plan_id: str
    justification: str = "Authorized by Incident Commander after counterfactual review."


class ParallaxStreamEvent(BaseModel):
    event_id: str
    timestamp: str
    incident_id: str | None = None
    category: str
    actor: str
    severity: Literal["info", "warning", "critical", "success"] = "info"
    message: str
    payload: dict[str, Any] = Field(default_factory=dict)
