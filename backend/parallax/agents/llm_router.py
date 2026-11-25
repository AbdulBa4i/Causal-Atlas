"""Hybrid Local GPU LLM Router (Ollama llama3.2:3b) with Strict Key Whitelisting, Output Sanitization & Circuit Breaker."""

from __future__ import annotations

import json
import time
from typing import Any

import httpx

from parallax.config import SETTINGS
from parallax.core.security_gate import SECURITY_GATE


class HybridLLMRouter:
    """
    Routes agent synthesis requests to the local GPU Ollama server (llama3.2:3b)
    with non-embedding model validation, key-whitelisted JSON parsing, output sanitization,
    circuit-breaker trip protection, and deterministic symbolic fallback.
    """

    def __init__(self) -> None:
        self.base_url = SETTINGS.ollama_base_url.rstrip("/")
        self.model = SETTINGS.ollama_model
        self._consecutive_failures = 0
        self._circuit_open_until = 0.0
        self._last_probe_ok: bool | None = None
        self._last_probe_ts = 0.0

    async def probe_ollama(self) -> dict[str, Any]:
        now = time.monotonic()
        if self._last_probe_ok is not None and (now - self._last_probe_ts) < 15.0:
            return {
                "reachable": self._last_probe_ok,
                "model": self.model,
                "circuit_open": now < self._circuit_open_until,
            }
        try:
            async with httpx.AsyncClient(timeout=1.5) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                raw_models = [str(m.get("name", "")) for m in resp.json().get("models", [])]
                chat_models = [m for m in raw_models if m and "embed" not in m.lower()]
                ok = len(chat_models) > 0
                if chat_models and self.model not in chat_models:
                    preferred = [m for m in chat_models if self.model.split(":")[0] in m]
                    self.model = preferred[0] if preferred else chat_models[0]
                self._last_probe_ok = ok
                self._last_probe_ts = now
                return {
                    "reachable": ok,
                    "model": self.model,
                    "available_models": chat_models,
                    "circuit_open": now < self._circuit_open_until,
                }
        except Exception as exc:
            self._last_probe_ok = False
            self._last_probe_ts = now
            return {"reachable": False, "model": self.model, "error": str(exc), "circuit_open": True}

    async def synthesize_json(
        self,
        system_prompt: str,
        user_payload: str,
        fallback_builder: dict[str, Any],
        use_live_llm: bool = True,
    ) -> tuple[dict[str, Any], str, str, float]:
        t0 = time.perf_counter()
        now = time.monotonic()

        if (not SETTINGS.enable_live_llm) or (not use_live_llm) or (now < self._circuit_open_until):
            elapsed = (time.perf_counter() - t0) * 1000.0
            return fallback_builder, "deterministic_symbolic", "symbolic-engine-v1", round(elapsed, 2)

        probe = await self.probe_ollama()
        if not probe.get("reachable"):
            elapsed = (time.perf_counter() - t0) * 1000.0
            return fallback_builder, "deterministic_symbolic", "symbolic-fallback-v1", round(elapsed, 2)

        try:
            async with httpx.AsyncClient(timeout=SETTINGS.llm_timeout_seconds) as client:
                resp = await client.post(
                    f"{self.base_url}/api/chat",
                    json={
                        "model": self.model,
                        "stream": False,
                        "format": "json",
                        "keep_alive": "10m",
                        "options": {"temperature": 0.1, "num_predict": 180, "num_ctx": 1024},
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_payload},
                        ],
                    },
                )
                resp.raise_for_status()
                content = resp.json().get("message", {}).get("content", "{}")
                parsed = json.loads(content)
                if not isinstance(parsed, dict) or not parsed:
                    raise ValueError("Invalid JSON dict from LLM")

                # Strictly whitelist allowed keys, enforce string bounds, and sanitize
                merged = dict(fallback_builder)
                for key in fallback_builder:
                    val = parsed.get(key)
                    if isinstance(val, str) and len(val.strip()) >= 12:
                        clean_val, _ = SECURITY_GATE.scan_and_sanitize_text(val.strip()[:550])
                        merged[key] = clean_val

                self._consecutive_failures = 0
                elapsed = (time.perf_counter() - t0) * 1000.0
                return merged, "ollama_gpu", self.model, round(elapsed, 2)
        except Exception:
            self._consecutive_failures += 1
            if self._consecutive_failures >= 2:
                self._circuit_open_until = time.monotonic() + 30.0
            elapsed = (time.perf_counter() - t0) * 1000.0
            return fallback_builder, "deterministic_symbolic", "symbolic-fallback-v1", round(elapsed, 2)


LLM_ROUTER = HybridLLMRouter()
