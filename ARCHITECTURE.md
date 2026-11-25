# PARALLAX — System Architecture & Technical Design

## 1. High-Level System Architecture

PARALLAX employs a **Modular Event-Driven Neuro-Symbolic Architecture** designed for sub-second deterministic mathematical execution paired with bounded asynchronous multi-agent deliberation. Rather than premature network-heavy microservices that introduce serialization fragility on single-host deployments, PARALLAX separates concerns into strict domain subsystems communicating over typed Pydantic contracts, an asynchronous pub/sub event bus, a WAL-mode SQLite persistence & FTS5 knowledge engine, a standalone **FastMCP protocol server**, and a reactive TypeScript workbench.

```mermaid
flowchart TB
    subgraph Ingestion["1. Multimodal Ingestion & Zero-Trust Firewall"]
        TS["Multivariate Telemetry\n(Coolant, Power, GPU, RPC)"]
        OTEL["OpenTelemetry Traces\n& Untrusted Logs"]
        IMG["Thermal IR Matrices &\nOptical Hardware Imagery"]
        SOP["SOP Runbooks & Historical\nPostmortems (Hybrid RAG)"]
        SEC_IN["Prompt-Injection & Payload\nSanitization Firewall"]
    end

    subgraph DeterministicCore["2. Deterministic Mathematical & Multimodal Core"]
        SCM["Invertible Structural Causal Model\n(Residual Extraction + Shapley + Granger)"]
        CV["Radiometric & Optical CV Engine\n(Hotspot Segmentation + Isotherm Mapping)"]
        KB["SQLite 3.45 WAL + FTS5 BM25\n+ Dense SVD Vector Store"]
        CONTRA["Evidential Fusion & Contradiction\nEngine (Log-Odds / Conflict Graph)"]
        TWIN["Counterfactual Digital Twin\ndo(X := x) Monte Carlo Solver"]
    end

    subgraph AgentCouncil["3. SOP-Guided 8-Agent Council (Ollama GPU + Symbolic Fallback)"]
        SUP["1. CoordinatorAgent\n(DAG Task Planner)"]
        CAUSAL_A["2. CausalAnalystAgent"]
        VISION_A["3. VisionDiagnosticsAgent"]
        LIB_A["4. KnowledgeLibrarianAgent"]
        DEBATE_A["5. ContradictionDetectorAgent"]
        PLAN_A["6. CounterfactualPlannerAgent"]
        SENTINEL_A["7. SecuritySentinelAgent\n(Symbolic Safety Invariants)"]
        EXEC_A["8. ExecutionRecoveryAgent\n(Transactional Self-Healing)"]
    end

    subgraph Connectivity["4. Ecosystem, Persistence & Interfaces"]
        LEDGER["SHA-256 Hash-Chained\nProvenance & Audit Ledger"]
        SSE["Real-Time Async Event Bus\n(SSE Stream + Ring Replay)"]
        MCP["FastMCP Server\n(Tools & Resources)"]
        WH["Signed Webhook Dispatcher\n& HITL Approval Queue"]
        UI["PARALLAX Precision Ops Console\n(React 19 + TS + Causal SVG + Vision Lab)"]
    end

    TS --> SEC_IN
    OTEL --> SEC_IN
    IMG --> CV
    SOP --> SEC_IN
    SEC_IN --> SCM
    SEC_IN --> KB
    CV --> SCM
    SCM --> CONTRA
    CV --> CONTRA
    KB --> CONTRA

    SUP --> CAUSAL_A & VISION_A & LIB_A
    CAUSAL_A <--> SCM
    VISION_A <--> CV
    LIB_A <--> KB
    CAUSAL_A & VISION_A & LIB_A --> DEBATE_A
    DEBATE_A <--> CONTRA
    DEBATE_A --> PLAN_A
    PLAN_A <--> TWIN
    PLAN_A --> SENTINEL_A
    SENTINEL_A --> EXEC_A
    EXEC_A --> WH
    EXEC_A --> LEDGER
    AgentCouncil --> SSE
    DeterministicCore --> MCP
    SSE --> UI
    UI <--> AgentCouncil
```

