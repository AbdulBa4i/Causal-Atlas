# PARALLAX — API, Event Stream & MCP Specification

## 1. REST API Endpoints (`http://127.0.0.1:8765/api/v1`)

All endpoints enforce least-privilege Role-Based Access Control (`X-Parallax-Role`, defaulting to `viewer` when omitted; optional cryptographic bearer verification via `X-Parallax-Token` when `PARALLAX_REQUIRE_AUTH_TOKENS=1`) and bounded LRU token-bucket rate limiting (`180 req/min` per client & route template), appending cryptographic receipts to the SHA-256 `audit_ledger`.

| Method | Path | Minimum Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | `viewer` | System health, SQLite WAL status, Ollama GPU connectivity, active SSE subscribers, incremental SHA-256 audit chain status |
| `GET` | `/api/v1/topology` | `viewer` | Returns the 14-node Cyber-Physical DAG (`nodes`, `edges`, `layers`, `safety_bounds`) |
| `GET` | `/api/v1/scenarios` | `viewer` | Lists built-in reproducible demonstration & fault scenarios (Scenarios 1–4) |
| `POST` | `/api/v1/incidents/trigger` | `operator` | Triggers a full multimodal incident workflow (`scenario_key` + optional fault/injection flags) |
| `POST` | `/api/v1/incidents/ingest` | `operator` | Custom multimodal ingestion endpoint accepting finite multivariate telemetry series, OpenTelemetry spans, and visual flags |
| `GET` | `/api/v1/incidents` | `viewer` | Lists investigated incidents with root-cause summary, confidence, severity, and status |
| `GET` | `/api/v1/incidents/{incident_id}` | `viewer` | Complete incident bundle: SCM Shapley attributions, Granger lags, CV hotspot segmentation, RAG citations, Contradictions, 8-Agent trace, Counterfactual runs, and Execution receipts |
| `POST` | `/api/v1/incidents/{incident_id}/counterfactual` | `operator` | Runs an interactive Pearl `do(X := x)` simulation on the incident's fitted Digital Twin (`interventions: Record<string, number>` on actuatable nodes) |
| `POST` | `/api/v1/incidents/{incident_id}/approve` | `commander` | Mints a single-use, 15-minute TTL Human-in-the-Loop (HITL) cryptographic authorization token for safety-approved Tier-3 plans |
| `POST` | `/api/v1/incidents/{incident_id}/execute` | `operator` | Executes a selected remediation plan (`plan_id`, optional `simulate_actuator_failure`, `approval_token` for Tier-3 actions) |
| `GET` | `/api/v1/knowledge/search` | `viewer` | Thread-safe Hybrid BM25 (SQLite FTS5) + Dense SVD semantic search (`?q=...&top_k=4`) |
| `GET` | `/api/v1/security/audit` | `viewer` | Returns SHA-256 hash-chained audit ledger entries and full Genesis-to-Head chain verification |
| `POST` | `/api/v1/benchmarks/run` | `operator` | Executes the 12-case empirical multi-baseline evaluation suite (`Correlation` vs `Symptom-Log` vs `Tabular-SCM` vs `PARALLAX`) |
| `GET` | `/api/v1/events/recent` | `viewer` | Returns recent buffered `ParallaxStreamEvent` entries |
| `GET` | `/api/v1/events/stream` | `viewer` | Bounded, rate-limited Server-Sent Events (`text/event-stream`) streaming live diagnostic and recovery telemetry |

---

## 2. Real-Time Event Schema (`ParallaxStreamEvent`)

```json
{
  "event_id": "evt_9f82c1a0",
  "timestamp": "2026-11-25T10:15:30.124Z",
  "incident_id": "inc_101530_a1b2c3",
  "category": "scm.attributed",
  "actor": "causal_analyst",
  "severity": "info",
  "message": "Invertible SCM isolated primary exogenous root cause: valve_pos_rack04b (Shapley=87.4%).",
  "payload": {
    "top_root_cause": "valve_pos_rack04b",
    "co_roots": ["valve_pos_rack04b"]
  }
}
```

---

## 3. Model Context Protocol (`MCPServer` v2.3) Tools & Resources

Server entry point: `uv run python -m parallax.mcp_server.server`

- **Resource `parallax://topology/cluster-titan-west`**: Full 14-node Cyber-Physical DAG JSON specification.
- **Tool `get_topology_summary()`**: Lists all 14 cyber-physical DAG nodes, layers, safety bounds, and causal edges.
- **Tool `run_causal_diagnosis(scenario_key: str, inject_prompt_attack: bool = False)`**: Executes full multimodal neuro-symbolic investigation and returns Shapley attributions, co-roots, contradictions, security alerts, and top counterfactual plan.
- **Tool `simulate_counterfactual_do(incident_id: str, interventions_json: str)`**: Validates and runs Pearl `do(X := x)` intervention on an investigated incident's fitted Digital Twin.
- **Tool `verify_provenance_ledger()`**: Cryptographically validates every SHA-256 hash link from Genesis.
- **Tool `run_empirical_benchmark()`**: Runs the 12-case comparative benchmark harness.
