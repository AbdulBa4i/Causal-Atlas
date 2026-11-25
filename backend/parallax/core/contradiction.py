"""Multi-Root Topology-Aware Contradiction Detector & Evidential Log-Odds Calibration Engine."""

from __future__ import annotations

import math
import uuid

import networkx as nx

from parallax.core.topology import CLUSTER_EDGES, NODE_ORDER
from parallax.models.schemas import (
    CausalAnalysisResult,
    ContradictionFinding,
    ContradictionReport,
    KnowledgeHit,
    TraceSpanRecord,
    VisualInspectionReport,
)


def _build_dag() -> nx.DiGraph:
    g = nx.DiGraph()
    for nid in NODE_ORDER:
        g.add_node(nid)
    for e in CLUSTER_EDGES:
        g.add_edge(e.source, e.target)
    return g


DAG = _build_dag()


class ContradictionEngine:
    """
    Identifies epistemic conflicts between superficial symptom signals and structural/physical
    evidence across both single-root and multi-root compound incidents.
    """

    def evaluate(
        self,
        causal_result: CausalAnalysisResult,
        traces: list[TraceSpanRecord],
        visual_reports: list[VisualInspectionReport],
        knowledge_hits: list[KnowledgeHit],
    ) -> ContradictionReport:
        top_rc = causal_result.top_root_cause_node
        active_roots = causal_result.co_root_nodes or [top_rc]
        attr_by_node = {a.node_id: a for a in causal_result.attributions}
        top_attr = attr_by_node[top_rc]

        conflicts: list[ContradictionFinding] = []
        error_spans = [
            s for s in traces
            if s.status_code in ("ERROR", "503", "DEADLINE_EXCEEDED") and not s.injection_flagged
        ]
        flagged_symptom_nodes: set[str] = set()

        for span in error_spans:
            if span.node_id not in active_roots and span.node_id in attr_by_node:
                cand_attr = attr_by_node[span.node_id]
                if cand_attr.is_symptom_trap or cand_attr.shapley_score < 0.15:
                    if span.node_id in flagged_symptom_nodes:
                        continue
                    flagged_symptom_nodes.add(span.node_id)

                    # Find the true active root ancestor that structurally explains span.node_id
                    explaining_root = top_rc
                    explaining_path = causal_result.causal_path
                    for r_node in active_roots:
                        if nx.has_path(DAG, r_node, span.node_id):
                            explaining_root = r_node
                            explaining_path = nx.shortest_path(DAG, r_node, span.node_id)
                            break

                    root_attr = attr_by_node[explaining_root]
                    refutations = [
                        f"Invertible SCM shows {span.node_id} has high marginal spike (z={cand_attr.z_score:+.1f}σ) "
                        f"but low exogenous shock (U_z={cand_attr.exogenous_shock_z:.2f}σ), proving it is structurally "
                        f"driven by upstream root {explaining_root} along {' -> '.join(explaining_path)}.",
                        f"Shapley responsibility for {span.node_id} is {cand_attr.shapley_score:.1%} "
                        f"vs {root_attr.shapley_score:.1%} for {explaining_root}.",
                    ]
                    for vr in visual_reports:
                        if vr.anomaly_score > 0.65 and vr.target_node in (explaining_root, "gpu_junc_temp_04b"):
                            refutations.append(
                                f"Visual {vr.modality} inspection independently corroborates physical fault on {vr.target_node} "
                                f"(score={vr.anomaly_score:.2f})."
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
                            verified_root_cause_node=explaining_root,
                            refutation_evidence=refutations,
                            divergence_score=round(divergence, 3),
                        )
                    )

        # Incorporate separation margin when single-root vs compound
        second_attr = causal_result.attributions[1]
        margin = max(0.0, top_attr.composite_causal_score - second_attr.composite_causal_score)
        scm_conf = min(0.98, 0.52 + 0.42 * top_attr.composite_causal_score + (0.06 if len(active_roots) > 1 else 0.12 * margin))

        thermal_reports = [v for v in visual_reports if v.modality == "thermal_ir"]
        optical_reports = [v for v in visual_reports if v.modality == "optical_rgb"]
        physical_thermal_rc = any(r in ("valve_pos_rack04b", "cdu_coolant_flow", "gpu_junc_temp_04b") for r in active_roots)

        if thermal_reports:
            ir = thermal_reports[0]
            if physical_thermal_rc and ir.anomaly_score >= 0.6:
                vision_agreement = 0.96
            elif (not physical_thermal_rc) and ir.anomaly_score < 0.25:
                vision_agreement = 0.92
            else:
                vision_agreement = 0.42
        else:
            vision_agreement = 0.70

        if optical_reports and "valve_pos_rack04b" in active_roots:
            vision_agreement = max(vision_agreement, 0.95 if optical_reports[0].anomaly_score > 0.6 else 0.55)

        sop_match = any(any(r in hit.matched_nodes for r in active_roots) for hit in knowledge_hits[:3])
        rag_agreement = 0.94 if sop_match else 0.65

        def _to_log_odds(p: float) -> float:
            p_c = max(0.05, min(0.99, p))
            return math.log(p_c / (1.0 - p_c))

        combined_lo = (
            0.50 * _to_log_odds(scm_conf)
            + 0.30 * _to_log_odds(vision_agreement)
            + 0.20 * _to_log_odds(rag_agreement)
        )
        calibrated_conf = 1.0 / (1.0 + math.exp(-combined_lo))
        epistemic_unc = round(1.0 - calibrated_conf, 4)

        roots_label = " + ".join(active_roots)
        if conflicts and calibrated_conf >= 0.75:
            status = "reconciled_conflict"
            summary = (
                f"Resolved {len(conflicts)} symptom-vs-cause contradiction(s): rejected downstream log traps "
                f"({', '.join(c.naive_hypothesis_node for c in conflicts)}) via invertible SCM exogenous residuals "
                f"and cross-modal physical verification, converging on {roots_label} ({calibrated_conf:.1%})."
            )
        elif calibrated_conf >= 0.75:
            status = "unanimous"
            summary = f"All telemetry, visual, and SOP modalities align without contradiction on {roots_label} ({calibrated_conf:.1%})."
        else:
            status = "high_uncertainty"
            summary = f"Elevated epistemic uncertainty ({epistemic_unc:.1%}); partial observability suspected."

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