---

## 2. Multi-Agent Council Specification & Orchestration DAG

Every agent in PARALLAX implements a strict `AgentContract` with typed inputs, typed outputs, explicit tool scopes, timeout budgets, and deterministic fallback logic:

```mermaid
sequenceDiagram
    participant Event as Incident Trigger
    participant Sup as 1. CoordinatorAgent
    participant Caus as 2. CausalAnalyst
    participant Vis as 3. VisionDiagnostics
    participant Lib as 4. KnowledgeLibrarian
    participant Con as 5. ContradictionDetector
    participant Cfp as 6. CounterfactualPlanner
    participant Sec as 7. SecuritySentinel
    participant Exe as 8. ExecutionRecovery

    Event->>Sup: Ingest Multimodal Bundle (Telemetry + Traces + IR Frame + Logs)
    Sup->>Sec: Pre-screen untrusted logs/webhooks for Prompt Injection
    Sec-->>Sup: Sanitized Payload + Threat Flag Report
    par Parallel Specialist Investigation (Wave 1)
        Sup->>Caus: Fit SCM on baseline, extract exogenous shocks & Shapley scores
        Sup->>Vis: Segment thermal hotspots, compute isotherms, map to Rack/Blade DAG node
        Sup->>Lib: Hybrid FTS5 + SVD vector search over SOPs & historical postmortems
    end
    Caus-->>Con: Ranked Structural Root Causes + Granger Lag Matrix
    Vis-->>Con: Spatial Anomaly Mask + Physical Node Evidence
    Lib-->>Con: Matched SOP Runbooks + Symptom Trap Warnings
    Con->>Con: Compute Cross-Modal Conflict Graph & Calibrated Confidence
    Con->>Cfp: Verified Root Cause + Rejected Naive Symptom Hypotheses
    Cfp->>Cfp: Simulate 3+ Candidate Remediations via Pearl do(X := x) Digital Twin
    Cfp->>Sec: Ranked Counterfactual Plans + Predicted SLA/Thermal Trajectories
    Sec->>Sec: Enforce Symbolic Safety Invariants & Tier-3 HITL Gate
    Sec->>Exe: Authorized Remediation Plan (or HITL Pending Token)
    Exe->>Exe: Execute Transactional Steps (Idempotent + Circuit Breaker)
    alt Downstream Actuator Fails (Scenario 3)
        Exe->>Exe: Trip Circuit Breaker -> Rollback Partial State -> Activate Verified Secondary Plan
    end
    Exe-->>Sup: Execution Receipt + SHA-256 Chained Audit Block
```

### Agent Permission & Responsibility Matrix

