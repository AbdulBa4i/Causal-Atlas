# PARALLAX — API, Event Stream & MCP Specification

## 1. REST API Endpoints (`http://127.0.0.1:8765/api/v1`)

All mutating endpoints enforce Role-Based Access Control (`X-Parallax-Role`: `viewer` | `operator` | `commander`) and rate limiting, and append cryptographic receipts to the SHA-256 `audit_ledger`.

| Method | Path | Role Required | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | `viewer` | System health, SQLite WAL status, Ollama GPU connectivity, active SSE subscribers, audit chain integrity status |
| `GET` | `/api/v1/topology` | `viewer` | Returns the 14-node Cyber-Physical DAG (`nodes`, `edges`, `layers`, `safety_bounds`) |
| `GET` | `/api/v1/scenarios` | `viewer` | Lists built-in reproducible demonstration & fault scenarios (Scenarios 1, 2, 3 + adversarial security test) |
| `POST` | `/api/v1/incidents/trigger` | `operator` | Triggers a full multimodal incident workflow (`scenario_key` or custom multimodal payload + optional fault/injection flags) |
| `POST` | `/api/v1/incidents/ingest` | `operator` | Custom multimodal ingestion endpoint accepting raw telemetry matrices, OpenTelemetry spans, and image payloads |
| `GET` | `/api/v1/incidents` | `viewer` | Lists investigated incidents with root-cause summary, confidence, severity, and status |
| `GET` | `/api/v1/incidents/{id}` | `viewer` | Complete incident bundle: SCM Shapley attributions, Granger lags, CV hotspot segmentation, RAG citations, Contradictions, 8-Agent trace, Counterfactual runs, and Execution receipts |
| `POST` | `/api/v1/incidents/{id}/counterfactual` | `operator` | Runs an interactive Pearl `do(X := x)` simulation on the incident's fitted Digital Twin (`interventions: Record<string, number>`) |
| `POST` | `/api/v1/incidents/{id}/execute` | `operator` / `commander` | Executes a selected remediation plan (`plan_id`, optional `simulate_actuator_failure`, `approval_token` for Tier-3 actions) |
| `POST` | `/api/v1/incidents/{id}/approve` | `commander` | Grants Human-in-the-Loop (HITL) cryptographic authorization for high-blast-radius Tier-3 plans |
| `GET` | `/api/v1/knowledge/search` | `viewer` | Hybrid BM25 (FTS5) + Dense SVD semantic search (`?q=...&top_k=5`) |
| `GET` | `/api/v1/security/audit` | `viewer` | Returns SHA-256 hash-chained audit ledger entries and real-time chain cryptographic verification result |
| `POST` | `/api/v1/benchmarks/run` | `operator` | Executes the empirical multi-baseline evaluation suite (`Correlation` vs `Single-LLM` vs `Tabular-SCM` vs `PARALLAX`) |
| `GET` | `/api/v1/events/stream` | `viewer` | Server-Sent Events (`text/event-stream`) streaming live ingestion, CV, SCM, agent council, security, and recovery telemetry |

---

## 2. Real-Time Event Schema (`ParallaxStreamEvent`)

```json
{
  "event_id": "evt_9f82c1a0",
  "timestamp": "2026-11-25T10:15:30.124Z",
  "incident_id": "inc_20261125_001",
  "category": "agent.completed",
  "actor": "causal_analyst",
  "severity": "info",
  "payload": {
    "wave": 1,
    "top_root_cause": "valve_pos_rack04b",
    "shapley_score": 0.684,
    "latency_ms": 34.2
  }
}
```

Event categories:
- `incident.started` | `incident.completed`
- `security.injection_blocked` | `security.invariant_checked`
- `vision.segmented`
- `scm.attributed` | `twin.simulated`
- `agent.started` | `agent.completed` | `contradiction.detected`
- `execution.step` | `execution.fault_detected` | `execution.rollback` | `execution.recovered`

---

## 3. Model Context Protocol (`FastMCP`) Tools & Resources

Server entry point: `uv run python -m parallax.mcp_server.server`

- **Tool `get_cluster_topology()`**: Returns full 14-node cyber-physical DAG and physical bounds.
- **Tool `run_causal_diagnosis(scenario_key: str)`**: Executes full multimodal neuro-symbolic investigation and returns structured root-cause, contradiction, and counterfactual report.
- **Tool `simulate_counterfactual_do(incident_id: str, interventions: dict[str, float])`**: Runs Pearl `do()` intervention on an existing incident digital twin.
- **Tool `verify_provenance_ledger()`**: Cryptographically validates every link in the SHA-256 audit chain.
- **Resource `parallax://topology/cluster-titan-west`**: Static & runtime metadata of the cluster digital twin.
