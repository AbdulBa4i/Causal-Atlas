import React, { useMemo } from 'react';
import { Activity, AlertTriangle, Crosshair, Eye, ShieldAlert, Zap } from 'lucide-react';
import type {
  ClusterTopology,
  IncidentDetail,
  NodeAttribution,
} from '../types/parallax';

interface Props {
  topology: ClusterTopology;
  incident: IncidentDetail;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

const NODE_COORDS: Record<string, { x: number; y: number }> = {
  // Layer 1: Facility (y = 58)
  grid_pdu_phase_b: { x: 130, y: 58 },
  valve_pos_rack04b: { x: 355, y: 58 },
  cdu_coolant_flow: { x: 585, y: 58 },
  ambient_intake_temp: { x: 810, y: 58 },
  // Layer 2: Hardware (y = 178)
  gpu_junc_temp_04b: { x: 585, y: 178 },
  gpu_clock_throttle: { x: 355, y: 178 },
  optical_rx_power_04b: { x: 130, y: 178 },
  nvlink_crc_err_rate: { x: 810, y: 178 },
  // Layer 3: Compute (y = 298)
  nccl_allreduce_lat: { x: 260, y: 298 },
  kv_cache_evict_rate: { x: 500, y: 298 },
  worker_pool_sat: { x: 380, y: 382 },
  vectordb_lock_wait: { x: 750, y: 298 },
  // Layer 4: Service (y = 468)
  gateway_p99_lat: { x: 520, y: 468 },
  sla_error_rate: { x: 785, y: 468 },
};

const LAYER_BANDS = [
  { label: 'L1 · FACILITY THERMODYNAMICS & POWER', y: 14, h: 88 },
  { label: 'L2 · SILICON & 800G OPTICAL FABRIC', y: 134, h: 88 },
  { label: 'L3 · DISTRIBUTED TENSOR & MEMORY RUNTIME', y: 254, h: 172 },
  { label: 'L4 · PUBLIC GATEWAY & CUSTOMER SLA', y: 432, h: 76 },
];

export const CausalGraphView: React.FC<Props> = ({
  topology,
  incident,
  selectedNodeId,
  onSelectNode,
}) => {
  const attrMap = useMemo(() => {
    const map: Record<string, NodeAttribution> = {};
    for (const a of incident.causal_analysis.attributions) {
      map[a.node_id] = a;
    }
    return map;
  }, [incident]);

  const activePathEdges = useMemo(() => {
    const set = new Set<string>();
    const path = incident.causal_analysis.causal_path;
    for (let i = 0; i < path.length - 1; i++) {
      set.add(`${path[i]}->${path[i + 1]}`);
    }
    return set;
  }, [incident]);

  const selectedAttr = attrMap[selectedNodeId] || incident.causal_analysis.attributions[0];
  const selectedMeta = topology.nodes.find((n) => n.id === selectedAttr.node_id);
  const series = incident.telemetry_series[selectedAttr.node_id] || [];

  const sparkPath = useMemo(() => {
    if (series.length < 2) return '';
    const minV = Math.min(...series);
    const maxV = Math.max(...series);
    const span = Math.max(maxV - minV, 1e-3);
    return series
      .map((val, idx) => {
        const x = (idx / (series.length - 1)) * 280;
        const y = 52 - ((val - minV) / span) * 44;
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [series]);

  return (
    <div className="bg-[#0B0F17] border border-slate-800/90 rounded-lg overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 bg-[#0F1520] border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Cyber-Physical Structural Causal DAG
          </h2>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-400">
            R²={incident.causal_analysis.structural_r2_mean.toFixed(3)} · {incident.causal_analysis.computation_ms}ms
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-rose-400">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/30 border border-rose-500 inline-block" />
            Exogenous Root Cause
          </span>
          <span className="flex items-center gap-1.5 text-amber-400">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/20 border border-amber-500 inline-block" />
            Symptom Trap (Explained Child)
          </span>
          <span className="flex items-center gap-1.5 text-cyan-400">
            <span className="w-4 h-0.5 bg-cyan-400 inline-block" />
            Active Cascade Path
          </span>
        </div>
      </div>

      <div className="relative bg-tech-grid px-2 py-2">
        <svg viewBox="0 0 940 520" className="w-full h-auto select-none">
          <defs>
            <marker
              id="arrow-idle"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155" />
            </marker>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#22d3ee" />
            </marker>
          </defs>

          {/* Strata Background Bands */}
          {LAYER_BANDS.map((band) => (
            <g key={band.label}>
              <rect
                x={12}
                y={band.y}
                width={916}
                height={band.h}
                rx={6}
                fill="rgba(15, 23, 42, 0.36)"
                stroke="rgba(30, 41, 59, 0.65)"
                strokeWidth={1}
              />
              <text
                x={22}
                y={band.y + 15}
                fill="#64748b"
                fontSize="9.5"
                fontWeight="600"
                letterSpacing="0.08em"
              >
                {band.label}
              </text>
            </g>
          ))}

          {/* Directed Structural Edges */}
          {topology.edges.map((edge) => {
            const src = NODE_COORDS[edge.source];
            const dst = NODE_COORDS[edge.target];
            if (!src || !dst) return null;
            const isCascade = activePathEdges.has(`${edge.source}->${edge.target}`);
            const dy = dst.y - src.y;
            const sy = dy >= 0 ? src.y + 24 : src.y - 24;
            const ty = dy >= 0 ? dst.y - 25 : dst.y + 25;
            const midY = (sy + ty) / 2;
            const d =
              Math.abs(dy) < 15
                ? `M ${src.x + (dst.x > src.x ? 78 : -78)} ${src.y} L ${dst.x + (dst.x > src.x ? -80 : 80)} ${dst.y}`
                : `M ${src.x} ${sy} C ${src.x} ${midY}, ${dst.x} ${midY}, ${dst.x} ${ty}`;

            return (
              <g key={`${edge.source}->${edge.target}`}>
                {isCascade && (
                  <path
                    d={d}
                    fill="none"
                    stroke="rgba(34, 211, 238, 0.22)"
                    strokeWidth={6}
                  />
                )}
                <path
                  d={d}
                  fill="none"
                  stroke={isCascade ? '#22d3ee' : '#334155'}
                  strokeWidth={isCascade ? 2.2 : 1.2}
                  strokeDasharray={isCascade ? 'none' : '3,3'}
                  markerEnd={isCascade ? 'url(#arrow-active)' : 'url(#arrow-idle)'}
                />
              </g>
            );
          })}

          {/* 14 Cyber-Physical Nodes */}
          {topology.nodes.map((node) => {
            const pos = NODE_COORDS[node.id];
            const attr = attrMap[node.id];
            if (!pos || !attr) return null;

            const isRoot = node.id === incident.root_cause_node;
            const isSelected = node.id === selectedAttr.node_id;
            const isTrap = attr.is_symptom_trap && !isRoot;
            const isSecondaryShock = !isRoot && attr.exogenous_shock_z >= 4.5 && !isTrap;

            let borderStroke = '#334155';
            let boxFill = '#0F1623';
            let badgeText = '';
            let badgeColor = '#64748b';

            if (isRoot) {
              borderStroke = '#f43f5e';
              boxFill = 'rgba(76, 5, 25, 0.72)';
              badgeText = 'ROOT CAUSE #1';
              badgeColor = '#fda4af';
            } else if (isSecondaryShock) {
              borderStroke = '#fb7185';
              boxFill = 'rgba(69, 10, 26, 0.55)';
              badgeText = 'CO-ROOT SHOCK';
              badgeColor = '#fda4af';
            } else if (isTrap) {
              borderStroke = '#f59e0b';
              boxFill = 'rgba(69, 26, 3, 0.48)';
              badgeText = 'SYMPTOM TRAP';
              badgeColor = '#fcd34d';
            } else if (Math.abs(attr.z_score) > 3.0) {
              borderStroke = '#38bdf8';
              boxFill = 'rgba(8, 47, 73, 0.50)';
            }

            return (
              <g
                key={node.id}
                transform={`translate(${pos.x - 89}, ${pos.y - 24})`}
                role="button"
                tabIndex={0}
                aria-label={`${node.label}: ${attr.observed_value} ${node.unit}, causal score ${(attr.composite_causal_score * 100).toFixed(0)}%`}
                onClick={() => onSelectNode(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {isSelected && (
                  <rect
                    x={-3}
                    y={-3}
                    width={184}
                    height={54}
                    rx={8}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth={1.8}
                  />
                )}
                <rect
                  x={0}
                  y={0}
                  width={178}
                  height={48}
                  rx={6}
                  fill={boxFill}
                  stroke={borderStroke}
                  strokeWidth={isRoot ? 2 : 1.25}
                />
                <text
                  x={8}
                  y={15}
                  fill="#e2e8f0"
                  fontSize="9.8"
                  fontWeight="600"
                >
                  {node.label.length > 26 ? `${node.label.slice(0, 25)}…` : node.label}
                </text>
                <text
                  x={8}
                  y={31}
                  fill="#94a3b8"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {attr.observed_value} {node.unit}
                </text>
                <text
                  x={170}
                  y={31}
                  textAnchor="end"
                  fill={isRoot ? '#fda4af' : '#38bdf8'}
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {(attr.composite_causal_score * 100).toFixed(0)}%
                </text>

                {badgeText ? (
                  <text
                    x={8}
                    y={43}
                    fill={badgeColor}
                    fontSize="8.2"
                    fontWeight="700"
                    letterSpacing="0.05em"
                  >
                    {badgeText}
                  </text>
                ) : (
                  <text
                    x={8}
                    y={43}
                    fill="#64748b"
                    fontSize="8.2"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    z={attr.z_score > 0 ? `+${attr.z_score}` : attr.z_score}σ
                  </text>
                )}

                {node.visual_anchor && (
                  <circle cx={168} cy={12} r={3.5} fill="#22d3ee" />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Structural Equation & Telemetry Strip */}
      <div className="px-4 py-3 bg-[#0D131F] border-t border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-5 space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-xs font-semibold text-white">{selectedAttr.label}</span>
            <code className="text-[11px] text-cyan-300 bg-cyan-950/50 px-1.5 py-0.5 rounded border border-cyan-800/50">
              {selectedAttr.node_id}
            </code>
            {selectedMeta?.visual_anchor && (
              <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-800">
                <Eye className="w-3 h-3" /> CV Anchored
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {selectedMeta?.description}
          </p>
          {selectedAttr.is_symptom_trap && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-300 pt-0.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Symptom Trap: High raw spike ({selectedAttr.z_score}σ), near-zero exogenous shock (U_z={selectedAttr.exogenous_shock_z}σ). Caused by upstream parent!
              </span>
            </div>
          )}
          {selectedAttr.node_id === incident.root_cause_node && (
            <div className="flex items-center gap-1.5 text-[11px] text-rose-300 pt-0.5">
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>
                Verified Primary Exogenous Shock: Unexplained by parents (U_z={selectedAttr.exogenous_shock_z}σ, Shapley={(selectedAttr.shapley_score * 100).toFixed(1)}%).
              </span>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 grid grid-cols-4 gap-2 text-center">
          <div className="bg-[#090D15] border border-slate-800 rounded p-2">
            <div className="text-[10px] uppercase text-slate-500">Observed</div>
            <div className="text-xs font-mono font-semibold text-slate-100 mt-0.5">
              {selectedAttr.observed_value} {selectedAttr.unit}
            </div>
            <div className="text-[10px] font-mono text-slate-500">
              nom {selectedAttr.nominal_mean}
            </div>
          </div>
          <div className="bg-[#090D15] border border-slate-800 rounded p-2">
            <div className="text-[10px] uppercase text-slate-500">Raw Z</div>
            <div className="text-xs font-mono font-semibold text-amber-300 mt-0.5">
              {selectedAttr.z_score > 0 ? `+${selectedAttr.z_score}` : selectedAttr.z_score}σ
            </div>
            <div className="text-[10px] text-slate-500">Marginal</div>
          </div>
          <div className="bg-[#090D15] border border-slate-800 rounded p-2">
            <div className="text-[10px] uppercase text-slate-500">Exog U_z</div>
            <div className="text-xs font-mono font-semibold text-rose-300 mt-0.5">
              {selectedAttr.exogenous_shock_z}σ
            </div>
            <div className="text-[10px] text-slate-500">Structural</div>
          </div>
          <div className="bg-[#090D15] border border-slate-800 rounded p-2">
            <div className="text-[10px] uppercase text-slate-500">Shapley</div>
            <div className="text-xs font-mono font-semibold text-cyan-300 mt-0.5">
              {(selectedAttr.shapley_score * 100).toFixed(1)}%
            </div>
            <div className="text-[10px] text-slate-500">Lag {selectedAttr.granger_lead_score.toFixed(2)}</div>
          </div>
        </div>

        <div className="lg:col-span-3 bg-[#090D15] border border-slate-800 rounded p-2">
          <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
            <span>45-Step Window Trajectory</span>
            <span className="font-mono text-cyan-400">{series.length} pts</span>
          </div>
          <svg viewBox="0 0 280 56" className="w-full h-11">
            <path d={sparkPath} fill="none" stroke="#22d3ee" strokeWidth="1.8" />
          </svg>
        </div>
      </div>

      {incident.security_alerts.length > 0 && (
        <div className="px-4 py-2 bg-rose-950/40 border-t border-rose-800/60 space-y-1 text-xs text-rose-200">
          {incident.security_alerts.map((alertMsg, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="font-semibold">Zero-Trust Firewall Alert:</span>
              <span className="font-mono text-[11px] break-all">{alertMsg}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
