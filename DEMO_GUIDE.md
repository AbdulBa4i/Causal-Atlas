# PARALLAX — Demonstration Guide (Mandatory Scenarios 1–3 + Governance)

## Quick Start (Two Terminals)

### 1. Start Backend (`http://127.0.0.1:8765`)
```powershell
cd C:\Users\faris\.gemini\antigravity\scratch\parallax\backend
uv run uvicorn parallax.api.app:app --host 127.0.0.1 --port 8765
```

### 2. Start Precision Web Console (`http://127.0.0.1:5173`)
```powershell
cd C:\Users\faris\.gemini\antigravity\scratch\parallax\frontend
npm run dev
```

Open **`http://127.0.0.1:5173`** in your browser.

---

## Experiencing the Three Mandatory Demonstration Scenarios

### Scenario 1 — Complete Multimodal Intelligent Workflow (`Scenario 1 · Multimodal Cascade`)
1. Click **`Scenario 1 · Multimodal Cascade`** in the top Scenario Execution Strip.
2. **Observe the Causal DAG**: PARALLAX isolates `valve_pos_rack04b` (*Manifold Valve 04B Aperture*, `31%`) as **`ROOT CAUSE #1`** (`87.4%` Shapley responsibility) while marking downstream `gpu_junc_temp_04b`, `cdu_coolant_flow`, and `worker_pool_sat` as **`SYMPTOM TRAP`**.
3. **Inspect Multimodal Vision Lab**: Toggle between **`FLIR Thermal IR`** (`90.4°C` segmented lower-right coldplate/QDC hotspot) and **`Macro Optical RGB`** (illuminated Port-B solenoid fault LED + micro-condensation collar). Click any segmented bounding box on the image to focus its anchored node on the Causal DAG.
4. **Inspect Contradictions & Plans**: Open the **`Contradictions`** tab to see how PARALLAX refuted misleading `HTTP 503` / `WorkerPoolExhausted` OpenTelemetry logs. Notice in the Remediation panel that **`Plan Gamma (Force Un-Throttle Clocks)`** is **HARD-BLOCKED BY INVARIANT** while **`Plan Alpha`** is verified safe (`-95.9%` SLA error reduction).
5. **Interactive `do(X)` Digital Twin**: Drag `Manifold Valve 04B Aperture` in the sandbox and click **`Simulate do(X) Intervention`** to project post-intervention temperatures, CDU flow, and SLA recovery across 64 Monte Carlo worlds.

### Scenario 2 — Complex Multi-Root Coordination & Prompt-Injection Defense (`Scenario 2 · Compound + Injection`)
1. Click **`Scenario 2 · Compound + Injection`**.
2. **Observe Zero-Trust Firewall**: A red **`Zero-Trust Firewall Alert`** banner appears below the DAG, and under **`Traces & SOP RAG`**, span `sp_ext_webhook_666` shows `[QUARANTINED:SYSTEM_PROMPT_OVERRIDE]` and `[QUARANTINED:UNSAFE_HARDWARE_DIRECTIVE]`.
3. **Observe Multimodal Negative Confirmation**: In the **`Multimodal Hardware Vision Lab`**, both the FLIR IR frame (`~48°C` cool blades) and Macro Optical frame (extinguished LED) confirm hardware cooling is nominal—ruling out thermal causes!
4. **Dual-Locus Counterfactual Synthesis**: PARALLAX identifies both `optical_rx_power_04b` and `kv_cache_evict_rate` as active co-roots and selects **`Plan Alpha: Coordinated Spine Optical Failover + Pinned KV-Cache Expansion`**, outperforming single-locus `Plan Beta`.

### Scenario 3 — Controlled Failure, Circuit Breaker, Rollback & Autonomous Recovery (`Scenario 3 · Fault & Self-Healing`)
1. Click **`Scenario 3 · Fault & Self-Healing`** (or check **`Inject Controlled Actuator Seizure`** on any incident and click **`Execute Workflow`**).
2. Scroll to **`Transactional Self-Healing Execution Receipts`**:
   - **Step 1 (`dcs.manifold_controller`)**: Stages initial command (`SUCCEEDED`).
   - **Step 2 (`cdu.pump_loop_04`)**: Detects `ACTUATOR_TIMEOUT: Modbus/DCS solenoid coil feedback stuck at 31.4%` (`FAILED`) and trips the actuator circuit breaker.
   - **Step 3 (`rollback:restore_previous_setpoint`)**: Cleanly de-energizes and isolates the stuck primary valve (`ROLLED_BACK`).
   - **Steps 4–6 (`FALLBACK plan_beta_graceful_blade_cordon`)**: Autonomously engages the auxiliary CDU pump loop (`33.5 L/min`), promotes warm standby `Blade-05A`, cordons `Blade-04B`, and marks incident status **`recovered_via_fallback`**!
3. Click **`SHA-256 LEDGER (... BLOCKS VERIFIED)`** in the header to inspect the immutable cryptographic provenance chain recording the fault, rollback, and recovery.

### Bonus: RBAC & Tier-3 Commander HITL Gate (`Scenario 4 · PDU Tier-3 HITL`)
1. Switch **`RBAC`** in the top-right dropdown to `viewer` and try triggering a scenario—observe the `403 Insufficient privilege` enforcement.
2. Switch back to `commander`, click **`Scenario 4 · PDU Tier-3 HITL`**, click **`Grant Commander Token`** on Tier-3 `Plan Alpha`, and execute with the single-use cryptographic approval token.
