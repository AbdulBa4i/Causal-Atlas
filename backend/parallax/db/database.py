"""SQLite 3.45 WAL database manager with BEGIN IMMEDIATE cross-process write serialization."""

from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from parallax.config import SETTINGS

SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS incidents (
    incident_id TEXT PRIMARY KEY,
    scenario_key TEXT NOT NULL,
    title TEXT NOT NULL,
    severity TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    root_cause_node TEXT NOT NULL,
    calibrated_confidence REAL NOT NULL,
    detail_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS knowledge_documents (
    doc_id TEXT PRIMARY KEY,
    doc_type TEXT NOT NULL,
    title TEXT NOT NULL,
    target_nodes_json TEXT NOT NULL,
    content TEXT NOT NULL,
    sha256_hash TEXT NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(
    doc_id UNINDEXED,
    title,
    content,
    tokenize = 'porter unicode61'
);

CREATE TABLE IF NOT EXISTS hitl_approvals (
    approval_token TEXT PRIMARY KEY,
    incident_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    approved_by TEXT NOT NULL,
    justification TEXT NOT NULL,
    created_at TEXT NOT NULL,
    consumed INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (incident_id) REFERENCES incidents(incident_id)
);

CREATE TABLE IF NOT EXISTS idempotency_registry (
    idempotency_key TEXT PRIMARY KEY,
    incident_id TEXT NOT NULL,
    status TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_ledger (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    event_type TEXT NOT NULL,
    actor TEXT NOT NULL,
    incident_id TEXT,
    payload_json TEXT NOT NULL,
    prev_hash TEXT NOT NULL,
    entry_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_incidents_created ON incidents(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_incident ON audit_ledger(incident_id);
"""


class DatabaseManager:
    """Thread- and multi-process-safe SQLite 3.45 WAL database wrapper."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = db_path or SETTINGS.db_path
        self._write_lock = threading.RLock()
        self._initialized_path: Path | None = None

    def initialize(self) -> None:
        with self._write_lock:
            if self._initialized_path == self.db_path and self.db_path.exists():
                return
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
            conn = sqlite3.connect(str(self.db_path), timeout=10.0, isolation_level=None, check_same_thread=False)
            try:
                conn.executescript(SCHEMA_SQL)
                self._initialized_path = self.db_path
            finally:
                conn.close()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(
            str(self.db_path),
            timeout=10.0,
            isolation_level=None,
            check_same_thread=False,
        )
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        return conn

    @contextmanager
    def read_conn(self) -> Iterator[sqlite3.Connection]:
        self.initialize()
        conn = self._connect()
        try:
            yield conn
        finally:
            conn.close()

    @contextmanager
    def write_tx(self) -> Iterator[sqlite3.Connection]:
        """Acquire cross-process SQLite WAL write lock immediately via BEGIN IMMEDIATE."""
        self.initialize()
        with self._write_lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                yield conn
                conn.execute("COMMIT;")
            except Exception:
                try:
                    conn.execute("ROLLBACK;")
                except sqlite3.Error:
                    pass
                raise
            finally:
                conn.close()


DB = DatabaseManager()
