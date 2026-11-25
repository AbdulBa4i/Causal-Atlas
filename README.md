# PARALLAX v2.0

> **Neuro-Symbolic Multimodal Causal Digital Twin & Counterfactual Resilience Engine**

PARALLAX v2.0 is an autonomous cyber-physical diagnostics, observational causal structure discovery, and counterfactual self-healing platform engineered with an **Architectural Obsidian & Warm Titanium** luxury telemetry workstation.

## What's New in PARALLAX v2.0

- **Observational Causal Structure Discovery Auditor (`CausalStructureAuditor`)**: Regularized inverse-covariance partial-correlation skeleton pruning + lagged Granger directionality verifying prior DAG edges (`Precision / Recall / Structural F1` + `14×6` Granger lead-lag precedence matrix).
- **24-Step Monte Carlo Pearl `do(X := x)` Recovery Trajectories**: Exponential actuator ramp dynamics across 64 Monte Carlo worlds generating continuous `[ci05, ci95]` confidence-ribbon recovery forecasts.
- **Calibrated `24×32` Radiometric Grid & 16-Bin Thermal Histogram**: Real-time interactive cursor °C probing across FLIR thermography with toggleable thermal matrix overlay and sqrt-scaled tail histogram.
- **6 Built-In Cyber-Physical Scenarios + Live Prompt-Injection Firewall Sandbox (`POST /api/v1/security/test-firewall`)**: Includes **Scenario 5 (Sensor-Blind Frozen Encoder with Suhr et al. 2026 Visual Imputation)** and **Scenario 6 (Chiller + Optical + Prompt-Injection Triple-Threat Storm)**.
- **Complete From-Scratch Luxury UI/UX Redesign (6 Dedicated Workspaces + `⌘K` Command Palette)**:
  1. `Causal Topology` — Pan/zoom SVG DAG with animated causal flow, edge mechanism tooltips, and 45-step residual trajectory inspector
  2. `Telemetry & Analytics` — Diverging Marginal `|Z|` vs. Exogenous `U_z` & Shapley chart, `14×6` Granger heatmap, log-scaled cross-strata overlay, and OpenTelemetry trace waterfall
  3. `Multimodal Vision` — Side-by-side FLIR IR (live cursor °C probe + `24×32` grid) & Macro Optical RGB + 16-bin thermal histogram
  4. `Agent Council` — 4-Wave 8-Agent Concurrency Execution Gantt, 4-axis Belief Convergence Radar, Contradiction ledger & Hybrid RAG explorer
  5. `Counterfactual Twin` — 24-step recovery forecast with 95% CI ribbon, Risk vs. SLA Pareto Frontier plot, graph-surgical `do()` pin controls & self-healing executor
  6. `Governance & Bench` — Visual horizontal SHA-256 hash-chain block explorer, live Unicode NFKC firewall tester & 12-case empirical benchmark studio

Instead of relying on single-LLM log chatbots that confuse downstream symptoms with upstream causes, PARALLAX fuses **four distinct modalities**—multivariate telemetry, OpenTelemetry traces, FLIR infrared & optical hardware computer vision, and hybrid BM25+vector engineering SOPs—through an **Invertible Structural Causal Model (SCM)**, an **8-Agent Neuro-Symbolic Council** (running live on local GPU via Ollama `llama3.2:3b` with deterministic symbolic fallback), **Pearl `do(X := x)` Counterfactual Simulation**, and a **Zero-Trust Transactional Self-Healing Runner**.

---

## Key Technical Highlights

- **Vectorized Hinge-Spline Invertible SCM (`R² > 0.95`, `<5 ms` Attribution)**: Extracts exogenous shock residuals $U_i = X_i - f_i(\text{PA}_i)$, computes 96-permutation **Monte Carlo Shapley Root-Cause Attributions**, Granger temporal lead-lag scores, and **Suhr et al. (2026) Latent Sensor-Freeze Imputation** when physical hardware sensors freeze.
- **Pixel-Level Multimodal Computer Vision**: Segments superheated coldplates (`90.4°C`) on FLIR thermography and illuminated fault beacons / micro-condensation on macro optical manifold frames, anchoring spatial ROIs directly onto physical DAG nodes.
- **Epistemic Contradiction Resolution**: Mathematically refutes misleading downstream `HTTP 503` / `WorkerPoolExhausted` error spans (`SYMPTOM TRAP` detection) and calibrates posterior confidence via Bayesian log-odds fusion.
- **Graph-Surgical Pearl `do(X := x)` Digital Twin Sandbox**: Simulates candidate interventions across 64 Monte Carlo worlds *before* touching infrastructure, hard-blocking unsafe plans via fail-closed symbolic invariants.
- **Autonomous Self-Healing & Cryptographic Governance**: Features atomic SQLite WAL idempotency, controlled actuator failure detection, circuit breakers, reverse-order rollback, automatic secondary plan failover, Tier-3 Commander HITL cryptographic tokens, a **SHA-256 hash-chained Audit Ledger**, and an official **MCP v2.3 (`MCPServer`)** interface.
- **Empirically Verified (`100%` Benchmark Accuracy, `18/18` Automated Tests)**: Outperforms Naive Correlation (`0.0%`), Single-Agent Symptom Heuristics (`0.0%`, `91.7%` symptom-trap error), and Tabular-Only SCM (`83.3%`) across a 12-case cyber-physical fault benchmark (`100.0%` Top-1 Accuracy, `100.0%` Recall@2, `100.0%` Prompt-Injection Block Rate in `~3.2 ms`).

---

## Quick Start

### 1. Run Automated Verification Suite
```powershell
cd backend
uv run pytest -v
```

### 2. Launch Backend & Precision Web Console Locally
```powershell
# Terminal 1 — FastAPI + SSE + Static Inspection Assets (Port 8765)
cd backend
uv run uvicorn parallax.api.app:app --host 127.0.0.1 --port 8765

# Terminal 2 — React 19 + TypeScript + Tailwind v4 Workbench (Port 5173)
cd frontend
npm run dev
```
Navigate to **`http://127.0.0.1:5173/`**.

### 3. Containerized Execution (Docker Compose)
```powershell
docker compose up --build
```

---

## Documentation Index

- [PROJECT_VISION.md](./PROJECT_VISION.md) — Product identity, problem framing, and target personas
- [RESEARCH.md](./RESEARCH.md) — Verified 2024–2026 academic literature, OSS analysis, 13-criteria decision matrix, and 5 original contributions
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System diagrams, 8-agent orchestration DAG, 14-node topology, and SQLite WAL schemas
- [DECISIONS.md](./DECISIONS.md) — Architectural Decision Records (`ADR-001` through `ADR-005`)
- [API_SPECIFICATION.md](./API_SPECIFICATION.md) — REST contracts, SSE event schemas, and MCP v2.3 tool specifications
- [SECURITY.md](./SECURITY.md) — STRIDE + Agentic threat model and non-bypassable symbolic safety invariants
- [TEST_REPORT.md](./TEST_REPORT.md) — `18/18` automated test results and 12-case comparative benchmark metrics
- [DEMO_GUIDE.md](./DEMO_GUIDE.md) — Step-by-step walkthrough for Mandatory Scenarios 1, 2, and 3
- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) — Transparent matrix of implemented vs. simulated capabilities
- [HANDOVER.md](./HANDOVER.md) — Developer maintenance guide, MCP config, and production token setup
