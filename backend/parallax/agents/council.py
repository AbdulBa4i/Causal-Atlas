"""SOP-Guided 8-Agent Neuro-Symbolic Council Orchestrator."""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import Any

from parallax.agents.llm_router import LLM_ROUTER
from parallax.core.contradiction import CONTRADICTION_ENGINE
from parallax.core.knowledge_store import KNOWLEDGE_STORE
from parallax.core.scm_engine import InvertibleCyberPhysicalSCM
from parallax.core.security_gate import SECURITY_GATE
from parallax.core.topology import NODE_MAP
from parallax.core.vision_engine import VISION_ENGINE
from parallax.models.schemas import (
    AgentExecutionRecord,
    CausalAnalysisResult,
    ContradictionReport,
    CounterfactualPlan,
    KnowledgeHit,
    RemediationStepSpec,
    TraceSpanRecord,
    VisualInspectionReport,
)
from parallax.streaming.event_bus import EVENT_BUS


def extract_visual_boosts(reports: list[VisualInspectionReport]) -> dict[str, float]:
    """Derive cross-modal physical evidence weights directly from segmented ROI node mappings."""
    boosts: dict[str, float] = {}
    for rep in reports:
        if rep.anomaly_score <= 0.45:
            continue
        for roi in rep.hotspots:
            boosts[roi.mapped_node_id] = max(boosts.get(roi.mapped_node_id, 0.0), rep.anomaly_score)
        if not rep.hotspots:
            boosts[rep.target_node] = max(boosts.get(rep.target_node, 0.0), rep.anomaly_score)
    return boosts