| # | Agent ID | Primary Responsibility | Allowed Deterministic Tools | Prohibited Actions | Execution Mode |
| :- | :--- | :--- | :--- | :--- | :--- |
| 1 | `coordinator` | Decomposes incident into parallel wave DAG; manages budgets & state checkpoints | `create_investigation_plan`, `checkpoint_state` | Direct actuator execution; bypassing `security_sentinel` | Deterministic DAG + LLM Executive Synthesis |
| 2 | `causal_analyst` | Runs invertible SCM residual extraction, Monte Carlo Shapley attribution, Granger lag & trace critical-path analysis | `fit_scm`, `compute_shapley_attribution`, `analyze_trace_critical_path` | Modifying topology; reading unredacted raw secrets | Deterministic Math + LLM Diagnostic Interpretation |
| 3 | `vision_diagnostics` | Segments thermal IR matrices & optical hardware imagery; extracts peak °C, hotspot centroids, isotherm contours, and physical node mappings | `analyze_thermal_frame`, `inspect_optical_asset`, `map_roi_to_dag_node` | Actuator invocation; overriding SCM equations | NumPy/SciPy/Pillow Vision + Multimodal Synthesis |
| 4 | `knowledge_librarian` | Hybrid BM25 (FTS5) + Dense SVD vector search over SOPs & historical incidents; tags untrusted chunks | `hybrid_rag_search`, `fetch_sop_steps` | Executing shell/API commands from retrieved text | Hybrid Search + Sanitized Context Extraction |
| 5 | `contradiction_detector` | Identifies conflicts between symptom logs (e.g., DB timeout) and physical/causal evidence; fuses log-odds confidence | `detect_cross_modal_conflicts`, `fuse_evidential_belief` | Suppressing minority anomalies without mathematical score | Dempster-Shafer / Log-Odds + LLM Debate Synthesis |
| 6 | `counterfactual_planner` | Formulates candidate `do(X := x)` interventions and evaluates them on the Cyber-Physical Digital Twin | `simulate_counterfactual`, `rank_interventions` | Direct cluster mutation | Pearl `do()` Twin Rollout + Multi-Objective Ranking |
| 7 | `security_sentinel` | Prompt-injection firewall, RBAC check, symbolic physical safety verifier, HITL gate | `scan_prompt_injection`, `verify_safety_invariants`, `append_audit_block` | None (Read/Verify/Gate authority) | 100% Deterministic Hard Gate (LLM cannot override!) |
| 8 | `execution_recovery` | Executes approved remediation steps with idempotency keys, circuit breakers, automatic rollback & fallback recovery | `execute_actuator_step`, `rollback_step`, `dispatch_webhook` | Unapproved Tier-3 actions; unlogged mutations | Transactional State Machine + Self-Healing Recovery |

---

## 3. Cyber-Physical Reference Topology (14-Node Coupled DAG)

PARALLAX models a realistic **Liquid-Cooled AI Supercomputing & Inference Cluster (`Cluster-Titan-West`)** spanning four causal strata:

1. **Physical Facility Layer**:
   - `grid_pdu_phase_b` ( Rack PDU Phase-B Voltage Stability, V )
   - `cdu_coolant_flow` ( Rack-04 Coolant Distribution Unit Flow Rate, L/min )
   - `valve_pos_rack04b` ( Manifold Proportional Valve 04B Aperture, % )
   - `ambient_intake_temp` ( Cold-Aisle Ambient Intake Temperature, °C )
2. **Hardware & Silicon Layer**:
   - `gpu_junc_temp_04b` ( Blade-04B H100/B200 GPU Junction Temperature, °C — *anchored to Thermal IR Vision ROI* )
   - `optical_rx_power_04b` ( QSFP-DD 800G Optical Transceiver Rx Power, dBm — *anchored to Optical Vision ROI* )
   - `gpu_clock_throttle` ( Blade-04B SM Clock Throttle Ratio, % )
   - `nvlink_crc_err_rate` ( RDMA / RoCEv2 / NVLink Packet Retransmit Rate, pkt/s )
3. **Distributed Compute & Storage Layer**:
   - `nccl_allreduce_lat` ( Tensor-Parallel All-Reduce Step Latency, ms )
   - `kv_cache_evict_rate` ( Distributed KV-Cache Eviction & Recompute Rate, req/s )
   - `vectordb_lock_wait` ( Metadata & Vector Index Lock-Wait Queue, ms )
   - `worker_pool_sat` ( Inference Worker Pool Saturation, % )
4. **Edge & SLA Service Layer**:
   - `gateway_p99_lat` ( Public AI Gateway P99 Latency, ms )
   - `sla_error_rate` ( Customer-Facing HTTP 5xx / Timeout Rate, % )

Every directed edge `(u -> v)` carries a learned structural equation `X_v = f_v(PA_v) + U_v` fitted on healthy historical telemetry windows, plus physical domain bounds used by the Symbolic Safety Verifier.

---

## 4. Relational, FTS5, Vector & Audit Database Schema (SQLite 3.45 WAL)

All state persists in `backend/data/parallax.db` with `PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;`:

