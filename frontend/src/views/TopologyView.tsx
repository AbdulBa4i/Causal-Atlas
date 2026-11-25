import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Compass,
  Eye,
  Maximize2,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ClusterTopology,
  EdgeDiagnosticInfo,
  IncidentDetail,
  NodeAttribution,
} from '../types/parallax';

interface Props {
  topology: ClusterTopology;
  incident: IncidentDetail;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onNavigateTab: (tab: 'vision' | 'twin' | 'analytics') => void;
}

const NODE_COORDS: Record<string, { x: number; y: number }> = {
  // L1: Facility
  grid_pdu_phase_b: { x: 145, y: 74 },
  valve_pos_rack04b: { x: 390, y: 74 },
  cdu_coolant_flow: { x: 640, y: 74 },
  ambient_intake_temp: { x: 890, y: 74 },
  // L2: Hardware
  optical_rx_power_04b: { x: 145, y: 204 },
  gpu_clock_throttle: { x: 390, y: 204 },
  gpu_junc_temp_04b: { x: 640, y: 204 },
  nvlink_crc_err_rate: { x: 890, y: 204 },
  // L3: Compute
  nccl_allreduce_lat: { x: 265, y: 334 },
  kv_cache_evict_rate: { x: 540, y: 334 },
  vectordb_lock_wait: { x: 830, y: 334 },
  worker_pool_sat: { x: 410, y: 432 },
  // L4: Service
  gateway_p99_lat: { x: 540, y: 534 },
  sla_error_rate: { x: 830, y: 534 },
};

const SHORT_LABELS: Record<string, string> = {
  grid_pdu_phase_b: 'PDU Phase-B Bus',
  valve_pos_rack04b: 'Manifold Valve 04B',
  cdu_coolant_flow: 'CDU Coolant Flow',
  ambient_intake_temp: 'Cold-Aisle Intake',
  optical_rx_power_04b: '800G Optical Rx',
  gpu_clock_throttle: 'Blade-04B Throttle',
  gpu_junc_temp_04b: 'GPU Junction Temp',
  nvlink_crc_err_rate: 'RoCEv2 Retransmits',
  nccl_allreduce_lat: 'NCCL All-Reduce',
  kv_cache_evict_rate: 'KV-Cache Evictions',
  vectordb_lock_wait: 'VectorDB Lock Wait',
  worker_pool_sat: 'Worker Pool Util',
  gateway_p99_lat: 'AI Gateway P99',
  sla_error_rate: 'HTTP 5xx SLA Breach',
};

const LAYER_BANDS = [
  { label: '01 · FACILITY THERMODYNAMICS & POWER', y: 20, h: 102 },
  { label: '02 · SILICON & 800G OPTICAL FABRIC', y: 148, h: 102 },
  { label: '03 · DISTRIBUTED TENSOR & MEMORY RUNTIME', y: 274, h: 204 },
  { label: '04 · PUBLIC EDGE GATEWAY & CUSTOMER SLA', y: 492, h: 86 },
];

