"""
Knowledge Base Ingestion & Local FAISS Index Builder for NutriVision RAG.

Builds a unified, normalized food nutrition corpus from:
  1. backend/src/data/nutrition_lookup_table.json (USDA FDC + IFCT 2017)
  2. dataset/taxonomy/master_taxonomy.json (cuisine & subcategory metadata)
  3. Optional JSON/CSV files in dataset/nutrition_kb/

Persists artifacts to inference-service/app/rag/index/:
  - corpus.json
  - faiss.index
  - metadata.json
"""

from __future__ import annotations

import csv
import json
import os
import re
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from app.rag.encoders import DEFAULT_EMBEDDING_MODEL, TextEncoder, create_encoder

try:
    import faiss
except (ImportError, OSError):
    faiss = None

# Canonical alias map for spelling/transliteration variants across taxonomy & user queries.
# Keys are canonical nutrition_lookup_table keys; values are additional exact aliases.
CANONICAL_ALIASES: Dict[str, List[str]] = {
    "cup_cakes": ["cupcakes", "cupcake", "cup cake"],
    "creme_brulee": ["crème brûlée", "creme brulee"],
    "paani_puri": ["pani puri", "panipuri", "golgappa", "gol gappa", "puchka"],
    "pakode": ["pakora", "pakoras", "pakoda", "bhajiya", "bhajji"],
    "kaathi_rolls": ["kathi roll", "kathi rolls", "kaathi roll", "frankie"],
    "butter_naan": ["naan", "naan bread", "tandoori naan"],
    "chapati": ["roti", "phulka", "chappati", "chapathi"],
    "chai": ["masala chai", "indian tea", "chai tea"],
    "momos": ["momo", "steamed momos", "tibetan dumplings"],
    "chole_bhature": ["chana bhatura", "chhole bhature", "chole bhatura"],
    "dal_makhani": ["daal makhani", "dahl makhani"],
    "masala_dosa": ["dosa", "crispy dosa"],
    "kadai_paneer": ["karahi paneer", "kadhai paneer"],
    "pav_bhaji": ["pao bhaji", "paav bhaji"],
    "french_fries": ["fries", "chips"],
    "hamburger": ["cheeseburger", "beef burger"],
    "macaroni_and_cheese": ["mac and cheese", "mac n cheese"],
    "spaghetti_bolognese": ["bolognese", "pasta bolognese"],
    "spaghetti_carbonara": ["carbonara", "pasta carbonara"],
    "fish_and_chips": ["fish n chips"],
    "hot_and_sour_soup": ["hot n sour soup"],
    "shrimp_and_grits": ["shrimp n grits"],
    "veg_biryani": ["vegetable biryani", "veg pulao biryani"],
    "chicken_biryani": ["murgh biryani"],
    "mutton_biryani": ["lamb biryani", "goat biryani"],
}


def normalize_key(text: str) -> str:
    """Normalize a food label to lowercase ASCII snake_case."""
    if not text:
        return ""
    ascii_text = (
        unicodedata.normalize("NFKD", str(text))
        .encode("ascii", "ignore")
        .decode("utf-8")
    )
    cleaned = re.sub(r"[^a-z0-9]+", "_", ascii_text.lower()).strip("_")
    return cleaned


def _to_float_or_none(value: Any) -> Optional[float]:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _get_repo_root() -> Path:
    # inference-service/app/rag/ingest.py -> repo root is 3 levels up
    return Path(__file__).resolve().parent.parent.parent.parent


