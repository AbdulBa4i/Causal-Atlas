"""PARALLAX v2.0 Observational Causal Structure Discovery & Drift Auditor (Partial-Correlation + Lagged Granger)."""

from __future__ import annotations

import numpy as np

from parallax.core.topology import CLUSTER_EDGES, NODE_ORDER
from parallax.models.schemas import EdgeDiagnosticInfo, StructureDiscoveryReport


class CausalStructureAuditor:
    """
    Audits the domain-prior cyber-physical DAG directly against observational operational telemetry:
      1. Computes regularized precision matrix Theta = (Corr + lambda I)^-1 to extract
         conditional partial correlations rho(i, j | V \\ {i, j}) analogous to PC-skeleton pruning.
      2. Computes time-lagged cross-correlation Granger precedence profiles across lags 1..6.
      3. Evaluates precision, recall, and structural F1 of discovered couplings against prior edges.
    """

    def audit(
        self,
        calibration_series: dict[str, list[float] | np.ndarray],
        incident_series: dict[str, list[float] | np.ndarray],
        mechanism_r2: dict[str, float],
        target_sla_node: str = "sla_error_rate",
    ) -> StructureDiscoveryReport:
        cal_mat = np.column_stack([np.asarray(calibration_series[nid], dtype=float) for nid in NODE_ORDER])
        stds = np.std(cal_mat, axis=0)
        stds = np.where(stds < 1e-6, 1.0, stds)
        Z = (cal_mat - np.mean(cal_mat, axis=0)) / stds

        # Regularized correlation & precision matrix for conditional independence testing
        n_nodes = len(NODE_ORDER)
        corr = (Z.T @ Z) / max(1, Z.shape[0] - 1)
        reg_corr = corr + 0.08 * np.eye(n_nodes)
        precision = np.linalg.inv(reg_corr)
        diag_sqrt = np.sqrt(np.maximum(np.diag(precision), 1e-8))
        pcorr = -precision / np.outer(diag_sqrt, diag_sqrt)
        np.fill_diagonal(pcorr, 0.0)

        idx_map = {nid: i for i, nid in enumerate(NODE_ORDER)}

        # Compute full 14 x 6 Granger lead-lag cross-correlation matrix against target SLA node on incident window
        inc_arrays = {nid: np.asarray(incident_series[nid], dtype=float) for nid in NODE_ORDER}
        y = inc_arrays[target_sla_node]
        y_n = (y - np.mean(y)) / (np.std(y) + 1e-6)
        granger_matrix: dict[str, list[float]] = {}
        for nid in NODE_ORDER:
            x = inc_arrays[nid]
            x_n = (x - np.mean(x)) / (np.std(x) + 1e-6)
            lags: list[float] = []
            for lag in range(1, 7):
                if len(y_n) > lag and np.std(x) > 1e-6:
                    c = float(abs(np.mean(x_n[:-lag] * y_n[lag:])))
                else:
                    c = 0.0
                lags.append(round(min(1.0, c), 3))
            granger_matrix[nid] = lags

        # Audit every domain-prior edge
        prior_pairs = {(e.source, e.target) for e in CLUSTER_EDGES}
        edge_diagnostics: list[EdgeDiagnosticInfo] = []
        verified_count = 0

        for edge in CLUSTER_EDGES:
            si, ti = idx_map[edge.source], idx_map[edge.target]
            pc_val = float(abs(pcorr[si, ti]))

            # Pairwise lagged Granger peak between source -> target on calibration data
            sx = Z[:, si]
            tx = Z[:, ti]
            best_lag = edge.lag_steps
            best_g = 0.0
            for lag in range(0, 4):
                if lag == 0:
                    val = float(abs(np.mean(sx * tx)))
                else:
                    val = float(abs(np.mean(sx[:-lag] * tx[lag:])))
                if val > best_g:
                    best_g = val
                    best_lag = lag

            verified = (pc_val >= 0.12) or (best_g >= 0.28)
            if verified:
                verified_count += 1

            edge_diagnostics.append(
                EdgeDiagnosticInfo(
                    source=edge.source,
                    target=edge.target,
                    mechanism_hint=edge.mechanism_hint,
                    target_r2=round(mechanism_r2.get(edge.target, 1.0), 4),
                    pc_partial_corr=round(pc_val, 3),
                    granger_peak_lag=best_lag,
                    granger_strength=round(min(1.0, best_g), 3),
                    verified_by_discovery=verified,
                )
            )

        # Count high-confidence discovered skeleton pairs to compute precision/recall
        discovered_pairs: set[tuple[str, str]] = set()
        for i in range(n_nodes):
            for j in range(i + 1, n_nodes):
                if abs(pcorr[i, j]) >= 0.24:
                    u, v = NODE_ORDER[i], NODE_ORDER[j]
                    if (u, v) in prior_pairs:
                        discovered_pairs.add((u, v))
                    elif (v, u) in prior_pairs:
                        discovered_pairs.add((v, u))
                    else:
                        discovered_pairs.add((u, v))

        tp = len(discovered_pairs & prior_pairs)
        precision_score = (tp / len(discovered_pairs)) if discovered_pairs else 1.0
        recall_score = verified_count / max(1, len(CLUSTER_EDGES))
        f1 = (2 * precision_score * recall_score / (precision_score + recall_score)) if (precision_score + recall_score) > 0 else 0.0

        return StructureDiscoveryReport(
            edge_precision=round(precision_score, 3),
            edge_recall=round(recall_score, 3),
            structural_f1=round(f1, 3),
            total_prior_edges=len(CLUSTER_EDGES),
            verified_edge_count=verified_count,
            edge_diagnostics=edge_diagnostics,
            granger_lag_matrix=granger_matrix,
        )


STRUCTURE_AUDITOR = CausalStructureAuditor()
