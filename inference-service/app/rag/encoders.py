"""
Shared TextEncoder seam for NutriVision RAG (used by both ingest and retriever).

Two real adapters satisfy the seam:
  - SentenceTransformerAdapter (dense neural embeddings)
  - TfidfEncoderAdapter (deterministic word+char L2-normalized dense fallback, zero pickle)
"""

from __future__ import annotations

import os
from typing import List, Optional, Protocol

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import FeatureUnion
from sklearn.preprocessing import normalize

DEFAULT_EMBEDDING_MODEL = os.getenv(
    "RAG_EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2"
)


class TextEncoder(Protocol):
    backend: str
    model_name: str

    def fit_encode(self, texts: List[str]) -> np.ndarray: ...
    def encode(self, texts: List[str]) -> np.ndarray: ...


class SentenceTransformerAdapter:
    backend = "sentence-transformers"

    def __init__(self, model_name: str = DEFAULT_EMBEDDING_MODEL):
        from sentence_transformers import SentenceTransformer

        self.model_name = model_name
        self._model = SentenceTransformer(model_name)

    def _encode_batch(self, texts: List[str]) -> np.ndarray:
        vecs = self._model.encode(
            texts,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False,
        )
        return vecs.astype("float32")

    def fit_encode(self, texts: List[str]) -> np.ndarray:
        return self._encode_batch(texts)

    def encode(self, texts: List[str]) -> np.ndarray:
        return self._encode_batch(texts)


class TfidfEncoderAdapter:
    backend = "tfidf-dense-fallback"
    model_name = "tfidf-word-char-l2"

    def __init__(self) -> None:
        self._pipeline = FeatureUnion(
            [
                ("word", TfidfVectorizer(ngram_range=(1, 2), lowercase=True)),
                ("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), lowercase=True)),
            ]
        )
        self._fitted = False

    def fit_encode(self, texts: List[str]) -> np.ndarray:
        mat = self._pipeline.fit_transform(texts)
        self._fitted = True
        return normalize(mat, norm="l2").toarray().astype("float32")

    def fit(self, texts: List[str]) -> None:
        self._pipeline.fit(texts)
        self._fitted = True

    def encode(self, texts: List[str]) -> np.ndarray:
        if not self._fitted:
            raise RuntimeError("TfidfEncoderAdapter must be fitted before calling encode().")
        mat = self._pipeline.transform(texts)
        return normalize(mat, norm="l2").toarray().astype("float32")


def create_encoder(
    backend: Optional[str] = None,
    model_name: str = DEFAULT_EMBEDDING_MODEL,
) -> TextEncoder:
    """Create a TextEncoder adapter; defaults to SentenceTransformer with TF-IDF fallback."""
    if backend == "tfidf-dense-fallback":
        return TfidfEncoderAdapter()

    if backend == "sentence-transformers":
        return SentenceTransformerAdapter(model_name)

    try:
        return SentenceTransformerAdapter(model_name)
    except (ImportError, OSError) as exc:
        print(
            f"[RAG Encoder] SentenceTransformer unavailable ({type(exc).__name__}: {exc}). "
            "Falling back to deterministic word+char TF-IDF dense vectors."
        )
        return TfidfEncoderAdapter()
