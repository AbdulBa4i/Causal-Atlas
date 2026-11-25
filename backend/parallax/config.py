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


def _load_or_create_cluster_secret() -> str:
    env_secret = os.environ.get("PARALLAX_WEBHOOK_SECRET")
    if env_secret:
        return env_secret
    secret_file = DATA_DIR / ".webhook_hmac_key"
    if secret_file.exists():
        return secret_file.read_text(encoding="utf-8").strip()
    generated = secrets.token_hex(32)
    try:
        secret_file.write_text(generated, encoding="utf-8")
    except OSError:
        pass
    return generated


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
        default_factory=lambda: float(os.environ.get("PARALLAX_LLM_TIMEOUT", "8.0"))
    )
    enable_live_llm: bool = field(
        default_factory=lambda: os.environ.get("PARALLAX_ENABLE_LLM", "1") == "1"
    )
    require_auth_tokens: bool = field(
        default_factory=lambda: os.environ.get("PARALLAX_REQUIRE_AUTH_TOKENS", "0") == "1"
    )
    operator_api_token: str = field(
        default_factory=lambda: os.environ.get("PARALLAX_OPERATOR_TOKEN", "")
    )
    commander_api_token: str = field(
        default_factory=lambda: os.environ.get("PARALLAX_COMMANDER_TOKEN", "")
    )
    allowed_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8765",
        "http://127.0.0.1:8765",
    )
    webhook_signing_secret: str = field(default_factory=_load_or_create_cluster_secret)
    rate_limit_per_minute: int = 180
    max_sse_subscribers: int = 64
    safety: SafetyThresholds = field(default_factory=SafetyThresholds)


SETTINGS = ParallaxSettings()
