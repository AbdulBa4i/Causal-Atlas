"""Asynchronous Real-Time Event Bus for SSE Streaming and Ring-Buffer Replay."""

from __future__ import annotations

import asyncio
import uuid
from collections import deque
from datetime import datetime, timezone
from typing import Any, AsyncIterator

from parallax.models.schemas import ParallaxStreamEvent


class EventBus:
    """Thread/Async-safe Pub/Sub event broadcaster with recent event history replay."""

    def __init__(self, max_history: int = 250) -> None:
        self._history: deque[ParallaxStreamEvent] = deque(maxlen=max_history)
        self._subscribers: set[asyncio.Queue[ParallaxStreamEvent]] = set()

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)

    def recent_events(self, limit: int = 60) -> list[ParallaxStreamEvent]:
        items = list(self._history)
        return items[-limit:]

    async def publish(
        self,
        category: str,
        actor: str,
        message: str,
        incident_id: str | None = None,
        severity: str = "info",
        payload: dict[str, Any] | None = None,
    ) -> ParallaxStreamEvent:
        evt = ParallaxStreamEvent(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            timestamp=datetime.now(timezone.utc).isoformat(),
            incident_id=incident_id,
            category=category,
            actor=actor,
            severity=severity,  # type: ignore[arg-type]
            message=message,
            payload=payload or {},
        )
        self._history.append(evt)
        dead: list[asyncio.Queue[ParallaxStreamEvent]] = []
        for q in list(self._subscribers):
            try:
                q.put_nowait(evt)
            except asyncio.QueueFull:
                dead.append(q)
        for q in dead:
            self._subscribers.discard(q)
        return evt

    async def subscribe(self, replay_last: int = 20) -> AsyncIterator[ParallaxStreamEvent]:
        q: asyncio.Queue[ParallaxStreamEvent] = asyncio.Queue(maxsize=200)
        for past in self.recent_events(replay_last):
            await q.put(past)
        self._subscribers.add(q)
        try:
            while True:
                evt = await q.get()
                yield evt
        finally:
            self._subscribers.discard(q)


EVENT_BUS = EventBus()
