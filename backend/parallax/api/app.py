"""FastAPI REST, Real-Time SSE Streaming, Static Multimodal Assets, RBAC & Rate-Limiting Application."""

from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

from parallax.agents.llm_router import LLM_ROUTER
from parallax.config import ASSETS_DIR, SETTINGS
from parallax.core.knowledge_store import KNOWLEDGE_STORE
from parallax.core.security_gate import SECURITY_GATE
from parallax.core.topology import get_cluster_topology
from parallax.db.database import DB
from parallax.db.ledger import LEDGER
from parallax.evaluation.benchmark import run_comparative_benchmark
from parallax.execution.scenarios import INCIDENT_SERVICE
from parallax.execution.workflow_runner import WORKFLOW_RUNNER
from parallax.models.schemas import (
    ApprovePlanRequest,
    CounterfactualSimRequest,
    ExecutePlanRequest,
    RoleType,
    TriggerIncidentRequest,
)
from parallax.streaming.event_bus import EVENT_BUS


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    DB.initialize()
    KNOWLEDGE_STORE.ensure_seeded()
    existing = INCIDENT_SERVICE.list_incidents(limit=1)
    if not existing:
        LEDGER.append(
            event_type="system.boot",
            actor="parallax_kernel",
            payload={"version": SETTINGS.version, "cluster_id": SETTINGS.cluster_id},
        )
        # Seed initial Scenario 1 investigation so dashboard starts populated with authentic run
        await INCIDENT_SERVICE.trigger_incident(
            TriggerIncidentRequest(scenario_key="scenario_1_thermal_cascade"),
            actor_role="operator",
            use_live_llm=True,
        )
    yield


app = FastAPI(
    title="PARALLAX — Neuro-Symbolic Multimodal Causal Resilience Engine",
    version=SETTINGS.version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if ASSETS_DIR.exists():
    app.mount("/assets/inspections", StaticFiles(directory=str(ASSETS_DIR)), name="inspections")


def require_role(minimum_role: RoleType):
    def _dep(
        request: Request,
        x_parallax_role: str = Header(default="operator"),
    ) -> RoleType:
        client_ip = request.client.host if request.client else "local"
        if not SECURITY_GATE.check_rate_limit(f"{client_ip}:{request.url.path}"):
            raise HTTPException(status_code=429, detail="Rate limit exceeded. Retry shortly.")
        ok, msg = SECURITY_GATE.check_rbac(x_parallax_role, minimum_role)
        if not ok:
            raise HTTPException(status_code=403, detail=msg)
        return x_parallax_role  # type: ignore[return-value]

    return _dep


@app.get("/api/v1/health")
async def get_health(_: RoleType = Depends(require_role("viewer"))) -> dict[str, Any]:
    ollama_status = await LLM_ROUTER.probe_ollama()
    chain_status = LEDGER.verify_chain()
    return {
        "status": "healthy" if chain_status["valid"] else "degraded_audit_tamper",
        "app": SETTINGS.app_name,
        "version": SETTINGS.version,
        "cluster_id": SETTINGS.cluster_id,
        "sqlite_wal_active": True,
        "ollama_gpu": ollama_status,
        "sse_subscribers": EVENT_BUS.subscriber_count,
        "audit_chain": chain_status,
    }


@app.get("/api/v1/topology")
async def get_topology(_: RoleType = Depends(require_role("viewer"))) -> Any:
    return get_cluster_topology()


@app.get("/api/v1/scenarios")
async def get_scenarios(_: RoleType = Depends(require_role("viewer"))) -> list[dict[str, Any]]:
    return INCIDENT_SERVICE.list_scenarios()


@app.get("/api/v1/incidents")
async def list_incidents(
    limit: int = Query(default=25, ge=1, le=100),
    _: RoleType = Depends(require_role("viewer")),
) -> list[dict[str, Any]]:
    return INCIDENT_SERVICE.list_incidents(limit=limit)


@app.get("/api/v1/incidents/{incident_id}")
async def get_incident(
    incident_id: str,
    _: RoleType = Depends(require_role("viewer")),
) -> Any:
    detail = INCIDENT_SERVICE.get_incident(incident_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    return detail


@app.post("/api/v1/incidents/trigger")
async def trigger_incident(
    req: TriggerIncidentRequest,
    role: RoleType = Depends(require_role("operator")),
) -> Any:
    try:
        return await INCIDENT_SERVICE.trigger_incident(req, actor_role=role, use_live_llm=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/incidents/{incident_id}/counterfactual")
async def simulate_counterfactual(
    incident_id: str,
    req: CounterfactualSimRequest,
    _: RoleType = Depends(require_role("operator")),
) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(
            INCIDENT_SERVICE.simulate_custom_counterfactual,
            incident_id,
            req.interventions,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/v1/incidents/{incident_id}/approve")
async def approve_tier3_plan(
    incident_id: str,
    req: ApprovePlanRequest,
    role: RoleType = Depends(require_role("commander")),
) -> dict[str, str]:
    detail = INCIDENT_SERVICE.get_incident(incident_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found.")
    return WORKFLOW_RUNNER.issue_commander_approval(
        incident_id=incident_id,
        plan_id=req.plan_id,
        approved_by=role,
        justification=req.justification,
    )


@app.post("/api/v1/incidents/{incident_id}/execute")
async def execute_plan(
    incident_id: str,
    req: ExecutePlanRequest,
    role: RoleType = Depends(require_role("operator")),
) -> Any:
    try:
        return await INCIDENT_SERVICE.execute_incident_plan(
            incident_id=incident_id,
            plan_id=req.plan_id,
            actor_role=role,
            simulate_actuator_failure=req.simulate_actuator_failure,
            approval_token=req.approval_token,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/knowledge/search")
async def search_knowledge(
    q: str = Query(..., min_length=2),
    top_k: int = Query(default=4, ge=1, le=10),
    _: RoleType = Depends(require_role("viewer")),
) -> Any:
    return await asyncio.to_thread(KNOWLEDGE_STORE.search, q, top_k)


@app.get("/api/v1/security/audit")
async def get_security_audit(
    limit: int = Query(default=60, ge=1, le=200),
    incident_id: str | None = Query(default=None),
    _: RoleType = Depends(require_role("viewer")),
) -> dict[str, Any]:
    return {
        "verification": LEDGER.verify_chain(),
        "entries": LEDGER.list_entries(limit=limit, incident_id=incident_id),
    }


@app.post("/api/v1/benchmarks/run")
async def run_benchmarks(_: RoleType = Depends(require_role("operator"))) -> dict[str, Any]:
    result = await asyncio.to_thread(run_comparative_benchmark)
    LEDGER.append(
        event_type="evaluation.benchmark_executed",
        actor="benchmark_harness",
        payload={
            "cases": result["total_cases"],
            "parallax_top1_pct": result["methods"][-1]["top1_accuracy_pct"],
            "wall_ms": result["total_benchmark_wall_ms"],
        },
    )
    return result


@app.get("/api/v1/events/recent")
async def get_recent_events(_: RoleType = Depends(require_role("viewer"))) -> Any:
    return EVENT_BUS.recent_events(limit=50)


@app.get("/api/v1/events/stream")
async def stream_events() -> StreamingResponse:
    async def _gen() -> AsyncIterator[str]:
        async for evt in EVENT_BUS.subscribe(replay_last=15):
            data = json.dumps(evt.model_dump())
            yield f"data: {data}\n\n"

    return StreamingResponse(
        _gen(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
