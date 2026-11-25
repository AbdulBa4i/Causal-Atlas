"""Immutable SHA-256 cryptographic hash-chained Provenance & Audit Ledger."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any

from parallax.db.database import DatabaseManager, DB

GENESIS_HASH = "0" * 64


def _canonical_json(data: dict[str, Any]) -> str:
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def _compute_entry_hash(
    seq: int,
    timestamp: str,
    event_type: str,
    actor: str,
    incident_id: str | None,
    payload_canonical: str,
    prev_hash: str,
) -> str:
    material = f"{seq}|{timestamp}|{event_type}|{actor}|{incident_id or ''}|{payload_canonical}|{prev_hash}"
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


class AuditLedger:
    """Append-only cryptographic provenance log with full-chain integrity verification."""

    def __init__(self, db: DatabaseManager | None = None) -> None:
        self.db = db or DB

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

    def verify_chain(self) -> dict[str, Any]:
        with self.db.read_conn() as conn:
            rows = conn.execute("SELECT * FROM audit_ledger ORDER BY seq ASC").fetchall()

        expected_prev = GENESIS_HASH
        for idx, r in enumerate(rows, start=1):
            seq = int(r["seq"])
            if seq != idx:
                return {
                    "valid": False,
                    "checked_entries": idx - 1,
                    "broken_at_seq": seq,
                    "reason": f"Sequence gap detected: expected {idx}, got {seq}",
                }
            if r["prev_hash"] != expected_prev:
                return {
                    "valid": False,
                    "checked_entries": idx - 1,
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
                    "checked_entries": idx - 1,
                    "broken_at_seq": seq,
                    "reason": "SHA-256 entry_hash tamper detected",
                }
            expected_prev = r["entry_hash"]

        return {
            "valid": True,
            "checked_entries": len(rows),
            "head_hash": expected_prev,
            "broken_at_seq": None,
            "reason": "All SHA-256 hash links cryptographically verified.",
        }


LEDGER = AuditLedger()
