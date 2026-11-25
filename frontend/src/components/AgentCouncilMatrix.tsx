import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Cpu,
  GitCompare,
  Search,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { ParallaxAPI } from '../api/client';
import type { IncidentDetail, KnowledgeHit, RoleType } from '../types/parallax';

interface Props {
  incident: IncidentDetail;
  role: RoleType;
  onSelectNode: (nodeId: string) => void;
}

export const AgentCouncilMatrix: React.FC<Props> = ({ incident, role, onSelectNode }) => {
  const [subTab, setSubTab] = useState<'council' | 'contradictions' | 'traces_rag'>('council');
  const [ragQuery, setRagQuery] = useState('');
  const [customHits, setCustomHits] = useState<KnowledgeHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  React.useEffect(() => {
    setCustomHits(null);
    setSearchError(null);
  }, [incident.incident_id]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ragQuery.trim().length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await ParallaxAPI.searchKnowledge(ragQuery.trim(), role);
      setCustomHits(res);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : String(err));
    } finally {
      setSearching(false);
    }
  };

  const displayedHits = customHits || incident.knowledge_hits;
  const cr = incident.contradiction_report;

  return (
    <div className="bg-[#0B0F17] border border-slate-800/90 rounded-lg overflow-hidden flex flex-col">
      <div className="px-4 py-2.5 bg-[#0F1520] border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Neuro-Symbolic Council & Contradiction Verifier
          </h2>
        </div>

        <div className="flex items-center gap-1 bg-[#080B11] p-0.5 rounded border border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('council')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
              subTab === 'council'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            8-Agent DAG ({incident.agent_council_trace.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('contradictions')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
              subTab === 'contradictions'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Contradictions ({cr.conflicts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('traces_rag')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
              subTab === 'traces_rag'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Traces & SOP RAG
          </button>
        </div>
      </div>

      <div className="p-4 flex-1">
        {subTab === 'council' && (
          <div className="space-y-2.5">
            {incident.agent_council_trace.map((ag) => (
              <div
                key={ag.execution_id}
                className="bg-[#090D15] border border-slate-800/90 rounded p-2.5 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                      W{ag.wave}
                    </span>
                    <span className="text-xs font-semibold text-slate-100">
                      {ag.role_title}
                    </span>
                    <code className="text-[10px] text-slate-400">({ag.agent_id})</code>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-mono">
                    <span
                      className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${
                        ag.inference_mode.includes('ollama') || ag.inference_mode.includes('hybrid')
                          ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      <Cpu className="w-3 h-3" />
                      {ag.model_name}
                    </span>
                    <span className="text-slate-400">{ag.latency_ms}ms</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{ag.summary}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {ag.tools_invoked.map((t) => (
                    <span
                      key={t}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800/80"
                    >
                      ƒ:{t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {subTab === 'contradictions' && (
          <div className="space-y-4">
            {/* Modality Agreement & Belief Calibration */}
            <div className="bg-[#090D15] border border-slate-800 rounded p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <GitCompare className="w-4 h-4 text-amber-400" />
                  Log-Odds Evidential Belief Calibration
                </span>
                <span className="text-xs font-mono font-bold text-emerald-400">
                  {(cr.calibrated_confidence * 100).toFixed(1)}% Posterior Confidence
                </span>
              </div>
              <p className="text-[11px] text-slate-300">{cr.resolution_summary}</p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {Object.entries(cr.modality_agreement).map(([mod, score]) => (
                  <div key={mod} className="bg-[#0D1320] border border-slate-800 rounded p-2">
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {mod.replace(/_/g, ' ')}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-900 rounded overflow-hidden">
                        <div
                          className={`h-full ${
                            score > 0.7 ? 'bg-cyan-400' : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.round(score * 100)}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-slate-200">
                        {(score * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Explicit Symptom-Trap Refutations */}
            {cr.conflicts.map((conf) => (
              <div
                key={conf.conflict_id}
                className="bg-amber-950/15 border border-amber-800/50 rounded p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectNode(conf.naive_hypothesis_node)}
                    className="text-xs font-semibold text-amber-300 hover:underline text-left"
                  >
                    Refuted Symptom Trap: {conf.naive_hypothesis_node} (Divergence {(conf.divergence_score * 100).toFixed(0)}%)
                  </button>
                  <span className="text-[10px] font-mono text-slate-400">{conf.naive_source}</span>
                </div>
                <div className="text-[11px] text-slate-300 bg-slate-950/70 p-2 rounded border border-slate-800 font-mono">
                  {conf.naive_claim}
                </div>
                <ul className="space-y-1 pl-1">
                  {conf.refutation_evidence.map((ev, idx) => (
                    <li key={idx} className="text-[11px] text-slate-300 flex items-start gap-1.5">
                      <span className="text-cyan-400 font-bold">›</span>
                      <span>{ev}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {subTab === 'traces_rag' && (
          <div className="space-y-4">
            {/* Sanitized OpenTelemetry Spans */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                Ingested OpenTelemetry Spans & Firewall Quarantine
              </div>
              {incident.trace_spans.map((sp) => (
                <div
                  key={sp.span_id}
                  className={`p-2 rounded border text-[11px] font-mono space-y-1 ${
                    sp.injection_flagged
                      ? 'bg-rose-950/30 border-rose-700/70 text-rose-200'
                      : 'bg-[#090D15] border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {sp.service} · {sp.span_id} ({sp.status_code})
                    </span>
                    <div className="flex items-center gap-2">
                      {sp.injection_flagged && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-600/30 text-rose-200 text-[10px] inline-flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" /> PROMPT INJECTION QUARANTINED
                        </span>
                      )}
                      <span className="text-slate-400">{sp.duration_ms}ms</span>
                    </div>
                  </div>
                  <div className="text-slate-300 break-words">{sp.sanitized_message}</div>
                </div>
              ))}
            </div>

            {/* Hybrid BM25 + Vector SOP Search */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                  Hybrid FTS5 BM25 + SVD Vector Knowledge Store
                </span>
                {customHits && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomHits(null);
                      setRagQuery('');
                    }}
                    className="text-[10px] text-cyan-400 hover:underline"
                  >
                    Reset to Incident Matches
                  </button>
                )}
              </div>

              <form onSubmit={handleSearch} className="flex gap-2">
                <input
                  type="text"
                  value={ragQuery}
                  onChange={(e) => setRagQuery(e.target.value)}
                  placeholder="Query SOPs & postmortems (e.g., optical attenuation, KV-cache, PDU sag)..."
                  className="flex-1 bg-[#080B12] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="px-3 py-1.5 rounded bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/50 text-xs font-medium text-cyan-200 flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  {searching ? '...' : 'Hybrid Search'}
                </button>
              </form>

              {searchError && (
                <div className="text-[11px] text-rose-300 bg-rose-950/40 border border-rose-800 rounded px-2.5 py-1.5">
                  Search error: {searchError}
                </div>
              )}

              <div className="space-y-2">
                {displayedHits.length === 0 && (
                  <div className="text-xs text-slate-400 py-2">
                    No matching SOP or postmortem documents found for query.
                  </div>
                )}
                {displayedHits.map((hit) => (
                  <div key={hit.doc_id} className="bg-[#090D15] border border-slate-800 rounded p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-cyan-300">{hit.title}</span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        RRF={hit.rrf_score} · cos={hit.vector_similarity}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">{hit.excerpt}</p>
                    <div className="text-[10px] font-mono text-slate-500">
                      SHA-256: {hit.sha256_hash.slice(0, 24)}…
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
