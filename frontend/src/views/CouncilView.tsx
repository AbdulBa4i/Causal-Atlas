import React, { useEffect, useState } from 'react';
import { BookOpen, Bot, Cpu, GitCompare, Search } from 'lucide-react';
import { ParallaxAPI } from '../api/client';
import type { IncidentDetail, KnowledgeHit, RoleType } from '../types/parallax';

interface Props {
  incident: IncidentDetail;
  role: RoleType;
  onJumpToNode: (nodeId: string) => void;
}

export const CouncilView: React.FC<Props> = ({ incident, role, onJumpToNode }) => {
  const [selectedAgentId, setSelectedAgentId] = useState<string>(
    incident.agent_council_trace[0]?.execution_id || ''
  );
  const [ragQuery, setRagQuery] = useState('');
  const [customHits, setCustomHits] = useState<KnowledgeHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  useEffect(() => {
    setSelectedAgentId(incident.agent_council_trace[0]?.execution_id || '');
    setCustomHits(null);
    setSearchErr(null);
  }, [incident.incident_id]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ragQuery.trim().length < 2) return;
    setSearching(true);
    setSearchErr(null);
    try {
      const hits = await ParallaxAPI.searchKnowledge(ragQuery.trim(), role);
      setCustomHits(hits);
    } catch (err) {
      setSearchErr(err instanceof Error ? err.message : String(err));
    } finally {
      setSearching(false);
    }
  };

  const agents = incident.agent_council_trace;
  const selectedAgent =
    agents.find((a) => a.execution_id === selectedAgentId) || agents[0];
  const cr = incident.contradiction_report;
  const displayedHits = customHits ?? incident.knowledge_hits;

  // Log-scaled Gantt bars so fast symbolic specialists (2-15ms) and GPU LLM (~1000ms) remain legible together
  const totalSpan = Math.max(
    20,
    ...agents.map((a) => a.started_offset_ms + a.latency_ms)
  );
  const toLogPct = (ms: number) =>
    (Math.log10(1 + Math.max(0, ms)) / Math.log10(1 + totalSpan)) * 100;

  // 4-Axis Modality Radar geometry with generous label breathing room
  const radarEntries = Object.entries(cr.modality_agreement);
  const cx = 165;
  const cy = 115;
  const radius = 64;
  const radarPts = radarEntries.map(([key, score], idx) => {
    const angle = (idx / Math.max(1, radarEntries.length)) * Math.PI * 2 - Math.PI / 2;
    return {
      key,
      score,
      x: cx + Math.cos(angle) * radius * score,
      y: cy + Math.sin(angle) * radius * score,
      lx: cx + Math.cos(angle) * (radius + 32),
      ly: cy + Math.sin(angle) * (radius + 22),
      ax: cx + Math.cos(angle) * radius,
      ay: cy + Math.sin(angle) * radius,
    };
  });
  const radarPolygon = radarPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="space-y-5">
      {/* Row 1: 4-Wave Concurrency Gantt (7 cols) + Modality Belief Radar (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 surface-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                4-Wave 8-Agent Concurrency Execution Gantt
              </h2>
            </div>
            <span className="text-[10.5px] font-mono text-[#63636E]">
              Log-Time Scale · Total {totalSpan.toFixed(1)} ms
            </span>
          </div>

          <div className="space-y-2">
            {agents.map((ag) => {
              const leftPct = toLogPct(ag.started_offset_ms);
              const rightPct = toLogPct(ag.started_offset_ms + Math.max(ag.latency_ms, 1.2));
              const widthPct = Math.max(4, rightPct - leftPct);
              const isGpu =
                ag.inference_mode.includes('ollama') || ag.inference_mode.includes('hybrid');
              const isSelected = selectedAgent?.execution_id === ag.execution_id;

              return (
                <button
                  key={ag.execution_id}
                  type="button"
                  onClick={() => setSelectedAgentId(ag.execution_id)}
                  className={`w-full text-left rounded-lg p-2.5 border transition grid grid-cols-12 gap-3 items-center ${
                    isSelected
                      ? 'bg-white/[0.05] border-[#E5D5B7]/40'
                      : 'surface-inset hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="col-span-5 min-w-0 flex items-center gap-2">
                    <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-white/[0.05] text-[#E5D5B7]">
                      W{ag.wave}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F4F5] truncate">
                        {ag.role_title}
                      </div>
                      <div className="text-[10px] font-mono text-[#63636E] truncate">
                        {ag.model_name}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-5">
                    <div className="h-3 bg-white/[0.03] rounded-full relative overflow-hidden">
                      <div
                        className="h-full rounded-full absolute top-0"
                        style={{
                          left: `${Math.min(94, leftPct)}%`,
                          width: `${Math.min(100 - leftPct, widthPct)}%`,
                          backgroundColor: isGpu ? '#5E9E82' : '#7B9BB8',
                        }}
                      />
                    </div>
                  </div>

                  <div className="col-span-2 text-right font-mono text-[10.5px] text-[#A1A1AA]">
                    {ag.latency_ms.toFixed(1)} ms
                  </div>
                </button>
              );
            })}
          </div>

          {selectedAgent && (
            <div className="surface-inset rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold text-[#E5D5B7]">
                  {selectedAgent.role_title} ({selectedAgent.agent_id})
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-[#A1A1AA] inline-flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-[#5E9E82]" /> {selectedAgent.inference_mode}
                </span>
              </div>
              <p className="text-xs text-[#D4D4D8] leading-relaxed">{selectedAgent.summary}</p>
              <div className="flex flex-wrap gap-1.5">
                {selectedAgent.tools_invoked.map((t) => (
                  <span
                    key={t}
                    className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.03] border border-white/[0.06] text-[#7B9BB8]"
                  >
                    ƒ {t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Modality Belief Convergence Radar */}
        <section className="xl:col-span-5 surface-panel rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#E5D5B7]" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                  Epistemic Belief Convergence Radar
                </h2>
              </div>
              <span className="text-xs font-mono font-semibold text-[#5E9E82]">
                {(cr.calibrated_confidence * 100).toFixed(1)}% Posterior
              </span>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">{cr.resolution_summary}</p>
          </div>

          <div className="surface-inset rounded-lg py-3 flex items-center justify-center">
            <svg viewBox="0 0 330 230" className="w-full max-w-[340px] h-auto">
              {[0.25, 0.5, 0.75, 1].map((ring) => (
                <circle
                  key={ring}
                  cx={cx}
                  cy={cy}
                  r={radius * ring}
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                />
              ))}
              {radarPts.map((p) => (
                <line
                  key={p.key}
                  x1={cx}
                  y1={cy}
                  x2={p.ax}
                  y2={p.ay}
                  stroke="rgba(255,255,255,0.08)"
                />
              ))}
              <polygon
                points={radarPolygon}
                fill="rgba(229, 213, 183, 0.16)"
                stroke="#E5D5B7"
                strokeWidth={1.6}
              />
              {radarPts.map((p) => (
                <g key={`lbl_${p.key}`}>
                  <circle cx={p.x} cy={p.y} r={3.2} fill="#E5D5B7" />
                  <text
                    x={p.lx}
                    y={p.ly}
                    textAnchor="middle"
                    fill="#A1A1AA"
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {p.key.split('_')[0]} ({Math.round(p.score * 100)}%)
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[10.5px]">
            {radarEntries.map(([mod, score]) => (
              <div key={mod} className="surface-inset rounded px-2.5 py-1.5 flex justify-between">
                <span className="text-[#A1A1AA] truncate pr-2">{mod.replace(/_/g, ' ')}</span>
                <span className={score > 0.7 ? 'text-[#5E9E82]' : 'text-[#C79D52]'}>
                  {(score * 100).toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Row 2: Refuted Contradictions (6 cols) + Hybrid BM25 + SVD Knowledge Store (6 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-6 surface-panel rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
              Refuted Cross-Modal Contradictions ({cr.conflicts.length})
            </h2>
            <span className="text-[10.5px] font-mono text-[#C79D52]">
              {cr.consensus_status.replace(/_/g, ' ')}
            </span>
          </div>

          {cr.conflicts.length === 0 ? (
            <div className="surface-inset rounded-lg p-6 text-center text-xs text-[#5E9E82] font-mono">
              ✓ Unanimous cross-modal alignment — zero symptom-trap contradictions detected.
            </div>
          ) : (
            <div className="space-y-3">
              {cr.conflicts.map((c) => (
                <div
                  key={c.conflict_id}
                  className="rounded-lg p-3.5 bg-[#C79D52]/[0.06] border border-[#C79D52]/25 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onJumpToNode(c.naive_hypothesis_node)}
                      className="text-xs font-semibold text-[#DFC085] hover:underline"
                    >
                      Refuted Trap: {c.naive_hypothesis_node} → True Root: {c.verified_root_cause_node}
                    </button>
                    <span className="text-[10px] font-mono text-[#A1A1AA]">
                      Divergence {(c.divergence_score * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-[#D4D4D8] bg-[#09090B]/80 p-2 rounded border border-white/[0.06]">
                    {c.naive_claim}
                  </div>
                  <ul className="space-y-1">
                    {c.refutation_evidence.map((ev, idx) => (
                      <li key={idx} className="text-[11.5px] text-[#A1A1AA] flex items-start gap-2">
                        <span className="text-[#E5D5B7]">—</span>
                        <span>{ev}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-6 surface-panel rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#E5D5B7]" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E4E4E7]">
                Hybrid FTS5 BM25 + SVD Semantic Knowledge Store
              </h2>
            </div>
            {customHits && (
              <button
                type="button"
                onClick={() => {
                  setCustomHits(null);
                  setRagQuery('');
                }}
                className="text-[11px] font-mono text-[#E5D5B7] hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={ragQuery}
              onChange={(e) => setRagQuery(e.target.value)}
              placeholder="Search SOPs & postmortems (e.g., optical attenuation, valve cavitation, PDU sag)..."
              className="flex-1 bg-[#0C0C0F] border border-white/[0.09] rounded-lg px-3 py-2 text-xs text-[#F4F4F5] placeholder:text-[#63636E] focus:outline-none focus:border-[#E5D5B7]/50"
            />
            <button
              type="submit"
              disabled={searching}
              className="px-3.5 py-2 rounded-lg bg-[#E5D5B7]/12 hover:bg-[#E5D5B7]/20 border border-[#E5D5B7]/30 text-xs font-medium text-[#E5D5B7] inline-flex items-center gap-1.5 transition"
            >
              <Search className="w-3.5 h-3.5" />
              {searching ? '...' : 'Search'}
            </button>
          </form>

          {searchErr && (
            <div className="text-xs text-[#E8A5A5] bg-[#C96A6A]/10 border border-[#C96A6A]/30 rounded px-3 py-2">
              {searchErr}
            </div>
          )}

          <div className="space-y-2.5">
            {displayedHits.length === 0 ? (
              <div className="text-xs text-[#71717A] py-4 text-center">
                No matching SOPs or postmortems found.
              </div>
            ) : (
              displayedHits.map((hit) => (
                <div key={hit.doc_id} className="surface-inset rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#E5D5B7]">{hit.title}</span>
                    <span className="text-[10px] font-mono text-[#7B9BB8] shrink-0">
                      RRF {hit.rrf_score} · cos {hit.vector_similarity}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#A1A1AA] leading-relaxed">{hit.excerpt}</p>
                  <div className="text-[9.5px] font-mono text-[#63636E]">
                    SHA-256: {hit.sha256_hash.slice(0, 28)}…
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
