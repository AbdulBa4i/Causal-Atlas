import React, { useMemo, useState } from 'react';
import { BarChart2, Flame, Layers, ShieldAlert, Terminal } from 'lucide-react';
import type { ClusterTopology, IncidentDetail } from '../types/parallax';

interface Props {
  topology: ClusterTopology;
  incident: IncidentDetail;
  onSelectNode: (nodeId: string) => void;
}

const OVERLAY_NODES = [
  { id: 'valve_pos_rack04b', label: 'Valve 04B (%)', color: '#E5D5B7' },
  { id: 'gpu_junc_temp_04b', label: 'GPU Temp (°C)', color: '#C96A6A' },
  { id: 'nccl_allreduce_lat', label: 'NCCL Lat (ms)', color: '#7B9BB8' },
  { id: 'sla_error_rate', label: 'SLA Breach (%)', color: '#C79D52' },
];

export const AnalyticsView: React.FC<Props> = ({ topology, incident, onSelectNode }) => {
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ node: string; lag: number; val: number } | null>(
    null
  );

  const attrs = incident.causal_analysis.attributions;
  const maxZ = Math.max(10, ...attrs.map((a) => Math.max(Math.abs(a.z_score), a.exogenous_shock_z)));
  const grangerMatrix = incident.causal_analysis.structure_discovery?.granger_lag_matrix || {};

  // Synchronized normalized Z-score trajectories for 4 cross-strata curves
  const multiCurves = useMemo(() => {
    const w = 680;
    const h = 190;
    const padX = 12;
    const padY = 16;
    const nPts = incident.timestamps.length || 45;

    const normalized: Record<string, number[]> = {};
    let globalMax = 2.5;
    for (const cfg of OVERLAY_NODES) {
      const meta = topology.nodes.find((n) => n.id === cfg.id);
      const raw = incident.telemetry_series[cfg.id] || [];
      if (!meta || raw.length === 0) continue;
      // Log1p compressed |z| makes facility, thermal, compute, and SLA shock curves simultaneously legible
      const zArr = raw.map((v) =>
        Math.log1p(Math.abs(v - meta.nominal_mean) / Math.max(meta.nominal_std, 0.1))
      );
      normalized[cfg.id] = zArr;
      globalMax = Math.max(globalMax, ...zArr);
    }

    const paths = OVERLAY_NODES.map((cfg) => {
      const arr = normalized[cfg.id] || [];
      const d = arr
        .map((v, idx) => {
          const x = padX + (idx / Math.max(1, nPts - 1)) * (w - 2 * padX);
          const y = padY + (1 - v / globalMax) * (h - 2 * padY);
          return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
      return { ...cfg, arr, d };
    });

    return { w, h, padX, padY, nPts, globalMax, paths };
  }, [incident, topology]);

  const maxSpanMs = Math.max(1, ...incident.trace_spans.map((s) => s.duration_ms));

  return (
    <div className="space-y-5">
      {/* Row 1: Diverging Attribution Chart (7 cols) + Granger 14x6 Heatmap (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Chart 1: Marginal Z vs Structural Exogenous U_z & Shapley Waterfall */}
        <section className="xl:col-span-7 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                Marginal Deviation vs. Structural Exogenous Shock & Shapley Share
              </h2>
            </div>
            <div className="flex items-center gap-3 text-[10.5px] font-mono text-[#A1A1AA]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-[#3F3F46]" /> Raw |Z|
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-[#C96A6A]" /> Exog U_z
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2 rounded-xs bg-[#E5D5B7]" /> Shapley %
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {attrs.map((a) => {
              const rawPct = Math.min(100, (Math.abs(a.z_score) / maxZ) * 100);
              const exoPct = Math.min(100, (a.exogenous_shock_z / maxZ) * 100);
              const shapPct = Math.min(100, a.shapley_score * 100);
              const isRoot = a.node_id === incident.root_cause_node;

              return (
                <button
                  key={a.node_id}
                  type="button"
                  onClick={() => onSelectNode(a.node_id)}
                  className="w-full text-left group py-1.5 px-2.5 rounded-lg hover:bg-white/[0.03] transition grid grid-cols-12 gap-3 items-center"
                >
                  <div className="col-span-4 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs truncate ${
                          isRoot ? 'text-[#E5D5B7] font-semibold' : 'text-[#D4D4D8]'
                        }`}
                      >
                        {a.label}
                      </span>
                      {a.is_symptom_trap && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#C79D52]/12 text-[#D4B06A] border border-[#C79D52]/30 shrink-0">
                          TRAP
                        </span>
                      )}
                      {a.sensor_frozen && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#C96A6A]/15 text-[#E08A8A] border border-[#C96A6A]/35 shrink-0">
                          FROZEN
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Dual Layered Bar: Raw |Z| backdrop vs Exogenous U_z foreground */}
                  <div className="col-span-5 space-y-1">
                    <div className="h-2 bg-white/[0.04] rounded-full overflow-hidden relative">
                      <div
                        className="h-full bg-[#3F3F46] rounded-full"
                        style={{ width: `${rawPct}%` }}
                      />
                      <div
                        className="h-full bg-[#C96A6A] rounded-full absolute top-0 left-0"
                        style={{ width: `${exoPct}%` }}
                      />
                    </div>
                    <div className="h-1.5 bg-white/[0.03] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#E5D5B7] rounded-full"
                        style={{ width: `${shapPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="col-span-3 text-right font-mono text-[10.5px] space-x-2">
                    <span className="text-[#A1A1AA]">U:{a.exogenous_shock_z}σ</span>
                    <span className="text-[#E5D5B7] font-medium">
                      {(a.shapley_score * 100).toFixed(1)}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Chart 2: 14 x 6 Granger Lead-Lag Temporal Precedence Heatmap */}
        <section className="xl:col-span-5 surface-panel rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#E5D5B7]" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                  Granger Lead-Lag Precedence Matrix
                </h2>
              </div>
              <span className="text-[10.5px] font-mono text-[#7B9BB8]">
                {hoveredCell
                  ? `${hoveredCell.node} @ lag ${hoveredCell.lag}: ${hoveredCell.val.toFixed(2)}`
                  : 'Target: sla_error_rate'}
              </span>
            </div>
            <p className="text-[11.5px] text-[#71717A]">
              Cross-correlation intensity of each node leading customer SLA breach across discrete ticks t-1 through t-6.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-[10.5px] font-mono">
              <thead>
                <tr className="text-[#63636E]">
                  <th className="text-left font-normal pb-1">Node</th>
                  {[1, 2, 3, 4, 5, 6].map((lag) => (
                    <th key={lag} className="text-center font-normal pb-1">
                      t-{lag}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {attrs.map((a) => {
                  const row = grangerMatrix[a.node_id] || [0, 0, 0, 0, 0, 0];
                  return (
                    <tr key={a.node_id}>
                      <td className="text-[#A1A1AA] pr-2 truncate max-w-[130px]">{a.node_id}</td>
                      {row.map((val, idx) => {
                        const alpha = Math.max(0.05, Math.min(0.92, val));
                        return (
                          <td
                            key={idx}
                            onMouseEnter={() =>
                              setHoveredCell({ node: a.node_id, lag: idx + 1, val })
                            }
                            onMouseLeave={() => setHoveredCell(null)}
                            className="h-6 w-10 text-center rounded transition cursor-crosshair border border-white/[0.04]"
                            style={{
                              backgroundColor: `rgba(229, 213, 183, ${(alpha * 0.55).toFixed(3)})`,
                              color: val > 0.55 ? '#09090B' : '#A1A1AA',
                            }}
                          >
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Row 2: Synchronized Cross-Strata Telemetry Scrubber (7 cols) + OpenTelemetry Trace Waterfall (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold tracking-[0.1em] text-[#E4E4E7]">
                <span className="uppercase">Synchronized Cross-Strata Shock Cascade</span>{' '}
                <span className="font-mono font-normal text-[#A1A1AA]">(log |Δσ|)</span>
              </h2>
            </div>
            <div className="flex items-center gap-3 text-[10.5px] font-mono">
              {OVERLAY_NODES.map((n) => (
                <span key={n.id} className="flex items-center gap-1.5 text-[#A1A1AA]">
                  <span className="w-2.5 h-[2px]" style={{ backgroundColor: n.color }} />
                  {n.label}
                </span>
              ))}
            </div>
          </div>

          <div className="surface-inset rounded-lg p-3">
            <svg
              viewBox={`0 0 ${multiCurves.w} ${multiCurves.h}`}
              className="w-full h-48 overflow-visible"
              onMouseLeave={() => setScrubIdx(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                setScrubIdx(Math.round(frac * (multiCurves.nPts - 1)));
              }}
            >
              {[0.25, 0.5, 0.75].map((g) => (
                <line
                  key={g}
                  x1={multiCurves.padX}
                  y1={multiCurves.padY + g * (multiCurves.h - 2 * multiCurves.padY)}
                  x2={multiCurves.w - multiCurves.padX}
                  y2={multiCurves.padY + g * (multiCurves.h - 2 * multiCurves.padY)}
                  stroke="rgba(255,255,255,0.05)"
                />
              ))}

              {multiCurves.paths.map((p) => (
                <path
                  key={p.id}
                  d={p.d}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={1.7}
                  opacity={0.9}
                />
              ))}

              {scrubIdx !== null && (
                <line
                  x1={
                    multiCurves.padX +
                    (scrubIdx / Math.max(1, multiCurves.nPts - 1)) *
                      (multiCurves.w - 2 * multiCurves.padX)
                  }
                  y1={multiCurves.padY}
                  x2={
                    multiCurves.padX +
                    (scrubIdx / Math.max(1, multiCurves.nPts - 1)) *
                      (multiCurves.w - 2 * multiCurves.padX)
                  }
                  y2={multiCurves.h - multiCurves.padY}
                  stroke="rgba(229, 213, 183, 0.45)"
                  strokeDasharray="3,3"
                />
              )}
            </svg>

            <div className="mt-2 pt-2 border-t border-white/[0.05] grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10.5px]">
              {OVERLAY_NODES.map((n) => {
                const raw = incident.telemetry_series[n.id] || [];
                const idx = scrubIdx !== null ? scrubIdx : raw.length - 1;
                const val = raw[idx];
                return (
                  <div key={n.id} className="flex items-center justify-between px-2 py-1 rounded bg-white/[0.02]">
                    <span style={{ color: n.color }}>{n.label.split(' ')[0]}</span>
                    <span className="text-[#F4F4F5]">{val !== undefined ? val : '—'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Chart 4: OpenTelemetry Distributed Trace Waterfall Gantt */}
        <section className="xl:col-span-5 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                OpenTelemetry Trace Waterfall
              </h2>
            </div>
            <span className="text-[10.5px] font-mono text-[#63636E]">
              {incident.trace_spans.length} spans ingested
            </span>
          </div>

          <div className="space-y-3">
            {incident.trace_spans.map((sp, i) => {
              const widthPct = Math.max(8, (sp.duration_ms / maxSpanMs) * 100);
              const indent = sp.parent_span_id ? Math.min(28, i * 10) : 0;
              return (
                <div
                  key={sp.span_id}
                  className={`rounded-lg p-3 border space-y-2 ${
                    sp.injection_flagged
                      ? 'bg-[#C96A6A]/[0.08] border-[#C96A6A]/35'
                      : 'surface-inset'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[#F4F4F5] font-medium truncate">{sp.service}</span>
                      <span
                        className={`text-[9.5px] px-1.5 py-0.5 rounded ${
                          sp.injection_flagged
                            ? 'bg-[#C96A6A]/20 text-[#E8A5A5]'
                            : sp.status_code === 'OK'
                            ? 'bg-[#5E9E82]/15 text-[#7DC0A2]'
                            : 'bg-[#C79D52]/15 text-[#DFC085]'
                        }`}
                      >
                        {sp.injection_flagged ? 'QUARANTINED' : sp.status_code}
                      </span>
                    </div>
                    <span className="text-[#A1A1AA] shrink-0">{sp.duration_ms.toFixed(1)} ms</span>
                  </div>

                  {/* Waterfall Duration Bar */}
                  <div className="h-2 bg-white/[0.04] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        marginLeft: `${indent}%`,
                        width: `${Math.min(100 - indent, widthPct)}%`,
                        backgroundColor: sp.injection_flagged
                          ? '#C96A6A'
                          : sp.status_code === '503'
                          ? '#C79D52'
                          : '#7B9BB8',
                      }}
                    />
                  </div>

                  <div className="text-[11px] font-mono text-[#A1A1AA] leading-relaxed break-words flex items-start gap-1.5">
                    {sp.injection_flagged && (
                      <ShieldAlert className="w-3.5 h-3.5 text-[#C96A6A] shrink-0 mt-0.5" />
                    )}
                    <span>{sp.sanitized_message}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
