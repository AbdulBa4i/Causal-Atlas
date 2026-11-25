"""Unit and integration tests for Invertible SCM, Measurement-vs-Mechanistic Disambiguation, Digital Twin, and Vision Engine."""

from __future__ import annotations

import pytest

from parallax.core.scm_engine import InvertibleCyberPhysicalSCM
from parallax.core.topology import (
    CLUSTER_NODES,
    generate_calibration_envelope,
    get_cluster_topology,
    simulate_cyber_physical_series,
)
from parallax.core.vision_engine import VISION_ENGINE


def test_topology_is_valid_dag() -> None:
    topo = get_cluster_topology()
    assert len(topo.nodes) == 14
    assert len(topo.edges) >= 14
    scm = InvertibleCyberPhysicalSCM()
    assert len(scm.topo_order) == len(CLUSTER_NODES)


def test_scm_fits_high_r2_and_identifies_root_cause_fast() -> None:
    cal = generate_calibration_envelope(n_samples=320, seed=7)
    scm = InvertibleCyberPhysicalSCM()
    r2 = scm.fit(cal)
    assert r2 >= 0.90

    inc = simulate_cyber_physical_series(
        n_steps=80,
        seed=42,
        exogenous_shocks={"valve_pos_rack04b": (15, 30.0)},
    )
    res = scm.analyze_incident(
        inc["series"],
        visual_boosts={"valve_pos_rack04b": 0.91, "gpu_junc_temp_04b": 0.88},
    )
    assert res.top_root_cause_node == "valve_pos_rack04b"
    assert res.computation_ms < 250.0

    attr_map = {a.node_id: a for a in res.attributions}
    # Downstream worker pool & GPU temp should be flagged as symptom traps, not primary roots
    assert attr_map["gpu_junc_temp_04b"].is_symptom_trap is True
    assert attr_map["worker_pool_sat"].is_symptom_trap is True
    assert attr_map["valve_pos_rack04b"].shapley_score > 0.65


def test_pearl_do_intervention_restores_sla() -> None:
    cal = generate_calibration_envelope(n_samples=320, seed=7)
    scm = InvertibleCyberPhysicalSCM()
    scm.fit(cal)

    inc = simulate_cyber_physical_series(
        n_steps=80,
        seed=55,
        exogenous_shocks={"valve_pos_rack04b": (14, 31.0)},
    )
    before_sla = inc["series"]["sla_error_rate"][-1]
    pred_mean, pred_ci95 = scm.simulate_do_intervention(
        inc["series"],
        interventions={"valve_pos_rack04b": 92.0},
    )
    assert pred_mean["sla_error_rate"] < before_sla * 0.20
    assert pred_mean["gpu_junc_temp_04b"] < 65.0
    assert pred_ci95["gateway_p99_lat"] >= pred_mean["gateway_p99_lat"]


def test_multimodal_vision_flir_and_optical_segmentation() -> None:
    ir_hot = VISION_ENGINE.inspect_thermal_frame(thermal_active=True)
    assert ir_hot.peak_temp_c is not None and ir_hot.peak_temp_c > 84.0
    assert ir_hot.anomaly_score > 0.70
    assert len(ir_hot.hotspots) >= 1
    # Verify calibration bar on far right (x > 0.86) was NOT falsely segmented
    for h in ir_hot.hotspots:
        assert h.bbox_norm[2] <= 0.86

    ir_cool = VISION_ENGINE.inspect_thermal_frame(thermal_active=False)
    assert ir_cool.anomaly_score < 0.20
    assert len(ir_cool.hotspots) == 0

    opt_fault = VISION_ENGINE.inspect_optical_frame(valve_fault_active=True)
    assert opt_fault.anomaly_score > 0.80
    assert len(opt_fault.hotspots) >= 1
    assert any(h.mapped_node_id == "valve_pos_rack04b" for h in opt_fault.hotspots)
