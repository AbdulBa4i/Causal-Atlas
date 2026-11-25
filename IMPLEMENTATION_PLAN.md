# PARALLAX — Implementation Plan & Milestone Checkpoints

## Phase 1: Foundation & Persistence (Stage D)
1. Initialize `backend/` with `uv` (`fastapi`, `uvicorn`, `pydantic`, `numpy`, `scipy`, `scikit-learn`, `networkx`, `pillow`, `httpx`, `mcp`, `pytest`, `pytest-asyncio`).
2. Implement `parallax/config.py`, `parallax/models/schemas.py`, `parallax/db/database.py` (SQLite 3.45 WAL + FTS5), and `parallax/db/ledger.py` (SHA-256 hash-chained audit log).
3. Initialize `frontend/` with Vite + React + TypeScript + Tailwind CSS + Lucide icons.
4. Git Commit Checkpoint 1 (`chore: initialize foundation, database schema, and audit ledger`).

## Phase 2: Core Multimodal & Mathematical Engines (Stage E)
1. Implement `parallax/core/topology.py` (14-node Cyber-Physical AI Cluster DAG + structural ground-truth physics generator for reproducible simulation & counterfactual validation).
2. Implement `parallax/core/scm_engine.py` (Invertible Huber/Ridge Structural Causal Model, exogenous residual z-scores, Monte Carlo Shapley attribution, Granger temporal lag scoring, and Pearl `do(X := x)` Monte Carlo Digital Twin solver).
3. Implement `parallax/core/vision_engine.py` (Radiometric matrix & high-res generated image analyzer: Gaussian gradient filtering, connected-component hotspot segmentation, isotherm contour extraction, optical port inspection, and spatial ROI-to-DAG node binding).
4. Implement `parallax/core/knowledge_store.py` (SQLite FTS5 BM25 + `TruncatedSVD` TF-IDF dense vector store with Reciprocal Rank Fusion and seeded engineering SOPs & postmortems).
5. Implement `parallax/core/contradiction.py` & `parallax/core/security_gate.py` (Cross-modal conflict graph + log-odds belief calibration + prompt-injection firewall + symbolic safety invariants).

## Phase 3: 8-Agent Council, Self-Healing Execution & Ecosystem Connectivity (Stage F)
1. Implement `parallax/agents/llm_router.py` (Live Ollama `llama3.2:3b` GPU adapter with JSON schema enforcement, latency telemetry, circuit breaker, and deterministic structured fallback).
2. Implement `parallax/agents/council.py` (Wave-parallel 8-agent coordinator with typed state checkpoints).
3. Implement `parallax/execution/workflow_runner.py` (Idempotent transactional step runner, controlled actuator fault injection, automatic rollback, secondary plan failover, HMAC-signed webhook emitter, HITL approval gate).
4. Implement `parallax/execution/scenarios.py`, `parallax/evaluation/benchmark.py`, `parallax/streaming/event_bus.py`, `parallax/api/app.py`, and `parallax/mcp_server/server.py`.
5. Build `frontend/` (`PARALLAX Precision Ops Console` with interactive Causal DAG SVG, Multimodal Thermal/Optical Vision Inspector, 8-Agent Execution Timeline & Contradiction Matrix, Interactive `do(X)` Twin Simulator, Self-Healing Execution & Fault-Injection Runner, Security Audit Chain Verifier, and Live Benchmark Suite).
6. Git Commit Checkpoint 2 (`feat: complete backend engines, 8-agent council, MCP server, and precision frontend`).

## Phase 4: Reassessment, Adversarial Review, Optimization & Verification (Stages G–J)
1. **Stage G**: Second-pass algorithmic & literature reassessment; upgrade identified bottlenecks.
2. **Stage H**: Launch independent `self` / `research` adversarial review subagent to audit code, security, concurrency, and edge cases; remediate all findings.
3. **Stage I**: Run empirical benchmark suite, optimize latencies, and verify live rendered UI via `browser` subagent across Scenarios 1, 2, and 3.
4. **Stage J**: Execute full automated test suite (`pytest` + frontend build/tests + MCP protocol test), write `TEST_REPORT.md`, `DEMO_GUIDE.md`, `KNOWN_LIMITATIONS.md`, `HANDOVER.md`, and `README.md`, and record final Git release commit.
