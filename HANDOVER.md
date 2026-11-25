# PARALLAX — Comprehensive Developer & Architect Handover

## 1. Repository Map

```text
C:\Users\faris\.gemini\antigravity\scratch\parallax\
├── backend/
│   ├── pyproject.toml                         # uv Python 3.12 dependency & pytest manifest
│   ├── assets/inspections/                    # FLIR IR & Macro Optical hardware inspection frames + calibrated nominals
│   ├── data/                                  # SQLite 3.45 WAL DB (parallax.db) & persisted HMAC signing secret
│   ├── parallax/
│   │   ├── config.py                          # Centralized settings, safety bounds, Ollama & RBAC config
│   │   ├── db/
│   │   │   ├── database.py                    # SQLite 3.45 WAL with BEGIN IMMEDIATE cross-process serialization
│   │   │   └── ledger.py                      # SHA-256 canonical-array hash-chained provenance ledger
│   │   ├── models/schemas.py                  # Pydantic v2 contracts, finite float validators, stream events
│   │   ├── core/
│   │   │   ├── topology.py                    # 14-node Cyber-Physical DAG & coupled physics/queueing simulator
│   │   │   ├── scm_engine.py                  # Vectorized Hinge-Spline SCM, Shapley, Granger & Sensor-Freeze Imputation
│   │   │   ├── vision_engine.py               # Radiometric & RGB hotspot segmentation + spatial node anchoring
│   │   │   ├── knowledge_store.py             # Thread-safe SQLite FTS5 BM25 + SVD dense vector RRF store
│   │   │   ├── contradiction.py               # Multi-root ancestor-verified conflict graph & log-odds fusion
│   │   │   └── security_gate.py               # Unicode NFKC prompt-injection firewall, RBAC, LRU rate limiter & fail-closed safety gate
│   │   ├── agents/
│   │   │   ├── llm_router.py                  # Local GPU Ollama (llama3.2:3b) router with circuit breaker & fallback
│   │   │   └── council.py                     # 4-wave 8-Agent Neuro-Symbolic Council coordinator
│   │   ├── execution/
│   │   │   ├── workflow_runner.py             # Atomic idempotent step runner, circuit breaker, rollback, failover & HITL tokens
│   │   │   └── scenarios.py                   # Scenarios 1–4, custom ingestion & bounded LRU twin cache
│   │   ├── evaluation/benchmark.py            # 12-case comparative empirical benchmark harness
│   │   ├── mcp_server/server.py               # Official MCP v2.3 (MCPServer) tools & topology resource
│   │   ├── streaming/event_bus.py             # Async SSE broadcaster with ring-buffer replay
│   │   └── api/app.py                         # FastAPI REST + SSE + Static assets + Least-privilege RBAC
│   └── tests/                                 # 18 automated unit, security, concurrency, MCP & regression tests
├── frontend/
│   ├── nginx.conf                             # Production Nginx reverse proxy (REST + Assets + Unbuffered SSE)
│   ├── src/
│   │   ├── App.tsx                            # Precision Cyber-Physical Operations Console
│   │   ├── api/client.ts                      # Typed REST + SSE client
│   │   ├── types/parallax.ts                  # Strict TypeScript domain contracts
│   │   └── components/
│   │       ├── CausalGraphView.tsx            # 14-node interactive SVG Causal DAG & residual sparkline inspector
│   │       ├── ThermalVisionLab.tsx           # Calibrated FLIR IR & Macro Optical ROI inspector
│   │       ├── AgentCouncilMatrix.tsx         # 8-Agent wave trace, Contradictions & live Hybrid RAG search
│   │       ├── CounterfactualAndExecution.tsx # Graph-surgical Pearl do() sliders, HITL gate & self-healing runner
│   │       └── BenchmarkModal.tsx             # Live 12-case empirical multi-baseline evaluation modal
├── Dockerfile.backend
├── Dockerfile.frontend
└── docker-compose.yml
```

---

## 2. Operational Runbook for Future Maintainers

### Adding New Cyber-Physical Nodes or Actuators
1. Append the `TopologyNode` and `TopologyEdge` definitions in `backend/parallax/core/topology.py` (ensuring strict DAG acyclicity, verified automatically by `test_topology_is_valid_dag`).
2. Add corresponding coordinates in `frontend/src/components/CausalGraphView.tsx` (`NODE_COORDS`) and any physical safety bounds in `backend/parallax/config.py` (`SafetyThresholds`) + `SecurityGate.verify_remediation_safety()`.
3. Run `cd backend && uv run pytest -v` and `cd frontend && npm run build`.

### Connecting External Agents via Model Context Protocol (MCP)
Add the following server block to any MCP client (`mcp_config.json`):
```json
{
  "mcpServers": {
    "parallax": {
      "command": "uv",
      "args": [
        "--directory",
        "C:/Users/faris/.gemini/antigravity/scratch/parallax/backend",
        "run",
        "python",
        "-m",
        "parallax.mcp_server.server"
      ]
    }
  }
}
```

### Enforcing Cryptographic RBAC Tokens in Production
Set the following environment variables prior to starting Uvicorn or Docker Compose:
```powershell
$env:PARALLAX_REQUIRE_AUTH_TOKENS = "1"
$env:PARALLAX_OPERATOR_TOKEN = "<strong-random-operator-secret>"
$env:PARALLAX_COMMANDER_TOKEN = "<strong-random-commander-secret>"
$env:PARALLAX_WEBHOOK_SECRET = "<strong-hmac-signing-secret>"
```
