"""Immutable SHA-256 cryptographic hash-chained Provenance & Audit Ledger with Incremental Verification."""

from __future__ import annotations

import hashlib
import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from parallax.db.database import DatabaseManager, DB

GENESIS_HASH = "0" * 64


def _canonical_json(data: Any) -> str:
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def _compute_entry_hash(
    seq: int,
    timestamp: str,
    event_type: str,
    actor: str,
    incident_id: str | None,
    payload_canonical: str,
    prev_hash: str,
) -> str:
    # Structured JSON array preimage prevents field-delimiter injection collisions
    preimage = _canonical_json([
        seq,
        timestamp,
        event_type,
        actor,
        incident_id or "",
        payload_canonical,
        prev_hash,
    ])
    return hashlib.sha256(preimage.encode("utf-8")).hexdigest()


class AuditLedger:
    """Append-only cryptographic provenance log with full and incremental chain verification."""

    def __init__(self, db: DatabaseManager | None = None) -> None:
        self.db = db or DB
        self._cache_lock = threading.Lock()
        self._verified_db_path: Path | None = None
        self._verified_seq: int = 0
        self._verified_head_hash: str = GENESIS_HASH

    def append(
        self,
        event_type: str,
        actor: str,
        payload: dict[str, Any],
        incident_id: str | None = None,
    ) -> dict[str, Any]:
        payload_str = _canonical_json(payload)
        timestamp = datetime.now(timezone.utc).isoformat()

        with self.db.write_tx() as conn:
            row = conn.execute(
                "SELECT seq, entry_hash FROM audit_ledger ORDER BY seq DESC LIMIT 1"
            ).fetchone()
            next_seq = 1 if row is None else int(row["seq"]) + 1
            prev_hash = GENESIS_HASH if row is None else str(row["entry_hash"])
            entry_hash = _compute_entry_hash(
                seq=next_seq,
                timestamp=timestamp,
                event_type=event_type,
                actor=actor,
                incident_id=incident_id,
                payload_canonical=payload_str,
                prev_hash=prev_hash,
            )
            conn.execute(
                """
                INSERT INTO audit_ledger (
                    seq, timestamp, event_type, actor, incident_id, payload_json, prev_hash, entry_hash
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (next_seq, timestamp, event_type, actor, incident_id, payload_str, prev_hash, entry_hash),
            )

        return {
            "seq": next_seq,
            "timestamp": timestamp,
            "event_type": event_type,
            "actor": actor,
            "incident_id": incident_id,
            "prev_hash": prev_hash,
            "entry_hash": entry_hash,
        }

    def list_entries(self, limit: int = 100, incident_id: str | None = None) -> list[dict[str, Any]]:
        with self.db.read_conn() as conn:
            if incident_id:
                rows = conn.execute(
                    "SELECT * FROM audit_ledger WHERE incident_id = ? ORDER BY seq DESC LIMIT ?",
                    (incident_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM audit_ledger ORDER BY seq DESC LIMIT ?",
                    (limit,),
                ).fetchall()
        return [
            {
                "seq": int(r["seq"]),
                "timestamp": r["timestamp"],
                "event_type": r["event_type"],
                "actor": r["actor"],
                "incident_id": r["incident_id"],
                "payload": json.loads(r["payload_json"]),
                "prev_hash": r["prev_hash"],
                "entry_hash": r["entry_hash"],
            }
            for r in rows
        ]

    def verify_chain(self, incremental: bool = False) -> dict[str, Any]:
        with self._cache_lock:
            start_seq = 0
            expected_prev = GENESIS_HASH
            if incremental and self._verified_db_path == self.db.db_path and self._verified_seq > 0:
                start_seq = self._verified_seq
                expected_prev = self._verified_head_hash

        with self.db.read_conn() as conn:
            if start_seq > 0:
                # Confirm anchor block has not been deleted or altered
                anchor = conn.execute(
                    "SELECT entry_hash FROM audit_ledger WHERE seq = ?",
                    (start_seq,),
                ).fetchone()
                if anchor is None or str(anchor["entry_hash"]) != expected_prev:
                    start_seq = 0
                    expected_prev = GENESIS_HASH
            rows = conn.execute(
                "SELECT * FROM audit_ledger WHERE seq > ? ORDER BY seq ASC",
                (start_seq,),
            ).fetchall()

        curr_seq = start_seq
        for r in rows:
            curr_seq += 1
            seq = int(r["seq"])
            if seq != curr_seq:
                return {
                    "valid": False,
                    "checked_entries": curr_seq - 1,
                    "broken_at_seq": seq,
                    "reason": f"Sequence gap detected: expected {curr_seq}, got {seq}",
                }
            if r["prev_hash"] != expected_prev:
                return {
                    "valid": False,
                    "checked_entries": curr_seq - 1,
                    "broken_at_seq": seq,
                    "reason": "prev_hash mismatch",
                }
            recomputed = _compute_entry_hash(
                seq=seq,
                timestamp=r["timestamp"],
                event_type=r["event_type"],
                actor=r["actor"],
                incident_id=r["incident_id"],
                payload_canonical=r["payload_json"],
                prev_hash=r["prev_hash"],
            )
            if recomputed != r["entry_hash"]:
                return {
                    "valid": False,
                    "checked_entries": curr_seq - 1,
                    "broken_at_seq": seq,
                    "reason": "SHA-256 entry_hash tamper detected",
                }
            expected_prev = str(r["entry_hash"])

        with self._cache_lock:
            self._verified_db_path = self.db.db_path
            self._verified_seq = curr_seq
            self._verified_head_hash = expected_prev

        return {
            "valid": True,
            "checked_entries": curr_seq,
            "head_hash": expected_prev,
            "broken_at_seq": None,
            "reason": "All SHA-256 hash links cryptographically verified.",
        }


LEDGER = AuditLedger()
