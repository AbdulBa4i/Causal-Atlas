"""Thread-Safe Hybrid BM25 (SQLite FTS5) + Dense SVD Vector Knowledge Store with Sanitized RRF."""

from __future__ import annotations

import hashlib
import json
import re
import threading
from typing import Any

import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

from parallax.core.security_gate import SECURITY_GATE
from parallax.db.database import DatabaseManager, DB
from parallax.models.schemas import KnowledgeHit

SEED_DOCUMENTS: list[dict[str, Any]] = [
    {
        "doc_id": "SOP-COOL-041",
        "doc_type": "sop",
        "title": "SOP-COOL-041: Rack Manifold Proportional Valve Cavitation & Blade Thermal Throttle Mitigation",
        "target_nodes": ["valve_pos_rack04b", "cdu_coolant_flow", "gpu_junc_temp_04b", "gpu_clock_throttle"],
        "content": (
            "STANDARD OPERATING PROCEDURE SOP-COOL-041. Scope: Liquid-cooled GPU racks (Blades 04A-04D). "
            "Symptom Trap Warning: Partial seizure or air-pocket cavitation in proportional valve 04B reduces CDU secondary coolant flow below 22 L/min, "
            "driving Blade-04B GPU junction temperature above 84C within 90 seconds. Hardware DVFS clock throttling stalls NCCL ring all-reduce barriers "
            "and manifests upstream as Inference Worker Pool saturation and HTTP 503 Gateway timeouts. DO NOT restart API gateway pods or increase GPU power limits. "
            "Approved Remediation (Tier-1 Safe): 1) Actuate manifold auxiliary bypass valve to restore aperture >= 90% and CDU flow >= 33 L/min; "
            "2) Temporarily cordon/rebalance 25% of tensor-parallel shards off Blade-04B until junction temperature drops below 60C."
        ),
    },
    {
        "doc_id": "SOP-NET-019",
        "doc_type": "sop",
        "title": "SOP-NET-019: 800G QSFP-DD Optical Attenuation & RoCEv2 RDMA Retransmit Isolation",
        "target_nodes": ["optical_rx_power_04b", "nvlink_crc_err_rate", "nccl_allreduce_lat"],
        "content": (
            "STANDARD OPERATING PROCEDURE SOP-NET-019. When QSFP-DD 800G optical transceiver receiver power degrades below -4.5 dBm on leaf-spine lane 04B, "
            "forward error correction (FEC) uncorrectable frames trigger RoCEv2 PFC pause storms and packet retransmissions (>80 pkt/s). "
            "This inflates NCCL collective latency without raising GPU junction temperature. Verify thermal IR frame is nominal (<55C) to rule out thermal throttling. "
            "Approved Remediation: Reroute RDMA ECMP weights to redundant spine link 04B-alt (optical_rx_power >= -1.8 dBm) and reset transceiver CDR lock."
        ),
    },
    {
        "doc_id": "SOP-MEM-088",
        "doc_type": "sop",
        "title": "SOP-MEM-088: Distributed KV-Cache Eviction Thrashing & Vector Index Lock Contention",
        "target_nodes": ["kv_cache_evict_rate", "vectordb_lock_wait", "worker_pool_sat", "gateway_p99_lat"],
        "content": (
            "STANDARD OPERATING PROCEDURE SOP-MEM-088. High-context burst traffic or misconfigured prefix-eviction TTL causes KV-cache eviction rate > 75 req/s. "
            "Simultaneous RAG re-fetches spike Vector Index shard lock-wait latency (>45ms) while GPU prefill recomputation saturates worker slots. "
            "Approved Remediation: Enable prefix-aware admission control, expand pinned HBM KV-cache pool allocation, and enable stale-while-revalidate read replicas on VectorDB."
        ),
    },
    {
        "doc_id": "SOP-PWR-012",
        "doc_type": "sop",
        "title": "SOP-PWR-012: Rack PDU Phase-B Undervoltage Sag & Dual CDU/VRM Protection",
        "target_nodes": ["grid_pdu_phase_b", "cdu_coolant_flow", "gpu_clock_throttle"],
        "content": (
            "STANDARD OPERATING PROCEDURE SOP-PWR-012. If Rack PDU Phase-B voltage sags below 216V, both VRM droop protection (immediate GPU clock cap) "
            "and CDU pump motor RPM reduction occur simultaneously. Tier-3 Action Warning: Transferring full rack load across static transfer switch (STS) "
            "requires Incident Commander HITL authorization token when active cluster load exceeds 50%."
        ),
    },
    {
        "doc_id": "PM-2026-0814",
        "doc_type": "postmortem",
        "title": "Postmortem PM-2026-0814: Misdiagnosed Gateway 503 Outage Caused by Hidden Coolant Valve Drift",
        "target_nodes": ["valve_pos_rack04b", "gpu_junc_temp_04b", "gateway_p99_lat", "sla_error_rate"],
        "content": (
            "INCIDENT POSTMORTEM PM-2026-0814. Root Cause: Solenoid calibration drift on Rack-04 Port B restricted valve position to 32%. "
            "On-call single-agent log bot misidentified 'Gateway P99 Timeout' and 'Worker Pool Exhausted' as software memory leaks and restarted 24 inference pods. "
            "Restarting pods triggered cold-start weight loading on the already-93C Blade-04B GPUs, causing emergency thermal shutdown. "
            "Key Lesson: Always cross-verify exogenous SCM residuals and rack FLIR thermography before executing software restarts."
        ),
    },
    {
        "doc_id": "ARCH-TWIN-001",
        "doc_type": "architecture",
        "title": "Architecture Spec ARCH-TWIN-001: Cluster-Titan-West Multi-Fault Contention & Capacity Quorum",
        "target_nodes": ["nccl_allreduce_lat", "kv_cache_evict_rate", "worker_pool_sat", "sla_error_rate"],
        "content": (
            "ARCHITECTURAL SPECIFICATION ARCH-TWIN-001. Compound incidents combining RDMA fabric degradation (optical_rx_power_04b) with KV-cache eviction storms "
            "require coordinated dual-locus intervention: isolating only one root cause leaves worker pool saturation above the nonlinear queueing knee (82%). "
            "Safety Invariant: Never drain capacity if predicted post-action worker_pool_sat > 92%."
        ),
    },
]


