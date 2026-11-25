import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  History,
  Layers,
  Link2,
  Radio,
  ShieldCheck,
  UserCheck,
  Zap,
} from 'lucide-react';
import { ParallaxAPI } from './api/client';
import { AgentCouncilMatrix } from './components/AgentCouncilMatrix';
import { BenchmarkModal } from './components/BenchmarkModal';
import { CausalGraphView } from './components/CausalGraphView';
import { CounterfactualAndExecution } from './components/CounterfactualAndExecution';
import { ThermalVisionLab } from './components/ThermalVisionLab';
import type {
  BenchmarkResponse,
  ClusterTopology,
  HealthStatus,
  IncidentDetail,
  ParallaxStreamEvent,
  RoleType,
} from './types/parallax';

const DEMO_BUTTONS = [
  {
    key: 'scenario_1_thermal_cascade',
    short: 'Scenario 1 · Multimodal Cascade',
    badge: 'CV + SCM',
  },
  {
    key: 'scenario_2_compound_rdma_kv',
    short: 'Scenario 2 · Compound + Injection',
    badge: 'MULTI-ROOT + SEC',
  },
  {
    key: 'scenario_3_actuator_fault_recovery',
    short: 'Scenario 3 · Fault & Self-Healing',
    badge: 'ROLLBACK + FAILOVER',
  },
  {
    key: 'scenario_4_pdu_tier3_hitl',
    short: 'Scenario 4 · PDU Tier-3 HITL',
    badge: 'GOVERNANCE',
  },
];

