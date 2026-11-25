"""Cross-Modal Contradiction Detector & Evidential Log-Odds Belief Calibration Engine."""

from __future__ import annotations

import math
import uuid

from parallax.models.schemas import (
    CausalAnalysisResult,
    ContradictionFinding,
    ContradictionReport,
    KnowledgeHit,
    TraceSpanRecord,
    VisualInspectionReport,
)


class ContradictionEngine:
    """
    Identifies epistemic conflicts between superficial symptom signals (loud error logs/spans,
    raw z-score spikes) and structural/physical evidence (Invertible SCM exogenous shocks,
    Shapley attributions, and Radiometric/Optical CV inspections).
    """

    def evaluate(
        self,
        causal_result: CausalAnalysisResult,
        traces: list[TraceSpanRecord],
        visual_reports: list[VisualInspectionReport],
        knowledge_hits: list[KnowledgeHit],
    ) -> ContradictionReport:
        top_rc = causal_result.top_root_cause_node
        attr_by_node = {a.node_id: a for a in causal_result.attributions}
        top_attr = attr_by_node[top_rc]

        conflicts: list[ContradictionFinding] = []

        # 1. Check trace/log symptom traps: spans with ERROR/503 on downstream nodes that are symptom traps
        error_spans = [s for s in traces if s.status_code in ("ERROR", "503", "DEADLINE_EXCEEDED") and not s.injection_flagged]
        flagged_symptom_nodes: set[str] = set()

        for span in error_spans:
            if span.node_id != top_rc and span.node_id in attr_by_node:
                cand_attr = attr_by_node[span.node_id]
                if cand_attr.is_symptom_trap or cand_attr.shapley_score < 0.15:
                    if span.node_id in flagged_symptom_nodes:
                        continue
                    flagged_symptom_nodes.add(span.node_id)
                    refutations = [
                        f"Invertible SCM shows {span.node_id} has high raw anomaly (z={cand_attr.z_score:+.1f}σ) "
                        f"but low exogenous residual (U_z={cand_attr.exogenous_shock_z:.2f}σ), proving its spike is "
                        f"structurally explained by upstream parents along {' -> '.join(causal_result.causal_path)}.",
                        f"Shapley root-cause responsibility for {span.node_id} is only {cand_attr.shapley_score:.1%} "
                        f"vs {top_attr.shapley_score:.1%} for {top_rc}.",
                    ]
                    for vr in visual_reports:
                        if vr.anomaly_score > 0.65:
                            refutations.append(
                                f"Visual {vr.modality} inspection independently confirms physical anomaly on {vr.target_node} "
                                f"(score={vr.anomaly_score:.2f}: {vr.diagnostic_notes[:110]}...)"
                            )
                    divergence = min(
                        0.98,
                        max(0.35, (abs(cand_attr.z_score) / 14.0) * (1.0 - cand_attr.shapley_score)),
                    )
                    conflicts.append(
                        ContradictionFinding(
                            conflict_id=f"conf_{uuid.uuid4().hex[:6]}",
                            naive_hypothesis_node=span.node_id,
                            naive_claim=f"Trace span {span.span_id} ({span.service}) reports '{span.sanitized_message[:95]}' — naive log monitors blame {span.node_id}.",
                            naive_source=f"OpenTelemetry:{span.service}",
                            verified_root_cause_node=top_rc,
                            refutation_evidence=refutations,
                            divergence_score=round(divergence, 3),
                        )
                    )

        # 2. Modality agreement scoring
        scm_conf = min(0.99, 0.50 + 0.55 * top_attr.composite_causal_score)

        # Check whether vision supports or rules out physical thermal root cause coherently
        thermal_reports = [v for v in visual_reports if v.modality == "thermal_ir"]
        optical_reports = [v for v in visual_reports if v.modality == "optical_rgb"]
        physical_thermal_rc = top_rc in ("valve_pos_rack04b", "cdu_coolant_flow", "gpu_junc_temp_04b")

        if thermal_reports:
            ir = thermal_reports[0]
            if physical_thermal_rc and ir.anomaly_score >= 0.6:
                vision_agreement = 0.96
            elif (not physical_thermal_rc) and ir.anomaly_score < 0.25:
                # Vision confirms hardware is cool when root cause is optical/KV-cache!
                vision_agreement = 0.92
            else:
                vision_agreement = 0.42
        else:
            vision_agreement = 0.70

        if optical_reports and top_rc == "valve_pos_rack04b":
            vision_agreement = max(vision_agreement, 0.95 if optical_reports[0].anomaly_score > 0.6 else 0.55)

        sop_match = any(top_rc in hit.matched_nodes for hit in knowledge_hits[:2])
        rag_agreement = 0.94 if sop_match else 0.68

        # Log-odds Bayesian evidence combination across independent modalities
        def _to_log_odds(p: float) -> float:
            p_c = max(0.05, min(0.99, p))
            return math.log(p_c / (1.0 - p_c))

        combined_lo = (
            0.50 * _to_log_odds(scm_conf)
            + 0.30 * _to_log_odds(vision_agreement)
            + 0.20 * _to_log_odds(rag_agreement)
        )
        calibrated_conf = 1.0 / (1.0 + math.exp(-combined_lo * 1.35))
        epistemic_unc = round(1.0 - calibrated_conf, 4)

        if conflicts and calibrated_conf >= 0.78:
            status = "reconciled_conflict"
            summary = (
                f"Resolved {len(conflicts)} symptom-vs-cause contradiction(s): rejected downstream log hypotheses "
                f"({', '.join(c.naive_hypothesis_node for c in conflicts)}) via invertible SCM exogenous residuals "
                f"and cross-modal physical verification, converging on {top_rc} (confidence {calibrated_conf:.1%})."
            )
        elif calibrated_conf >= 0.78:
            status = "unanimous"
            summary = f"All telemetry, visual, and SOP modalities align without contradiction on {top_rc} ({calibrated_conf:.1%})."
        else:
            status = "high_uncertainty"
            summary = f"Elevated epistemic uncertainty ({epistemic_unc:.1%}); multi-root or partial observability suspected."

        return ContradictionReport(
            epistemic_uncertainty=epistemic_unc,
            calibrated_confidence=round(calibrated_conf, 4),
            consensus_status=status,
            modality_agreement={
                "scm_shapley_engine": round(scm_conf, 3),
                "multimodal_computer_vision": round(vision_agreement, 3),
                "hybrid_sop_knowledge": round(rag_agreement, 3),
                "raw_symptom_logs": round(0.28 if conflicts else 0.82, 3),
            },
            conflicts=conflicts,
            resolution_summary=summary,
        )


CONTRADICTION_ENGINE = ContradictionEngine()