class HybridKnowledgeStore:
    """Thread-safe FTS5 BM25 + SVD dense vector cosine store with quoted FTS escaping & zero-match filtering."""

    def __init__(self, db: DatabaseManager | None = None) -> None:
        self.db = db or DB
        self._index_lock = threading.Lock()
        self._vectorizer: TfidfVectorizer | None = None
        self._svd: TruncatedSVD | None = None
        self._doc_ids: list[str] = []
        self._doc_vectors: np.ndarray | None = None
        self._seeded_path = None

    def ensure_seeded(self) -> None:
        with self._index_lock:
            if self._seeded_path == self.db.db_path and self._doc_vectors is not None:
                return

            with self.db.write_tx() as conn:
                existing = conn.execute("SELECT COUNT(*) AS c FROM knowledge_documents").fetchone()["c"]
                if int(existing) == 0:
                    for doc in SEED_DOCUMENTS:
                        digest = hashlib.sha256(doc["content"].encode("utf-8")).hexdigest()
                        conn.execute(
                            """
                            INSERT INTO knowledge_documents (doc_id, doc_type, title, target_nodes_json, content, sha256_hash)
                            VALUES (?, ?, ?, ?, ?, ?)
                            """,
                            (
                                doc["doc_id"],
                                doc["doc_type"],
                                doc["title"],
                                json.dumps(doc["target_nodes"]),
                                doc["content"],
                                digest,
                            ),
                        )
                        conn.execute(
                            "INSERT INTO knowledge_fts (doc_id, title, content) VALUES (?, ?, ?)",
                            (doc["doc_id"], doc["title"], doc["content"]),
                        )

            self._rebuild_vector_index_unlocked()
            self._seeded_path = self.db.db_path

    def _rebuild_vector_index_unlocked(self) -> None:
        with self.db.read_conn() as conn:
            rows = conn.execute("SELECT doc_id, title, content FROM knowledge_documents ORDER BY doc_id").fetchall()

        if not rows:
            return
        self._doc_ids = [str(r["doc_id"]) for r in rows]
        corpus = [f"{r['title']} {r['content']}" for r in rows]

        self._vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english")
        tfidf = self._vectorizer.fit_transform(corpus)
        n_comp = max(2, min(16, tfidf.shape[0] - 1, tfidf.shape[1] - 1))
        if tfidf.shape[0] >= 3 and n_comp >= 2:
            self._svd = TruncatedSVD(n_components=n_comp, random_state=42)
            dense = self._svd.fit_transform(tfidf)
        else:
            self._svd = None
            dense = tfidf.toarray()
        self._doc_vectors = normalize(dense, norm="l2")

    def search(self, query: str, top_k: int = 4) -> list[KnowledgeHit]:
        self.ensure_seeded()
        clean_tokens = re.findall(r"[A-Za-z0-9_]+", query)
        if not clean_tokens:
            return []

        # Quote every token as an exact FTS5 literal so reserved keywords (AND, OR, NOT, NEAR) never trigger syntax errors
        fts_query = " OR ".join(f'"{tok}"' for tok in clean_tokens[:16])
        bm25_ranks: dict[str, int] = {}

        with self.db.read_conn() as conn:
            fts_rows = conn.execute(
                """
                SELECT doc_id, bm25(knowledge_fts) AS score
                FROM knowledge_fts
                WHERE knowledge_fts MATCH ?
                ORDER BY score ASC
                LIMIT 10
                """,
                (fts_query,),
            ).fetchall()
            for rank_idx, r in enumerate(fts_rows, start=1):
                bm25_ranks[str(r["doc_id"])] = rank_idx

            all_docs = {
                str(r["doc_id"]): r
                for r in conn.execute("SELECT * FROM knowledge_documents").fetchall()
            }

        vec_sims: dict[str, float] = {}
        vec_ranks: dict[str, int] = {}
        with self._index_lock:
            if self._vectorizer is not None and self._doc_vectors is not None:
                q_tfidf = self._vectorizer.transform([query])
                if q_tfidf.nnz > 0:
                    q_dense = self._svd.transform(q_tfidf) if self._svd is not None else q_tfidf.toarray()
                    q_norm = normalize(q_dense, norm="l2")
                    sims = (self._doc_vectors @ q_norm.T).ravel()
                    ranked_indices = np.argsort(-sims)
                    rank_counter = 1
                    for doc_idx in ranked_indices:
                        sim_val = float(sims[int(doc_idx)])
                        if sim_val > 1e-4:
                            did = self._doc_ids[int(doc_idx)]
                            vec_sims[did] = sim_val
                            vec_ranks[did] = rank_counter
                            rank_counter += 1

        k_rrf = 20.0
        scored: list[tuple[float, str]] = []
        for did in all_docs:
            score = 0.0
            if did in bm25_ranks:
                score += 1.0 / (k_rrf + bm25_ranks[did])
            if did in vec_ranks:
                score += 1.0 / (k_rrf + vec_ranks[did])
            if score > 0.0:
                scored.append((score, did))

        scored.sort(key=lambda x: x[0], reverse=True)
        hits: list[KnowledgeHit] = []
        for rrf_score, did in scored[:top_k]:
            row = all_docs[did]
            clean_title, _ = SECURITY_GATE.scan_and_sanitize_text(str(row["title"]))
            clean_content, _ = SECURITY_GATE.scan_and_sanitize_text(str(row["content"]))
            hits.append(
                KnowledgeHit(
                    doc_id=did,
                    doc_type=row["doc_type"],
                    title=clean_title,
                    rrf_score=round(rrf_score, 4),
                    bm25_rank=bm25_ranks.get(did),
                    vector_similarity=round(vec_sims.get(did, 0.0), 4),
                    matched_nodes=json.loads(row["target_nodes_json"]),
                    excerpt=clean_content[:380] + ("..." if len(clean_content) > 380 else ""),
                    sha256_hash=row["sha256_hash"],
                )
            )
        return hits


KNOWLEDGE_STORE = HybridKnowledgeStore()
