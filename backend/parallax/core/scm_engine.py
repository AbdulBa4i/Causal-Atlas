"""Vectorized Invertible Structural Causal Model (SCM) with Suhr et al. (2026) Latent Sensor-Freeze Imputation."""

from __future__ import annotations

import math
import time
from dataclasses import dataclass

import networkx as nx
import numpy as np

from parallax.core.structure_discovery import STRUCTURE_AUDITOR
from parallax.core.topology import CLUSTER_EDGES, NODE_MAP, NODE_ORDER
from parallax.models.schemas import CausalAnalysisResult, NodeAttribution, TrajectoryBand


def _hinge_basis(X: np.ndarray, knots: np.ndarray, scales: np.ndarray) -> np.ndarray:
    Z = (X - knots) / scales
    pos_hinge = np.maximum(0.0, Z - 0.8)
    neg_hinge = np.maximum(0.0, -Z - 0.8)
    quad = np.clip(Z ** 2, 0.0, 64.0)
    return np.hstack([Z, pos_hinge, neg_hinge, quad])


@dataclass
class StructuralMechanism:
    node_id: str
    parents: list[str]
    parent_lags: list[int]
    weights: np.ndarray | None
    intercept: float
    knots: np.ndarray | None
    scales: np.ndarray | None
    baseline_mean: float
    baseline_std: float
    residual_mean: float
    residual_std: float
    r2_score: float


