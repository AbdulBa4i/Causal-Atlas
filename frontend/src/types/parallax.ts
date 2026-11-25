export type RoleType = 'viewer' | 'operator' | 'commander';
export type LayerType = 'facility' | 'hardware' | 'compute' | 'service';
export type WorkspaceTab =
  | 'topology'
  | 'analytics'
  | 'vision'
  | 'council'
  | 'twin'
  | 'governance';

export interface TopologyNode {
  id: string;
  label: string;
  layer: LayerType;
  unit: string;
  nominal_mean: number;
  nominal_std: number;
  lower_bound: number;
  upper_bound: number;
  visual_anchor: string | null;
  actuatable: boolean;
  description: string;
}

export interface TopologyEdge {
  source: string;
  target: string;
  mechanism_hint: string;
  expected_sign: number;
  lag_steps: number;
}

export interface ClusterTopology {
  cluster_id: string;
  nodes: TopologyNode[];
  edges: TopologyEdge[];
}

export interface TraceSpanRecord {
  span_id: string;
  trace_id: string;
  parent_span_id: string | null;
  service: string;
  node_id: string;
  duration_ms: number;
  status_code: string;
  log_message: string;
  trust_level: string;
  injection_flagged: boolean;
  sanitized_message: string;
}

export interface HotspotROI {
  roi_id: string;
  bbox_norm: [number, number, number, number];
  centroid_norm: [number, number];
  area_fraction: number;
  peak_estimated_temp_c: number | null;
  mean_intensity: number;
  mapped_node_id: string;
  classification: string;
}

export interface ThermalHistogramBin {
  bin_start_c: number;
  bin_end_c: number;
  pixel_pct: number;
}

export interface VisualInspectionReport {
  inspection_id: string;
  modality: 'thermal_ir' | 'optical_rgb';
  asset_url: string;
  image_width: number;
  image_height: number;
  target_node: string;
  peak_temp_c: number | null;
  baseline_temp_c: number | null;
  anomaly_score: number;
  hotspots: HotspotROI[];
  isotherm_levels_c: number[];
  temp_grid_c: number[][];
  temp_histogram: ThermalHistogramBin[];
  diagnostic_notes: string;
}

export interface NodeAttribution {
  node_id: string;
  label: string;
  layer: LayerType;
  observed_value: number;
  nominal_mean: number;
  unit: string;
  z_score: number;
  exogenous_shock_z: number;
  shapley_score: number;
  granger_lead_score: number;
  composite_causal_score: number;
  is_symptom_trap: boolean;
  sensor_frozen: boolean;
}

export interface EdgeDiagnosticInfo {
  source: string;
  target: string;
  mechanism_hint: string;
  target_r2: number;
  pc_partial_corr: number;
  granger_peak_lag: number;
  granger_strength: number;
  verified_by_discovery: boolean;
}

export interface StructureDiscoveryReport {
  method: string;
  edge_precision: number;
  edge_recall: number;
  structural_f1: number;
  total_prior_edges: number;
  verified_edge_count: number;
  edge_diagnostics: EdgeDiagnosticInfo[];
  granger_lag_matrix: Record<string, number[]>;
}

export interface CausalAnalysisResult {
  target_sla_node: string;
  top_root_cause_node: string;
  co_root_nodes: string[];
  attributions: NodeAttribution[];
  causal_path: string[];
  all_active_edges: Array<[string, string]>;
  structural_r2_mean: number;
  computation_ms: number;
  structure_discovery: StructureDiscoveryReport | null;
}

export interface KnowledgeHit {
  doc_id: string;
  doc_type: 'sop' | 'postmortem' | 'architecture';
  title: string;
  rrf_score: number;
  bm25_rank: number | null;
  vector_similarity: number;
  matched_nodes: string[];
  excerpt: string;
  sha256_hash: string;
}

export interface ContradictionFinding {
  conflict_id: string;
  naive_hypothesis_node: string;
  naive_claim: string;
  naive_source: string;
  verified_root_cause_node: string;
  refutation_evidence: string[];
  divergence_score: number;
}

export interface ContradictionReport {
  epistemic_uncertainty: number;
  calibrated_confidence: number;
  consensus_status: string;
  modality_agreement: Record<string, number>;
  conflicts: ContradictionFinding[];
  resolution_summary: string;
}

