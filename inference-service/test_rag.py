"""
Verification suite for NutriVision Hybrid RAG Food-Details Extraction.

Covers:
  (a) Exact match (e.g. "butter_naan", "cupcakes", "chicken_biryani")
  (b) Fuzzy / regional unseen queries (e.g. "chicken tikka masala", "veg puff")
  (c) Low-confidence / unknown inputs ("Unknown Food", gibberish)
  (d) Strict zero-hallucination verification (all returned macros match source verbatim or are null)
  (e) FastAPI POST /extract-food-details endpoint contract
"""

import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

# Ensure inference-service is on sys.path
INFERENCE_DIR = Path(__file__).resolve().parent
REPO_ROOT = INFERENCE_DIR.parent
sys.path.insert(0, str(INFERENCE_DIR))

from app.main import app  # noqa: E402
from app.rag.extractor import rag_extractor  # noqa: E402
from app.schemas import FoodDetailsResponse  # noqa: E402


def _load_source_table():
    table_path = REPO_ROOT / "backend" / "src" / "data" / "nutrition_lookup_table.json"
    with open(table_path, "r", encoding="utf-8") as f:
        return json.load(f)["items"]


def _assert_zero_hallucination(result: dict, source_items: dict):
    """Verify every non-null numeric macro comes verbatim from the cited source item."""
    if result["retrieval_method"] == "none":
        assert result["calories_kcal"] is None
        assert result["protein_g"] is None
        assert result["fat_g"] is None
        assert result["carbs_g"] is None
        assert result["fiber_g"] is None
        assert result["sodium_mg"] is None
        assert result["citations"] == []
        assert result["needs_review"] is True
        return

    assert len(result["citations"]) >= 1
    cited_id = result["citations"][0]["id_or_ref"]
    assert cited_id in source_items, f"Cited id '{cited_id}' not found in source table!"
    src = source_items[cited_id]

    assert result["calories_kcal"] == float(src["calories_kcal"])
    assert result["protein_g"] == float(src["protein_g"])
    assert result["fat_g"] == float(src["fat_g"])
    assert result["carbs_g"] == float(src["carbs_g"])
    assert result["source"] == src["source"]


def test_exact_match_butter_naan():
    source_items = _load_source_table()
    res = rag_extractor.extract("butter_naan")
    FoodDetailsResponse(**res)

    assert res["retrieval_method"] == "exact"
    assert res["retrieval_score"] == 1.0
    assert res["display_name"] == "Butter Naan"
    assert res["cuisine"] == "Indian"
    assert res["category"] == "Breads"
    assert res["needs_review"] is False
    _assert_zero_hallucination(res, source_items)


def test_exact_match_aliases_and_extra_biryani():
    source_items = _load_source_table()
    for query, expected_id in [
        ("cupcakes", "cup_cakes"),
        ("Crème Brûlée", "creme_brulee"),
        ("chicken_biryani", "chicken_biryani"),
        ("mutton biryani", "mutton_biryani"),
        ("veg_biryani", "veg_biryani"),
        ("biryani", "biryani"),
    ]:
        res = rag_extractor.extract(query)
        FoodDetailsResponse(**res)
        assert res["retrieval_method"] == "exact", f"Expected exact match for '{query}'"
        assert res["citations"][0]["id_or_ref"] == expected_id
        _assert_zero_hallucination(res, source_items)


def test_fuzzy_regional_unseen_queries():
    source_items = _load_source_table()

    # "chicken tikka masala" with classifier alternatives
    res_ctm = rag_extractor.extract(
        "chicken tikka masala",
        alternatives=["Chicken Curry", "Dal Makhani"],
    )
    FoodDetailsResponse(**res_ctm)
    assert res_ctm["retrieval_method"] == "hybrid_rag"
    assert res_ctm["retrieval_score"] >= 0.45
    assert res_ctm["display_name"] == "Chicken Curry"
    _assert_zero_hallucination(res_ctm, source_items)

    # "veg puff" (unseen Indian snack) -> either grounded hybrid match or clean null fallback
    res_vp = rag_extractor.extract("veg puff")
    FoodDetailsResponse(**res_vp)
    assert res_vp["retrieval_method"] in ("hybrid_rag", "none")
    _assert_zero_hallucination(res_vp, source_items)
    if res_vp["retrieval_method"] == "hybrid_rag":
        assert res_vp["needs_review"] is True


def test_low_confidence_and_unknown_inputs():
    source_items = _load_source_table()

    for bad_query in ["Unknown Food", "unknown_food", "", "zxqvbnm 99999 nonexistent"]:
        res = rag_extractor.extract(bad_query)
        FoodDetailsResponse(**res)
        assert res["retrieval_method"] == "none", f"Expected 'none' for '{bad_query}', got {res}"
        assert res["needs_review"] is True
        _assert_zero_hallucination(res, source_items)


def test_fastapi_extract_food_details_endpoint():
    source_items = _load_source_table()
    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["rag_loaded"] is True

        resp = client.post(
            "/extract-food-details",
            json={
                "label": "butter_naan",
                "alternatives": ["Chapati"],
                "context": "Indian dinner",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        FoodDetailsResponse(**data)
        assert data["retrieval_method"] == "exact"
        _assert_zero_hallucination(data, source_items)

        resp_unknown = client.post(
            "/extract-food-details",
            json={"label": "Unknown Food", "alternatives": [], "context": None},
        )
        assert resp_unknown.status_code == 200
        data_unk = resp_unknown.json()
        assert data_unk["retrieval_method"] == "none"
        assert data_unk["calories_kcal"] is None
        assert data_unk["needs_review"] is True


if __name__ == "__main__":
    import pytest

    sys.exit(pytest.main([__file__, "-v"]))
