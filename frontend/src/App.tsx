import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart2,
  Bot,
  Command,
  Compass,
  Cpu,
  Eye,
  FlaskConical,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { ParallaxAPI } from './api/client';
import type {
  BenchmarkResponse,
  ClusterTopology,
  HealthStatus,
  IncidentDetail,
  ParallaxStreamEvent,
  RoleType,
  WorkspaceTab,
} from './types/parallax';
import { AnalyticsView } from './views/AnalyticsView';
import { CouncilView } from './views/CouncilView';
import { CounterfactualTwinView } from './views/CounterfactualTwinView';
import { GovernanceBenchView } from './views/GovernanceBenchView';
import { TopologyView } from './views/TopologyView';
import { VisionLabView } from './views/VisionLabView';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  shortcut: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'topology', label: 'Causal Topology', shortcut: '1', subtitle: 'DAG & Node Residuals', icon: Compass },
  { id: 'analytics', label: 'Telemetry & Analytics', shortcut: '2', subtitle: 'Shapley, Granger & Traces', icon: BarChart2 },
  { id: 'vision', label: 'Multimodal Vision', shortcut: '3', subtitle: 'FLIR Probe & Optical Lab', icon: Eye },
  { id: 'council', label: 'Agent Council', shortcut: '4', subtitle: 'Wave Gantt & Belief Radar', icon: Bot },
  { id: 'twin', label: 'Counterfactual Twin', shortcut: '5', subtitle: 'do(X) Forecast & Recovery', icon: FlaskConical },
  { id: 'governance', label: 'Governance & Bench', shortcut: '6', subtitle: 'SHA-256 Chain & Eval', icon: ShieldCheck },
];

const SCENARIO_OPTIONS = [
  { key: 'scenario_1_thermal_cascade', label: 'S1 · Multimodal Valve Cavitation Cascade' },
  { key: 'scenario_2_compound_rdma_kv', label: 'S2 · Compound 800G Optical + KV + Injection' },
  { key: 'scenario_3_actuator_fault_recovery', label: 'S3 · Actuator Seizure, Rollback & Failover' },
  { key: 'scenario_4_pdu_tier3_hitl', label: 'S4 · Rack PDU Sag & Tier-3 Commander HITL' },
  { key: 'scenario_5_sensor_blind_valve', label: 'S5 · Sensor-Blind Frozen Encoder (Suhr 2026)' },
  { key: 'scenario_6_triple_storm', label: 'S6 · Chiller + Optical + Injection Triple Storm' },
];

