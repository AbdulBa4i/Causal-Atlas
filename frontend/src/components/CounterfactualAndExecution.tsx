import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  XCircle,
} from 'lucide-react';
import { ParallaxAPI } from '../api/client';
import type {
  ClusterTopology,
  IncidentDetail,
  RoleType,
} from '../types/parallax';

interface Props {
  topology: ClusterTopology;
  incident: IncidentDetail;
  role: RoleType;
  onIncidentUpdated: () => Promise<void>;
}

const SLIDER_NODES = [
  'valve_pos_rack04b',
  'cdu_coolant_flow',
  'optical_rx_power_04b',
  'kv_cache_evict_rate',
  'grid_pdu_phase_b',
];

export const CounterfactualAndExecution: React.FC<Props> = ({
  topology,
  incident,
  role,
  onIncidentUpdated,
}) => {
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});
  const [simResult, setSimResult] = useState<{
    predicted_post_metrics: Record<string, number>;
    sla_error_reduction_pct: number;
    safety_approved: boolean;
    safety_violations: string[];
  } | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  const [simulateFault, setSimulateFault] = useState(false);
  const [approvalTokens, setApprovalTokens] = useState<Record<string, string>>({});
  const [execBusy, setExecBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const init: Record<string, number> = {};
    for (const nid of SLIDER_NODES) {
      if (incident.telemetry_latest[nid] !== undefined) {
        init[nid] = incident.telemetry_latest[nid];
      }
    }
    setSliderValues(init);
    setSimResult(null);
    setActionError(null);
  }, [incident.incident_id]);

  const runSandboxDo = async () => {
    setSimBusy(true);
    setActionError(null);
    try {
      const res = await ParallaxAPI.simulateCounterfactual(
        incident.incident_id,
        sliderValues,
        role
      );
      setSimResult(res);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setSimBusy(false);
    }
  };

  const handleIssueApproval = async (planId: string) => {
    setActionError(null);
    try {
      const res = await ParallaxAPI.approvePlan(
        incident.incident_id,
        planId,
        'Commander verified counterfactual blast radius & STS phase sync.',
        role
      );
      setApprovalTokens((prev) => ({ ...prev, [planId]: res.approval_token }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExecutePlan = async (planId: string) => {
    setExecBusy(planId);
    setActionError(null);
    try {
      await ParallaxAPI.executePlan(
        incident.incident_id,
        {
          plan_id: planId,
          simulate_actuator_failure: simulateFault,
          approval_token: approvalTokens[planId] || null,
        },
        role
      );
      await onIncidentUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setExecBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Candidate Counterfactual Plans & Self-Healing Trigger */}
      <div className="bg-[#0B0F17] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 bg-[#0F1520] border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Counterfactual Remediation Plans & Self-Healing Executor
            </h2>
          </div>

          <label className="flex items-center gap-2 text-[11px] text-amber-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={simulateFault}
              onChange={(e) => setSimulateFault(e.target.checked)}
              className="rounded border-slate-600 bg-slate-900 text-amber-500 focus:ring-0"
            />
            <span>Inject Controlled Actuator Seizure (Test Rollback + Failover)</span>
          </label>
        </div>

        {actionError && (
          <div className="mx-4 mt-3 px-3 py-2 rounded bg-rose-950/60 border border-rose-700 text-xs text-rose-200">
            RBAC / Execution Guard: {actionError}
          </div>
        )}

        <div className="p-4 space-y-3">
          {incident.counterfactual_plans.map((plan) => {
            const isSelected = plan.plan_id === incident.selected_plan_id;
            const token = approvalTokens[plan.plan_id];

            return (
              <div
                key={plan.plan_id}
                className={`rounded-md border p-3 space-y-2 transition ${
                  !plan.safety_approved
                    ? 'bg-rose-950/15 border-rose-800/60'
                    : isSelected
                    ? 'bg-cyan-950/20 border-cyan-600/60'
                    : 'bg-[#090D15] border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-100">{plan.title}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                        TIER-{plan.tier}
                      </span>
                      {plan.safety_approved ? (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> SYMBOLIC SAFETY VERIFIED
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-700 text-rose-300 inline-flex items-center gap-1">
                          <XCircle className="w-3 h-3" /> HARD-BLOCKED BY INVARIANT
                        </span>
                      )}
                      {plan.requires_commander_approval && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-700 text-amber-300 inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" /> COMMANDER HITL GATE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">{plan.rationale}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {plan.requires_commander_approval && !token && (
                      <button
                        type="button"
                        onClick={() => handleIssueApproval(plan.plan_id)}
                        className="px-2.5 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-[11px] font-medium text-amber-200 flex items-center gap-1"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Grant Commander Token
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={execBusy !== null}
                      onClick={() => handleExecutePlan(plan.plan_id)}
                      className={`px-3 py-1.5 rounded text-[11px] font-semibold flex items-center gap-1.5 border transition ${
                        plan.safety_approved
                          ? 'bg-cyan-500/20 hover:bg-cyan-500/35 border-cyan-500/50 text-cyan-200'
                          : 'bg-rose-950/40 hover:bg-rose-950/60 border-rose-800 text-rose-300'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      {execBusy === plan.plan_id
                        ? 'Executing...'
                        : plan.safety_approved
                        ? 'Execute Workflow'
                        : 'Test Safety Block'}
                    </button>
                  </div>
                </div>

                {/* Counterfactual Predicted Impact Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono pt-1">
                  <div className="bg-slate-950/70 border border-slate-800/80 rounded px-2.5 py-1.5">
                    <span className="text-slate-500 block text-[10px]">SLA Breach Δ</span>
                    <span className="text-emerald-400 font-semibold">
                      -{plan.sla_error_reduction_pct}% (→ {plan.predicted_post_metrics.sla_error_rate}%)
                    </span>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800/80 rounded px-2.5 py-1.5">
                    <span className="text-slate-500 block text-[10px]">Gateway P99</span>
                    <span className="text-cyan-300 font-semibold">
                      {plan.predicted_post_metrics.gateway_p99_lat} ms (-{plan.latency_reduction_pct}%)
                    </span>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800/80 rounded px-2.5 py-1.5">
                    <span className="text-slate-500 block text-[10px]">Post GPU Temp</span>
                    <span className="text-slate-200 font-semibold">
                      {plan.predicted_post_metrics.gpu_junc_temp_04b}°C
                    </span>
                  </div>
                  <div className="bg-slate-950/70 border border-slate-800/80 rounded px-2.5 py-1.5">
                    <span className="text-slate-500 block text-[10px]">do() Setpoints</span>
                    <span className="text-slate-300 truncate block">
                      {Object.entries(plan.interventions)
                        .map(([k, v]) => `${k.split('_')[0]}=${v}`)
                        .join(', ')}
                    </span>
                  </div>
                </div>

                {token && (
                  <div className="text-[11px] font-mono text-emerald-300 bg-emerald-950/30 border border-emerald-800/60 rounded px-2.5 py-1">
                    ✓ Commander Approval Token Ready: {token}
                  </div>
                )}

                {plan.safety_violations.length > 0 && (
                  <div className="text-[11px] font-mono text-rose-300 space-y-0.5 pt-0.5">
                    {plan.safety_violations.map((v, idx) => (
                      <div key={idx}>✗ {v}</div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* Remediation Execution Receipts (Including Scenario 3 Rollback & Fallback) */}
          {incident.remediation_history.length > 0 && (
            <div className="pt-2 space-y-2.5 border-t border-slate-800">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Transactional Self-Healing Execution Receipts ({incident.remediation_history.length})
              </div>
              {incident.remediation_history.map((rec) => (
                <div
                  key={rec.execution_id}
                  className="bg-[#080C14] border border-slate-700/80 rounded p-3 space-y-2 text-[11px]"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-mono font-semibold uppercase text-[10px] ${
                          rec.overall_status === 'completed' ||
                          rec.overall_status === 'recovered_via_fallback'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-600/50'
                            : rec.overall_status === 'awaiting_approval'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-600/50'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-600/50'
                        }`}
                      >
                        {rec.overall_status}
                      </span>
                      <span className="font-mono text-slate-300">
                        Plan: {rec.executed_plan_id}
                      </span>
                      {rec.fallback_triggered && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40 font-mono text-[10px] inline-flex items-center gap-1">
                          <RotateCcw className="w-3 h-3" /> CIRCUIT BREAKER + ROLLBACK + FAILOVER
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">
                      Audit SHA-256: {rec.audit_entry_hash.slice(0, 18)}…
                    </span>
                  </div>

                  {rec.steps.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {rec.steps.map((st) => (
                        <div
                          key={`${rec.execution_id}_${st.step_order}`}
                          className="flex items-start justify-between gap-2 font-mono text-[10.5px] bg-slate-950/80 px-2.5 py-1.5 rounded border border-slate-800/80"
                        >
                          <div className="space-y-0.5">
                            <span
                              className={
                                st.status === 'succeeded'
                                  ? 'text-emerald-400 font-semibold'
                                  : st.status === 'failed'
                                  ? 'text-rose-400 font-semibold'
                                  : 'text-amber-300 font-semibold'
                              }
                            >
                              [{st.step_order}. {st.status.toUpperCase()}] {st.actuator}.{st.action}
                            </span>
                            <div className="text-slate-400">{st.detail}</div>
                          </div>
                          <span className="text-slate-500 shrink-0">{st.duration_ms}ms</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Pearl do(X := x) Digital Twin Sandbox */}
      <div className="bg-[#0B0F17] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 bg-[#0F1520] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Interactive Pearl do(X := x) Digital Twin Sandbox
            </h2>
          </div>
          <button
            type="button"
            disabled={simBusy}
            onClick={runSandboxDo}
            className="px-3 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-500/50 text-xs font-semibold text-cyan-200 transition"
          >
            {simBusy ? 'Simulating 64 Rollouts...' : 'Simulate do(X) Intervention'}
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="space-y-2.5">
            {SLIDER_NODES.map((nid) => {
              const meta = topology.nodes.find((n) => n.id === nid);
              if (!meta) return null;
              const min = nid === 'grid_pdu_phase_b' ? 200 : meta.lower_bound;
              const max = meta.upper_bound;
              const step = nid === 'optical_rx_power_04b' ? 0.2 : 1;
              const val = sliderValues[nid] ?? meta.nominal_mean;

              return (
                <div key={nid} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-300 font-medium">{meta.label}</span>
                    <span className="font-mono text-cyan-300">
                      do({nid}) = {val} {meta.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={val}
                    onChange={(e) =>
                      setSliderValues((prev) => ({
                        ...prev,
                        [nid]: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                  />
                </div>
              );
            })}
          </div>

          <div className="bg-[#080C14] border border-slate-800 rounded p-3 space-y-2.5 h-full flex flex-col justify-center">
            {simResult ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Counterfactual Twin Projection (64 MC Worlds)
                  </span>
                  {simResult.safety_approved ? (
                    <span className="text-[10px] font-mono text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> SAFE
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono text-rose-400 inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> UNSAFE INVARIANT
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 rounded bg-slate-950 border border-slate-800">
                    <div className="text-[10px] text-slate-500">Predicted SLA Breach</div>
                    <div className="text-emerald-400 font-bold">
                      {simResult.predicted_post_metrics.sla_error_rate}% (-{simResult.sla_error_reduction_pct}%)
                    </div>
                  </div>
                  <div className="p-2 rounded bg-slate-950 border border-slate-800">
                    <div className="text-[10px] text-slate-500">Predicted Gateway P99</div>
                    <div className="text-cyan-300 font-bold">
                      {simResult.predicted_post_metrics.gateway_p99_lat} ms
                    </div>
                  </div>
                  <div className="p-2 rounded bg-slate-950 border border-slate-800">
                    <div className="text-[10px] text-slate-500">Blade-04B Die Temp</div>
                    <div className="text-slate-200 font-bold">
                      {simResult.predicted_post_metrics.gpu_junc_temp_04b}°C
                    </div>
                  </div>
                  <div className="p-2 rounded bg-slate-950 border border-slate-800">
                    <div className="text-[10px] text-slate-500">Worker Pool Util</div>
                    <div className="text-slate-200 font-bold">
                      {simResult.predicted_post_metrics.worker_pool_sat}%
                    </div>
                  </div>
                </div>
                {simResult.safety_violations.map((v, i) => (
                  <div key={i} className="text-[10.5px] font-mono text-rose-300">
                    ✗ {v}
                  </div>
                ))}
              </>
            ) : (
              <div className="text-center text-xs text-slate-400 py-6 space-y-1">
                <p className="font-medium text-slate-300">Adjust Physical & Compute Setpoints</p>
                <p className="text-[11px]">
                  Click “Simulate do(X) Intervention” to sever incoming causal edges and project downstream SLAs & temperatures before touching hardware.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