export const TopologyView: React.FC<Props> = ({
  topology,
  incident,
  selectedNodeId,
  onSelectNode,
  onNavigateTab,
}) => {
  const [zoom, setZoom] = useState(1);
  const [hoveredEdge, setHoveredEdge] = useState<EdgeDiagnosticInfo | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const attrMap = useMemo(() => {
    const map: Record<string, NodeAttribution> = {};
    for (const a of incident.causal_analysis.attributions) {
      map[a.node_id] = a;
    }
    return map;
  }, [incident]);

  const edgeDiagMap = useMemo(() => {
    const map: Record<string, EdgeDiagnosticInfo> = {};
    for (const ed of incident.causal_analysis.structure_discovery?.edge_diagnostics || []) {
      map[`${ed.source}->${ed.target}`] = ed;
    }
    return map;
  }, [incident]);

  const activeEdges = useMemo(() => {
    const set = new Set<string>();
    for (const [u, v] of incident.causal_analysis.all_active_edges || []) {
      set.add(`${u}->${v}`);
    }
    const p = incident.causal_analysis.causal_path;
    for (let i = 0; i < p.length - 1; i++) {
      set.add(`${p[i]}->${p[i + 1]}`);
    }
    return set;
  }, [incident]);

  const selectedAttr = attrMap[selectedNodeId] || incident.causal_analysis.attributions[0];
  const selectedMeta = topology.nodes.find((n) => n.id === selectedAttr.node_id);
  const series = incident.telemetry_series[selectedAttr.node_id] || [];
  const parents = topology.edges.filter((e) => e.target === selectedAttr.node_id);
  const children = topology.edges.filter((e) => e.source === selectedAttr.node_id);
  const sd = incident.causal_analysis.structure_discovery;

  // Compute interactive area + nominal band SVG coordinates for selected node
  const chartGeom = useMemo(() => {
    if (series.length < 2 || !selectedMeta) return null;
    const nomLo = selectedMeta.nominal_mean - 2 * selectedMeta.nominal_std;
    const nomHi = selectedMeta.nominal_mean + 2 * selectedMeta.nominal_std;
    const minV = Math.min(...series, nomLo);
    const maxV = Math.max(...series, nomHi);
    const span = Math.max(maxV - minV, 1e-3);
    const w = 340;
    const h = 112;
    const padY = 10;

    const toY = (v: number) => padY + (1 - (v - minV) / span) * (h - 2 * padY);
    const pts = series.map((v, idx) => ({
      x: (idx / (series.length - 1)) * w,
      y: toY(v),
      val: v,
      idx,
    }));
    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L${w},${h} L0,${h} Z`;
    const bandTop = toY(nomHi);
    const bandBot = toY(nomLo);
    return { w, h, pts, lineD, areaD, bandTop, bandBot, minV, maxV };
  }, [series, selectedMeta]);

  return (
    <div className="space-y-5">
      {/* Executive Editorial Summary Banner */}
      <section className="surface-panel rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-8 space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-[#C96A6A]/10 text-[#E08A8A] border border-[#C96A6A]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C96A6A]" />
              {incident.severity}
            </span>
            <span className="text-[11px] font-mono text-[#A1A1AA]">
              {incident.incident_id}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-[#E5D5B7]">
              {incident.status.replace(/_/g, ' ')}
            </span>
          </div>
          <h1 className="font-serif-editorial text-[26px] leading-tight text-[#F4F4F5] font-normal">
            {incident.title}
          </h1>
          <p className="text-[13px] text-[#A1A1AA] leading-relaxed max-w-4xl">
            {incident.executive_summary}
          </p>
        </div>

        {/* Restrained Key Telemetry Readouts */}
        <div className="lg:col-span-4 grid grid-cols-3 gap-3">
          <div className="surface-inset rounded-lg p-3">
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#63636E]">
              Primary Root
            </div>
            <div className="text-[11.5px] font-mono font-medium text-[#E08A8A] mt-1 leading-snug" title={incident.root_cause_node}>
              {SHORT_LABELS[incident.root_cause_node] || incident.root_cause_node}
            </div>
            <div className="text-[10px] font-mono text-[#63636E] mt-0.5">
              Shapley {(incident.causal_analysis.attributions[0].shapley_score * 100).toFixed(1)}%
            </div>
          </div>

          <div className="surface-inset rounded-lg p-3">
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#63636E]">
              Posterior Belief
            </div>
            <div className="text-lg font-mono font-medium text-[#E5D5B7] mt-0.5">
              {(incident.calibrated_confidence * 100).toFixed(1)}%
            </div>
            <div className="text-[10px] font-mono text-[#5E9E82]">
              R² {incident.causal_analysis.structural_r2_mean.toFixed(3)}
            </div>
          </div>

          <div className="surface-inset rounded-lg p-3">
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#63636E]">
              DAG Discovery
            </div>
            <div className="text-lg font-mono font-medium text-[#F4F4F5] mt-0.5">
              {sd ? `${sd.verified_edge_count}/${sd.total_prior_edges}` : '—'}
            </div>
            <div className="text-[10px] font-mono text-[#7B9BB8]">
              F1 {sd ? sd.structural_f1.toFixed(2) : '—'} · {incident.causal_analysis.computation_ms}ms
            </div>
          </div>
        </div>
      </section>

      {incident.security_alerts.length > 0 && (
        <div className="rounded-lg px-4 py-2.5 bg-[#C96A6A]/[0.07] border border-[#C96A6A]/25 flex items-center justify-between gap-3 flex-wrap text-xs">
          <div className="flex items-center gap-2.5 text-[#E8A5A5]">
            <ShieldAlert className="w-4 h-4 text-[#C96A6A] shrink-0" />
            <span className="font-medium">Zero-Trust Firewall Quarantined {incident.security_alerts.length} Prompt-Injection Vector(s):</span>
            <span className="font-mono text-[11px] text-[#A1A1AA]">{incident.security_alerts[0]}</span>
          </div>
        </div>
      )}

      {/* Main Split: Interactive Causal DAG Canvas (8 cols) + Node Telemetry Inspector (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 surface-panel rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <Compass className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                Interactive Cyber-Physical Causal Topology
              </h2>
              <span className="text-[11px] text-[#63636E]">
                Hover edges for learned mechanisms · Click any node to inspect residuals
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden md:flex items-center gap-3 text-[10.5px] font-mono text-[#A1A1AA]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#C96A6A]" /> Exogenous Root
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#C79D52]" /> Symptom Trap
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-4 h-[1.5px] bg-[#E5D5B7]" /> Active Cascade
                </span>
              </div>

              <div className="flex items-center gap-1 bg-[#0A0A0D] border border-white/[0.07] rounded-md p-0.5">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.1).toFixed(2)))}
                  className="p-1 text-[#A1A1AA] hover:text-white transition"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[10px] font-mono text-[#A1A1AA] px-1">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(1.25, +(z + 0.1).toFixed(2)))}
                  className="p-1 text-[#A1A1AA] hover:text-white transition"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Reset zoom"
                  onClick={() => setZoom(1)}
                  className="p-1 text-[#A1A1AA] hover:text-white transition"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="relative bg-architectural-dots overflow-auto p-3">
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'top center',
                transition: 'transform 160ms ease-out',
              }}
            >
              <svg viewBox="0 0 1035 596" className="w-full h-auto select-none">
                <defs>
                  <marker
                    id="lux-arrow-idle"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="4.5"
                    markerHeight="4.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="rgba(161,161,170,0.38)" />
                  </marker>
                  <marker
                    id="lux-arrow-active"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="5.5"
                    markerHeight="5.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#E5D5B7" />
                  </marker>
                </defs>

                {/* Architectural Strata Bands */}
                {LAYER_BANDS.map((band) => (
                  <g key={band.label}>
                    <rect
                      x={16}
                      y={band.y}
                      width={1003}
                      height={band.h}
                      rx={10}
                      fill="rgba(255, 255, 255, 0.015)"
                      stroke="rgba(255, 255, 255, 0.055)"
                      strokeWidth={1}
                    />
                    <text
                      x={28}
                      y={band.y + 17}
                      fill="#52525B"
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="500"
                      letterSpacing="0.14em"
                    >
                      {band.label}
                    </text>
                  </g>
                ))}

                {/* Causal Edges with Hover Mechanism Inspection */}
                {topology.edges.map((edge) => {
                  const src = NODE_COORDS[edge.source];
                  const dst = NODE_COORDS[edge.target];
                  if (!src || !dst) return null;
                  const key = `${edge.source}->${edge.target}`;
                  const isCascade = activeEdges.has(key);
                  const ed = edgeDiagMap[key];

                  const dy = dst.y - src.y;
                  const sy = dy >= 0 ? src.y + 27 : src.y - 27;
                  const ty = dy >= 0 ? dst.y - 28 : dst.y + 28;
                  const midY = (sy + ty) / 2;
                  const d =
                    Math.abs(dy) < 15
                      ? `M ${src.x + (dst.x > src.x ? 96 : -96)} ${src.y} L ${dst.x + (dst.x > src.x ? -98 : 98)} ${dst.y}`
                      : `M ${src.x} ${sy} C ${src.x} ${midY}, ${dst.x} ${midY}, ${dst.x} ${ty}`;

                  return (
                    <g
                      key={key}
                      onMouseEnter={() => ed && setHoveredEdge(ed)}
                      onMouseLeave={() => setHoveredEdge(null)}
                      className="cursor-pointer"
                    >
                      {/* Invisible wide hit-area for effortless hovering */}
                      <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                      {isCascade && (
                        <path
                          d={d}
                          fill="none"
                          stroke="rgba(229, 213, 183, 0.18)"
                          strokeWidth={5}
                        />
                      )}
                      <path
                        d={d}
                        fill="none"
                        stroke={isCascade ? '#E5D5B7' : 'rgba(161, 161, 170, 0.25)'}
                        strokeWidth={isCascade ? 1.8 : 1.1}
                        strokeDasharray={isCascade ? '6,4' : 'none'}
                        className={isCascade ? 'animate-causal-flow' : ''}
                        markerEnd={isCascade ? 'url(#lux-arrow-active)' : 'url(#lux-arrow-idle)'}
                      />
                    </g>
                  );
                })}

                {/* 14 Luxury Precision Node Cards (192x54px — zero truncation) */}
                {topology.nodes.map((node) => {
                  const pos = NODE_COORDS[node.id];
                  const attr = attrMap[node.id];
                  if (!pos || !attr) return null;

                  const isRoot = node.id === incident.root_cause_node;
                  const isCoRoot =
                    !isRoot && incident.causal_analysis.co_root_nodes.includes(node.id);
                  const isSelected = node.id === selectedAttr.node_id;
                  const isTrap = attr.is_symptom_trap && !isRoot && !isCoRoot;

                  let stroke = 'rgba(255,255,255,0.09)';
                  let fill = '#121216';
                  let statusTag = '';
                  let statusFill = '#71717A';

                  if (isRoot) {
                    stroke = 'rgba(201, 106, 106, 0.78)';
                    fill = '#1D1214';
                    statusTag = attr.sensor_frozen ? 'ROOT · SENSOR FROZEN' : 'PRIMARY ROOT';
                    statusFill = '#E08A8A';
                  } else if (isCoRoot) {
                    stroke = 'rgba(201, 106, 106, 0.52)';
                    fill = '#1A1214';
                    statusTag = 'CO-ROOT SHOCK';
                    statusFill = '#D98C8C';
                  } else if (isTrap) {
                    stroke = 'rgba(199, 157, 82, 0.45)';
                    fill = '#181511';
                    statusTag = 'SYMPTOM TRAP';
                    statusFill = '#D4B06A';
                  } else if (Math.abs(attr.z_score) > 3.0) {
                    stroke = 'rgba(123, 155, 184, 0.45)';
                    fill = '#12161C';
                  }

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x - 96}, ${pos.y - 27})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.label}: ${attr.observed_value} ${node.unit}`}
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
                          x={-3.5}
                          y={-3.5}
                          width={199}
                          height={61}
                          rx={11}
                          fill="none"
                          stroke="#E5D5B7"
                          strokeWidth={1.5}
                        />
                      )}
                      <rect
                        x={0}
                        y={0}
                        width={192}
                        height={54}
                        rx={8}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isRoot ? 1.6 : 1}
                      />
                      {/* Subtle causal score micro-bar along bottom edge */}
                      <rect
                        x={1}
                        y={51}
                        width={Math.max(4, Math.min(190, attr.composite_causal_score * 190))}
                        height={2}
                        rx={1}
                        fill={isRoot || isCoRoot ? '#C96A6A' : isTrap ? '#C79D52' : '#7B9BB8'}
                        opacity={0.75}
                      />

                      <text
                        x={11}
                        y={18}
                        fill="#F4F4F5"
                        fontSize="11"
                        fontWeight="600"
                      >
                        {SHORT_LABELS[node.id] || node.label}
                      </text>

                      <text
                        x={11}
                        y={34}
                        fill="#A1A1AA"
                        fontSize="10.2"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {attr.observed_value} {node.unit}
                      </text>

                      <text
                        x={181}
                        y={34}
                        textAnchor="end"
                        fill={isRoot ? '#E5D5B7' : '#7B9BB8'}
                        fontSize="10"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {(attr.composite_causal_score * 100).toFixed(0)}%
                      </text>

                      <text
                        x={11}
                        y={47}
                        fill={statusFill}
                        fontSize="8.5"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight="600"
                        letterSpacing="0.06em"
                      >
                        {statusTag || `Δz ${attr.z_score > 0 ? `+${attr.z_score}` : attr.z_score}σ`}
                      </text>

                      {node.visual_anchor && (
                        <circle cx={180} cy={14} r={3} fill="#E5D5B7" opacity={0.85} />
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Subtle Edge Mechanism Hover Bar */}
            <div className="mt-2 px-3 py-2 rounded-lg bg-[#0C0C0F]/90 border border-white/[0.06] flex items-center justify-between gap-3 text-[11px] font-mono min-h-[34px]">
              {hoveredEdge ? (
                <>
                  <span className="text-[#E5D5B7]">
                    {hoveredEdge.source} → {hoveredEdge.target}
                  </span>
                  <span className="text-[#A1A1AA] font-sans truncate flex-1 px-2">
                    {hoveredEdge.mechanism_hint}
                  </span>
                  <span className="text-[#7B9BB8] shrink-0">
                    PC ρ={hoveredEdge.pc_partial_corr} · Lag={hoveredEdge.granger_peak_lag} · R²={hoveredEdge.target_r2}
                  </span>
                </>
              ) : (
                <span className="text-[#63636E]">
                  Active Structural Path: {incident.causal_analysis.causal_path.join('  →  ')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right-Hand Precision Node Telemetry & Residual Inspector */}
        <aside className="xl:col-span-4 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#63636E]">
                Node Telemetry Inspector · {selectedAttr.layer}
              </div>
              <h3 className="text-base font-semibold text-[#F4F4F5] mt-0.5">
                {selectedAttr.label}
              </h3>
              <code className="text-[11px] text-[#7B9BB8]">{selectedAttr.node_id}</code>
            </div>
            {selectedMeta?.visual_anchor && (
              <button
                type="button"
                onClick={() => onNavigateTab('vision')}
                className="px-2.5 py-1 rounded-md bg-[#E5D5B7]/10 hover:bg-[#E5D5B7]/20 border border-[#E5D5B7]/25 text-[#E5D5B7] text-[10.5px] font-mono inline-flex items-center gap-1 transition"
              >
                <Eye className="w-3 h-3" /> Vision
              </button>
            )}
          </div>

          <p className="text-xs text-[#A1A1AA] leading-relaxed">
            {selectedMeta?.description}
          </p>

          {/* Status Diagnostic Callout */}
          {selectedAttr.sensor_frozen && (
            <div className="rounded-lg p-3 bg-[#C96A6A]/10 border border-[#C96A6A]/30 text-xs text-[#E8A5A5] space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Measurement Freeze Disambiguated (Suhr et al., 2026)
              </div>
              <p className="text-[11px] text-[#D4A5A5] leading-relaxed">
                Electronic telemetry is stuck at nominal ({selectedAttr.observed_value} {selectedAttr.unit}), while orthogonal hardware vision and child residual inversion prove a real physical fault.
              </p>
            </div>
          )}

          {selectedAttr.is_symptom_trap && !selectedAttr.sensor_frozen && (
            <div className="rounded-lg p-3 bg-[#C79D52]/10 border border-[#C79D52]/30 text-xs text-[#DFC085] space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Downstream Symptom Trap
              </div>
              <p className="text-[11px] text-[#C8B288] leading-relaxed">
                Marginal spike ({selectedAttr.z_score > 0 ? `+${selectedAttr.z_score}` : selectedAttr.z_score}σ) is structurally explained by upstream parents (Exogenous U_z = {selectedAttr.exogenous_shock_z}σ).
              </p>
            </div>
          )}

          {/* 4-Metric Quantitative Strip */}
          <div className="grid grid-cols-2 gap-2.5 font-mono">
            <div className="surface-inset rounded-lg p-2.5">
              <div className="text-[10px] text-[#63636E]">OBSERVED / NOMINAL</div>
              <div className="text-sm font-semibold text-[#F4F4F5] mt-1">
                {selectedAttr.observed_value}{' '}
                <span className="text-[11px] font-normal text-[#A1A1AA]">{selectedAttr.unit}</span>
              </div>
              <div className="text-[10px] text-[#63636E]">nom {selectedAttr.nominal_mean} {selectedAttr.unit}</div>
            </div>

            <div className="surface-inset rounded-lg p-2.5">
              <div className="text-[10px] text-[#63636E]">SHAPLEY SHARE</div>
              <div className="text-sm font-semibold text-[#E5D5B7] mt-1">
                {(selectedAttr.shapley_score * 100).toFixed(1)}%
              </div>
              <div className="text-[10px] text-[#63636E]">Granger {selectedAttr.granger_lead_score.toFixed(2)}</div>
            </div>

            <div className="surface-inset rounded-lg p-2.5">
              <div className="text-[10px] text-[#63636E]">MARGINAL RAW Z</div>
              <div className="text-sm font-semibold text-[#C79D52] mt-1">
                {selectedAttr.z_score > 0 ? `+${selectedAttr.z_score}` : selectedAttr.z_score}σ
              </div>
              <div className="text-[10px] text-[#63636E]">Unconditional</div>
            </div>

            <div className="surface-inset rounded-lg p-2.5">
              <div className="text-[10px] text-[#63636E]">EXOGENOUS SHOCK U_z</div>
              <div className="text-sm font-semibold text-[#E08A8A] mt-1">
                {selectedAttr.exogenous_shock_z}σ
              </div>
              <div className="text-[10px] text-[#63636E]">Residual novelty</div>
            </div>
          </div>

          {/* Interactive 45-Step Time-Series Trajectory with Nominal Band */}
          {chartGeom && (
            <div className="surface-inset rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-[10.5px] font-mono">
                <span className="text-[#A1A1AA] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#E5D5B7]" />
                  45-Step Operational Trajectory
                </span>
                <span className="text-[#E5D5B7]">
                  {hoverIdx !== null && series[hoverIdx] !== undefined
                    ? `t-${series.length - hoverIdx}: ${series[hoverIdx]} ${selectedAttr.unit}`
                    : `Range ${chartGeom.minV.toFixed(1)}–${chartGeom.maxV.toFixed(1)}`}
                </span>
              </div>

              <svg
                viewBox={`0 0 ${chartGeom.w} ${chartGeom.h}`}
                className="w-full h-28 overflow-visible"
                onMouseLeave={() => setHoverIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setHoverIdx(Math.round(frac * (series.length - 1)));
                }}
              >
                <defs>
                  <linearGradient id="lux-area-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E5D5B7" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#E5D5B7" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Nominal +-2sigma envelope */}
                <rect
                  x={0}
                  y={Math.min(chartGeom.bandTop, chartGeom.bandBot)}
                  width={chartGeom.w}
                  height={Math.max(2, Math.abs(chartGeom.bandBot - chartGeom.bandTop))}
                  fill="rgba(94, 158, 130, 0.12)"
                />
                <path d={chartGeom.areaD} fill="url(#lux-area-grad)" />
                <path d={chartGeom.lineD} fill="none" stroke="#E5D5B7" strokeWidth={1.6} />

                {hoverIdx !== null && chartGeom.pts[hoverIdx] && (
                  <g>
                    <line
                      x1={chartGeom.pts[hoverIdx].x}
                      y1={0}
                      x2={chartGeom.pts[hoverIdx].x}
                      y2={chartGeom.h}
                      stroke="rgba(255,255,255,0.2)"
                      strokeDasharray="2,2"
                    />
                    <circle
                      cx={chartGeom.pts[hoverIdx].x}
                      cy={chartGeom.pts[hoverIdx].y}
                      r={3.5}
                      fill="#E5D5B7"
                      stroke="#09090B"
                      strokeWidth={1.5}
                    />
                  </g>
                )}
              </svg>
              <div className="flex justify-between text-[9.5px] font-mono text-[#63636E]">
                <span>Shaded green band: nominal ±2σ envelope</span>
                <span>Hover to scrub</span>
              </div>
            </div>
          )}

          {/* Structural Neighborhood Links */}
          <div className="space-y-2 pt-1">
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#63636E]">
              Structural Neighborhood
            </div>
            <div className="flex flex-wrap gap-1.5">
              {parents.map((e) => (
                <button
                  key={e.source}
                  type="button"
                  onClick={() => onSelectNode(e.source)}
                  className="px-2 py-1 rounded bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] text-[10.5px] font-mono text-[#A1A1AA] hover:text-white transition"
                >
                  ↑ {SHORT_LABELS[e.source] || e.source}
                </button>
              ))}
              {children.map((e) => (
                <button
                  key={e.target}
                  type="button"
                  onClick={() => onSelectNode(e.target)}
                  className="px-2 py-1 rounded bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.07] text-[10.5px] font-mono text-[#7B9BB8] hover:text-white transition"
                >
                  ↓ {SHORT_LABELS[e.target] || e.target}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-white/[0.06] flex gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('twin')}
              className="flex-1 py-2 rounded-lg bg-[#E5D5B7]/12 hover:bg-[#E5D5B7]/20 border border-[#E5D5B7]/30 text-[#E5D5B7] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition"
            >
              Simulate do(X) Twin <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[#D4D4D8] text-xs font-medium transition"
            >
              Deep Analytics
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