def _load_taxonomy_metadata(taxonomy_path: Path) -> Dict[str, Tuple[str, str, str]]:
    """
    Parse dataset/taxonomy/master_taxonomy.json into:
      normalized_key -> (cuisine, category, taxonomy_display_name)
    """
    mapping: Dict[str, Tuple[str, str, str]] = {}
    if not taxonomy_path.exists():
        return mapping

    with open(taxonomy_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    food_tree = data.get("Food", {})
    for cuisine, categories in food_tree.items():
        if not isinstance(categories, dict):
            continue
        for category, items in categories.items():
            if not isinstance(items, list):
                continue
            for item_name in items:
                key = normalize_key(item_name)
                mapping[key] = (cuisine, category, item_name)
                # Also map known alias -> canonical key if applicable
                for canonical, alias_list in CANONICAL_ALIASES.items():
                    if key in {normalize_key(a) for a in alias_list}:
                        mapping.setdefault(canonical, (cuisine, category, item_name))
    return mapping


def _build_search_text(doc: Dict[str, Any]) -> str:
    """Create rich text representation for embedding and BM25 indexing."""
    parts = [doc["display_name"]]
    if doc.get("aliases"):
        parts.append("Aliases: " + ", ".join(doc["aliases"]))
    if doc.get("cuisine"):
        parts.append(f"Cuisine: {doc['cuisine']}")
    if doc.get("category"):
        parts.append(f"Category: {doc['category']}")
    if doc.get("typical_ingredients"):
        parts.append("Ingredients: " + ", ".join(doc["typical_ingredients"]))
    if doc.get("source_summary"):
        parts.append(doc["source_summary"])
    return " | ".join(parts)


def _load_nutrition_lookup_table(
    table_path: Path, taxonomy_map: Dict[str, Tuple[str, str, str]]
) -> List[Dict[str, Any]]:
    if not table_path.exists():
        raise FileNotFoundError(f"Nutrition lookup table not found: {table_path}")

    with open(table_path, "r", encoding="utf-8") as f:
        raw = json.load(f)

    items = raw.get("items", {})
    docs: List[Dict[str, Any]] = []

    for raw_key, record in items.items():
        canonical_id = normalize_key(raw_key)
        source = str(record.get("source") or "").strip()

        # Exclude synthetic/unknown fallback entries so RAG never returns fabricated averages
        if (
            canonical_id == "unknown_food"
            or canonical_id.startswith("unknown")
            or source.lower() == "estimated average"
        ):
            continue

        display_name = str(
            record.get("display_name") or canonical_id.replace("_", " ").title()
        ).strip()

        cuisine, category, tax_name = taxonomy_map.get(canonical_id, (None, None, None))

        alias_set = {
            canonical_id,
            canonical_id.replace("_", " "),
            display_name.lower(),
            normalize_key(display_name),
        }
        if tax_name:
            alias_set.add(tax_name.lower())
            alias_set.add(normalize_key(tax_name))
        for alias in CANONICAL_ALIASES.get(canonical_id, []):
            alias_set.add(alias.lower())
            alias_set.add(normalize_key(alias))

        aliases = sorted(a for a in alias_set if a)

        doc: Dict[str, Any] = {
            "id": canonical_id,
            "display_name": display_name,
            "aliases": aliases,
            "cuisine": cuisine,
            "category": category,
            "nutrition": {
                "calories_kcal": _to_float_or_none(record.get("calories_kcal")),
                "protein_g": _to_float_or_none(record.get("protein_g")),
                "fat_g": _to_float_or_none(record.get("fat_g")),
                "carbs_g": _to_float_or_none(record.get("carbs_g")),
                "fiber_g": _to_float_or_none(record.get("fiber_g")),
                "sodium_mg": _to_float_or_none(record.get("sodium_mg")),
                "serving_unit": str(record.get("serving_unit") or "100g"),
                "source": source or "Verified Nutrition Table",
            },
            "typical_ingredients": list(record.get("typical_ingredients") or []),
            "source_summary": record.get("summary") or None,
        }
        doc["search_text"] = _build_search_text(doc)
        docs.append(doc)

    return docs


def _load_extra_kb_docs(
    kb_dir: Path, existing_ids: set[str]
) -> List[Dict[str, Any]]:
    """Load optional extra JSON/CSV nutrition reference files from dataset/nutrition_kb/."""
    docs: List[Dict[str, Any]] = []
    if not kb_dir.exists() or not kb_dir.is_dir():
        return docs

    def _make_doc(rec: Dict[str, Any], default_source: str) -> Optional[Dict[str, Any]]:
        name = str(rec.get("display_name") or rec.get("name") or rec.get("food_name") or "").strip()
        if not name:
            return None
        cid = normalize_key(rec.get("id") or name)
        if not cid or cid in existing_ids or cid.startswith("unknown"):
            return None

        source = str(rec.get("source") or default_source).strip()
        raw_aliases = rec.get("aliases") or []
        if isinstance(raw_aliases, str):
            raw_aliases = [a.strip() for a in raw_aliases.split(",") if a.strip()]
        raw_ingredients = rec.get("typical_ingredients") or rec.get("ingredients") or []
        if isinstance(raw_ingredients, str):
            raw_ingredients = [i.strip() for i in raw_ingredients.split(",") if i.strip()]

        alias_set = {cid, cid.replace("_", " "), name.lower()}
        for a in raw_aliases:
            alias_set.add(a.lower())
            alias_set.add(normalize_key(a))

        doc = {
            "id": cid,
            "display_name": name,
            "aliases": sorted(a for a in alias_set if a),
            "cuisine": rec.get("cuisine") or None,
            "category": rec.get("category") or None,
            "nutrition": {
                "calories_kcal": _to_float_or_none(rec.get("calories_kcal")),
                "protein_g": _to_float_or_none(rec.get("protein_g")),
                "fat_g": _to_float_or_none(rec.get("fat_g")),
                "carbs_g": _to_float_or_none(rec.get("carbs_g")),
                "fiber_g": _to_float_or_none(rec.get("fiber_g")),
                "sodium_mg": _to_float_or_none(rec.get("sodium_mg")),
                "serving_unit": str(rec.get("serving_unit") or "100g"),
                "source": source,
            },
            "typical_ingredients": list(raw_ingredients),
            "source_summary": rec.get("summary") or None,
        }
        doc["search_text"] = _build_search_text(doc)
        existing_ids.add(cid)
        return doc

    for path in sorted(kb_dir.iterdir()):
        if path.suffix.lower() == ".json":
            with open(path, "r", encoding="utf-8") as f:
                payload = json.load(f)
            records = payload.get("items", payload) if isinstance(payload, dict) else payload
            if isinstance(records, dict):
                for k, v in records.items():
                    if isinstance(v, dict):
                        v = {"id": k, **v}
                        d = _make_doc(v, path.stem)
                        if d:
                            docs.append(d)
            elif isinstance(records, list):
                for v in records:
                    if isinstance(v, dict):
                        d = _make_doc(v, path.stem)
                        if d:
                            docs.append(d)
        elif path.suffix.lower() == ".csv":
            with open(path, "r", encoding="utf-8", newline="") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    d = _make_doc(row, path.stem)
                    if d:
                        docs.append(d)

    return docs


def build_index(
    model_name: str = DEFAULT_EMBEDDING_MODEL,
    index_dir: Optional[Path] = None,
    encoder: Optional[TextEncoder] = None,
) -> Dict[str, Any]:
    """Build corpus.json, embeddings.npy, optional faiss.index, and metadata.json on disk."""
    repo_root = _get_repo_root()
    table_path = Path(
        os.getenv("NUTRITION_TABLE_PATH", str(repo_root / "backend" / "src" / "data" / "nutrition_lookup_table.json"))
    )
    taxonomy_path = Path(
        os.getenv("TAXONOMY_PATH", str(repo_root / "dataset" / "taxonomy" / "master_taxonomy.json"))
    )
    extra_kb_dir = repo_root / "dataset" / "nutrition_kb"
    out_dir = index_dir or (Path(__file__).resolve().parent / "index")
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"[RAG Ingest] Loading taxonomy from: {taxonomy_path}")
    taxonomy_map = _load_taxonomy_metadata(taxonomy_path)

    print(f"[RAG Ingest] Loading nutrition table from: {table_path}")
    corpus = _load_nutrition_lookup_table(table_path, taxonomy_map)
    existing_ids = {d["id"] for d in corpus}

    extra_docs = _load_extra_kb_docs(extra_kb_dir, existing_ids)
    if extra_docs:
        print(f"[RAG Ingest] Loaded {len(extra_docs)} extra records from {extra_kb_dir}")
        corpus.extend(extra_docs)

    print(f"[RAG Ingest] Total indexed food documents: {len(corpus)}")
    active_encoder = encoder or create_encoder(model_name=model_name)

    texts = [doc["search_text"] for doc in corpus]
    embeddings = active_encoder.fit_encode(texts)
    dim = int(embeddings.shape[1])

    corpus_path = out_dir / "corpus.json"
    faiss_path = out_dir / "faiss.index"
    embeddings_path = out_dir / "embeddings.npy"
    meta_path = out_dir / "metadata.json"

    with open(corpus_path, "w", encoding="utf-8") as f:
        json.dump(corpus, f, indent=2, ensure_ascii=False)

    np.save(str(embeddings_path), embeddings)

    index = None
    if faiss is not None:
        index = faiss.IndexFlatIP(dim)
        index.add(embeddings)
        faiss.write_index(index, str(faiss_path))

    def _safe_rel(p: Path) -> str:
        try:
            return p.relative_to(repo_root).as_posix()
        except ValueError:
            return p.as_posix()

    metadata = {
        "embedding_backend": active_encoder.backend,
        "embedding_model": active_encoder.model_name,
        "embedding_dim": dim,
        "num_documents": len(corpus),
        "built_at": datetime.now(timezone.utc).isoformat(),
        "sources": [
            _safe_rel(table_path),
            _safe_rel(taxonomy_path),
        ],
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print(f"[RAG Ingest] Backend: {active_encoder.backend} | Saved {len(corpus)} vectors ({dim}d) to {out_dir}")
    return {"metadata": metadata, "corpus": corpus, "index": index, "encoder": active_encoder}


def verify_sample_queries(result: Dict[str, Any]) -> None:
    """Run a quick dense similarity check on sample queries."""
    encoder = result["encoder"]
    index = result["index"]
    corpus = result["corpus"]

    queries = ["butter_naan", "cupcakes", "chicken tikka masala", "veg puff", "biryani"]
    print("\n[RAG Ingest] Sample Dense Retrieval Verification (Top-3):")
    for q in queries:
        q_vec = encoder.encode([q])
        scores, indices = index.search(q_vec, 3)
        matches = [
            f"{corpus[idx]['display_name']} ({score:.3f})"
            for score, idx in zip(scores[0], indices[0])
            if idx >= 0
        ]
        print(f"  Query '{q}' -> {', '.join(matches)}")


if __name__ == "__main__":
    res = build_index()
    verify_sample_queries(res)
