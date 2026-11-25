"""14-Node Cyber-Physical AI Supercomputing Cluster Topology & Coupled Physics Generator."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import numpy as np

from parallax.config import SETTINGS
from parallax.models.schemas import ClusterTopology, TopologyEdge, TopologyNode

CLUSTER_NODES: list[TopologyNode] = [
    # Layer 1: Physical Facility
    TopologyNode(
        id="grid_pdu_phase_b",
        label="PDU Phase-B Bus Voltage",
        layer="facility",
        unit="V",
        nominal_mean=230.0,
        nominal_std=1.4,
        lower_bound=218.0,
        upper_bound=242.0,
        actuatable=True,
        description="Rack-04 primary power distribution phase voltage.",
    ),
    TopologyNode(
        id="ambient_intake_temp",
        label="Cold-Aisle Intake Temp",
        layer="facility",
        unit="C",
        nominal_mean=21.5,
        nominal_std=0.6,
        lower_bound=16.0,
        upper_bound=28.0,
        actuatable=True,
        description="Datacenter cold-aisle supply air temperature.",
    ),
    TopologyNode(
        id="valve_pos_rack04b",
        label="Manifold Valve 04B Aperture",
        layer="facility",
        unit="%",
        nominal_mean=88.0,
        nominal_std=1.8,
        lower_bound=25.0,
        upper_bound=100.0,
        visual_anchor="optical_rgb:port_b_valve",
        actuatable=True,
        description="Proportional liquid-cooling manifold valve aperture for Blade-04B.",
    ),
    TopologyNode(
        id="cdu_coolant_flow",
        label="CDU Rack-04 Coolant Flow",
        layer="facility",
        unit="L/min",
        nominal_mean=34.0,
        nominal_std=0.9,
        lower_bound=18.0,
        upper_bound=48.0,
        actuatable=True,
        description="Secondary loop dielectric/water-glycol flow rate into Rack-04.",
    ),
    # Layer 2: Hardware & Silicon
    TopologyNode(
        id="gpu_junc_temp_04b",
        label="Blade-04B GPU Junction Temp",
        layer="hardware",
        unit="C",
        nominal_mean=52.0,
        nominal_std=1.5,
        lower_bound=30.0,
        upper_bound=82.0,
        visual_anchor="thermal_ir:blade_04b_coldplate",
        actuatable=False,
        description="Peak H100/B200 GPU die junction temperature on Blade-04B.",
    ),
    TopologyNode(
        id="optical_rx_power_04b",
        label="QSFP-DD 800G Optical Rx Power",
        layer="hardware",
        unit="dBm",
        nominal_mean=-1.8,
        nominal_std=0.25,
        lower_bound=-6.5,
        upper_bound=1.5,
        actuatable=True,
        description="Optical lane receiver power on leaf-spine fabric link 04B.",
    ),
    TopologyNode(
        id="gpu_clock_throttle",
        label="Blade-04B Thermal Throttle",
        layer="hardware",
        unit="%",
        nominal_mean=1.2,
        nominal_std=0.5,
        lower_bound=0.0,
        upper_bound=65.0,
        actuatable=True,
        description="Percentage SM clock reduction triggered by thermal/power protection.",
    ),
    TopologyNode(
        id="nvlink_crc_err_rate",
        label="RoCEv2 / Fabric Retransmit Rate",
        layer="hardware",
        unit="pkt/s",
        nominal_mean=4.0,
        nominal_std=1.2,
        lower_bound=0.0,
        upper_bound=250.0,
        actuatable=False,
        description="RDMA fabric CRC & PFC pause frame retransmission rate.",
    ),
    # Layer 3: Distributed Compute & Storage
    TopologyNode(
        id="nccl_allreduce_lat",
        label="NCCL Ring All-Reduce Latency",
        layer="compute",
        unit="ms",
        nominal_mean=14.5,
        nominal_std=1.1,
        lower_bound=5.0,
        upper_bound=180.0,
        actuatable=True,
        description="Tensor-parallel collective synchronization latency across GPU shards.",
    ),
    TopologyNode(
        id="kv_cache_evict_rate",
        label="KV-Cache Eviction & Recompute",
        layer="compute",
        unit="req/s",
        nominal_mean=8.0,
        nominal_std=1.5,
        lower_bound=0.0,
        upper_bound=160.0,
        actuatable=True,
        description="PagedAttention KV-cache thrashing and prefill recomputation rate.",
    ),
    TopologyNode(
        id="vectordb_lock_wait",
        label="Vector Index Lock-Wait Latency",
        layer="compute",
        unit="ms",
        nominal_mean=6.5,
        nominal_std=0.9,
        lower_bound=1.0,
        upper_bound=140.0,
        actuatable=True,
        description="Distributed metadata & ANN shard lock contention time.",
    ),
    TopologyNode(
        id="worker_pool_sat",
        label="Inference Worker Pool Saturation",
        layer="compute",
        unit="%",
        nominal_mean=54.0,
        nominal_std=3.2,
        lower_bound=5.0,
        upper_bound=92.0,
        actuatable=True,
        description="Active in-flight gRPC worker slot utilization across serving fleet.",
    ),
    # Layer 4: Edge & SLA Service
    TopologyNode(
        id="gateway_p99_lat",
        label="AI Gateway P99 Latency",
        layer="service",
        unit="ms",
        nominal_mean=185.0,
        nominal_std=11.0,
        lower_bound=50.0,
        upper_bound=3500.0,
        actuatable=False,
        description="End-to-end P99 token completion latency at external API gateway.",
    ),
    TopologyNode(
        id="sla_error_rate",
        label="Customer HTTP 5xx / SLA Breach",
        layer="service",
        unit="%",
        nominal_mean=0.18,
        nominal_std=0.08,
        lower_bound=0.0,
        upper_bound=100.0,
        actuatable=False,
        description="Percentage of client requests failing SLA timeout or returning 503.",
    ),
]

CLUSTER_EDGES: list[TopologyEdge] = [
    TopologyEdge(source="valve_pos_rack04b", target="cdu_coolant_flow", mechanism_hint="Hydraulic flow proportional to manifold valve aperture", expected_sign=1, lag_steps=1),
    TopologyEdge(source="grid_pdu_phase_b", target="cdu_coolant_flow", mechanism_hint="CDU pump motor RPM sensitivity to undervoltage", expected_sign=1, lag_steps=1),
    TopologyEdge(source="cdu_coolant_flow", target="gpu_junc_temp_04b", mechanism_hint="Convective heat removal across coldplate microchannels", expected_sign=-1, lag_steps=1),
    TopologyEdge(source="ambient_intake_temp", target="gpu_junc_temp_04b", mechanism_hint="Secondary ambient thermal boundary offset", expected_sign=1, lag_steps=1),
    TopologyEdge(source="gpu_junc_temp_04b", target="gpu_clock_throttle", mechanism_hint="Hardware DVFS thermal protection knee above 75C", expected_sign=1, lag_steps=1),
    TopologyEdge(source="grid_pdu_phase_b", target="gpu_clock_throttle", mechanism_hint="VRM droop clock capping on phase sag", expected_sign=-1, lag_steps=0),
    TopologyEdge(source="optical_rx_power_04b", target="nvlink_crc_err_rate", mechanism_hint="BER spike when optical transceiver Rx drops below -5 dBm", expected_sign=-1, lag_steps=1),
    TopologyEdge(source="gpu_clock_throttle", target="nccl_allreduce_lat", mechanism_hint="Synchronous straggler blade stalls collective ring barrier", expected_sign=1, lag_steps=1),
    TopologyEdge(source="nvlink_crc_err_rate", target="nccl_allreduce_lat", mechanism_hint="RDMA packet retransmission stalls tensor shard sync", expected_sign=1, lag_steps=1),
    TopologyEdge(source="nccl_allreduce_lat", target="worker_pool_sat", mechanism_hint="Slow token generation holds worker slots longer (Little's Law)", expected_sign=1, lag_steps=1),
    TopologyEdge(source="kv_cache_evict_rate", target="worker_pool_sat", mechanism_hint="Prefill recomputation inflates GPU batch service time", expected_sign=1, lag_steps=1),
    TopologyEdge(source="kv_cache_evict_rate", target="vectordb_lock_wait", mechanism_hint="Cache misses trigger bursty RAG re-fetches & shard locks", expected_sign=1, lag_steps=1),
    TopologyEdge(source="worker_pool_sat", target="gateway_p99_lat", mechanism_hint="Nonlinear queueing delay as utilization approaches 90-100%", expected_sign=1, lag_steps=1),
    TopologyEdge(source="vectordb_lock_wait", target="gateway_p99_lat", mechanism_hint="Retrieval tail latency adds directly to gateway P99", expected_sign=1, lag_steps=0),
    TopologyEdge(source="gateway_p99_lat", target="sla_error_rate", mechanism_hint="Gateway circuit-breaker & 1200ms SLA deadline timeouts", expected_sign=1, lag_steps=1),
]

NODE_MAP: dict[str, TopologyNode] = {n.id: n for n in CLUSTER_NODES}
NODE_ORDER: list[str] = [n.id for n in CLUSTER_NODES]


def get_cluster_topology() -> ClusterTopology:
    return ClusterTopology(
        cluster_id=SETTINGS.cluster_id,
        nodes=CLUSTER_NODES,
        edges=CLUSTER_EDGES,
    )


def simulate_cyber_physical_series(
    n_steps: int = 120,
    seed: int = 42,
    exogenous_shocks: dict[str, tuple[int, float]] | None = None,
) -> dict[str, Any]:
    """
    Generate realistic coupled physical + queueing time-series telemetry.
    `exogenous_shocks`: mapping of `node_id -> (onset_step, target_override_or_delta)`
      where value is an absolute target setpoint injected smoothly over 6 steps to mimic physical ramps.
    """
    rng = np.random.default_rng(seed)
    shocks = exogenous_shocks or {}
    data: dict[str, np.ndarray] = {nid: np.zeros(n_steps, dtype=float) for nid in NODE_ORDER}

    base_time = datetime(2026, 11, 25, 9, 45, 0, tzinfo=timezone.utc)
    timestamps = [(base_time + timedelta(seconds=5 * t)).isoformat() for t in range(n_steps)]

    def _ramp(nid: str, t: int, default_val: float) -> float:
        if nid not in shocks:
            return default_val
        onset, target = shocks[nid]
        if t < onset:
            return default_val
        alpha = min(1.0, (t - onset + 1) / 6.0)
        return (1.0 - alpha) * default_val + alpha * target

    for t in range(n_steps):
        # Exogenous roots
        pdu_nom = 230.0 + rng.normal(0, 1.1)
        data["grid_pdu_phase_b"][t] = _ramp("grid_pdu_phase_b", t, pdu_nom)

        amb_nom = 21.5 + rng.normal(0, 0.45)
        data["ambient_intake_temp"][t] = _ramp("ambient_intake_temp", t, amb_nom)

        valve_nom = 88.0 + rng.normal(0, 1.4)
        data["valve_pos_rack04b"][t] = np.clip(_ramp("valve_pos_rack04b", t, valve_nom), 5.0, 100.0)

        opt_nom = -1.8 + rng.normal(0, 0.2)
        data["optical_rx_power_04b"][t] = _ramp("optical_rx_power_04b", t, opt_nom)

        kv_nom = 8.0 + rng.normal(0, 1.2)
        data["kv_cache_evict_rate"][t] = max(0.0, _ramp("kv_cache_evict_rate", t, kv_nom))

        # Lagged helpers
        t_prev = max(0, t - 1)

        # CDU Coolant flow depends on valve aperture & PDU voltage
        flow_est = (
            6.5
            + 0.275 * data["valve_pos_rack04b"][t_prev]
            + 0.015 * (data["grid_pdu_phase_b"][t_prev] - 200.0)
            + rng.normal(0, 0.65)
        )
        data["cdu_coolant_flow"][t] = max(4.0, _ramp("cdu_coolant_flow", t, flow_est))

        # GPU Junction Temp depends inversely on coolant flow + ambient temp
        flow_deficit = max(0.0, 34.0 - data["cdu_coolant_flow"][t_prev])
        temp_est = (
            30.5
            + 1.0 * data["ambient_intake_temp"][t_prev]
            + 2.05 * flow_deficit
            + 0.025 * (flow_deficit ** 2)
            + rng.normal(0, 1.0)
        )
        data["gpu_junc_temp_04b"][t] = _ramp("gpu_junc_temp_04b", t, temp_est)

        # GPU Clock Throttle: smooth knee above 72C + VRM droop below 215V
        over_temp = max(0.0, data["gpu_junc_temp_04b"][t_prev] - 70.0)
        v_droop = max(0.0, 218.0 - data["grid_pdu_phase_b"][t])
        throttle_est = 1.1 + 1.65 * over_temp + 0.02 * (over_temp ** 2) + 1.2 * v_droop + rng.normal(0, 0.35)
        data["gpu_clock_throttle"][t] = np.clip(_ramp("gpu_clock_throttle", t, throttle_est), 0.0, 85.0)

        # Fabric CRC / Retransmits: rises sharply as optical Rx drops below -3.5 dBm
        opt_loss = max(0.0, -3.2 - data["optical_rx_power_04b"][t_prev])
        crc_est = 4.0 + 26.0 * opt_loss + 8.5 * (opt_loss ** 2) + rng.normal(0, 0.9)
        data["nvlink_crc_err_rate"][t] = max(0.0, _ramp("nvlink_crc_err_rate", t, crc_est))

        # NCCL All-Reduce Latency: driven by straggler clock throttle & RDMA retransmits
        nccl_est = (
            12.8
            + 1.85 * data["gpu_clock_throttle"][t_prev]
            + 0.58 * data["nvlink_crc_err_rate"][t_prev]
            + rng.normal(0, 0.9)
        )
        data["nccl_allreduce_lat"][t] = max(5.0, _ramp("nccl_allreduce_lat", t, nccl_est))

        # VectorDB lock-wait driven by KV-cache eviction storms
        vdb_est = 4.2 + 0.34 * data["kv_cache_evict_rate"][t_prev] + 0.004 * (data["kv_cache_evict_rate"][t_prev] ** 2) + rng.normal(0, 0.65)
        data["vectordb_lock_wait"][t] = max(1.0, _ramp("vectordb_lock_wait", t, vdb_est))

        # Worker pool saturation driven by NCCL latency + KV-cache recomputation
        sat_est = (
            42.5
            + 0.62 * data["nccl_allreduce_lat"][t_prev]
            + 0.31 * data["kv_cache_evict_rate"][t_prev]
            + rng.normal(0, 1.8)
        )
        data["worker_pool_sat"][t] = np.clip(_ramp("worker_pool_sat", t, sat_est), 5.0, 99.6)

        # Gateway P99 Latency: queueing curve on worker_pool_sat + vectordb_lock_wait
        sat_excess = max(0.0, data["worker_pool_sat"][t_prev] - 54.0)
        gw_est = (
            155.0
            + 4.2 * sat_excess
            + 0.52 * (sat_excess ** 2)
            + 3.4 * data["vectordb_lock_wait"][t]
            + rng.normal(0, 8.5)
        )
        data["gateway_p99_lat"][t] = max(60.0, _ramp("gateway_p99_lat", t, gw_est))

        # SLA Error Rate: soft threshold ramping sharply past 450ms P99 latency
        lat_excess = max(0.0, data["gateway_p99_lat"][t_prev] - 320.0)
        err_est = 0.16 + 0.018 * lat_excess + 0.000012 * (lat_excess ** 2) + rng.normal(0, 0.05)
        data["sla_error_rate"][t] = np.clip(_ramp("sla_error_rate", t, err_est), 0.0, 100.0)

    return {
        "timestamps": timestamps,
        "series": {k: np.round(v, 3).tolist() for k, v in data.items()},
        "matrix": data,
    }


def generate_calibration_envelope(n_samples: int = 320, seed: int = 7) -> dict[str, list[float]]:
    """
    Generate historical multi-regime operational & stress-commissioning telemetry
    (analogous to datacenter burn-in / chaos load sweeps) alongside healthy baseline operation
    so structural equations capture nonlinear threshold knees (DVFS thermal knee, queueing saturation,
    optical BER cliff) without peeking at unseen test incidents.
    """
    rng = np.random.default_rng(seed)
    # First 160 points: nominal steady-state baseline (used for z-score & residual scale estimation)
    nom = simulate_cyber_physical_series(n_steps=160, seed=seed)["matrix"]

    # Next 160 points: historical commissioning load sweeps across physical/compute axes
    sweeps: list[dict[str, np.ndarray]] = [
        simulate_cyber_physical_series(n_steps=40, seed=seed + 1, exogenous_shocks={"valve_pos_rack04b": (4, 38.0)})["matrix"],
        simulate_cyber_physical_series(n_steps=40, seed=seed + 2, exogenous_shocks={"optical_rx_power_04b": (4, -5.6)})["matrix"],
        simulate_cyber_physical_series(n_steps=40, seed=seed + 3, exogenous_shocks={"kv_cache_evict_rate": (4, 95.0)})["matrix"],
        simulate_cyber_physical_series(n_steps=40, seed=seed + 4, exogenous_shocks={"grid_pdu_phase_b": (4, 206.0), "ambient_intake_temp": (4, 27.0)})["matrix"],
    ]

    combined: dict[str, list[float]] = {}
    for nid in NODE_ORDER:
        parts = [nom[nid]] + [sw[nid] for sw in sweeps]
        arr = np.concatenate(parts)[:n_samples]
        # Slight measurement jitter
        arr = arr + rng.normal(0, NODE_MAP[nid].nominal_std * 0.03, size=len(arr))
        combined[nid] = np.round(arr, 3).tolist()
    return combined