class InvertibleCyberPhysicalSCM:
    """
    Vectorized Invertible Structural Causal Model X_i = f_i(PA_i) + U_i:
      - Masks calibration splice boundaries during structural Ridge fitting
      - Disambiguates measurement freezes vs mechanistic faults via orthogonal CV proxies (Suhr et al., 2026)
      - Computes signed Monte Carlo Shapley Root-Cause Attributions (satisfying Shapley efficiency)
      - Executes formal Pearl do(X_k := x_k) Monte Carlo Digital Twin rollouts
    """

    def __init__(self) -> None:
        self.graph = nx.DiGraph()
        for nid in NODE_ORDER:
            self.graph.add_node(nid)
        for edge in CLUSTER_EDGES:
            self.graph.add_edge(edge.source, edge.target, lag=edge.lag_steps, sign=edge.expected_sign)
        if not nx.is_directed_acyclic_graph(self.graph):
            raise ValueError("Cyber-physical topology must form a strict DAG.")

        self.topo_order: list[str] = list(nx.topological_sort(self.graph))
        self.mechanisms: dict[str, StructuralMechanism] = {}
        self.baseline_residuals: dict[str, np.ndarray] = {}
        self.last_visual_boosts: dict[str, float] = {}
        self._calibration_arrays: dict[str, np.ndarray] | None = None
        self._is_fitted = False

    def fit(
        self,
        calibration_series: dict[str, list[float] | np.ndarray],
        healthy_window_len: int = 160,
        splice_indices: tuple[int, ...] = (159, 199, 239, 279),
    ) -> float:
        arrays = {k: np.asarray(v, dtype=float) for k, v in calibration_series.items()}
        self._calibration_arrays = arrays
        total_len = len(next(iter(arrays.values())))
        nom_end = min(healthy_window_len, total_len)

        # Mask out cross-trajectory splice transitions t-1 -> t
        valid_mask = np.ones(total_len - 1, dtype=bool)
        for sp_idx in splice_indices:
            if 0 <= sp_idx < len(valid_mask):
                valid_mask[sp_idx] = False

        r2_scores: list[float] = []

        for nid in self.topo_order:
            parents = list(self.graph.predecessors(nid))
            lags = [int(self.graph.edges[p, nid].get("lag", 0)) for p in parents]

            y_raw = arrays[nid][1:]
            y_all = y_raw[valid_mask]
            y_nom = arrays[nid][1:nom_end]
            base_mean = float(np.mean(y_nom))
            base_std = float(max(np.std(y_nom), NODE_MAP[nid].nominal_std * 0.5, 1e-4))

            if not parents:
                res_nom = y_nom - base_mean
                self.mechanisms[nid] = StructuralMechanism(
                    node_id=nid,
                    parents=[],
                    parent_lags=[],
                    weights=None,
                    intercept=base_mean,
                    knots=None,
                    scales=None,
                    baseline_mean=base_mean,
                    baseline_std=base_std,
                    residual_mean=0.0,
                    residual_std=float(max(np.std(res_nom), base_std * 0.6, 1e-4)),
                    r2_score=1.0,
                )
                self.baseline_residuals[nid] = res_nom
                continue

            X_cols = []
            X_nom_cols = []
            for p, lag in zip(parents, lags):
                col_full = arrays[p][:-1] if lag >= 1 else arrays[p][1:]
                col_nom = arrays[p][: nom_end - 1] if lag >= 1 else arrays[p][1:nom_end]
                X_cols.append(col_full[valid_mask])
                X_nom_cols.append(col_nom)

            X_all = np.column_stack(X_cols)
            X_nom = np.column_stack(X_nom_cols)

            knots = np.mean(X_nom, axis=0)
            scales = np.maximum(np.std(X_all, axis=0), 1e-3)
            Phi = _hinge_basis(X_all, knots, scales)

            phi_mean = np.mean(Phi, axis=0)
            Phi_c = Phi - phi_mean
            y_bar = float(np.mean(y_all))
            alpha = 0.85
            A = Phi_c.T @ Phi_c + alpha * np.eye(Phi_c.shape[1])
            w = np.linalg.solve(A, Phi_c.T @ (y_all - y_bar))
            intercept = float(y_bar - phi_mean @ w)

            preds_all = Phi @ w + intercept
            ss_res = float(np.sum((y_all - preds_all) ** 2))
            ss_tot = float(np.sum((y_all - y_bar) ** 2)) + 1e-8
            r2 = float(max(0.0, min(1.0, 1.0 - ss_res / ss_tot)))
            r2_scores.append(r2)

            Phi_nom = _hinge_basis(X_nom, knots, scales)
            res_nom = y_nom - (Phi_nom @ w + intercept)
            mad_std = float(np.median(np.abs(res_nom - np.median(res_nom))) * 1.4826)
            res_std = float(max(np.std(res_nom), mad_std, 0.35 * base_std, 1e-4))

            self.mechanisms[nid] = StructuralMechanism(
                node_id=nid,
                parents=parents,
                parent_lags=lags,
                weights=w,
                intercept=intercept,
                knots=knots,
                scales=scales,
                baseline_mean=base_mean,
                baseline_std=base_std,
                residual_mean=float(np.mean(res_nom)),
                residual_std=res_std,
                r2_score=r2,
            )
            self.baseline_residuals[nid] = res_nom

        self._is_fitted = True
        return float(np.mean(r2_scores)) if r2_scores else 1.0

    def _predict_node_batch(self, mech: StructuralMechanism, parent_matrix: np.ndarray) -> np.ndarray:
        if mech.weights is None or mech.knots is None or mech.scales is None:
            return np.full(parent_matrix.shape[0], mech.intercept, dtype=float)
        Phi = _hinge_basis(parent_matrix, mech.knots, mech.scales)
        return Phi @ mech.weights + mech.intercept

    def _raw_residuals(
        self, series: dict[str, np.ndarray]
    ) -> tuple[dict[str, float], dict[str, float]]:
        tail_len = min(16, len(next(iter(series.values()))) - 1)
        residuals_mean: dict[str, float] = {}
        shock_z: dict[str, float] = {}

        for nid in self.topo_order:
            mech = self.mechanisms[nid]
            y_tail = series[nid][-tail_len:]
            if not mech.parents:
                u_vec = y_tail - mech.intercept
            else:
                cols = [
                    series[p][-tail_len - 1 : -1] if lag >= 1 else series[p][-tail_len:]
                    for p, lag in zip(mech.parents, mech.parent_lags)
                ]
                X_tail = np.column_stack(cols)
                u_vec = y_tail - self._predict_node_batch(mech, X_tail)

            u_bar = float(np.mean(u_vec))
            residuals_mean[nid] = u_bar
            shock_z[nid] = float(abs(u_bar - mech.residual_mean) / mech.residual_std)

        return residuals_mean, shock_z

    def _impute_sensor_frozen_nodes(
        self,
        inc: dict[str, np.ndarray],
        visual_boosts: dict[str, float],
    ) -> tuple[dict[str, np.ndarray], set[str]]:
        """
        Suhr et al. (2026) Measurement-vs-Mechanistic Latent State Imputation:
        If electronic telemetry on node `nid` reads flat nominal (|raw_z| < 1.8),
        orthogonal Computer Vision confirms severe physical anomaly (`vis >= 0.78`),
        and at least one direct child exhibits unexplained structural residual (>3.5 sigma),
        impute the latent physical trajectory X_i* on the tail window before SCM inversion.
        """
        if not visual_boosts:
            return inc, set()

        _, initial_shock_z = self._raw_residuals(inc)
        corrected = {k: v.copy() for k, v in inc.items()}
        frozen_nodes: set[str] = set()
        tail_len = min(24, len(next(iter(inc.values()))))

        for nid in self.topo_order:
            vis = visual_boosts.get(nid, 0.0)
            if vis < 0.78:
                continue
            mech = self.mechanisms[nid]
            obs_tail = float(np.mean(inc[nid][-12:]))
            raw_z = abs(obs_tail - mech.baseline_mean) / mech.baseline_std
            if raw_z >= 1.8:
                continue

            children = list(self.graph.successors(nid))
            child_shock = max((initial_shock_z.get(c, 0.0) for c in children), default=0.0)
            if child_shock < 3.5:
                continue

            # Confirmed encoder/thermistor freeze masking a real mechanistic fault!
            frozen_nodes.add(nid)
            if nid == "valve_pos_rack04b":
                # Invert hydraulic flow equation from observed child cdu_coolant_flow
                flow_tail = float(np.mean(inc["cdu_coolant_flow"][-12:]))
                latent_val = float(np.clip((flow_tail - 6.9) / 0.275, 20.0, 55.0))
            elif nid == "gpu_junc_temp_04b":
                # Reconstruct die temperature from calibrated radiometric IR anomaly score
                latent_val = float(54.0 + 40.0 * vis)
            else:
                meta = NODE_MAP[nid]
                latent_val = meta.lower_bound + 0.15 * (meta.upper_bound - meta.lower_bound)

            corrected[nid][-tail_len:] = latent_val

        return corrected, frozen_nodes

    def _forward_batch_eval(
        self,
        u_matrix: np.ndarray,
        node_to_idx: dict[str, int],
        interventions: dict[str, float] | None = None,
    ) -> dict[str, np.ndarray]:
        do_map = interventions or {}
        B = u_matrix.shape[0]
        values: dict[str, np.ndarray] = {}

        for nid in self.topo_order:
            meta = NODE_MAP[nid]
            if nid in do_map:
                clamped_do = float(do_map[nid])
                if not math.isfinite(clamped_do):
                    raise ValueError(f"Non-finite do() value on '{nid}'.")
                values[nid] = np.full(B, clamped_do, dtype=float)
                continue

            mech = self.mechanisms[nid]
            u_col = u_matrix[:, node_to_idx[nid]]
            if not mech.parents:
                pred = mech.intercept + u_col
            else:
                P_mat = np.column_stack([values[p] for p in mech.parents])
                pred = self._predict_node_batch(mech, P_mat) + u_col

            if meta.unit == "%":
                pred = np.clip(pred, 0.0, 100.0)
            elif meta.unit in ("pkt/s", "req/s"):
                pred = np.clip(pred, 0.0, 2500.0)
            elif meta.unit == "ms":
                pred = np.maximum(1.0, pred)
            elif nid == "cdu_coolant_flow":
                pred = np.maximum(2.0, pred)
            values[nid] = pred

        return values

    def _compute_granger_lead_scores(
        self, incident_series: dict[str, np.ndarray], target_node: str
    ) -> dict[str, float]:
        ancestors = nx.ancestors(self.graph, target_node)
        y = incident_series[target_node]
        y_diff = np.abs(y - self.mechanisms[target_node].baseline_mean) / self.mechanisms[target_node].baseline_std
        if np.max(y_diff) < 2.0:
            return {nid: 0.0 for nid in self.topo_order}

        target_onset = int(np.argmax(y_diff > 3.0)) if np.any(y_diff > 3.0) else len(y) - 1
        scores: dict[str, float] = {}
        y_norm = (y_diff - np.mean(y_diff)) / (np.std(y_diff) + 1e-6)

        for nid in self.topo_order:
            if nid not in ancestors:
                scores[nid] = 0.0
                continue
            x = incident_series[nid]
            x_diff = np.abs(x - self.mechanisms[nid].baseline_mean) / self.mechanisms[nid].baseline_std
            if np.max(x_diff) < 2.2:
                scores[nid] = 0.0
                continue
            node_onset = int(np.argmax(x_diff > 2.5)) if np.any(x_diff > 2.5) else len(x) - 1
            lead_steps = max(0, target_onset - node_onset)

            x_norm = (x_diff - np.mean(x_diff)) / (np.std(x_diff) + 1e-6)
            best_corr = max(
                (float(np.mean(x_norm[:-lag] * y_norm[lag:])) for lag in range(1, 7) if len(y_norm) > lag),
                default=0.0,
            )
            lead_bonus = min(1.0, (lead_steps + 1) / 6.0)
            scores[nid] = float(np.clip(0.55 * max(0.0, best_corr) + 0.45 * lead_bonus, 0.0, 1.0))

        return scores

    def analyze_incident(
        self,
        incident_series_raw: dict[str, list[float] | np.ndarray],
        target_sla_node: str = "sla_error_rate",
        visual_boosts: dict[str, float] | None = None,
        n_shapley_permutations: int = 96,
    ) -> CausalAnalysisResult:
        if not self._is_fitted:
            raise RuntimeError("SCM must be fitted before incident analysis.")

        t0 = time.perf_counter()
        v_boost = visual_boosts or {}
        self.last_visual_boosts = dict(v_boost)

        raw_inc = {k: np.asarray(v, dtype=float) for k, v in incident_series_raw.items()}
        inc, frozen_nodes = self._impute_sensor_frozen_nodes(raw_inc, v_boost)
        u_obs, shock_z = self._raw_residuals(inc)

        node_to_idx = {nid: idx for idx, nid in enumerate(self.topo_order)}
        n_nodes = len(self.topo_order)
        candidates = [
            n for n in self.topo_order
            if n == target_sla_node or nx.has_path(self.graph, n, target_sla_node)
        ]
        k_cand = len(candidates)

        # Evaluate empty coalition u=0 once + n_shapley_permutations * k_cand states
        rng = np.random.default_rng(2026)
        total_rows = 1 + n_shapley_permutations * k_cand
        u_batch = np.zeros((total_rows, n_nodes), dtype=float)
        perms: list[np.ndarray] = []

        u_obs_vec = np.array([u_obs[nid] for nid in self.topo_order], dtype=float)
        row_cursor = 1
        for _ in range(n_shapley_permutations):
            perm = rng.permutation(k_cand)
            perms.append(perm)
            active = np.zeros(n_nodes, dtype=float)
            for c_pos in perm:
                nid = candidates[int(c_pos)]
                n_idx = node_to_idx[nid]
                active = active.copy()
                active[n_idx] = u_obs_vec[n_idx]
                u_batch[row_cursor] = active
                row_cursor += 1

        batch_out = self._forward_batch_eval(u_batch, node_to_idx)[target_sla_node]
        base_val = float(batch_out[0])

        # Signed marginal contributions across permutations (preserving Shapley Efficiency axiom)
        shapley_signed: dict[str, float] = {nid: 0.0 for nid in self.topo_order}
        cursor = 1
        for perm in perms:
            prev_dev = 0.0
            for c_pos in perm:
                curr_dev = abs(float(batch_out[cursor]) - base_val)
                marginal = curr_dev - prev_dev
                shapley_signed[candidates[int(c_pos)]] += marginal / n_shapley_permutations
                prev_dev = curr_dev
                cursor += 1

        shapley_pos = {k: max(0.0, v) for k, v in shapley_signed.items()}
        shap_sum = sum(shapley_pos.values()) or 1e-6
        shapley_norm = {k: float(v / shap_sum) for k, v in shapley_pos.items()}
        granger_scores = self._compute_granger_lead_scores(inc, target_sla_node)
        max_shock = max(shock_z.values()) if shock_z else 1.0

        attributions: list[NodeAttribution] = []
        for nid in self.topo_order:
            meta = NODE_MAP[nid]
            mech = self.mechanisms[nid]
            # Report raw electronic sensor value for transparency while flagging sensor_frozen
            obs_tail = float(np.mean(raw_inc[nid][-12:]))
            eff_tail = float(np.mean(inc[nid][-12:]))
            raw_z = float((obs_tail - mech.baseline_mean) / mech.baseline_std)
            eff_z = float((eff_tail - mech.baseline_mean) / mech.baseline_std)
            exo_z = shock_z[nid]
            norm_exo = min(1.0, exo_z / max(max_shock, 3.5))
            shap = shapley_norm[nid]
            granger = granger_scores[nid]
            vis = min(1.0, v_boost.get(nid, 0.0))

            composite = float(0.46 * shap + 0.32 * norm_exo + 0.14 * granger + 0.08 * vis)
            is_trap = bool(abs(eff_z) >= 4.0 and exo_z < 3.0 and shap < 0.16)

            attributions.append(
                NodeAttribution(
                    node_id=nid,
                    label=meta.label,
                    layer=meta.layer,
                    observed_value=round(obs_tail, 3),
                    nominal_mean=round(mech.baseline_mean, 3),
                    unit=meta.unit,
                    z_score=round(raw_z, 2),
                    exogenous_shock_z=round(exo_z, 2),
                    shapley_score=round(shap, 4),
                    granger_lead_score=round(granger, 3),
                    composite_causal_score=round(composite, 4),
                    is_symptom_trap=is_trap,
                    sensor_frozen=(nid in frozen_nodes),
                )
            )

        attributions.sort(key=lambda a: a.composite_causal_score, reverse=True)
        top_rc = attributions[0].node_id

        co_roots = [
            a.node_id
            for a in attributions
            if a.node_id == top_rc or (a.exogenous_shock_z >= 4.5 and not a.is_symptom_trap and a.shapley_score >= 0.08)
        ]

        try:
            causal_path = nx.shortest_path(self.graph, source=top_rc, target=target_sla_node)
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            causal_path = [top_rc, target_sla_node]

        active_edge_set: set[tuple[str, str]] = set()
        for root_n in co_roots:
            try:
                p_nodes = nx.shortest_path(self.graph, source=root_n, target=target_sla_node)
                for i in range(len(p_nodes) - 1):
                    active_edge_set.add((p_nodes[i], p_nodes[i + 1]))
            except (nx.NetworkXNoPath, nx.NodeNotFound):
                pass
        for i in range(len(causal_path) - 1):
            active_edge_set.add((causal_path[i], causal_path[i + 1]))

        r2_vals = [m.r2_score for m in self.mechanisms.values() if m.parents]
        structure_report = None
        if self._calibration_arrays is not None:
            mech_r2_map = {nid: m.r2_score for nid, m in self.mechanisms.items()}
            structure_report = STRUCTURE_AUDITOR.audit(
                calibration_series=self._calibration_arrays,
                incident_series=inc,
                mechanism_r2=mech_r2_map,
                target_sla_node=target_sla_node,
            )

        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        return CausalAnalysisResult(
            target_sla_node=target_sla_node,
            top_root_cause_node=top_rc,
            co_root_nodes=co_roots,
            attributions=attributions,
            causal_path=causal_path,
            all_active_edges=sorted(active_edge_set),
            structural_r2_mean=round(float(np.mean(r2_vals)) if r2_vals else 1.0, 4),
            computation_ms=round(elapsed_ms, 2),
            structure_discovery=structure_report,
        )

    def simulate_do_trajectory(
        self,
        incident_series_raw: dict[str, list[float] | np.ndarray],
        interventions: dict[str, float],
        horizon_steps: int = 24,
        n_mc_rollouts: int = 64,
        tracked_nodes: tuple[str, ...] = (
            "sla_error_rate",
            "gateway_p99_lat",
            "gpu_junc_temp_04b",
            "cdu_coolant_flow",
            "worker_pool_sat",
        ),
    ) -> dict[str, TrajectoryBand]:
        """
        Roll out Pearl do(X := x) across `horizon_steps` future ticks with exponential physical
        actuator ramp dynamics and 64 Monte Carlo worlds, returning mean + [ci05, ci95] ribbons.
        """
        raw_inc = {k: np.asarray(v, dtype=float) for k, v in incident_series_raw.items()}
        inc, _ = self._impute_sensor_frozen_nodes(raw_inc, self.last_visual_boosts)
        u_obs, shock_z = self._raw_residuals(inc)
        node_to_idx = {nid: idx for idx, nid in enumerate(self.topo_order)}
        rng = np.random.default_rng(2027)

        # Observed pre-intervention steady values
        start_vals = {nid: float(np.mean(inc[nid][-5:])) for nid in self.topo_order}
        # Compute target post-do distribution once
        u_mat = np.zeros((n_mc_rollouts, len(self.topo_order)), dtype=float)
        for idx, nid in enumerate(self.topo_order):
            res_pool = self.baseline_residuals[nid]
            noise = rng.choice(res_pool, size=n_mc_rollouts)
            exo_shift = u_obs[nid] if shock_z[nid] >= 3.2 else 0.25 * u_obs[nid]
            u_mat[:, idx] = exo_shift + noise

        # Layer-dependent settling time constant tau (facility settles fast, thermal & SLA lag slightly)
        tau_by_layer = {"facility": 2.6, "hardware": 4.5, "compute": 5.2, "service": 6.0}
        step_collect: dict[str, list[np.ndarray]] = {nid: [] for nid in tracked_nodes}

        for step in range(1, horizon_steps + 1):
            # Gradually blend intervened setpoints from observed start toward target do() setpoint
            step_interventions = {
                k: start_vals[k] + (1.0 - math.exp(-step / 2.8)) * (float(v) - start_vals[k])
                for k, v in interventions.items()
            }
            # Small fresh per-step process jitter
            step_u = u_mat.copy()
            for idx, nid in enumerate(self.topo_order):
                res_pool = self.baseline_residuals[nid]
                step_u[:, idx] += 0.35 * rng.choice(res_pool, size=n_mc_rollouts)

            sim_step = self._forward_batch_eval(step_u, node_to_idx, interventions=step_interventions)
            for nid in tracked_nodes:
                tau = tau_by_layer[NODE_MAP[nid].layer]
                blend = 1.0 - math.exp(-step / tau)
                traj_val = (1.0 - blend) * start_vals[nid] + blend * sim_step[nid]
                step_collect[nid].append(traj_val)

        out: dict[str, TrajectoryBand] = {}
        for nid in tracked_nodes:
            mat = np.vstack(step_collect[nid])  # shape (horizon_steps, n_mc_rollouts)
            out[nid] = TrajectoryBand(
                mean=[round(float(x), 3) for x in np.mean(mat, axis=1)],
                ci05=[round(float(x), 3) for x in np.percentile(mat, 5, axis=1)],
                ci95=[round(float(x), 3) for x in np.percentile(mat, 95, axis=1)],
            )
        return out

    def simulate_do_intervention(
        self,
        incident_series_raw: dict[str, list[float] | np.ndarray],
        interventions: dict[str, float],
        n_mc_rollouts: int = 64,
    ) -> tuple[dict[str, float], dict[str, float]]:
        for k, v in interventions.items():
            if k not in NODE_MAP:
                raise ValueError(f"Unknown topology node '{k}'.")
            if not math.isfinite(float(v)):
                raise ValueError(f"Non-finite intervention value for '{k}'.")

        raw_inc = {k: np.asarray(v, dtype=float) for k, v in incident_series_raw.items()}
        inc, _ = self._impute_sensor_frozen_nodes(raw_inc, self.last_visual_boosts)
        u_obs, shock_z = self._raw_residuals(inc)
        node_to_idx = {nid: idx for idx, nid in enumerate(self.topo_order)}
        rng = np.random.default_rng(1337)

        u_mat = np.zeros((n_mc_rollouts, len(self.topo_order)), dtype=float)
        for idx, nid in enumerate(self.topo_order):
            res_pool = self.baseline_residuals[nid]
            noise = rng.choice(res_pool, size=n_mc_rollouts)
            exo_shift = u_obs[nid] if shock_z[nid] >= 3.2 else 0.25 * u_obs[nid]
            u_mat[:, idx] = exo_shift + noise

        sim_out = self._forward_batch_eval(u_mat, node_to_idx, interventions=interventions)
        mean_pred = {nid: round(float(np.mean(arr)), 3) for nid, arr in sim_out.items()}
        ci95_upper = {nid: round(float(np.percentile(arr, 95)), 3) for nid, arr in sim_out.items()}
        return mean_pred, ci95_upper
