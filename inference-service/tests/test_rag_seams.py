"""Tests at the RAG TextEncoder, build_index, and SummaryAdapter seams."""

from __future__ import annotations

import sys
from pathlib import Path

INFERENCE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(INFERENCE_DIR))

from app.rag.encoders import TfidfEncoderAdapter, create_encoder  # noqa: E402
from app.rag.extractor import (  # noqa: E402
    DeterministicSummaryAdapter,
    FoodDetailsExtractor,
    GeminiSummaryAdapter,
)
from app.rag import ingest  # noqa: E402
from app.rag.retriever import FoodRetriever  # noqa: E402


def test_build_index_and_retrieve_work_without_faiss_or_pickle(tmp_path, monkeypatch):
    monkeypatch.setattr(ingest, "faiss", None)

    encoder = TfidfEncoderAdapter()
    result = ingest.build_index(index_dir=tmp_path, encoder=encoder)

    assert result["metadata"]["embedding_backend"] == "tfidf-dense-fallback"
    assert (tmp_path / "corpus.json").exists()
    assert (tmp_path / "embeddings.npy").exists()
    assert not (tmp_path / "tfidf_encoder.pkl").exists()

    retriever = FoodRetriever(index_dir=tmp_path)
    retriever.load()
    method, candidates = retriever.retrieve("chicken tikka masala", alternatives=["Chicken Curry"])
    assert method == "hybrid_rag"
    assert len(candidates) >= 1
    assert candidates[0]["doc"]["display_name"] == "Chicken Curry"


def test_gemini_summary_adapter_handles_empty_candidates_and_parts_without_crashing():
    class FakeResponse:
        def __init__(self, payload):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    doc = {
        "display_name": "Butter Naan",
        "cuisine": "Indian",
        "category": "Breads",
        "nutrition": {"serving_unit": "100g", "source": "IFCT 2017"},
        "typical_ingredients": ["wheat flour", "butter"],
    }

    empty_candidates = GeminiSummaryAdapter(
        api_key="test-key",
        http_post=lambda *_a, **_kw: FakeResponse({"candidates": []}),
    )
    assert empty_candidates.summarize("butter_naan", doc, "exact", 1.0) is None

    empty_parts = GeminiSummaryAdapter(
        api_key="test-key",
        http_post=lambda *_a, **_kw: FakeResponse({"candidates": [{"content": {"parts": []}}]}),
    )
    assert empty_parts.summarize("butter_naan", doc, "exact", 1.0) is None

    valid = GeminiSummaryAdapter(
        api_key="test-key",
        http_post=lambda *_a, **_kw: FakeResponse(
            {"candidates": [{"content": {"parts": [{"text": "Grounded naan summary."}]}}]}
        ),
    )
    assert valid.summarize("butter_naan", doc, "exact", 1.0) == "Grounded naan summary."


def test_extractor_uses_injected_summary_adapter_and_falls_back_to_deterministic():
    class StubRetriever:
        loaded = True

        def load(self):
            pass

        def retrieve(self, label, alternatives=None, context=None, top_k=5):
            return "exact", [
                {
                    "doc": {
                        "id": "butter_naan",
                        "display_name": "Butter Naan",
                        "cuisine": "Indian",
                        "category": "Breads",
                        "nutrition": {
                            "calories_kcal": 310.0,
                            "protein_g": 8.0,
                            "fat_g": 9.0,
                            "carbs_g": 48.0,
                            "serving_unit": "100g",
                            "source": "IFCT 2017",
                        },
                        "typical_ingredients": [],
                    },
                    "score": 1.0,
                    "dense_score": 1.0,
                    "bm25_score": 1.0,
                }
            ]

    class CustomAdapter:
        def summarize(self, query_label, doc, retrieval_method, score):
            return f"Custom summary for {doc['display_name']}"

    extractor = FoodDetailsExtractor(
        retriever=StubRetriever(),
        summary_adapter=CustomAdapter(),
    )
    res = extractor.extract("butter_naan")
    assert res["summary"] == "Custom summary for Butter Naan"
    assert res["calories_kcal"] == 310.0

    # When primary adapter returns None, falls back to DeterministicSummaryAdapter
    class NullAdapter:
        def summarize(self, query_label, doc, retrieval_method, score):
            return None

    fallback_extractor = FoodDetailsExtractor(
        retriever=StubRetriever(),
        summary_adapter=NullAdapter(),
    )
    res2 = fallback_extractor.extract("butter_naan")
    expected = DeterministicSummaryAdapter().summarize(
        "butter_naan",
        StubRetriever().retrieve("butter_naan")[1][0]["doc"],
        "exact",
        1.0,
    )
    assert res2["summary"] == expected
