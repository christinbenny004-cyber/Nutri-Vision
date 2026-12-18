"""
Hybrid Retriever for NutriVision Food-Details RAG.

Tier 1: Exact normalized key & alias lookup (instant, score=1.0).
Tier 2: Hybrid dense (FAISS cosine) + sparse (BM25Okapi) retrieval.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from rank_bm25 import BM25Okapi

try:
    import faiss
except (ImportError, OSError):
    faiss = None

from app.rag.encoders import (
    DEFAULT_EMBEDDING_MODEL,
    TextEncoder,
    TfidfEncoderAdapter,
    create_encoder,
)
from app.rag.ingest import normalize_key

DEFAULT_TOP_K = int(os.getenv("RAG_TOP_K", "5"))


def _tokenize(text: str) -> List[str]:
    cleaned = re.sub(r"[^a-z0-9]+", " ", str(text).lower()).strip()
    return cleaned.split() if cleaned else []


class FoodRetriever:
    """Loads persisted FAISS + corpus artifacts and performs Tier 1 + Tier 2 retrieval."""

    def __init__(
        self,
        index_dir: Optional[Path] = None,
        encoder: Optional[TextEncoder] = None,
    ):
        self.index_dir = index_dir or (Path(__file__).resolve().parent / "index")
        self.corpus: List[Dict[str, Any]] = []
        self.metadata: Dict[str, Any] = {}
        self.faiss_index: Optional[Any] = None
        self._embeddings: Optional[np.ndarray] = None
        self.bm25: Optional[BM25Okapi] = None
        self.alias_to_idx: Dict[str, int] = {}
        self._encoder: Optional[TextEncoder] = encoder
        self.loaded = False

    def load(self) -> None:
        if self.loaded:
            return

        corpus_path = self.index_dir / "corpus.json"
        faiss_path = self.index_dir / "faiss.index"
        embeddings_path = self.index_dir / "embeddings.npy"
        meta_path = self.index_dir / "metadata.json"

        if not (corpus_path.exists() and meta_path.exists() and (faiss_path.exists() or embeddings_path.exists())):
            print("[RAG Retriever] Index artifacts missing; running ingest.build_index()...")
            from app.rag.ingest import build_index

            build_index(index_dir=self.index_dir)

        with open(corpus_path, "r", encoding="utf-8") as f:
            self.corpus = json.load(f)
        with open(meta_path, "r", encoding="utf-8") as f:
            self.metadata = json.load(f)

        if faiss is not None and faiss_path.exists():
            self.faiss_index = faiss.read_index(str(faiss_path))
        elif embeddings_path.exists():
            self._embeddings = np.load(str(embeddings_path)).astype("float32")
        else:
            raise RuntimeError("Neither FAISS index nor embeddings.npy could be loaded.")

        # Build Tier 1 exact & alias lookup map
        self.alias_to_idx = {}
        for idx, doc in enumerate(self.corpus):
            cid = normalize_key(doc["id"])
            if cid:
                self.alias_to_idx[cid] = idx
            dn = normalize_key(doc.get("display_name", ""))
            if dn:
                self.alias_to_idx.setdefault(dn, idx)
            for alias in doc.get("aliases", []):
                ak = normalize_key(alias)
                if ak:
                    self.alias_to_idx.setdefault(ak, idx)

        # Build BM25 sparse index over corpus search_text
        tokenized_corpus = [_tokenize(doc.get("search_text", doc["display_name"])) for doc in self.corpus]
        self.bm25 = BM25Okapi(tokenized_corpus)

        # Load matching query encoder via shared TextEncoder seam (zero pickle)
        backend = self.metadata.get("embedding_backend", "sentence-transformers")
        if self._encoder is None:
            model_name = self.metadata.get("embedding_model", DEFAULT_EMBEDDING_MODEL)
            try:
                self._encoder = create_encoder(backend=backend, model_name=model_name)
            except (ImportError, OSError) as exc:
                raise RuntimeError(
                    f"Index was built with {backend} but it cannot load: {exc}. "
                    "Re-run ingest.py in this environment to rebuild the local index."
                ) from exc

        if isinstance(self._encoder, TfidfEncoderAdapter):
            texts = [doc.get("search_text", doc["display_name"]) for doc in self.corpus]
            self._encoder.fit(texts)

        self.loaded = True
        print(
            f"[RAG Retriever] Loaded {len(self.corpus)} food docs "
            f"(backend={backend}, aliases={len(self.alias_to_idx)})."
        )

    def _encode_query(self, text: str) -> np.ndarray:
        if self._encoder is None:
            raise RuntimeError("Retriever encoder not initialized.")
        return self._encoder.encode([text])

    @staticmethod
    def _is_unknown_query(label: str) -> bool:
        norm = normalize_key(label)
        return not norm or norm == "unknown_food" or norm.startswith("unknown")

    def retrieve(
        self,
        label: str,
        alternatives: Optional[List[str]] = None,
        context: Optional[str] = None,
        top_k: int = DEFAULT_TOP_K,
    ) -> Tuple[str, List[Dict[str, Any]]]:
        """
        Retrieve ranked food documents.

        Returns:
            (retrieval_method, candidates)
            where retrieval_method is "exact", "hybrid_rag", or "none",
            and each candidate is {"doc": doc, "score": float, "dense_score": float, "bm25_score": float}.
        """
        if not self.loaded:
            self.load()

        if self._is_unknown_query(label):
            return "none", []

        norm_label = normalize_key(label)

        # Tier 1: Exact normalized key / alias match
        if norm_label in self.alias_to_idx:
            doc = self.corpus[self.alias_to_idx[norm_label]]
            return "exact", [
                {
                    "doc": doc,
                    "score": 1.0,
                    "dense_score": 1.0,
                    "bm25_score": 1.0,
                }
            ]

        # Tier 2: Hybrid dense (FAISS) + sparse (BM25) retrieval
        query_clean = norm_label.replace("_", " ")
        query_text = f"{query_clean} {context.strip()}" if context and context.strip() else query_clean

        q_vec = self._encode_query(query_text)
        num_docs = len(self.corpus)
        search_k = min(max(top_k * 3, 15), num_docs)

        dense_map: Dict[int, float] = {}
        if self.faiss_index is not None:
            dense_scores_arr, dense_indices_arr = self.faiss_index.search(q_vec, search_k)
            for score, idx in zip(dense_scores_arr[0], dense_indices_arr[0]):
                if idx >= 0:
                    dense_map[int(idx)] = max(0.0, float(score))
        else:
            sims = self._embeddings @ q_vec[0]
            top_dense = np.argsort(sims)[::-1][:search_k]
            for idx in top_dense:
                dense_map[int(idx)] = max(0.0, float(sims[idx]))

        # BM25 scores over all documents
        q_tokens = _tokenize(query_text)
        raw_bm25 = self.bm25.get_scores(q_tokens) if q_tokens else np.zeros(num_docs)

        # Collect candidate pool from top dense + top BM25
        top_bm25_indices = np.argsort(raw_bm25)[::-1][:search_k]
        candidate_indices = set(dense_map.keys()) | {int(i) for i in top_bm25_indices if raw_bm25[i] > 0}

        # Optional mild boost when an alternative matches a candidate's canonical ID/alias
        alt_keys = {normalize_key(a) for a in (alternatives or []) if a and not self._is_unknown_query(a)}

        candidates: List[Dict[str, Any]] = []
        for idx in candidate_indices:
            doc = self.corpus[idx]
            d_score = dense_map.get(idx, 0.0)
            b_raw = max(0.0, float(raw_bm25[idx]))
            # Smooth bounded normalization: b_raw / (b_raw + 3.0) -> [0, 1)
            b_norm = b_raw / (b_raw + 3.0) if b_raw > 0 else 0.0

            # Weighted hybrid fusion
            combined = 0.55 * d_score + 0.45 * b_norm

            # Small disambiguation boost if classifier alternatives point to this doc
            if alt_keys and (doc["id"] in alt_keys or any(normalize_key(a) in alt_keys for a in doc.get("aliases", []))):
                combined = min(0.99, combined + 0.08)

            candidates.append(
                {
                    "doc": doc,
                    "score": round(float(combined), 4),
                    "dense_score": round(d_score, 4),
                    "bm25_score": round(b_norm, 4),
                }
            )

        candidates.sort(key=lambda c: c["score"], reverse=True)
        return "hybrid_rag", candidates[:top_k]
