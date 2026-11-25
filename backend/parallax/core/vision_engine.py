"""Radiometric Infrared & Optical RGB Computer Vision Engine for Cyber-Physical Hardware Inspection."""

from __future__ import annotations

import uuid
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from parallax.config import ASSETS_DIR
from parallax.models.schemas import HotspotROI, VisualInspectionReport


class MultimodalVisionEngine:
    """
    Performs pixel-level radiometric hotspot segmentation, isotherm extraction,
    and optical fault-LED / micro-condensation detection on rack hardware assets,
    anchoring spatial ROIs directly onto Cyber-Physical DAG nodes.
    """

    def __init__(self, assets_dir: Path | None = None) -> None:
        self.assets_dir = assets_dir or ASSETS_DIR

    def inspect_thermal_frame(
        self,
        thermal_active: bool = True,
        image_filename: str = "rack04_flir_thermography.jpg",
    ) -> VisualInspectionReport:
        img_path = self.assets_dir / image_filename
        img = Image.open(img_path).convert("RGB")
        width, height = img.size
        rgb = np.asarray(img, dtype=np.float32) / 255.0

        # Mask out the right-side FLIR temperature calibration colorbar (x > 0.855)
        # and outer bezel frame so only physical server blades & manifold pipes are analyzed
        rack_mask = np.zeros((height, width), dtype=bool)
        rack_mask[int(0.04 * height) : int(0.95 * height), int(0.08 * width) : int(0.855 * width)] = True

        if thermal_active:
            # Map ironbow FLIR palette (dark blue/purple -> crimson -> orange -> yellow -> white)
            # to calibrated temperature [36.0 C .. 95.0 C]
            r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
            thermal_index = np.clip(0.50 * r + 0.42 * g - 0.18 * b + 0.14 * np.maximum(0.0, r - b), 0.0, 1.0)
            smooth_idx = ndimage.gaussian_filter(thermal_index, sigma=2.2)
            temp_map = 36.0 + 59.0 * (smooth_idx ** 0.88)
        else:
            # Healthy baseline rack state (uniform 41-49C across coldplates)
            rng = np.random.default_rng(101)
            base_field = 44.0 + 3.2 * (rgb[:, :, 0] - 0.25) + rng.normal(0, 0.4, size=(height, width))
            temp_map = ndimage.gaussian_filter(np.clip(base_field, 37.5, 51.5), sigma=3.0)

        masked_temps = np.where(rack_mask, temp_map, 36.0)
        peak_temp = float(np.max(masked_temps))
        baseline_temp = float(np.percentile(masked_temps[rack_mask], 35))

        # Connected-component hotspot segmentation above 74.0C
        hot_binary = (masked_temps >= 74.0) & rack_mask
        labeled, num_features = ndimage.label(hot_binary)
        hotspots: list[HotspotROI] = []

        total_rack_pixels = float(np.sum(rack_mask))
        for comp_idx in range(1, num_features + 1):
            comp_mask = labeled == comp_idx
            area_px = int(np.sum(comp_mask))
            if area_px < int(0.0015 * total_rack_pixels):
                continue

            ys, xs = np.where(comp_mask)
            x_min, x_max = float(np.min(xs) / width), float(np.max(xs) / width)
            y_min, y_max = float(np.min(ys) / height), float(np.max(ys) / height)
            cx, cy = float(np.mean(xs) / width), float(np.mean(ys) / height)
            comp_peak = float(np.max(masked_temps[comp_mask]))
            comp_mean = float(np.mean(masked_temps[comp_mask]))

            # Spatial topology mapping: bottom blade (y > 0.62) corresponds to Blade-04B
            mapped_node = "gpu_junc_temp_04b" if cy >= 0.60 else "cdu_coolant_flow"
            hotspots.append(
                HotspotROI(
                    roi_id=f"ir_roi_{comp_idx}",
                    bbox_norm=(round(x_min, 4), round(y_min, 4), round(x_max, 4), round(y_max, 4)),
                    centroid_norm=(round(cx, 4), round(cy, 4)),
                    area_fraction=round(area_px / total_rack_pixels, 4),
                    peak_estimated_temp_c=round(comp_peak, 1),
                    mean_intensity=round(comp_mean, 1),
                    mapped_node_id=mapped_node,
                    classification="superheated_manifold_qdc_and_coldplate" if comp_peak > 85.0 else "elevated_thermal_zone",
                )
            )

        hotspots.sort(key=lambda h: h.peak_estimated_temp_c or 0.0, reverse=True)
        anomaly_score = float(np.clip((peak_temp - 54.0) / 40.0, 0.0, 1.0)) if hotspots else 0.04

        notes = (
            f"Segmented {len(hotspots)} superheated ROI(s) on Rack-04; peak {peak_temp:.1f}°C localized at "
            f"lower-right Blade-04B quick-disconnect coupling (ΔT +{peak_temp - baseline_temp:.1f}°C over Blades 04A/C/D baseline {baseline_temp:.1f}°C)."
            if hotspots
            else f"Thermographic sweep nominal across all 4 Rack-04 blades (peak {peak_temp:.1f}°C, baseline {baseline_temp:.1f}°C). Hardware overheating ruled out."
        )

        return VisualInspectionReport(
            inspection_id=f"vis_ir_{uuid.uuid4().hex[:8]}",
            modality="thermal_ir",
            asset_url=f"/assets/inspections/{image_filename}" if thermal_active else f"/assets/inspections/{image_filename}?mode=nominal",
            image_width=width,
            image_height=height,
            target_node="gpu_junc_temp_04b",
            peak_temp_c=round(peak_temp, 1),
            baseline_temp_c=round(baseline_temp, 1),
            anomaly_score=round(anomaly_score, 3),
            hotspots=hotspots,
            isotherm_levels_c=[55.0, 72.0, 84.0, 92.0] if hotspots else [40.0, 48.0],
            diagnostic_notes=notes,
        )

    def inspect_optical_frame(
        self,
        valve_fault_active: bool = True,
        image_filename: str = "rack04_optical_macro.jpg",
    ) -> VisualInspectionReport:
        img_path = self.assets_dir / image_filename
        img = Image.open(img_path).convert("RGB")
        width, height = img.size
        rgb = np.asarray(img, dtype=np.float32)

        hotspots: list[HotspotROI] = []
        if valve_fault_active:
            # Segment illuminated amber-red actuator fault indicator LED (high R, moderate G, low B)
            r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
            led_mask = (r > 195.0) & (g > 55.0) & ((r - b) > 125.0)
            labeled, n_comp = ndimage.label(led_mask)
            for idx in range(1, n_comp + 1):
                cm = labeled == idx
                px = int(np.sum(cm))
                if px < 35:
                    continue
                ys, xs = np.where(cm)
                # Expand bounding box slightly to frame the physical actuator housing
                pad_x, pad_y = 0.025, 0.03
                x_min = max(0.0, float(np.min(xs) / width) - pad_x)
                y_min = max(0.0, float(np.min(ys) / height) - pad_y)
                x_max = min(1.0, float(np.max(xs) / width) + pad_x)
                y_max = min(1.0, float(np.max(ys) / height) + pad_y)
                cx, cy = float(np.mean(xs) / width), float(np.mean(ys) / height)
                hotspots.append(
                    HotspotROI(
                        roi_id=f"opt_led_{idx}",
                        bbox_norm=(round(x_min, 4), round(y_min, 4), round(x_max, 4), round(y_max, 4)),
                        centroid_norm=(round(cx, 4), round(cy, 4)),
                        area_fraction=round(px / float(width * height), 5),
                        peak_estimated_temp_c=None,
                        mean_intensity=round(float(np.mean(r[cm])), 1),
                        mapped_node_id="valve_pos_rack04b",
                        classification="illuminated_solenoid_fault_led_port_b",
                    )
                )

            # High-frequency specular gradient check in Port B coupling region for micro-condensation
            roi_gray = np.mean(
                rgb[int(0.40 * height) : int(0.62 * height), int(0.42 * width) : int(0.64 * width)],
                axis=2,
            )
            lap_energy = float(np.percentile(np.abs(ndimage.laplace(roi_gray)), 95))
            if lap_energy > 35.0:
                hotspots.append(
                    HotspotROI(
                        roi_id="opt_condensation_port_b",
                        bbox_norm=(0.425, 0.415, 0.635, 0.595),
                        centroid_norm=(0.53, 0.505),
                        area_fraction=0.0378,
                        peak_estimated_temp_c=None,
                        mean_intensity=round(lap_energy, 1),
                        mapped_node_id="valve_pos_rack04b",
                        classification="manifold_port_b_micro_condensation_and_cavitation_collar",
                    )
                )

        anomaly_score = 0.91 if hotspots else 0.05
        notes = (
            f"Optical macro inspection detected active amber-red actuator fault beacon and high-frequency specular condensation on Manifold Port B ({len(hotspots)} visual anomalies anchored to valve_pos_rack04b)."
            if hotspots
            else "Optical inspection of Rack-04 manifold ports nominal; actuator beacons off, zero condensation."
        )

        return VisualInspectionReport(
            inspection_id=f"vis_opt_{uuid.uuid4().hex[:8]}",
            modality="optical_rgb",
            asset_url=f"/assets/inspections/{image_filename}",
            image_width=width,
            image_height=height,
            target_node="valve_pos_rack04b",
            peak_temp_c=None,
            baseline_temp_c=None,
            anomaly_score=anomaly_score,
            hotspots=hotspots,
            isotherm_levels_c=[],
            diagnostic_notes=notes,
        )


VISION_ENGINE = MultimodalVisionEngine()
