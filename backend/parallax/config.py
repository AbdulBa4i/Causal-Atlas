"""Centralized configuration and safety parameters for PARALLAX."""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = BASE_DIR / "assets" / "inspections"
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


@dataclass(frozen=True)
class SafetyThresholds:
    max_gpu_junction_temp_c: float = 82.0
    min_cdu_coolant_flow_lpm: float = 18.0
    min_pdu_voltage_v: float = 218.0
    max_pdu_voltage_v: float = 242.0
    max_worker_pool_saturation_pct: float = 92.0


@dataclass(frozen=True)
class ParallaxSettings:
    app_name: str = "PARALLAX"
    version: str = "1.0.0"
    cluster_id: str = "cluster-titan-west"
    db_path: Path = field(
        default_factory=lambda: Path(
            os.environ.get("PARALLAX_DB_PATH", str(DATA_DIR / "parallax.db"))
        )
    )
    ollama_base_url: str = field(
        default_factory=lambda: os.environ.get("PARALLAX_OLLAMA_URL", "http://127.0.0.1:11434")
    )
    ollama_model: str = field(
        default_factory=lambda: os.environ.get("PARALLAX_OLLAMA_MODEL", "llama3.2:3b")
    )
    llm_timeout_seconds: float = field(
        default_factory=lambda: float(os.environ.get("PARALLAX_LLM_TIMEOUT", "16.0"))
    )
    enable_live_llm: bool = field(
        default_factory=lambda: os.environ.get("PARALLAX_ENABLE_LLM", "1") == "1"
    )
    webhook_signing_secret: str = field(
        default_factory=lambda: os.environ.get(
            "PARALLAX_WEBHOOK_SECRET", secrets.token_hex(24)
        )
    )
    rate_limit_per_minute: int = 180
    safety: SafetyThresholds = field(default_factory=SafetyThresholds)


SETTINGS = ParallaxSettings()
