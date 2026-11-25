import React, { useState } from 'react';
import { Camera, Crosshair, Flame, Grid, Thermometer } from 'lucide-react';
import { ParallaxAPI } from '../api/client';
import type { VisualInspectionReport } from '../types/parallax';

interface Props {
  inspections: VisualInspectionReport[];
  onJumpToNode: (nodeId: string) => void;
}

export const VisionLabView: React.FC<Props> = ({ inspections, onJumpToNode }) => {
  const [showThermalGrid, setShowThermalGrid] = useState(false);
  const [probe, setProbe] = useState<{ xPct: number; yPct: number; tempC: number } | null>(null);

  const ir = inspections.find((i) => i.modality === 'thermal_ir');
  const opt = inspections.find((i) => i.modality === 'optical_rgb');

  const handleThermalHover = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ir || !ir.temp_grid_c || ir.temp_grid_c.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const fx = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
    const fy = Math.max(0, Math.min(0.999, (e.clientY - rect.top) / rect.height));
    const rows = ir.temp_grid_c.length;
    const cols = ir.temp_grid_c[0].length;
    const r = Math.min(rows - 1, Math.floor(fy * rows));
    const c = Math.min(cols - 1, Math.floor(fx * cols));
    setProbe({
      xPct: Math.round(fx * 100),
      yPct: Math.round(fy * 100),
      tempC: ir.temp_grid_c[r][c],
    });
  };

  const maxHistPct = Math.max(1, ...(ir?.temp_histogram.map((b) => b.pixel_pct) || [1]));

  return (
    <div className="space-y-5">
      {/* Split-View Dual Hardware Inspection Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Left: Radiometric FLIR Thermal IR with Live Cursor °C Probe */}
        {ir && (
          <section className="surface-panel rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#E5D5B7]" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                  FLIR Radiometric Thermography · Rack-04
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowThermalGrid((v) => !v)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-mono border inline-flex items-center gap-1.5 transition ${
                    showThermalGrid
                      ? 'bg-[#E5D5B7]/15 border-[#E5D5B7]/40 text-[#E5D5B7]'
                      : 'bg-white/[0.03] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  <Grid className="w-3 h-3" />
                  {showThermalGrid ? 'Hide Grid' : '24×32 Grid'}
                </button>
                <span
                  className={`text-[10.5px] font-mono px-2 py-0.5 rounded border ${
                    ir.anomaly_score > 0.5
                      ? 'bg-[#C96A6A]/15 border-[#C96A6A]/40 text-[#E8A5A5]'
                      : 'bg-[#5E9E82]/15 border-[#5E9E82]/40 text-[#7DC0A2]'
                  }`}
                >
                  ANOMALY {(ir.anomaly_score * 100).toFixed(0)}%
                </span>
              </div>
            </div>

            <div className="p-4 space-y-3.5">
              <div
                className="relative rounded-lg overflow-hidden border border-white/[0.08] bg-black aspect-[4/3] cursor-crosshair"
                onMouseMove={handleThermalHover}
                onMouseLeave={() => setProbe(null)}
              >
                <img
                  src={ParallaxAPI.assetUrl(ir.asset_url)}
                  alt="Rack-04 FLIR Radiometric Thermography"
                  className="w-full h-full object-cover"
                />

                {/* Optional 24x32 Calibrated Thermal Matrix Overlay */}
                {showThermalGrid && ir.temp_grid_c.length > 0 && (
                  <svg
                    viewBox="0 0 32 24"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    {ir.temp_grid_c.map((row, rIdx) =>
                      row.map((val, cIdx) => {
                        if (val < 58) return null;
                        const alpha = Math.min(0.55, (val - 55) / 50);
                        return (
                          <rect
                            key={`${rIdx}_${cIdx}`}
                            x={cIdx}
                            y={rIdx}
                            width={1}
                            height={1}
                            fill={`rgba(229, 213, 183, ${alpha.toFixed(2)})`}
                            stroke="rgba(255,255,255,0.12)"
                            strokeWidth={0.04}
                          />
                        );
                      })
                    )}
                  </svg>
                )}

                {/* Segmented ROI Polygons & Reticles */}
                <svg
                  viewBox="0 0 1000 750"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full"
                >
                  {ir.hotspots.map((roi) => {
                    const [x1, y1, x2, y2] = roi.bbox_norm;
                    const [cx, cy] = roi.centroid_norm;
                    const rx = x1 * 1000;
                    const ry = y1 * 750;
                    const rw = (x2 - x1) * 1000;
                    const rh = (y2 - y1) * 750;
                    const px = cx * 1000;
                    const py = cy * 750;
                    const tagW = 248;
                    const tagX = Math.min(835 - tagW, Math.max(14, rx));
                    const tagY = Math.max(14, ry - 28);

                    return (
                      <g
                        key={roi.roi_id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onJumpToNode(roi.mapped_node_id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onJumpToNode(roi.mapped_node_id);
                          }
                        }}
                        className="cursor-pointer focus:outline-none"
                      >
                        <rect
                          x={rx}
                          y={ry}
                          width={rw}
                          height={rh}
                          fill="rgba(229, 213, 183, 0.12)"
                          stroke="#E5D5B7"
                          strokeWidth={2.5}
                          strokeDasharray="8,4"
                        />
                        <line x1={px - 18} y1={py} x2={px + 18} y2={py} stroke="#E5D5B7" strokeWidth={2} />
                        <line x1={px} y1={py - 18} x2={px} y2={py + 18} stroke="#E5D5B7" strokeWidth={2} />
                        <rect
                          x={tagX}
                          y={tagY}
                          width={tagW}
                          height={22}
                          rx={4}
                          fill="rgba(9, 9, 11, 0.92)"
                          stroke="rgba(229, 213, 183, 0.6)"
                          strokeWidth={1.2}
                        />
                        <text
                          x={tagX + 8}
                          y={tagY + 15}
                          fill="#E5D5B7"
                          fontSize="12.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="600"
                        >
                          {roi.mapped_node_id} · {roi.peak_estimated_temp_c}°C
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Live Interactive Cursor Radiometric Temperature Readout */}
                <div className="absolute bottom-2.5 left-2.5 px-3 py-1.5 rounded-md bg-[#09090B]/92 border border-white/[0.1] text-[11px] font-mono flex items-center gap-3">
                  <span className="text-[#E5D5B7] flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5" />
                    {probe
                      ? `PROBE (${probe.xPct}%, ${probe.yPct}%): ${probe.tempC.toFixed(1)}°C`
                      : `PEAK ${ir.peak_temp_c?.toFixed(1)}°C · BASE ${ir.baseline_temp_c?.toFixed(1)}°C`}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#A1A1AA] leading-relaxed">{ir.diagnostic_notes}</p>
            </div>
          </section>
        )}

        {/* Right: Macro Optical Manifold Inspection */}
        {opt && (
          <section className="surface-panel rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#E5D5B7]" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                  Macro Optical RGB Inspection · Manifold Port B
                </h2>
              </div>
              <span
                className={`text-[10.5px] font-mono px-2 py-0.5 rounded border ${
                  opt.anomaly_score > 0.5
                    ? 'bg-[#C96A6A]/15 border-[#C96A6A]/40 text-[#E8A5A5]'
                    : 'bg-[#5E9E82]/15 border-[#5E9E82]/40 text-[#7DC0A2]'
                }`}
              >
                {opt.hotspots.length} ROI · {(opt.anomaly_score * 100).toFixed(0)}%
              </span>
            </div>

            <div className="p-4 space-y-3.5">
              <div className="relative rounded-lg overflow-hidden border border-white/[0.08] bg-black aspect-[4/3]">
                <img
                  src={ParallaxAPI.assetUrl(opt.asset_url)}
                  alt="Rack-04 Macro Optical Inspection"
                  className="w-full h-full object-cover"
                />
                <svg
                  viewBox="0 0 1000 750"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full"
                >
                  {opt.hotspots.map((roi) => {
                    const [x1, y1, x2, y2] = roi.bbox_norm;
                    const rx = x1 * 1000;
                    const ry = y1 * 750;
                    const rw = (x2 - x1) * 1000;
                    const rh = (y2 - y1) * 750;
                    return (
                      <g
                        key={roi.roi_id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onJumpToNode(roi.mapped_node_id)}
                        className="cursor-pointer focus:outline-none"
                      >
                        <rect
                          x={rx}
                          y={ry}
                          width={rw}
                          height={rh}
                          fill="rgba(201, 106, 106, 0.12)"
                          stroke="#E5D5B7"
                          strokeWidth={2.5}
                          strokeDasharray="6,4"
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>

              <p className="text-xs text-[#A1A1AA] leading-relaxed">{opt.diagnostic_notes}</p>

              <div className="flex flex-wrap gap-2">
                {opt.hotspots.length > 0 ? (
                  opt.hotspots.map((h) => (
                    <button
                      key={h.roi_id}
                      type="button"
                      onClick={() => onJumpToNode(h.mapped_node_id)}
                      className="px-2.5 py-1.5 rounded-md surface-inset hover:bg-white/[0.06] text-[11px] font-mono text-[#E5D5B7] transition"
                    >
                      {h.classification} → {h.mapped_node_id}
                    </button>
                  ))
                ) : (
                  <span className="text-xs font-mono text-[#5E9E82]">
                    ✓ Port B solenoid beacon extinguished; zero condensation texture detected.
                  </span>
                )}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Row 2: 16-Bin Calibrated Radiometric Thermal Distribution Histogram */}
      {ir && ir.temp_histogram.length > 0 && (
        <section className="surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Thermometer className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                Rack-04 Radiometric Pixel Temperature Distribution (36°C – 96°C)
              </h2>
            </div>
            <span className="text-[11px] font-mono text-[#C96A6A]">
              Symbolic Thermal Safety Ceiling: 82.0°C
            </span>
          </div>

          <div className="surface-inset rounded-lg p-4">
            <div className="grid grid-cols-16 gap-1.5 items-end h-36">
              {ir.temp_histogram.map((bin) => {
                // Square-root perceptual scaling keeps critical >82C thermal tail clearly legible
                const hPct =
                  bin.pixel_pct <= 0.01
                    ? 2
                    : Math.max(6, Math.sqrt(bin.pixel_pct / maxHistPct) * 100);
                const isDanger = bin.bin_end_c >= 82.0;
                const isWarn = !isDanger && bin.bin_end_c >= 66.0;
                return (
                  <div
                    key={bin.bin_start_c}
                    className="h-full flex flex-col justify-end items-center gap-1.5 group"
                    title={`${bin.bin_start_c}°C–${bin.bin_end_c}°C: ${bin.pixel_pct}% of rack pixels`}
                  >
                    <span className="text-[9px] font-mono text-[#71717A] opacity-0 group-hover:opacity-100 transition">
                      {bin.pixel_pct.toFixed(1)}%
                    </span>
                    <div
                      className="w-full rounded-t-sm transition-all"
                      style={{
                        height: `${hPct}%`,
                        backgroundColor: isDanger
                          ? '#C96A6A'
                          : isWarn
                          ? '#C79D52'
                          : '#7B9BB8',
                        opacity: bin.pixel_pct > 0.1 ? 0.85 : 0.2,
                      }}
                    />
                    <span className="text-[9px] font-mono text-[#63636E]">
                      {Math.round(bin.bin_start_c)}°
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