export function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('topology');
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

  const [benchmarkData, setBenchmarkData] = useState<BenchmarkResponse | null>(null);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [incidentQuery, setIncidentQuery] = useState('');
  const term = incidentQuery.trim().toLowerCase();
  const visibleIncidents = term
    ? incidentList.filter(item =>
        [item.incident_id, item.title, item.status, item.root_cause_node]
          .some(value => value?.toLowerCase().includes(term)))
    : incidentList.slice(0, 6);
  const [cmdQuery, setCmdQuery] = useState('');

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
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab]);

  useEffect(() => {
    void refreshCore();
  }, [role]);

  // Real-time SSE event stream
  useEffect(() => {
    const es = new EventSource(`${ParallaxAPI.streamUrl()}?role=${encodeURIComponent(role)}`);
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as ParallaxStreamEvent;
        setEvents((prev) => [...prev.slice(-39), parsed]);
      } catch {
        // ignore keepalive
      }
    };
    return () => es.close();
  }, [role]);

  // Global keyboard shortcuts (Cmd/Ctrl+K for Command Palette, 1-6 for workspaces)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        setCmdQuery('');
        return;
      }
      if (e.key === 'Escape' && cmdOpen) {
        setCmdOpen(false);
        return;
      }
      if (!inInput && !cmdOpen && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const found = NAV_ITEMS.find((n) => n.shortcut === e.key);
        if (found) setActiveTab(found.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cmdOpen]);

  const handleTriggerScenario = async (scenarioKey: string) => {
    setTriggerBusy(scenarioKey);
    setErrorBanner(null);
    setCmdOpen(false);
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

  const handleRunBenchmark = async () => {
    setBenchmarkRunning(true);
    setErrorBanner(null);
    try {
      const res = await ParallaxAPI.runBenchmarks(role);
      setBenchmarkData(res);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setBenchmarkRunning(false);
    }
  };

  const jumpToTopologyNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setActiveTab('topology');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const latestEvent = events[events.length - 1];

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F5] flex">
      {/* Left Architectural Navigation Rail */}
      <aside className="hidden lg:flex w-[240px] shrink-0 border-r border-white/[0.06] bg-[#0B0B0E] flex-col justify-between sticky top-0 h-screen">
        <div className="p-4 space-y-6 overflow-y-auto">
          {/* Editorial Brand Monogram */}
          <div className="px-2 pt-1 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-[#E5D5B7]/12 border border-[#E5D5B7]/35 flex items-center justify-center">
                <Sparkles className="w-3.5 h-3.5 text-[#E5D5B7]" />
              </div>
              <div>
                <div className="text-xs font-semibold tracking-[0.2em] text-[#F4F4F5]">
                  CAUSAL ATLAS
                </div>
                <div className="text-[10px] font-mono text-[#B1B1BB]">
                  Abdul Bari Siddiqia
                </div>
              </div>
            </div>
          </div>

          {/* 6 Dedicated Workspaces */}
          <nav className="space-y-1">
            <div className="px-2 pb-1.5 text-[9.5px] font-mono uppercase tracking-[0.16em] text-[#52525B]">
              Workspaces
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition flex items-center justify-between group ${
                    isActive
                      ? 'bg-white/[0.06] text-[#F4F4F5] border border-white/[0.08]'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.03] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#E5D5B7]' : 'text-[#63636E] group-hover:text-[#A1A1AA]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{item.label}</div>
                      <div className="text-[10px] text-[#63636E] truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-[9.5px] font-mono text-[#52525B] px-1.5 py-0.5 rounded bg-white/[0.03]">
                    {item.shortcut}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Incident History Switcher */}
          {incidentList.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-white/[0.05]">
              <div className="px-2 text-[9.5px] font-mono uppercase tracking-[0.16em] text-[#52525B]">
                {term ? "Matching incidents" : "Recent incidents"}
              </div>
              <input
                type="search"
                aria-label="Search incidents by ID, title, status or root cause"
                placeholder="Search incidents…"
                value={incidentQuery}
                onChange={event => setIncidentQuery(event.target.value)}
                className="w-full rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-xs focus:border-[#E5D5B7]"
              />
              {visibleIncidents.length === 0 && (
                <p role="status" className="px-2 text-xs text-zinc-400">No matching incidents.</p>
              )}
              <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                {visibleIncidents.map((it) => {
                  const isCurr = incident?.incident_id === it.incident_id;
                  return (
                    <button
                      key={it.incident_id}
                      type="button"
                      onClick={async () => {
                        try {
                          const det = await ParallaxAPI.getIncident(it.incident_id, role);
                          setIncident(det);
                          setSelectedNodeId(det.root_cause_node);
                        } catch (err) {
                          setErrorBanner(err instanceof Error ? err.message : String(err));
                        }
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-md text-[10.5px] font-mono transition ${
                        isCurr
                          ? 'bg-[#E5D5B7]/10 text-[#E5D5B7] border border-[#E5D5B7]/25'
                          : 'text-[#71717A] hover:text-[#D4D4D8] hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="truncate">{it.root_cause_node}</div>
                      <div className="text-[9.5px] text-[#52525B] flex justify-between">
                        <span>{it.incident_id.slice(-6)}</span>
                        <span>{it.status}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Subtle Hardware & SSE Status */}
        <div className="p-4 border-t border-white/[0.05] space-y-2 text-[10px] font-mono">
          {health && (
            <>
              <div className="flex items-center justify-between text-[#A1A1AA]">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3 h-3 text-[#5E9E82]" />
                  {health.ollama_gpu.reachable ? health.ollama_gpu.model : 'symbolic'}
                </span>
                <span className="text-[#5E9E82]">GPU</span>
              </div>
              <div className="flex items-center justify-between text-[#A1A1AA]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3 h-3 text-[#E5D5B7]" />
                  SHA-256 Chain
                </span>
                <span className="text-[#E5D5B7]">{health.audit_chain.checked_entries} blk</span>
              </div>
            </>
          )}
          <div className="flex items-center gap-1.5 text-[#63636E] pt-1">
            <Radio className="w-3 h-3 text-[#5E9E82] animate-pulse shrink-0" />
            <span className="truncate">
              {latestEvent ? latestEvent.category : 'SSE Stream Connected'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Stage */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Minimal 56px Top Instrument Header */}
        <header className="sticky top-0 z-30 h-14 px-5 bg-[#09090B]/90 backdrop-blur-md border-b border-white/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-semibold text-[#F4F4F5] truncate">
              {activeNavMeta.label}
            </span>
            <span className="text-white/15">/</span>
            <span className="text-[11px] font-mono text-[#71717A] truncate hidden sm:inline">
              cluster-titan-west
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {/* 6-Scenario Instant Trigger Selector */}
            <div className="flex items-center gap-1.5 bg-[#111115] border border-white/[0.08] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#63636E] hidden md:inline">
                Scenario
              </span>
              <select
                aria-label="Run demonstration scenario"
                disabled={triggerBusy !== null}
                value={incident?.scenario_key || 'scenario_1_thermal_cascade'}
                onChange={(e) => void handleTriggerScenario(e.target.value)}
                className="bg-transparent text-xs text-[#E5D5B7] font-medium focus:outline-none cursor-pointer max-w-[230px] sm:max-w-[300px]"
              >
                {SCENARIO_OPTIONS.map((sc) => (
                  <option key={sc.key} value={sc.key} className="bg-[#121216] text-[#F4F4F5]">
                    {sc.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Cmd+K Command Palette Button */}
            <button
              type="button"
              onClick={() => {
                setCmdOpen(true);
                setCmdQuery('');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#111115] hover:bg-[#17171C] border border-white/[0.08] text-[11px] font-mono text-[#A1A1AA] hover:text-white inline-flex items-center gap-1.5 transition"
            >
              <Command className="w-3 h-3 text-[#E5D5B7]" />
              <span className="hidden sm:inline">Palette</span>
              <span className="text-[9.5px] text-[#63636E]">⌘K</span>
            </button>

            {/* Subtle RBAC Role Pill */}
            <div className="flex items-center gap-1.5 bg-[#111115] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-[11px] font-mono">
              <UserCheck className="w-3.5 h-3.5 text-[#7B9BB8]" />
              <select
                aria-label="Active RBAC Role"
                value={role}
                onChange={(e) => setRole(e.target.value as RoleType)}
                className="bg-transparent text-[#D4D4D8] focus:outline-none cursor-pointer"
              >
                <option value="commander" className="bg-[#121216]">
                  commander
                </option>
                <option value="operator" className="bg-[#121216]">
                  operator
                </option>
                <option value="viewer" className="bg-[#121216]">
                  viewer
                </option>
              </select>
            </div>
          </div>
        </header>

        {/* Mobile / Compact Tab Strip */}
        <div className="lg:hidden flex items-center gap-1 px-4 py-2 border-b border-white/[0.06] overflow-x-auto bg-[#0B0B0E]">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs shrink-0 ${
                activeTab === item.id
                  ? 'bg-[#E5D5B7]/15 text-[#E5D5B7] border border-[#E5D5B7]/30'
                  : 'text-[#A1A1AA]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {triggerBusy && (
          <div className="px-6 py-2 bg-[#E5D5B7]/[0.08] border-b border-[#E5D5B7]/25 text-xs font-mono text-[#E5D5B7] flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 animate-spin" />
            Executing 4-wave neuro-symbolic council, PC/Granger discovery, and 24-step Monte Carlo twin rollouts...
          </div>
        )}

        {errorBanner && (
          <div className="mx-6 mt-4 rounded-lg px-4 py-2.5 bg-[#C96A6A]/10 border border-[#C96A6A]/35 text-xs text-[#E8A5A5] flex items-center justify-between">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="font-mono text-[10.5px] text-[#E8A5A5] hover:text-white"
            >
              DISMISS
            </button>
          </div>
        )}

        {/* Active Workspace Viewport */}
        <main className="flex-1 p-5 lg:p-6 max-w-[1520px] w-full mx-auto">
          {!incident || !topology ? (
            <div className="h-96 flex items-center justify-center text-sm text-[#A1A1AA] gap-2.5">
              <Activity className="w-4 h-4 animate-spin text-[#E5D5B7]" />
              Initializing Causal Atlas...
            </div>
          ) : (
            <>
              {activeTab === 'topology' && (
                <TopologyView
                  topology={topology}
                  incident={incident}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  onNavigateTab={(t) => setActiveTab(t)}
                />
              )}
              {activeTab === 'analytics' && (
                <AnalyticsView
                  topology={topology}
                  incident={incident}
                  onSelectNode={jumpToTopologyNode}
                />
              )}
              {activeTab === 'vision' && (
                <VisionLabView
                  inspections={incident.visual_inspections}
                  onJumpToNode={jumpToTopologyNode}
                />
              )}
              {activeTab === 'council' && (
                <CouncilView
                  incident={incident}
                  role={role}
                  onJumpToNode={jumpToTopologyNode}
                />
              )}
              {activeTab === 'twin' && (
                <CounterfactualTwinView
                  topology={topology}
                  incident={incident}
                  role={role}
                  onIncidentUpdated={() => refreshCore(incident.incident_id)}
                />
              )}
              {activeTab === 'governance' && (
                <GovernanceBenchView
                  role={role}
                  benchmarkData={benchmarkData}
                  benchmarkRunning={benchmarkRunning}
                  onRunBenchmark={handleRunBenchmark}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Global Cmd+K Command Palette */}
      {cmdOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Causal Atlas Command Palette"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-start justify-center pt-24 p-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#111115] border border-white/[0.12] rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center gap-2.5">
              <Search className="w-4 h-4 text-[#E5D5B7]" />
              <input
                autoFocus
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to workspace, trigger scenario, or inspect node..."
                className="flex-1 bg-transparent text-sm text-[#F4F4F5] placeholder:text-[#63636E] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Close palette"
                onClick={() => setCmdOpen(false)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2 max-h-80 overflow-y-auto space-y-3">
              <div>
                <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest text-[#52525B]">
                  Workspaces
                </div>
                {NAV_ITEMS.filter((n) =>
                  n.label.toLowerCase().includes(cmdQuery.toLowerCase())
                ).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(n.id);
                      setCmdOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/[0.05] text-xs text-[#E4E4E7] flex justify-between"
                  >
                    <span>{n.label}</span>
                    <span className="font-mono text-[#63636E]">{n.subtitle}</span>
                  </button>
                ))}
              </div>

              <div>
                <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest text-[#52525B]">
                  Trigger Live Scenarios
                </div>
                {SCENARIO_OPTIONS.filter((s) =>
                  s.label.toLowerCase().includes(cmdQuery.toLowerCase())
                ).map((sc) => (
                  <button
                    key={sc.key}
                    type="button"
                    onClick={() => void handleTriggerScenario(sc.key)}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/[0.05] text-xs text-[#E5D5B7] flex justify-between"
                  >
                    <span>{sc.label}</span>
                    <span className="font-mono text-[#63636E]">RUN</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
