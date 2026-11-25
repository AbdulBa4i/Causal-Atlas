# PARALLAX — Known Limitations & External Dependencies

In strict adherence to transparent engineering reporting, this document distinguishes between **implemented & verified capabilities**, **simulated cyber-physical layers**, and **production scaling considerations**.

## 1. Capability Classification Matrix

| Capability | Classification | Evidence & Scope |
| :--- | :--- | :--- |
| **Invertible Hinge-Spline SCM, Monte Carlo Shapley & Granger Lead-Lag** | **Implemented & Verified** | Real `NumPy`/`NetworkX` regression, residual extraction, 96-permutation Shapley, and `do()` rollouts (`backend/parallax/core/scm_engine.py`). |
| **Radiometric & Optical Computer Vision Segmentation** | **Implemented & Verified** | Real pixel-level `Pillow`/`SciPy` Gaussian filtering, connected-component ROI extraction, and Laplacian texture energy over real JPEG hardware frames (`vision_engine.py`). |
| **Local GPU LLM Inference (`llama3.2:3b` via Ollama)** | **Implemented & Verified (with Deterministic Fallback)** | Connects live to local `http://127.0.0.1:11434/api/chat` on RTX 4060 GPU; automatically falls back to deterministic synthesis if Ollama is offline or times out. |
| **Hybrid FTS5 BM25 + Dense SVD Vector Knowledge Store** | **Implemented & Verified** | Real SQLite 3.45 FTS5 + `scikit-learn` `TruncatedSVD` cosine similarity fused via Reciprocal Rank Fusion (`knowledge_store.py`). |
| **SHA-256 Hash-Chained Audit Ledger & Zero-Trust Firewall** | **Implemented & Verified** | Real cryptographic SHA-256 preimage chaining, `BEGIN IMMEDIATE` WAL concurrency, Unicode NFKC injection quarantine, and fail-closed symbolic invariants. |
| **FastMCP (`MCPServer` v2.3) Protocol Server** | **Implemented & Verified** | Real `mcp` v2.3 server (`parallax/mcp_server/server.py`) verified via `pytest`. |
| **Datacenter DCS/Modbus Valves, SONiC Switches & K8s Actuators** | **Simulated Digital Twin Environment** | Because no physical liquid-cooled supercomputer or live Kubernetes cluster is attached to this laptop, telemetry time-series (`topology.py`) and actuator step executions (`workflow_runner.py`) run against a deterministic coupled cyber-physical physics simulator. |
| **Outbound Webhook Dispatch** | **Simulated / Signed Locally** | Generates authentic `HMAC-SHA256` cryptographic signatures (`webhook_signature`) recorded in `RemediationReceipt` without transmitting packets to external third-party URLs. |

## 2. Current Technical Limitations

1. **Fixed Known DAG Topology**: `InvertibleCyberPhysicalSCM` fits structural equations over a declared domain-prior DAG (`Cluster-Titan-West`). Automated structure discovery (e.g., PC/GES/NOTEARS causal graph learning from raw observational traces without a domain topology prior) is not yet enabled and represents the primary research extension path.
2. **Stationary Structural Mechanisms**: Structural Ridge mechanisms assume time-invariant physical couplings between re-calibrations; slow seasonal chiller drift requires periodic background `scm.fit()` refreshes.
3. **Single-Host SQLite WAL Persistence**: Designed for single-node embedded reliability (<2 ms queries, zero external daemons). Multi-region active-active deployments would migrate `DatabaseManager` to PostgreSQL + `pgvector` and `EventBus` to Redis Streams / NATS JetStream.
4. **Development RBAC Convenience Default**: By default (`PARALLAX_REQUIRE_AUTH_TOKENS=0`), the local UI allows switching `X-Parallax-Role` (`viewer`/`operator`/`commander`) from the header dropdown to demonstrate RBAC & HITL flows interactively. Production deployments must set `PARALLAX_REQUIRE_AUTH_TOKENS=1` along with `PARALLAX_OPERATOR_TOKEN` and `PARALLAX_COMMANDER_TOKEN`.
