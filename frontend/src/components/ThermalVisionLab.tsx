import React, { useState } from 'react';
import { Camera, Flame, ScanLine } from 'lucide-react';
import { ParallaxAPI } from '../api/client';
import type { VisualInspectionReport } from '../types/parallax';

interface Props {
  inspections: VisualInspectionReport[];
  onSelectNode: (nodeId: string) => void;
}

export const ThermalVisionLab: React.FC<Props> = ({ inspections, onSelectNode }) => {
  const [activeModality, setActiveModality] = useState<'thermal_ir' | 'optical_rgb'>('thermal_ir');

  const activeReport =
    inspections.find((i) => i.modality === activeModality) || inspections[0];

  if (!activeReport) return null;

  return (
    <div className="bg-[#0B0F17] border border-slate-800/90 rounded-lg overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 bg-[#0F1520] border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScanLine className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Multimodal Hardware Vision Lab
          </h2>
        </div>

        <div className="flex items-center gap-1 bg-[#080B11] p-0.5 rounded border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveModality('thermal_ir')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 transition ${
              activeModality === 'thermal_ir'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            FLIR Thermal IR
          </button>
          <button
            type="button"
            onClick={() => setActiveModality('optical_rgb')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 transition ${
              activeModality === 'optical_rgb'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Macro Optical RGB
          </button>
        </div>
      </div>

      <div className="p-3 space-y-3">
        <div className="relative rounded-md overflow-hidden border border-slate-800 bg-black aspect-[4/3]">
          <img
            src={ParallaxAPI.assetUrl(activeReport.asset_url)}
            alt={`${activeReport.modality} hardware inspection`}
            className="w-full h-full object-cover"
          />

          <svg
            viewBox="0 0 1000 750"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            {activeReport.hotspots.map((roi) => {
              const [x1, y1, x2, y2] = roi.bbox_norm;
              const [cx, cy] = roi.centroid_norm;
              const rx = x1 * 1000;
              const ry = y1 * 750;
              const rw = (x2 - x1) * 1000;
              const rh = (y2 - y1) * 750;
              const px = cx * 1000;
              const py = cy * 750;

              const tagW = 248;
              const tagX = Math.min(840 - tagW, Math.max(12, rx));
              const tagY = Math.max(12, ry - 26);

              return (
                <g
                  key={roi.roi_id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${roi.classification} anchored to ${roi.mapped_node_id}`}
                  onClick={() => onSelectNode(roi.mapped_node_id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectNode(roi.mapped_node_id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  <rect
                    x={rx}
                    y={ry}
                    width={rw}
                    height={rh}
                    fill="rgba(244, 63, 94, 0.14)"
                    stroke="#22d3ee"
                    strokeWidth={3}
                    strokeDasharray="8,4"
                  />
                  <line x1={px - 16} y1={py} x2={px + 16} y2={py} stroke="#f43f5e" strokeWidth={2.5} />
                  <line x1={px} y1={py - 16} x2={px} y2={py + 16} stroke="#f43f5e" strokeWidth={2.5} />
                  <rect
                    x={tagX}
                    y={tagY}
                    width={tagW}
                    height={22}
                    rx={3}
                    fill="rgba(9, 13, 22, 0.92)"
                    stroke="#22d3ee"
                    strokeWidth={1.2}
                  />
                  <text
                    x={tagX + 7}
                    y={tagY + 15}
                    fill="#67e8f9"
                    fontSize="13"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {roi.mapped_node_id}
                    {roi.peak_estimated_temp_c ? ` · ${roi.peak_estimated_temp_c}°C` : ''}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="absolute top-2 left-2 px-2 py-1 rounded bg-slate-950/85 border border-slate-700/80 text-[10px] font-mono text-slate-200 flex items-center gap-2">
            <span>ANCHOR: {activeReport.target_node}</span>
            <span
              className={`px-1.5 py-0.5 rounded font-semibold ${
                activeReport.anomaly_score > 0.5
                  ? 'bg-rose-500/25 text-rose-300 border border-rose-500/40'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              }`}
            >
              SCORE {(activeReport.anomaly_score * 100).toFixed(0)}%
            </span>
          </div>

          {activeReport.peak_temp_c !== null && (
            <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded bg-slate-950/90 border border-slate-800 text-[11px] font-mono flex items-center gap-3">
              <span
                className={
                  activeReport.anomaly_score > 0.5
                    ? 'text-rose-300 font-semibold'
                    : 'text-emerald-300 font-semibold'
                }
              >
                PEAK {activeReport.peak_temp_c.toFixed(1)}°C
              </span>
              <span className="text-slate-400">
                BASE {activeReport.baseline_temp_c?.toFixed(1)}°C
              </span>
            </div>
          )}
        </div>

        <div className="bg-[#090D15] border border-slate-800 rounded p-2.5 space-y-2">
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {activeReport.diagnostic_notes}
          </p>

          {activeReport.hotspots.length > 0 ? (
            <div className="space-y-1.5 pt-1">
              {activeReport.hotspots.map((h) => (
                <button
                  key={h.roi_id}
                  type="button"
                  onClick={() => onSelectNode(h.mapped_node_id)}
                  className="w-full text-left px-2.5 py-1.5 rounded bg-[#0F1624] hover:bg-slate-800/80 border border-slate-800 flex items-center justify-between text-[11px] transition"
                >
                  <span className="font-mono text-cyan-300 truncate pr-2">
                    {h.classification}
                  </span>
                  <span className="font-mono text-slate-400 shrink-0">
                    → {h.mapped_node_id}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="text-[11px] font-mono text-emerald-400">
              ✓ Zero visual hardware anomalies segmented; physical overheating eliminated.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
