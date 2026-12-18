"""Tests at the NutriVisionPipeline and FastAPI /health & CORS seams."""

from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

INFERENCE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(INFERENCE_DIR))

from app.main import create_app  # noqa: E402
from app.pipeline import DetectedBox, NutriVisionPipeline  # noqa: E402


class StubDetectorAdapter:
    def __init__(self, boxes):
        self._boxes = boxes

    def detect(self, image, conf_threshold, iou_threshold):
        return self._boxes


class StubClassifierAdapter:
    def __init__(self, responses):
        self._responses = list(responses)
        self._idx = 0

    def classify(self, image, top_k=5):
        resp = self._responses[min(self._idx, len(self._responses) - 1)]
        self._idx += 1
        return resp


def test_pipeline_computes_flags_skips_degenerate_boxes_sorts_and_falls_back_to_vlm():
    # Dark (pixel=20) and low-resolution (320x320) image
    img = Image.new("RGB", (320, 320), color=(20, 20, 20))

    detector = StubDetectorAdapter(
        [
            # Degenerate 1x1 box -> skipped
            DetectedBox(x1=0, y1=0, x2=0, y2=0, label="food", confidence=0.9),
            # Low-confidence classification -> triggers vlm_fallback
            DetectedBox(x1=10, y1=10, x2=100, y2=100, label="food", confidence=0.7),
            # High-confidence classification -> should be sorted as item_1
            DetectedBox(x1=120, y1=120, x2=250, y2=250, label="food", confidence=0.95),
        ]
    )
    classifier = StubClassifierAdapter(
        [
            [
                {"label": "Mystery Dish", "raw_label": "mystery_dish", "confidence": 0.30},
                {"label": "Dal", "raw_label": "dal", "confidence": 0.20},
            ],
            [
                {"label": "Butter Naan", "raw_label": "butter_naan", "confidence": 0.92},
                {"label": "Chapati", "raw_label": "chapati", "confidence": 0.05},
            ],
        ]
    )

    pipeline = NutriVisionPipeline(
        detector_adapter=detector,
        classifier_adapter=classifier,
        vlm_fallback=lambda _crop: "VLM Fallback Dish",
    )

    result = pipeline.analyse_meal_image(img)
    assert result["image_flags"]["low_lighting"] is True
    assert result["image_flags"]["low_resolution"] is True
    assert result["image_flags"]["single_item_fallback"] is False
    assert result["model_version"] == "v0.4.0-detection+classification+rag"

    assert len(result["detections"]) == 2
    assert result["detections"][0]["food_id"] == "item_1"
    assert result["detections"][0]["label"] == "Butter Naan"
    assert result["detections"][1]["food_id"] == "item_2"
    assert result["detections"][1]["label"] == "VLM Fallback Dish"


def test_pipeline_single_item_fallback_when_detector_finds_nothing():
    img = Image.new("RGB", (640, 640), color=(180, 180, 180))
    detector = StubDetectorAdapter([])
    classifier = StubClassifierAdapter(
        [
            [
                {"label": "Pizza", "raw_label": "pizza", "confidence": 0.88},
                {"label": "Flatbread", "raw_label": "flatbread", "confidence": 0.08},
            ]
        ]
    )

    pipeline = NutriVisionPipeline(
        detector_adapter=detector,
        classifier_adapter=classifier,
    )
    result = pipeline.analyse_meal_image(img)

    assert result["image_flags"]["low_lighting"] is False
    assert result["image_flags"]["low_resolution"] is False
    assert result["image_flags"]["single_item_fallback"] is True
    assert len(result["detections"]) == 1
    assert result["detections"][0]["bounding_box"] == {"x": 0, "y": 0, "w": 640, "h": 640}


def test_fastapi_health_reports_degraded_when_models_not_loaded_and_cors_disables_credentials_for_wildcard():
    class StubRag:
        loaded = True

        def load(self):
            pass

        def extract(self, **_kw):
            return {}

    test_app = create_app(pipeline_instance=None, rag_extractor_instance=StubRag())
    with TestClient(test_app) as client:
        res = client.get("/health", headers={"Origin": "https://evil.example"})
        assert res.status_code == 200
        body = res.json()
        assert body["models_loaded"] is False
        assert body["status"] == "degraded"
        # Wildcard CORS must not combine with Access-Control-Allow-Credentials: true
        assert res.headers.get("access-control-allow-credentials") != "true"
