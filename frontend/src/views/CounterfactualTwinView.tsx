import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  KeyRound,
  Lock,
  Pin,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  TrendingDown,
  XCircle,
} from 'lucide-react';
import { ParallaxAPI } from '../api/client';
import type {
  ClusterTopology,
  IncidentDetail,
  RoleType,
  TrajectoryBand,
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

const TRACKED_METRICS = [
  { id: 'sla_error_rate', label: 'SLA Breach (%)', unit: '%' },
  { id: 'gateway_p99_lat', label: 'Gateway P99 (ms)', unit: 'ms' },
  { id: 'gpu_junc_temp_04b', label: 'GPU Die Temp (°C)', unit: '°C' },
  { id: 'cdu_coolant_flow', label: 'CDU Flow (L/min)', unit: 'L/min' },
  { id: 'worker_pool_sat', label: 'Worker Pool (%)', unit: '%' },
];

export const CounterfactualTwinView: React.FC<Props> = ({
  topology,
  incident,
  role,
  onIncidentUpdated,
}) => {
  const [activeMetric, setActiveMetric] = useState('sla_error_rate');
  const [previewPlanId, setPreviewPlanId] = useState(incident.selected_plan_id);
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});
  const [pinnedNodes, setPinnedNodes] = useState<Record<string, boolean>>({});
  const [customSim, setCustomSim] = useState<{
    predicted_post_metrics: Record<string, number>;
    recovery_trajectories: Record<string, TrajectoryBand>;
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
    const defaultPins: Record<string, boolean> = {};
    if (SLIDER_NODES.includes(incident.root_cause_node)) {
      const meta = topology.nodes.find((n) => n.id === incident.root_cause_node);
      if (meta) {
        init[incident.root_cause_node] = meta.nominal_mean;
        defaultPins[incident.root_cause_node] = true;
      }
    }
    setSliderValues(init);
    setPinnedNodes(defaultPins);
    setPreviewPlanId(incident.selected_plan_id);
    setCustomSim(null);
    setApprovalTokens({});
    setSimulateFault(false);
    setActionError(null);
  }, [incident.incident_id, incident.root_cause_node, incident.selected_plan_id, topology.nodes]);

  const activePlan =
    incident.counterfactual_plans.find((p) => p.plan_id === previewPlanId) ||
    incident.counterfactual_plans[0];

  const activeTraj: TrajectoryBand | undefined =
    customSim?.recovery_trajectories?.[activeMetric] ||
    activePlan?.recovery_trajectories?.[activeMetric];

  const histTail = (incident.telemetry_series[activeMetric] || []).slice(-20);

  // Build stitched Observed -> Pearl do(X) 95% CI Ribbon Trajectory SVG
  const forecastGeom = useMemo(() => {
    if (!activeTraj || histTail.length < 2) return null;
    const w = 680;
    const h = 210;
    const padL = 42;
    const padR = 16;
    const padT = 18;
    const padB = 26;

    const allVals = [...histTail, ...activeTraj.ci05, ...activeTraj.ci95];
    const minV = Math.min(...allVals);
    const maxV = Math.max(...allVals);
    const span = Math.max(maxV - minV, 1e-3);
    const totalPts = histTail.length + activeTraj.mean.length;

    const toX = (i: number) => padL + (i / (totalPts - 1)) * (w - padL - padR);
    const toY = (v: number) => padT + (1 - (v - minV) / span) * (h - padT - padB);

    const histPath = histTail
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`)
      .join(' ');

    const splitIdx = histTail.length - 1;
    const splitX = toX(splitIdx);
    const lastHistV = histTail[splitIdx];

    const meanPts = [
      { x: splitX, y: toY(lastHistV) },
      ...activeTraj.mean.map((v, i) => ({ x: toX(histTail.length + i), y: toY(v) })),
    ];
    const meanPath = meanPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');

    const upperPts = [
      `${splitX.toFixed(1)},${toY(lastHistV).toFixed(1)}`,
      ...activeTraj.ci95.map((v, i) => `${toX(histTail.length + i).toFixed(1)},${toY(v).toFixed(1)}`),
    ];
    const lowerPts = [
      ...activeTraj.ci05
        .map((v, i) => `${toX(histTail.length + i).toFixed(1)},${toY(v).toFixed(1)}`)
        .reverse(),
      `${splitX.toFixed(1)},${toY(lastHistV).toFixed(1)}`,
    ];
    const ribbonPolygon = [...upperPts, ...lowerPts].join(' ');

    return { w, h, padL, padR, padT, padB, minV, maxV, splitX, histPath, meanPath, ribbonPolygon };
  }, [activeTraj, histTail]);

  const runSandboxDo = async () => {
    const payload: Record<string, number> = {};
    for (const nid of SLIDER_NODES) {
      if (pinnedNodes[nid] && sliderValues[nid] !== undefined) {
        payload[nid] = sliderValues[nid];
      }
    }
    if (Object.keys(payload).length === 0) {
      setActionError('Pin or adjust at least one control slider to run Pearl do(X) surgery.');
      return;
    }
    setSimBusy(true);
    setActionError(null);
    try {
      const res = await ParallaxAPI.simulateCounterfactual(incident.incident_id, payload, role, 24);
      setCustomSim(res);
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
        'Commander verified 24-step counterfactual trajectories & safety envelope.',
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
    const tok = approvalTokens[planId] || null;
    try {
      await ParallaxAPI.executePlan(
        incident.incident_id,
        {
          plan_id: planId,
          simulate_actuator_failure: simulateFault,
          approval_token: tok,
        },
        role
      );
      if (tok) {
        setApprovalTokens((prev) => {
          const next = { ...prev };
          delete next[planId];
          return next;
        });
      }
      await onIncidentUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setExecBusy(null);
    }
  };

  const metricMeta = TRACKED_METRICS.find((m) => m.id === activeMetric) || TRACKED_METRICS[0];

  return (
    <div className="space-y-5">
      {/* Row 1: 24-Step Pearl do(X) Recovery Forecast Chart (8 cols) + Pareto Frontier (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-[#E5D5B7]" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                  24-Step Counterfactual Recovery Forecast · 95% Monte Carlo Ribbon
                </h2>
              </div>
              <p className="text-[11px] font-mono text-[#71717A] mt-0.5">
                Viewing: {customSim ? 'Custom Sandbox do(X) Rollout' : activePlan?.title}
              </p>
            </div>

            <div className="flex items-center gap-1 bg-[#0A0A0D] p-0.5 rounded-lg border border-white/[0.07] flex-wrap">
              {TRACKED_METRICS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveMetric(m.id)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-mono transition ${
                    activeMetric === m.id
                      ? 'bg-[#E5D5B7]/15 text-[#E5D5B7] border border-[#E5D5B7]/35'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {m.label.split(' (')[0]}
                </button>
              ))}
            </div>
          </div>

          {forecastGeom && (
            <div className="surface-inset rounded-lg p-3">
              <svg viewBox={`0 0 ${forecastGeom.w} ${forecastGeom.h}`} className="w-full h-52">
                {/* Y-axis reference labels */}
                {[0, 0.5, 1].map((frac) => {
                  const y =
                    forecastGeom.padT +
                    frac * (forecastGeom.h - forecastGeom.padT - forecastGeom.padB);
                  const val =
                    forecastGeom.maxV - frac * (forecastGeom.maxV - forecastGeom.minV);
                  return (
                    <g key={frac}>
                      <line
                        x1={forecastGeom.padL}
                        y1={y}
                        x2={forecastGeom.w - forecastGeom.padR}
                        y2={y}
                        stroke="rgba(255,255,255,0.05)"
                      />
                      <text
                        x={forecastGeom.padL - 6}
                        y={y + 3}
                        textAnchor="end"
                        fill="#63636E"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {val.toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {/* Intervention vertical divider */}
                <line
                  x1={forecastGeom.splitX}
                  y1={forecastGeom.padT}
                  x2={forecastGeom.splitX}
                  y2={forecastGeom.h - forecastGeom.padB}
                  stroke="#E5D5B7"
                  strokeDasharray="3,3"
                  opacity={0.55}
                />
                <text
                  x={forecastGeom.splitX + 6}
                  y={forecastGeom.padT + 10}
                  fill="#E5D5B7"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  do(X := x) applied →
                </text>

                {/* Shaded [ci05, ci95] Monte Carlo Confidence Ribbon */}
                <polygon
                  points={forecastGeom.ribbonPolygon}
                  fill="rgba(94, 158, 130, 0.18)"
                />

                {/* Observed degraded history */}
                <path
                  d={forecastGeom.histPath}
                  fill="none"
                  stroke="#C96A6A"
                  strokeWidth={1.8}
                />

                {/* Predicted post-do() mean recovery trajectory */}
                <path
                  d={forecastGeom.meanPath}
                  fill="none"
                  stroke="#5E9E82"
                  strokeWidth={2}
                />

                <text
                  x={forecastGeom.padL}
                  y={forecastGeom.h - 6}
                  fill="#71717A"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  Observed Window (-20 ticks)
                </text>
                <text
                  x={forecastGeom.w - forecastGeom.padR}
                  y={forecastGeom.h - 6}
                  textAnchor="end"
                  fill="#5E9E82"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  Counterfactual Horizon (+24 ticks · {metricMeta.unit})
                </text>
              </svg>
            </div>
          )}
        </section>

        {/* Multi-Objective Plan Pareto Frontier Plot */}
        <section className="xl:col-span-4 surface-panel rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
              Plan Pareto Frontier · Risk vs. SLA Gain
            </h2>
            <p className="text-[11px] text-[#71717A] mt-0.5">
              Optimal plans sit upper-left (low risk, high SLA breach reduction).
            </p>
          </div>

          <div className="surface-inset rounded-lg p-3">
            <svg viewBox="0 0 280 190" className="w-full h-48">
              <line x1={36} y1={16} x2={36} y2={156} stroke="rgba(255,255,255,0.12)" />
              <line x1={36} y1={156} x2={262} y2={156} stroke="rgba(255,255,255,0.12)" />
              <text x={150} y={180} textAnchor="middle" fill="#63636E" fontSize="9" fontFamily="JetBrains Mono, monospace">
                Operational Risk Score (0.0 → 1.0)
              </text>
              <text
                x={12}
                y={88}
                textAnchor="middle"
                fill="#63636E"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                transform="rotate(-90 12 88)"
              >
                SLA Recovery %
              </text>

              {incident.counterfactual_plans.map((p, idx) => {
                const px = 44 + p.risk_score * 210;
                const py = 150 - (p.sla_error_reduction_pct / 100) * 126;
                const color = !p.safety_approved
                  ? '#C96A6A'
                  : p.requires_commander_approval
                  ? '#C79D52'
                  : '#5E9E82';
                const isActive = p.plan_id === previewPlanId && !customSim;

                return (
                  <g
                    key={p.plan_id}
                    onClick={() => {
                      setPreviewPlanId(p.plan_id);
                      setCustomSim(null);
                    }}
                    className="cursor-pointer"
                  >
                    {isActive && (
                      <circle cx={px} cy={py} r={11} fill="none" stroke="#E5D5B7" strokeWidth={1.2} />
                    )}
                    <circle cx={px} cy={py} r={6.5} fill={color} opacity={0.85} />
                    <text
                      x={px}
                      y={idx % 2 === 0 ? py - 11 : py + 17}
                      textAnchor="middle"
                      fill="#D4D4D8"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      P{idx + 1} ({p.sla_error_reduction_pct}%)
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-[#A1A1AA]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#5E9E82]" /> Verified Safe
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#C79D52]" /> Tier-3 HITL
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#C96A6A]" /> Blocked
            </span>
          </div>
        </section>
      </div>

      {/* Row 2: Graph-Surgical Sandbox Sliders (5 cols) + Candidate Plans & Self-Healing Executor (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-5 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                Graph-Surgical Pearl do(X) Controls
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setPinnedNodes({});
                setCustomSim(null);
              }}
              className="text-[10.5px] font-mono text-[#A1A1AA] hover:text-white"
            >
              Clear Pins
            </button>
          </div>

          <div className="space-y-3">
            {SLIDER_NODES.map((nid) => {
              const meta = topology.nodes.find((n) => n.id === nid);
              if (!meta) return null;
              const min = nid === 'grid_pdu_phase_b' ? 200 : meta.lower_bound;
              const max = meta.upper_bound;
              const step = nid === 'optical_rx_power_04b' ? 0.2 : 1;
              const val = sliderValues[nid] ?? meta.nominal_mean;
              const isPinned = Boolean(pinnedNodes[nid]);

              return (
                <div key={nid} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setPinnedNodes((prev) => ({ ...prev, [nid]: !prev[nid] }))
                      }
                      className={`inline-flex items-center gap-1.5 ${
                        isPinned ? 'text-[#E5D5B7] font-medium' : 'text-[#71717A] hover:text-[#D4D4D8]'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                      {meta.label}
                    </button>
                    <span className={`font-mono text-[11px] ${isPinned ? 'text-[#E5D5B7]' : 'text-[#63636E]'}`}>
                      {isPinned ? `do(${val} ${meta.unit})` : `free (${val} ${meta.unit})`}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={meta.label}
                    min={min}
                    max={max}
                    step={step}
                    value={val}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setSliderValues((prev) => ({ ...prev, [nid]: v }));
                      setPinnedNodes((prev) => ({ ...prev, [nid]: true }));
                    }}
                    className="w-full lux-slider"
                  />
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={simBusy}
            onClick={runSandboxDo}
            className="w-full py-2.5 rounded-lg bg-[#E5D5B7]/14 hover:bg-[#E5D5B7]/22 border border-[#E5D5B7]/35 text-xs font-semibold text-[#E5D5B7] transition"
          >
            {simBusy ? 'Rolling Out 64 Monte Carlo Worlds...' : 'Simulate 24-Step Pearl do(X) Forecast'}
          </button>

          {customSim && (
            <div className="surface-inset rounded-lg p-3 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-[#A1A1AA]">Custom Twin Verdict</span>
                {customSim.safety_approved ? (
                  <span className="text-[#5E9E82] inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> SAFE · -{customSim.sla_error_reduction_pct}% SLA
                  </span>
                ) : (
                  <span className="text-[#C96A6A] inline-flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" /> INVARIANT VIOLATION
                  </span>
                )}
              </div>
              {customSim.safety_violations.map((v, i) => (
                <div key={i} className="text-[10.5px] text-[#E8A5A5]">
                  ✗ {v}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Candidate Plans & Transactional Self-Healing Runner */}
        <section className="xl:col-span-7 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                Candidate Counterfactual Plans & Self-Healing Executor
              </h2>
            </div>

            <label className="flex items-center gap-2 text-[11px] font-mono text-[#DFC085] cursor-pointer">
              <input
                type="checkbox"
                checked={simulateFault}
                onChange={(e) => setSimulateFault(e.target.checked)}
                className="accent-[#E5D5B7]"
              />
              Inject Actuator Seizure (Rollback + Failover)
            </label>
          </div>

          {actionError && (
            <div className="rounded-lg px-3.5 py-2.5 bg-[#C96A6A]/10 border border-[#C96A6A]/35 text-xs text-[#E8A5A5]">
              {actionError}
            </div>
          )}

          <div className="space-y-3">
            {incident.counterfactual_plans.map((plan) => {
              const token = approvalTokens[plan.plan_id];
              const isPreview = plan.plan_id === previewPlanId && !customSim;

              return (
                <div
                  key={plan.plan_id}
                  onClick={() => {
                    setPreviewPlanId(plan.plan_id);
                    setCustomSim(null);
                  }}
                  className={`rounded-lg p-3.5 border transition cursor-pointer space-y-2.5 ${
                    !plan.safety_approved
                      ? 'bg-[#C96A6A]/[0.05] border-[#C96A6A]/30'
                      : isPreview
                      ? 'bg-white/[0.04] border-[#E5D5B7]/45'
                      : 'surface-inset hover:bg-white/[0.025]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-[#F4F4F5]">{plan.title}</span>
                        <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-white/[0.05] text-[#A1A1AA]">
                          T{plan.tier}
                        </span>
                        {plan.safety_approved ? (
                          <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[#5E9E82]/15 text-[#7DC0A2] inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> VERIFIED
                          </span>
                        ) : (
                          <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[#C96A6A]/15 text-[#E8A5A5] inline-flex items-center gap-1">
                            <XCircle className="w-3 h-3" /> BLOCKED
                          </span>
                        )}
                        {plan.requires_commander_approval && (
                          <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-[#C79D52]/15 text-[#DFC085] inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" /> HITL
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] text-[#A1A1AA]">{plan.rationale}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {plan.requires_commander_approval && plan.safety_approved && !token && (
                        <button
                          type="button"
                          onClick={() => handleIssueApproval(plan.plan_id)}
                          className="px-2.5 py-1.5 rounded-md bg-[#C79D52]/15 hover:bg-[#C79D52]/25 border border-[#C79D52]/40 text-[11px] text-[#DFC085] inline-flex items-center gap-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Approve Token
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={execBusy !== null}
                        onClick={() => handleExecutePlan(plan.plan_id)}
                        className="px-3 py-1.5 rounded-md bg-[#E5D5B7]/14 hover:bg-[#E5D5B7]/25 border border-[#E5D5B7]/35 text-[11px] font-medium text-[#E5D5B7] inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3 h-3" />
                        {execBusy === plan.plan_id ? 'Running...' : 'Execute'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-[10.5px]">
                    <div className="bg-[#09090B]/70 rounded px-2.5 py-1.5 border border-white/[0.05]">
                      <span className="text-[#63636E] block text-[9.5px]">SLA REDUCTION</span>
                      <span className="text-[#5E9E82]">-{plan.sla_error_reduction_pct}%</span>
                    </div>
                    <div className="bg-[#09090B]/70 rounded px-2.5 py-1.5 border border-white/[0.05]">
                      <span className="text-[#63636E] block text-[9.5px]">POST GATEWAY P99</span>
                      <span className="text-[#E5D5B7]">{plan.predicted_post_metrics.gateway_p99_lat} ms</span>
                    </div>
                    <div className="bg-[#09090B]/70 rounded px-2.5 py-1.5 border border-white/[0.05]">
                      <span className="text-[#63636E] block text-[9.5px]">POST GPU TEMP</span>
                      <span className="text-[#D4D4D8]">{plan.predicted_post_metrics.gpu_junc_temp_04b}°C</span>
                    </div>
                  </div>

                  {token && (
                    <div className="text-[10.5px] font-mono text-[#7DC0A2]">
                      ✓ Single-use Commander Token staged: {token}
                    </div>
                  )}

                  {plan.safety_violations.map((v, idx) => (
                    <div key={idx} className="text-[10.5px] font-mono text-[#E8A5A5]">
                      ✗ {v}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {incident.remediation_history.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-3">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[#A1A1AA]">
                Transactional Self-Healing Receipts ({incident.remediation_history.length})
              </div>
              {incident.remediation_history.map((rec) => (
                <div key={rec.execution_id} className="surface-inset rounded-lg p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#5E9E82]/15 text-[#7DC0A2] border border-[#5E9E82]/35">
                        {rec.overall_status}
                      </span>
                      <span className="text-xs font-mono text-[#E4E4E7]">{rec.executed_plan_id}</span>
                      {rec.fallback_triggered && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C79D52]/15 text-[#DFC085] inline-flex items-center gap-1">
                          <RotateCcw className="w-3 h-3" /> CIRCUIT BREAKER + ROLLBACK + FAILOVER
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-[#63636E]">
                      SHA-256: {rec.audit_entry_hash.slice(0, 18)}…
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {rec.steps.map((st) => (
                      <div
                        key={`${rec.execution_id}_${st.step_order}`}
                        className="flex items-start justify-between gap-2 text-[11px] font-mono bg-[#09090B]/80 px-3 py-2 rounded border border-white/[0.05]"
                      >
                        <div>
                          <span
                            className={
                              st.status === 'succeeded'
                                ? 'text-[#7DC0A2]'
                                : st.status === 'failed'
                                ? 'text-[#E8A5A5]'
                                : 'text-[#DFC085]'
                            }
                          >
                            {st.step_order}. [{st.status.toUpperCase()}] {st.actuator}.{st.action}
                          </span>
                          <div className="text-[#71717A] text-[10.5px] mt-0.5">{st.detail}</div>
                        </div>
                        <span className="text-[#63636E] shrink-0">{st.duration_ms}ms</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