1. `incidents`: `id TEXT PK`, `scenario_key TEXT`, `title TEXT`, `severity TEXT`, `status TEXT`, `created_at TEXT`, `updated_at TEXT`, `summary_json TEXT`, `confidence REAL`, `root_cause_node TEXT`
2. `telemetry_windows`: `id INTEGER PK`, `incident_id TEXT FK`, `window_type TEXT` (`baseline` | `incident`), `matrix_json TEXT`, `timestamps_json TEXT`
3. `trace_spans`: `span_id TEXT PK`, `incident_id TEXT FK`, `trace_id TEXT`, `parent_span_id TEXT`, `service TEXT`, `node_id TEXT`, `duration_ms REAL`, `status_code TEXT`, `log_message TEXT`, `trust_level TEXT`, `injection_flagged INTEGER`
4. `visual_inspections`: `id TEXT PK`, `incident_id TEXT FK`, `modality TEXT` (`thermal_ir` | `optical_rgb`), `image_path TEXT`, `target_node TEXT`, `peak_temp_c REAL`, `anomaly_score REAL`, ` hotspots_json TEXT`, `isotherms_json TEXT`
5. `knowledge_documents` + `knowledge_fts` (FTS5 virtual table): `doc_id TEXT PK`, `doc_type TEXT` (`sop` | `postmortem` | `architecture`), `title TEXT`, `target_nodes_json TEXT`, `content TEXT`, `embedding_json TEXT`, `sha256_hash TEXT`
6. `agent_executions`: `id TEXT PK`, `incident_id TEXT FK`, `agent_id TEXT`, `wave INTEGER`, `status TEXT`, `model_used TEXT`, `latency_ms REAL`, `input_summary TEXT`, `output_json TEXT`, `created_at TEXT`
7. `counterfactual_runs`: `id TEXT PK`, `incident_id TEXT FK`, `plan_id TEXT`, `title TEXT`, `interventions_json TEXT`, `predicted_metrics_json TEXT`, `sla_improvement_pct REAL`, `risk_score REAL`, `safety_approved INTEGER`, `safety_notes_json TEXT`, `selected INTEGER`
8. `remediation_executions`: `id TEXT PK`, `incident_id TEXT FK`, `plan_id TEXT`, `approval_status TEXT`, `approved_by TEXT`, `execution_status TEXT`, `steps_json TEXT`, `fallback_triggered INTEGER`, `webhook_receipts_json TEXT`, `created_at TEXT`
9. `audit_ledger`: `seq INTEGER PK AUTOINCREMENT`, `event_type TEXT`, `actor TEXT`, `incident_id TEXT`, `payload_json TEXT`, `prev_hash TEXT`, `entry_hash TEXT`, `timestamp TEXT` (Cryptographic SHA-256 hash chain where `entry_hash = SHA256(seq || timestamp || event_type || actor || payload_CanonicalJSON || prev_hash)`).

---

## 5. Implementation Dependency Graph & Parallelization Strategy

- **Foundation Layer (Sequential Prerequisite)**: `config.py` -> `models/schemas.py` -> `db/database.py` & `db/ledger.py`.
- **Core Intelligence Engines (Parallelizable Independent Modules)**:
  - `core/topology.py` + `core/scm_engine.py` (Mathematical Causal & Counterfactual Twin Engine)
  - `core/vision_engine.py` (Radiometric & Optical Image Processing)
  - `core/knowledge_store.py` + `core/security_gate.py` (Hybrid FTS5+SVD RAG & Zero-Trust Firewall)
  - `core/contradiction.py` (Evidential Fusion & Cross-Modal Conflict Detection)
- **Orchestration & Connectivity Layer**: `agents/llm_router.py` -> `agents/council.py` + `execution/workflow_runner.py` -> `execution/scenarios.py` + `evaluation/benchmark.py` -> `api/app.py` + `mcp_server/server.py`.
- **Frontend & Verification Layer**: `frontend/` precision UI -> Independent Adversarial Review Subagent -> Live Browser Verification Subagent -> Full Test & Benchmark Suite.