export function App() {
  const [role, setRole] = useState<RoleType>('commander');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [topology, setTopology] = useState<ClusterTopology | null>(null);
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [incidentList, setIncidentList] = useState<
    Array<{
      incident_id: string;
      scenario_key: string;
      title: string;
      status: string;
      root_cause_node: string;
      calibrated_confidence: number;
    }>
  >([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('valve_pos_rack04b');
  const [events, setEvents] = useState<ParallaxStreamEvent[]>([]);
  const [triggerBusy, setTriggerBusy] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [auditOpen, setAuditOpen] = useState(false);
  const [auditData, setAuditData] = useState<{
    verification: { valid: boolean; checked_entries: number; head_hash: string; reason: string };
    entries: Array<{
      seq: number;
      timestamp: string;
      event_type: string;
      actor: string;
      incident_id: string | null;
      prev_hash: string;
      entry_hash: string;
    }>;
  } | null>(null);

  const [benchOpen, setBenchOpen] = useState(false);
  const [benchData, setBenchData] = useState<BenchmarkResponse | null>(null);
  const [benchBusy, setBenchBusy] = useState(false);

  const refreshCore = useCallback(
    async (targetIncidentId?: string) => {
      try {
        const [h, topo, list] = await Promise.all([
          ParallaxAPI.getHealth(role),
          ParallaxAPI.getTopology(role),
          ParallaxAPI.listIncidents(role),
        ]);
        setHealth(h);
        setTopology(topo);
        setIncidentList(list);

        const idToLoad = targetIncidentId || incident?.incident_id || list[0]?.incident_id;
        if (idToLoad) {
          const det = await ParallaxAPI.getIncident(idToLoad, role);
          setIncident(det);
          setSelectedNodeId(det.root_cause_node);
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : String(err));
      }
    },
    [role, incident?.incident_id]
  );

  useEffect(() => {
    void refreshCore();
  }, [role]);

  // Connect Real-Time SSE Event Stream
  useEffect(() => {
    const es = new EventSource(`${ParallaxAPI.streamUrl()}?role=${encodeURIComponent(role)}`);
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as ParallaxStreamEvent;
        setEvents((prev) => [...prev.slice(-39), parsed]);
      } catch {
        // ignore malformed keepalive
      }
    };
    return () => es.close();
  }, [role]);

  const handleTriggerScenario = async (scenarioKey: string) => {
    setTriggerBusy(scenarioKey);
    setErrorBanner(null);
    try {
      const created = await ParallaxAPI.triggerIncident({ scenario_key: scenarioKey }, role);
      setIncident(created);
      setSelectedNodeId(created.root_cause_node);
      const [h, list] = await Promise.all([
        ParallaxAPI.getHealth(role),
        ParallaxAPI.listIncidents(role),
      ]);
      setHealth(h);
      setIncidentList(list);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setTriggerBusy(null);
    }
  };

  const handleOpenAudit = async () => {
    if (auditOpen) {
      setAuditOpen(false);
      return;
    }
    try {
      const res = await ParallaxAPI.getAuditLedger(role);
      setAuditData(res);
      setAuditOpen(true);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRunBenchmark = async () => {
    setBenchOpen(true);
    setBenchBusy(true);
    try {
      const res = await ParallaxAPI.runBenchmarks(role);
      setBenchData(res);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setBenchBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">
      {/* Precision Top Command Bar */}
      <header className="sticky top-0 z-30 bg-[#0A0E17]/95 backdrop-blur border-b border-slate-800 px-4 py-2.5">
        <div className="max-w-[1640px] mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-center">
              <Layers className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-wider text-white">PARALLAX</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                  v1.0 · NEURO-SYMBOLIC CAUSAL TWIN
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Multimodal Structural Causal Inference, Vision Diagnostics & Counterfactual Resilience
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap text-[11px] font-mono">
            {health && (
              <>
                <span className="px-2 py-1 rounded bg-[#0F1522] border border-slate-800 flex items-center gap-1.5 text-slate-300">
                  <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                  {health.ollama_gpu.reachable
                    ? `GPU LLM: ${health.ollama_gpu.model}`
                    : 'SYMBOLIC ENGINE'}
                </span>

                <button
                  type="button"
                  onClick={handleOpenAudit}
                  className="px-2.5 py-1 rounded bg-emerald-950/40 hover:bg-emerald-950/70 border border-emerald-700/60 text-emerald-300 flex items-center gap-1.5 transition"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  SHA-256 LEDGER ({health.audit_chain.checked_entries} BLOCKS VERIFIED)
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleRunBenchmark}
              className="px-2.5 py-1 rounded bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-700/70 text-cyan-200 flex items-center gap-1.5 font-sans font-medium transition"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Run 12-Case Benchmark
            </button>

            <div className="flex items-center gap-1.5 bg-[#0F1522] border border-slate-700 rounded px-2 py-1">
              <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-slate-400">RBAC:</span>
              <select
                aria-label="Active RBAC Role"
                value={role}
                onChange={(e) => setRole(e.target.value as RoleType)}
                className="bg-transparent text-cyan-300 font-semibold focus:outline-none cursor-pointer"
              >
                <option value="commander" className="bg-slate-900">
                  commander
                </option>
                <option value="operator" className="bg-slate-900">
                  operator
                </option>
                <option value="viewer" className="bg-slate-900">
                  viewer (read-only)
                </option>
              </select>
            </div>
          </div>
        </div>
      </header>

      {/* Scenario Execution Strip */}
      <section className="bg-[#0B0F18] border-b border-slate-800/90 px-4 py-2">
        <div className="max-w-[1640px] mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-cyan-400" /> Live Scenario Triggers:
            </span>
            {DEMO_BUTTONS.map((btn) => {
              const active = incident?.scenario_key === btn.key;
              const loading = triggerBusy === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={triggerBusy !== null}
                  onClick={() => handleTriggerScenario(btn.key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium border flex items-center gap-2 transition ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-100'
                      : 'bg-[#101624] hover:bg-slate-800 border-slate-700/80 text-slate-300'
                  }`}
                >
                  <span>{loading ? 'Executing Waves...' : btn.short}</span>
                  <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-slate-950/90 text-cyan-300 border border-slate-700">
                    {btn.badge}
                  </span>
                </button>
              );
            })}
          </div>

          {incidentList.length > 1 && (
            <div className="flex items-center gap-1.5 text-xs">
              <History className="w-3.5 h-3.5 text-slate-400" />
              <select
                aria-label="Incident History"
                value={incident?.incident_id || ''}
                onChange={async (e) => {
                  try {
                    const det = await ParallaxAPI.getIncident(e.target.value, role);
                    setIncident(det);
                    setSelectedNodeId(det.root_cause_node);
                  } catch (err) {
                    setErrorBanner(err instanceof Error ? err.message : String(err));
                  }
                }}
                className="bg-[#101624] border border-slate-700 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
              >
                {incidentList.map((it) => (
                  <option key={it.incident_id} value={it.incident_id}>
                    {it.incident_id} · {it.root_cause_node} ({it.status})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {errorBanner && (
        <div className="max-w-[1640px] w-full mx-auto px-4 pt-3">
          <div className="bg-rose-950/60 border border-rose-700 text-rose-200 px-3.5 py-2 rounded text-xs flex items-center justify-between">
            <span>Operation Rejected: {errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-300 hover:text-white font-mono text-[11px]"
            >
              DISMISS
            </button>
          </div>
        </div>
      )}

      {/* Cryptographic SHA-256 Audit Chain Drawer */}
      {auditOpen && auditData && (
        <div className="max-w-[1640px] w-full mx-auto px-4 pt-3">
          <div className="bg-[#0B101B] border border-emerald-700/60 rounded-lg p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <Link2 className="w-4 h-4" />
                Immutable SHA-256 Hash-Chained Audit & Provenance Ledger — {auditData.verification.reason}
              </div>
              <button
                type="button"
                onClick={() => setAuditOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1 font-mono text-[10.5px]">
              {auditData.entries.map((e) => (
                <div
                  key={e.seq}
                  className="bg-slate-950/80 border border-slate-800 rounded px-2.5 py-1 flex items-center justify-between gap-3"
                >
                  <span className="text-cyan-300">
                    #{e.seq} [{e.event_type}] by {e.actor} {e.incident_id ? `(${e.incident_id})` : ''}
                  </span>
                  <span className="text-slate-400 truncate">
                    prev:{e.prev_hash.slice(0, 10)}… → sha256:{e.entry_hash.slice(0, 16)}…
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Executive Incident Banner & Split Workbench */}
      {incident && topology ? (
        <main className="max-w-[1640px] w-full mx-auto px-4 py-4 flex-1 space-y-4">
          {/* Executive Incident Synthesis Bar */}
          <div className="bg-[#0C111C] border border-slate-800 rounded-lg p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-8 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/50 text-rose-300 text-[10px] font-mono font-bold uppercase">
                  {incident.severity}
                </span>
                <h1 className="text-sm font-semibold text-white">{incident.title}</h1>
                <span className="text-[11px] font-mono text-cyan-300 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/60">
                  status: {incident.status}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {incident.executive_summary}
              </p>
            </div>

            <div className="lg:col-span-4 grid grid-cols-3 gap-2 text-center font-mono">
              <div className="bg-[#080B12] border border-slate-800 rounded p-2">
                <div className="text-[10px] text-slate-500">PRIMARY ROOT</div>
                <div className="text-xs font-bold text-rose-300 truncate mt-0.5">
                  {incident.root_cause_node}
                </div>
              </div>
              <div className="bg-[#080B12] border border-slate-800 rounded p-2">
                <div className="text-[10px] text-slate-500">CONFIDENCE</div>
                <div className="text-xs font-bold text-emerald-400 mt-0.5">
                  {(incident.calibrated_confidence * 100).toFixed(1)}%
                </div>
              </div>
              <div className="bg-[#080B12] border border-slate-800 rounded p-2">
                <div className="text-[10px] text-slate-500">OBSERVED SLA ERR</div>
                <div className="text-xs font-bold text-amber-300 mt-0.5">
                  {incident.telemetry_latest.sla_error_rate}%
                </div>
              </div>
            </div>
          </div>

          {/* 12-Column Precision Workbench Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 space-y-4">
              <CausalGraphView
                topology={topology}
                incident={incident}
                selectedNodeId={selectedNodeId}
                onSelectNode={setSelectedNodeId}
              />

              <CounterfactualAndExecution
                topology={topology}
                incident={incident}
                role={role}
                onIncidentUpdated={() => refreshCore(incident.incident_id)}
              />
            </div>

            <div className="xl:col-span-5 space-y-4">
              <ThermalVisionLab
                inspections={incident.visual_inspections}
                onSelectNode={setSelectedNodeId}
              />

              <AgentCouncilMatrix
                incident={incident}
                role={role}
                onSelectNode={setSelectedNodeId}
              />
            </div>
          </div>
        </main>
      ) : (
        <div className="flex-1 flex items-center justify-center text-sm text-slate-400 gap-2">
          <Activity className="w-4 h-4 animate-spin text-cyan-400" />
          Initializing PARALLAX Cyber-Physical Digital Twin...
        </div>
      )}

      {/* Live SSE Telemetry Stream Footer */}
      <footer className="bg-[#090C14] border-t border-slate-800 px-4 py-2 text-[11px] font-mono">
        <div className="max-w-[1640px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0 animate-pulse" />
            <span className="text-slate-400 shrink-0">LIVE SSE STREAM:</span>
            {events.length > 0 ? (
              <span className="text-cyan-300 truncate">
                [{events[events.length - 1].actor}] {events[events.length - 1].message}
              </span>
            ) : (
              <span className="text-slate-500">Connected · awaiting stream events</span>
            )}
          </div>
          <span className="text-slate-500 shrink-0">MCP Server Ready · SQLite 3.45 WAL</span>
        </div>
      </footer>

      <BenchmarkModal
        open={benchOpen}
        onClose={() => setBenchOpen(false)}
        data={benchData}
        running={benchBusy}
        onRun={handleRunBenchmark}
      />
    </div>
  );
}
export default App;
