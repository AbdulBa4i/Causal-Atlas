import type {
  AuditLedgerResponse,
  BenchmarkResponse,
  ClusterTopology,
  HealthStatus,
  IncidentDetail,
  KnowledgeHit,
  RemediationReceipt,
  RoleType,
  TrajectoryBand,
} from '../types/parallax';

const API_BASE = import.meta.env.VITE_API_BASE || '';

async function apiFetch<T>(
  path: string,
  role: RoleType,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Parallax-Role': role,
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const ParallaxAPI = {
  assetUrl: (url: string) => `${API_BASE}${url}`,
  streamUrl: () => `${API_BASE}/api/v1/events/stream`,

  getHealth: (role: RoleType) => apiFetch<HealthStatus>('/api/v1/health', role),
  getTopology: (role: RoleType) => apiFetch<ClusterTopology>('/api/v1/topology', role),
  getScenarios: (role: RoleType) =>
    apiFetch<Array<{ scenario_key: string; title: string; severity: string; description: string }>>(
      '/api/v1/scenarios',
      role
    ),
  listIncidents: (role: RoleType) =>
    apiFetch<
      Array<{
        incident_id: string;
        scenario_key: string;
        title: string;
        severity: string;
        status: string;
        created_at: string;
        root_cause_node: string;
        calibrated_confidence: number;
      }>
    >('/api/v1/incidents', role),
  getIncident: (incidentId: string, role: RoleType) =>
    apiFetch<IncidentDetail>(`/api/v1/incidents/${incidentId}`, role),

  triggerIncident: (
    payload: {
      scenario_key: string;
      inject_prompt_attack?: boolean;
      auto_execute_remediation?: boolean;
      simulate_actuator_failure?: boolean;
    },
    role: RoleType
  ) =>
    apiFetch<IncidentDetail>('/api/v1/incidents/trigger', role, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  simulateCounterfactual: (
    incidentId: string,
    interventions: Record<string, number>,
    role: RoleType,
    horizonSteps = 24
  ) =>
    apiFetch<{
      incident_id: string;
      interventions: Record<string, number>;
      observed_baseline: Record<string, number>;
      predicted_post_metrics: Record<string, number>;
      predicted_ci95_upper: Record<string, number>;
      recovery_trajectories: Record<string, TrajectoryBand>;
      sla_error_reduction_pct: number;
      safety_approved: boolean;
      requires_commander_approval: boolean;
      safety_violations: string[];
    }>(`/api/v1/incidents/${incidentId}/counterfactual`, role, {
      method: 'POST',
      body: JSON.stringify({ interventions, horizon_steps: horizonSteps }),
    }),

  approvePlan: (incidentId: string, planId: string, justification: string, role: RoleType) =>
    apiFetch<{ approval_token: string; audit_entry_hash: string }>(
      `/api/v1/incidents/${incidentId}/approve`,
      role,
      {
        method: 'POST',
        body: JSON.stringify({ plan_id: planId, justification }),
      }
    ),

  executePlan: (
    incidentId: string,
    payload: {
      plan_id: string;
      simulate_actuator_failure?: boolean;
      approval_token?: string | null;
    },
    role: RoleType
  ) =>
    apiFetch<RemediationReceipt>(`/api/v1/incidents/${incidentId}/execute`, role, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  searchKnowledge: (query: string, role: RoleType) =>
    apiFetch<KnowledgeHit[]>(
      `/api/v1/knowledge/search?q=${encodeURIComponent(query)}&top_k=4`,
      role
    ),

  getAuditLedger: (role: RoleType) =>
    apiFetch<AuditLedgerResponse>('/api/v1/security/audit?limit=40', role),

  testFirewall: (payload: string, role: RoleType) =>
    apiFetch<{
      original_length: number;
      blocked: boolean;
      matched_rules: string[];
      sanitized_output: string;
    }>('/api/v1/security/test-firewall', role, {
      method: 'POST',
      body: JSON.stringify({ payload }),
    }),

  runBenchmarks: (role: RoleType) =>
    apiFetch<BenchmarkResponse>('/api/v1/benchmarks/run', role, { method: 'POST' }),
};