export interface RemediationStepSpec {
  step_order: number;
  actuator: string;
  action: string;
  target_node: string;
  parameters: Record<string, unknown>;
  idempotency_key_prefix: string;
  reversible: boolean;
  rollback_action: string;
}

export interface TrajectoryBand {
  mean: number[];
  ci05: number[];
  ci95: number[];
}

export interface CounterfactualPlan {
  plan_id: string;
  title: string;
  tier: 1 | 2 | 3;
  interventions: Record<string, number>;
  steps: RemediationStepSpec[];
  predicted_post_metrics: Record<string, number>;
  predicted_ci95_upper: Record<string, number>;
  recovery_trajectories: Record<string, TrajectoryBand>;
  sla_error_reduction_pct: number;
  latency_reduction_pct: number;
  thermal_margin_gain_c: number;
  risk_score: number;
  safety_approved: boolean;
  requires_commander_approval: boolean;
  safety_violations: string[];
  utility_score: number;
  rationale: string;
}

export interface AgentExecutionRecord {
  execution_id: string;
  agent_id: string;
  role_title: string;
  wave: number;
  started_offset_ms: number;
  status: string;
  inference_mode: string;
  model_name: string;
  latency_ms: number;
  tools_invoked: string[];
  summary: string;
  structured_output: Record<string, unknown>;
}

export interface ExecutedStepReceipt {
  step_order: number;
  actuator: string;
  action: string;
  idempotency_key: string;
  status: 'succeeded' | 'failed' | 'rolled_back' | 'skipped';
  detail: string;
  duration_ms: number;
}

export interface RemediationReceipt {
  execution_id: string;
  incident_id: string;
  requested_plan_id: string;
  executed_plan_id: string;
  approval_status: string;
  approved_by: string;
  overall_status: string;
  fallback_triggered: boolean;
  circuit_breaker_tripped: boolean;
  steps: ExecutedStepReceipt[];
  post_execution_telemetry: Record<string, number>;
  webhook_signature: string;
  audit_entry_hash: string;
}

export interface IncidentDetail {
  incident_id: string;
  scenario_key: string;
  title: string;
  severity: string;
  status: string;
  created_at: string;
  root_cause_node: string;
  calibrated_confidence: number;
  executive_summary: string;
  security_alerts: string[];
  telemetry_latest: Record<string, number>;
  telemetry_series: Record<string, number[]>;
  timestamps: string[];
  trace_spans: TraceSpanRecord[];
  visual_inspections: VisualInspectionReport[];
  causal_analysis: CausalAnalysisResult;
  knowledge_hits: KnowledgeHit[];
  contradiction_report: ContradictionReport;
  agent_council_trace: AgentExecutionRecord[];
  counterfactual_plans: CounterfactualPlan[];
  selected_plan_id: string;
  remediation_history: RemediationReceipt[];
}

export interface ParallaxStreamEvent {
  event_id: string;
  timestamp: string;
  incident_id: string | null;
  category: string;
  actor: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  message: string;
  payload: Record<string, unknown>;
}

export interface HealthStatus {
  status: string;
  app: string;
  version: string;
  cluster_id: string;
  sqlite_wal_active: boolean;
  ollama_gpu: {
    reachable: boolean;
    model: string;
    circuit_open?: boolean;
  };
  sse_subscribers: number;
  audit_chain: {
    valid: boolean;
    checked_entries: number;
    head_hash: string;
    reason: string;
  };
}

export interface AuditLedgerResponse {
  verification: {
    valid: boolean;
    checked_entries: number;
    head_hash: string;
    reason: string;
  };
  entries: Array<{
    seq: number;
    timestamp: string;
    event_type: string;
    actor: string;
    incident_id: string | null;
    payload: Record<string, unknown>;
    prev_hash: string;
    entry_hash: string;
  }>;
}

export interface BenchmarkResponse {
  total_cases: number;
  structural_r2_mean: number;
  total_benchmark_wall_ms: number;
  methods: Array<{
    method_id: string;
    method_label: string;
    top1_accuracy_pct: number;
    compound_top2_recall_pct: number;
    symptom_trap_false_rate_pct: number;
    prompt_injection_block_rate_pct: number;
    mean_latency_ms: number;
  }>;
  cases: Array<{
    case_id: string;
    name: string;
    ground_truth: string[];
    naive_correlation_top1: string;
    symptom_baseline_top1: string;
    tabular_scm_top1: string;
    parallax_top2: string[];
    parallax_correct: boolean;
  }>;
}