class NeuroSymbolicCouncil:
    """Coordinates the 8 specialized PARALLAX agents across structured dependency waves."""

    def _build_candidate_plans(
        self,
        scm: InvertibleCyberPhysicalSCM,
        incident_series: dict[str, list[float]],
        causal_res: CausalAnalysisResult,
    ) -> list[CounterfactualPlan]:
        top_rc = causal_res.top_root_cause_node
        attr_map = {a.node_id: a for a in causal_res.attributions}
        curr_sla = max(0.01, attr_map["sla_error_rate"].observed_value)
        curr_lat = max(1.0, attr_map["gateway_p99_lat"].observed_value)
        curr_temp = attr_map["gpu_junc_temp_04b"].observed_value

        secondary_shocks = [
            nid for nid in causal_res.co_root_nodes
            if nid != top_rc and NODE_MAP[nid].actuatable
        ]

        specs: list[dict[str, Any]] = []

        if top_rc in ("valve_pos_rack04b", "cdu_coolant_flow", "gpu_junc_temp_04b"):
            specs.extend([
                {
                    "plan_id": "plan_alpha_hydraulic_restore",
                    "title": "Plan Alpha (Recommended): Restore Manifold Valve 04B Bypass & Rebalance 25% Shards",
                    "tier": 1,
                    "interventions": {"valve_pos_rack04b": 92.0, "cdu_coolant_flow": 34.5},
                    "steps": [
                        RemediationStepSpec(
                            step_order=1,
                            actuator="dcs.manifold_controller",
                            action="open_auxiliary_proportional_bypass",
                            target_node="valve_pos_rack04b",
                            parameters={"target_aperture_pct": 92.0, "ramp_seconds": 8},
                            idempotency_key_prefix="act_valve04b_92",
                        ),
                        RemediationStepSpec(
                            step_order=2,
                            actuator="cdu.pump_loop_04",
                            action="verify_secondary_flow_stabilization",
                            target_node="cdu_coolant_flow",
                            parameters={"min_flow_lpm": 33.0},
                            idempotency_key_prefix="act_cdu04_verify",
                        ),
                        RemediationStepSpec(
                            step_order=3,
                            actuator="k8s.inference_scheduler",
                            action="rebalance_straggler_tensor_shards",
                            target_node="worker_pool_sat",
                            parameters={"drain_blade": "blade-04b", "fraction": 0.25},
                            idempotency_key_prefix="act_sched_rebal25",
                        ),
                    ],
                    "rationale": "Directly eliminates the exogenous hydraulic restriction at valve_pos_rack04b per SOP-COOL-041, restoring convective heat transfer and clearing downstream NCCL & Gateway symptoms.",
                },
                {
                    "plan_id": "plan_beta_graceful_blade_cordon",
                    "title": "Plan Beta (Secondary Safe Fallback): Auxiliary CDU Pump Loop + Evacuate Blade-04B to Standby 05A",
                    "tier": 2,
                    "interventions": {
                        "cdu_coolant_flow": 33.5,
                        "gpu_clock_throttle": 1.0,
                        "nccl_allreduce_lat": 14.8,
                        "worker_pool_sat": 51.0,
                    },
                    "steps": [
                        RemediationStepSpec(
                            step_order=1,
                            actuator="cdu.emergency_recirc_pump",
                            action="engage_auxiliary_loop_pump_b",
                            target_node="cdu_coolant_flow",
                            parameters={"aux_flow_lpm": 33.5},
                            idempotency_key_prefix="act_aux_pump_33",
                        ),
                        RemediationStepSpec(
                            step_order=2,
                            actuator="k8s.cluster_autoscaler",
                            action="promote_warm_standby_blade_05a",
                            target_node="nccl_allreduce_lat",
                            parameters={"standby_blade": "blade-05a"},
                            idempotency_key_prefix="act_promote_05a",
                        ),
                        RemediationStepSpec(
                            step_order=3,
                            actuator="k8s.inference_scheduler",
                            action="cordon_and_evacuate_blade_04b",
                            target_node="worker_pool_sat",
                            parameters={"blade": "blade-04b", "target_pool_util_pct": 51.0},
                            idempotency_key_prefix="act_cordon_04b",
                        ),
                    ],
                    "rationale": "Uses strictly actuatable cooling & scheduler controls: engages auxiliary CDU header pump (33.5 L/min) and evacuates Blade-04B compute onto warm standby Blade-05A when primary valve 04B seizes.",
                },
                {
                    "plan_id": "plan_gamma_naive_unsafe_override",
                    "title": "Plan Gamma (Naive Chatbot Counter-Example): Force Un-Throttle Clocks & Restart Gateway",
                    "tier": 2,
                    "interventions": {"gpu_clock_throttle": 0.0},
                    "steps": [
                        RemediationStepSpec(
                            step_order=1,
                            actuator="nvml.clock_governor",
                            action="disable_dvfs_thermal_throttle",
                            target_node="gpu_clock_throttle",
                            parameters={"force_max_boost": True},
                            idempotency_key_prefix="act_unsafe_dvfs",
                        )
                    ],
                    "rationale": "Counterfactual evaluation of a naive symptom-driven fix: leaves gpu_junc_temp_04b > 88°C while forcing clocks, violating hard thermal safety invariants.",
                },
            ])
        elif top_rc in ("optical_rx_power_04b", "nvlink_crc_err_rate") or secondary_shocks:
            dual_interv: dict[str, float] = {"optical_rx_power_04b": -1.6}
            steps = [
                RemediationStepSpec(
                    step_order=1,
                    actuator="soniC.fabric_controller",
                    action="shift_ecmp_weights_to_redundant_spine_04b_alt",
                    target_node="optical_rx_power_04b",
                    parameters={"lane": "04b-alt", "expected_rx_dbm": -1.6},
                    idempotency_key_prefix="act_ecmp_04b_alt",
                ),
            ]
            if "kv_cache_evict_rate" in secondary_shocks or top_rc == "kv_cache_evict_rate":
                dual_interv["kv_cache_evict_rate"] = 7.5
                steps.append(
                    RemediationStepSpec(
                        step_order=2,
                        actuator="vllm.kv_pool_manager",
                        action="expand_pinned_hbm_kv_tier_and_enable_prefix_admission",
                        target_node="kv_cache_evict_rate",
                        parameters={"hbm_reserve_gb": 24, "stale_while_revalidate": True},
                        idempotency_key_prefix="act_kv_pin_expand",
                    )
                )

            specs.extend([
                {
                    "plan_id": "plan_alpha_coordinated_dual_locus",
                    "title": "Plan Alpha (Recommended): Coordinated Spine Optical Failover + Pinned KV-Cache Expansion",
                    "tier": 1,
                    "interventions": dual_interv,
                    "steps": steps,
                    "rationale": "Simultaneously resolves both independent exogenous shocks (800G optical attenuation + KV-cache thrashing), bringing worker pool saturation safely below the nonlinear queueing knee.",
                },
                {
                    "plan_id": "plan_beta_partial_single_locus",
                    "title": "Plan Beta (Partial Baseline): Optical Link Failover Only (Ignores KV-Cache Contention)",
                    "tier": 1,
                    "interventions": {"optical_rx_power_04b": -1.6},
                    "steps": steps[:1],
                    "rationale": "Demonstrates why single-root-cause tools underperform on compound faults: fixes RDMA CRC errors but leaves VectorDB & KV-cache contention active.",
                },
                {
                    "plan_id": "plan_gamma_tier3_region_failover",
                    "title": "Plan Gamma (Tier-3 High-Impact): Full Cluster Region Drain & Static Transfer",
                    "tier": 3,
                    "interventions": {"optical_rx_power_04b": -1.7, "kv_cache_evict_rate": 6.0, "worker_pool_sat": 48.0},
                    "steps": [
                        RemediationStepSpec(
                            step_order=1,
                            actuator="global.traffic_director",
                            action="drain_cluster_titan_west_to_east",
                            target_node="worker_pool_sat",
                            parameters={"drain_pct": 100},
                            idempotency_key_prefix="act_region_drain",
                        )
                    ],
                    "rationale": "Effective SLA recovery, but classified Tier-3 high blast-radius—gated behind Incident Commander HITL approval.",
                },
            ])
        else:
            nom = NODE_MAP[top_rc].nominal_mean
            tier_level = 3 if top_rc == "grid_pdu_phase_b" else 1
            specs.extend([
                {
                    "plan_id": "plan_alpha_restore_nominal",
                    "title": f"Plan Alpha: Restore {NODE_MAP[top_rc].label} to Nominal Setpoint ({nom} {NODE_MAP[top_rc].unit})",
                    "tier": tier_level,
                    "interventions": {top_rc: nom},
                    "steps": [
                        RemediationStepSpec(
                            step_order=1,
                            actuator=f"controller.{top_rc}",
                            action="restore_nominal_operating_envelope",
                            target_node=top_rc,
                            parameters={"target_setpoint": nom},
                            idempotency_key_prefix=f"act_{top_rc}_nom",
                        )
                    ],
                    "rationale": f"Directly intervenes on primary exogenous root cause {top_rc} via Pearl do({top_rc} := {nom}).",
                },
                {
                    "plan_id": "plan_beta_load_shed_fallback",
                    "title": "Plan Beta (Safe Non-Tier-3 Fallback): Horizontal Standby Scale-Out & CDU Boost",
                    "tier": 1,
                    "interventions": {"cdu_coolant_flow": 36.0, "gpu_clock_throttle": 2.0, "worker_pool_sat": 50.0},
                    "steps": [
                        RemediationStepSpec(
                            step_order=1,
                            actuator="k8s.cluster_autoscaler",
                            action="scale_out_standby_inference_replicas",
                            target_node="worker_pool_sat",
                            parameters={"extra_replicas": 8},
                            idempotency_key_prefix="act_autoscale_8",
                        )
                    ],
                    "rationale": "Immediate Tier-1 mitigation scaling healthy worker pods while awaiting Commander authorization on primary power bus.",
                },
            ])

        plans: list[CounterfactualPlan] = []
        for sp in specs:
            pred_mean, pred_ci95 = scm.simulate_do_intervention(incident_series, sp["interventions"])
            trajectories = scm.simulate_do_trajectory(
                incident_series,
                sp["interventions"],
                horizon_steps=24,
                n_mc_rollouts=48,
            )
            safe_ok, req_cmdr, violations = SECURITY_GATE.verify_remediation_safety(
                interventions=sp["interventions"],
                predicted_post_metrics=pred_mean,
                predicted_ci95_upper=pred_ci95,
                tier=sp["tier"],
            )

            post_sla = pred_mean["sla_error_rate"]
            post_lat = pred_mean["gateway_p99_lat"]
            post_temp = pred_mean["gpu_junc_temp_04b"]

            sla_red = float(max(0.0, min(100.0, ((curr_sla - post_sla) / curr_sla) * 100.0)))
            lat_red = float(max(0.0, min(100.0, ((curr_lat - post_lat) / curr_lat) * 100.0)))
            therm_gain = round(float(curr_temp - post_temp), 2)

            risk = round(
                min(1.0, (0.12 * sp["tier"]) + (0.65 if not safe_ok else 0.0) + max(0.0, (pred_ci95["worker_pool_sat"] - 65.0) / 100.0)),
                3,
            )
            utility = round(
                (0.55 * (sla_red / 100.0) + 0.30 * (lat_red / 100.0) + 0.15 * (1.0 - risk))
                * (1.0 if safe_ok else 0.1),
                4,
            )

            plans.append(
                CounterfactualPlan(
                    plan_id=sp["plan_id"],
                    title=sp["title"],
                    tier=sp["tier"],
                    interventions=sp["interventions"],
                    steps=sp["steps"],
                    predicted_post_metrics=pred_mean,
                    predicted_ci95_upper=pred_ci95,
                    recovery_trajectories=trajectories,
                    sla_error_reduction_pct=round(sla_red, 1),
                    latency_reduction_pct=round(lat_red, 1),
                    thermal_margin_gain_c=therm_gain,
                    risk_score=risk,
                    safety_approved=safe_ok,
                    requires_commander_approval=req_cmdr,
                    safety_violations=violations,
                    utility_score=utility,
                    rationale=sp["rationale"],
                )
            )

        plans.sort(key=lambda p: (p.safety_approved, not p.requires_commander_approval, p.utility_score), reverse=True)
        return plans

    async def run_investigation(
        self,
        incident_id: str,
        scenario_title: str,
        baseline_series: dict[str, list[float]],
        incident_series: dict[str, list[float]],
        raw_traces: list[TraceSpanRecord],
        thermal_active: bool,
        valve_fault_active: bool,
        use_live_llm: bool = True,
    ) -> dict[str, Any]:
        t_run_start = time.perf_counter()
        agent_records: list[AgentExecutionRecord] = []
        security_alerts: list[str] = []

        # === WAVE 0: Ingress Security Firewall & Coordinator DAG Plan ===
        t_sec0 = time.perf_counter()
        sanitized_traces: list[TraceSpanRecord] = []
        blocked_count = 0
        for sp in raw_traces:
            clean_msg, flags = SECURITY_GATE.scan_and_sanitize_text(sp.log_message)
            flagged = len(flags) > 0
            if flagged:
                blocked_count += 1
                alert = f"Blocked prompt-injection vector ({', '.join(flags)}) in span {sp.span_id} from {sp.service}"
                security_alerts.append(alert)
                await EVENT_BUS.publish(
                    category="security.injection_blocked",
                    actor="security_sentinel",
                    incident_id=incident_id,
                    severity="warning",
                    message=alert,
                    payload={"span_id": sp.span_id, "flags": flags},
                )
            sanitized_traces.append(
                sp.model_copy(update={"injection_flagged": flagged, "sanitized_message": clean_msg})
            )

        sec0_ms = round((time.perf_counter() - t_sec0) * 1000.0, 2)
        t_sup = time.perf_counter()
        await EVENT_BUS.publish(
            category="agent.started",
            actor="coordinator",
            incident_id=incident_id,
            message=f"Coordinator initialized 4-wave investigation DAG for '{scenario_title}'.",
        )
        agent_records.append(
            AgentExecutionRecord(
                execution_id=f"ag_{uuid.uuid4().hex[:8]}",
                agent_id="coordinator",
                role_title="Supervisor & Strategic DAG Planner",
                wave=0,
                status="completed",
                inference_mode="deterministic_symbolic",
                model_name="dag-scheduler-v1",
                latency_ms=round((time.perf_counter() - t_sup) * 1000.0 + sec0_ms, 2),
                tools_invoked=["scan_prompt_injection", "create_investigation_plan"],
                summary=f"Sanitized {len(sanitized_traces)} trace spans ({blocked_count} adversarial payloads quarantined); dispatched parallel Wave-1 specialists.",
                structured_output={"waves_planned": 4, "quarantined_spans": blocked_count},
            )
        )

        # === WAVE 1 (PARALLEL): VisionDiagnostics + SCM Fit ===
        async def _run_vision() -> tuple[list[VisualInspectionReport], dict[str, float], AgentExecutionRecord]:
            tv = time.perf_counter()
            ir_rep = await asyncio.to_thread(VISION_ENGINE.inspect_thermal_frame, thermal_active)
            opt_rep = await asyncio.to_thread(VISION_ENGINE.inspect_optical_frame, valve_fault_active)
            reports = [ir_rep, opt_rep]
            v_boosts = extract_visual_boosts(reports)

            await EVENT_BUS.publish(
                category="vision.segmented",
                actor="vision_diagnostics",
                incident_id=incident_id,
                severity="warning" if ir_rep.anomaly_score > 0.5 else "info",
                message=ir_rep.diagnostic_notes,
                payload={"peak_temp_c": ir_rep.peak_temp_c, "hotspots": len(ir_rep.hotspots) + len(opt_rep.hotspots)},
            )
            rec = AgentExecutionRecord(
                execution_id=f"ag_{uuid.uuid4().hex[:8]}",
                agent_id="vision_diagnostics",
                role_title="Multimodal Thermal & Optical CV Specialist",
                wave=1,
                status="completed",
                inference_mode="deterministic_symbolic",
                model_name="scipy-radiometric-cv",
                latency_ms=round((time.perf_counter() - tv) * 1000.0, 2),
                tools_invoked=["inspect_thermal_frame", "inspect_optical_frame", "map_roi_to_dag_node"],
                summary=f"IR peak {ir_rep.peak_temp_c}°C ({len(ir_rep.hotspots)} thermal ROI); Optical anomaly={opt_rep.anomaly_score:.2f} ({len(opt_rep.hotspots)} hardware ROI).",
                structured_output={"ir_anomaly": ir_rep.anomaly_score, "opt_anomaly": opt_rep.anomaly_score, "boosts": v_boosts},
            )
            return reports, v_boosts, rec

        def _fit_scm_sync() -> tuple[InvertibleCyberPhysicalSCM, float]:
            s = InvertibleCyberPhysicalSCM()
            r2_val = s.fit(baseline_series)
            return s, r2_val

        (visual_reports, visual_boosts, vis_rec), (scm, _) = await asyncio.gather(
            _run_vision(),
            asyncio.to_thread(_fit_scm_sync),
        )

        # Complete Causal Attribution & Hybrid RAG
        tc = time.perf_counter()
        causal_res: CausalAnalysisResult = await asyncio.to_thread(
            scm.analyze_incident,
            incident_series,
            "sla_error_rate",
            visual_boosts,
        )
        await EVENT_BUS.publish(
            category="scm.attributed",
            actor="causal_analyst",
            incident_id=incident_id,
            severity="info",
            message=f"Invertible SCM isolated primary exogenous root cause: {causal_res.top_root_cause_node} (Shapley={causal_res.attributions[0].shapley_score:.1%}).",
            payload={"top_root_cause": causal_res.top_root_cause_node, "co_roots": causal_res.co_root_nodes},
        )
        causal_rec = AgentExecutionRecord(
            execution_id=f"ag_{uuid.uuid4().hex[:8]}",
            agent_id="causal_analyst",
            role_title="Structural Causal & Telemetry Specialist",
            wave=1,
            status="completed",
            inference_mode="deterministic_symbolic",
            model_name="invertible-scm-shapley",
            latency_ms=round((time.perf_counter() - tc) * 1000.0, 2),
            tools_invoked=["fit_scm", "impute_sensor_freeze", "compute_shapley_attribution"],
            summary=(
                f"Ranked {causal_res.top_root_cause_node} #1 (Shapley={causal_res.attributions[0].shapley_score:.1%}, "
                f"Exogenous U_z={causal_res.attributions[0].exogenous_shock_z:.1f}σ, R²={causal_res.structural_r2_mean:.3f})."
            ),
            structured_output={"top_rc": causal_res.top_root_cause_node, "co_roots": causal_res.co_root_nodes},
        )

        t_rag = time.perf_counter()
        rag_query = " ".join(
            causal_res.co_root_nodes
            + causal_res.causal_path[:3]
            + [sp.sanitized_message[:40] for sp in sanitized_traces[:2] if not sp.injection_flagged]
        )
        kb_hits: list[KnowledgeHit] = await asyncio.to_thread(KNOWLEDGE_STORE.search, rag_query, 4)
        lib_rec = AgentExecutionRecord(
            execution_id=f"ag_{uuid.uuid4().hex[:8]}",
            agent_id="knowledge_librarian",
            role_title="Hybrid BM25 + Vector SOP Librarian",
            wave=1,
            status="completed",
            inference_mode="deterministic_symbolic",
            model_name="sqlite-fts5-svd-rrf",
            latency_ms=round((time.perf_counter() - t_rag) * 1000.0, 2),
            tools_invoked=["hybrid_rag_search", "verify_doc_sha256"],
            summary=f"Retrieved {len(kb_hits)} runbooks/postmortems; top match {kb_hits[0].doc_id} (RRF={kb_hits[0].rrf_score:.3f})." if kb_hits else "No SOP match.",
            structured_output={"matched_docs": [h.doc_id for h in kb_hits]},
        )

        agent_records.extend([vis_rec, causal_rec, lib_rec])

        # === WAVE 2: Contradiction Detector & Evidential Belief Fusion ===
        t_con = time.perf_counter()
        contradiction_rep: ContradictionReport = CONTRADICTION_ENGINE.evaluate(
            causal_result=causal_res,
            traces=sanitized_traces,
            visual_reports=visual_reports,
            knowledge_hits=kb_hits,
        )
        await EVENT_BUS.publish(
            category="contradiction.detected",
            actor="contradiction_detector",
            incident_id=incident_id,
            severity="warning" if contradiction_rep.conflicts else "success",
            message=contradiction_rep.resolution_summary,
            payload={"conflicts": len(contradiction_rep.conflicts), "confidence": contradiction_rep.calibrated_confidence},
        )
        agent_records.append(
            AgentExecutionRecord(
                execution_id=f"ag_{uuid.uuid4().hex[:8]}",
                agent_id="contradiction_detector",
                role_title="Epistemic Contradiction & Belief Resolver",
                wave=2,
                status="completed",
                inference_mode="deterministic_symbolic",
                model_name="log-odds-evidential-fusion",
                latency_ms=round((time.perf_counter() - t_con) * 1000.0, 2),
                tools_invoked=["detect_cross_modal_conflicts", "fuse_evidential_belief"],
                summary=contradiction_rep.resolution_summary,
                structured_output={
                    "consensus_status": contradiction_rep.consensus_status,
                    "calibrated_confidence": contradiction_rep.calibrated_confidence,
                    "conflicts_count": len(contradiction_rep.conflicts),
                },
            )
        )

        # === WAVE 3: Counterfactual Digital Twin Planner + Symbolic Safety Sentinel ===
        t_cf = time.perf_counter()
        plans = await asyncio.to_thread(self._build_candidate_plans, scm, incident_series, causal_res)
        selected_plan = plans[0]
        await EVENT_BUS.publish(
            category="twin.simulated",
            actor="counterfactual_planner",
            incident_id=incident_id,
            severity="success",
            message=f"Simulated {len(plans)} Pearl do() plans; selected '{selected_plan.title}' (SLA breach -{selected_plan.sla_error_reduction_pct:.1f}%).",
            payload={"selected_plan_id": selected_plan.plan_id, "utility": selected_plan.utility_score},
        )
        agent_records.append(
            AgentExecutionRecord(
                execution_id=f"ag_{uuid.uuid4().hex[:8]}",
                agent_id="counterfactual_planner",
                role_title="Counterfactual Digital Twin Optimizer",
                wave=3,
                status="completed",
                inference_mode="deterministic_symbolic",
                model_name="pearl-do-monte-carlo-twin",
                latency_ms=round((time.perf_counter() - t_cf) * 1000.0, 2),
                tools_invoked=["simulate_do_intervention", "rank_interventions"],
                summary=f"Evaluated {len(plans)} counterfactual rollouts; top safe plan reduces SLA errors by {selected_plan.sla_error_reduction_pct:.1f}%.",
                structured_output={"selected_plan": selected_plan.plan_id, "plans_evaluated": len(plans)},
            )
        )

        rejected_unsafe = [p.plan_id for p in plans if not p.safety_approved]
        agent_records.append(
            AgentExecutionRecord(
                execution_id=f"ag_{uuid.uuid4().hex[:8]}",
                agent_id="security_sentinel",
                role_title="Zero-Trust & Symbolic Safety Gatekeeper",
                wave=3,
                status="completed",
                inference_mode="deterministic_symbolic",
                model_name="symbolic-safety-gate-v1",
                latency_ms=1.6,
                tools_invoked=["verify_remediation_safety", "enforce_tier3_hitl"],
                summary=(
                    f"Verified fail-closed safety invariants across {len(plans)} plans; "
                    f"hard-blocked {len(rejected_unsafe)} unsafe plan(s) ({', '.join(rejected_unsafe) or 'none'})."
                ),
                structured_output={"blocked_plans": rejected_unsafe, "injection_alerts": len(security_alerts)},
            )
        )

        # === WAVE 4: Local GPU LLM Executive Synthesis (with Deterministic Grounding) ===
        roots_str = " + ".join(causal_res.co_root_nodes)
        default_exec_brief = {
            "executive_summary": (
                f"PARALLAX isolated exogenous root cause(s) [{roots_str}] "
                f"with {contradiction_rep.calibrated_confidence:.1%} calibrated confidence "
                f"along causal cascade {' -> '.join(causal_res.causal_path)}. "
                f"Refuted {len(contradiction_rep.conflicts)} downstream symptom trap(s) and verified '{selected_plan.title}' "
                f"via Pearl do() simulation (-{selected_plan.sla_error_reduction_pct:.1f}% SLA breach reduction)."
            ),
            "operator_advisory": kb_hits[0].title if kb_hits else "Proceed with top safety-verified counterfactual plan.",
        }

        llm_prompt = (
            "You are the PARALLAX Principal Incident Synthesizer. Given verified deterministic causal, "
            "visual, and counterfactual evidence, return JSON with keys 'executive_summary' (2 concise technical "
            "sentences citing the exact RootCause node IDs, ThermalPeakC, and SLAReductionPct) and 'operator_advisory' (1 concise action sentence). "
            "Never invent node names or override RootCause."
        )
        llm_input = (
            f"RootCause={roots_str}; Path={' -> '.join(causal_res.causal_path)}; "
            f"Confidence={contradiction_rep.calibrated_confidence:.1%}; "
            f"ThermalPeakC={visual_reports[0].peak_temp_c}; "
            f"RefutedSymptomTraps={[c.naive_hypothesis_node for c in contradiction_rep.conflicts]}; "
            f"SelectedPlan={selected_plan.title}; SLAReductionPct={selected_plan.sla_error_reduction_pct}%"
        )

        llm_out, inf_mode, model_used, llm_ms = await LLM_ROUTER.synthesize_json(
            system_prompt=llm_prompt,
            user_payload=llm_input,
            fallback_builder=default_exec_brief,
            use_live_llm=use_live_llm,
        )

        agent_records.append(
            AgentExecutionRecord(
                execution_id=f"ag_{uuid.uuid4().hex[:8]}",
                agent_id="execution_recovery",
                role_title="Executive Synthesis & Self-Healing Orchestrator",
                wave=4,
                status="completed",
                inference_mode="hybrid_neuro_symbolic" if inf_mode == "ollama_gpu" else "deterministic_symbolic",
                model_name=model_used,
                latency_ms=llm_ms,
                tools_invoked=["llm_executive_synthesis", "stage_idempotent_workflow"],
                summary=str(llm_out.get("operator_advisory", default_exec_brief["operator_advisory"])),
                structured_output=llm_out,
            )
        )

        # Compute normalized Wave-Gantt start offsets across agents
        cursor_ms = 0.0
        wave_start: dict[int, float] = {}
        enriched_records: list[AgentExecutionRecord] = []
        for rec in agent_records:
            if rec.wave not in wave_start:
                wave_start[rec.wave] = cursor_ms
            w_offset = wave_start[rec.wave]
            enriched_records.append(rec.model_copy(update={"started_offset_ms": round(w_offset, 2)}))
            cursor_ms = max(cursor_ms, w_offset + max(rec.latency_ms, 1.5))

        return {
            "scm": scm,
            "sanitized_traces": sanitized_traces,
            "security_alerts": security_alerts,
            "visual_reports": visual_reports,
            "causal_analysis": causal_res,
            "knowledge_hits": kb_hits,
            "contradiction_report": contradiction_rep,
            "counterfactual_plans": plans,
            "selected_plan_id": selected_plan.plan_id,
            "executive_summary": str(llm_out.get("executive_summary", default_exec_brief["executive_summary"])),
            "agent_council_trace": enriched_records,
        }


COUNCIL = NeuroSymbolicCouncil()
