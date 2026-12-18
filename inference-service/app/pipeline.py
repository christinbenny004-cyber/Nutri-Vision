from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Dict, List, Optional, Protocol

import numpy as np
from PIL import Image

CLASSIFICATION_THRESHOLD = 0.50
MODEL_VERSION = "v0.4.0-detection+classification+rag"


@dataclass
class DetectedBox:
    x1: int
    y1: int
    x2: int
    y2: int
    label: str
    confidence: float
    mask: Optional[np.ndarray] = None


class DetectorAdapter(Protocol):
    def detect(
        self,
        image: Image.Image,
        conf_threshold: float,
        iou_threshold: float,
    ) -> List[DetectedBox]: ...


class ClassifierAdapter(Protocol):
    def classify(self, image: Image.Image, top_k: int = 5) -> List[Dict]: ...


def fallback_to_vlm(crop_image: Image.Image) -> str:
    # Default VLM fallback adapter when classifier confidence is below threshold.
    return "Unknown Food"


class YoloDetectorAdapter:
    """Production YOLO adapter loaded lazily from disk weights."""

    def __init__(self, detector_path: Path):
        self.detector_path = Path(detector_path)
        self._model = None

    def load(self) -> None:
        if self._model is not None:
            return
        if not self.detector_path.exists():
            raise FileNotFoundError(f"Detector weights not found at: {self.detector_path}")
        from ultralytics import YOLO

        print(f"Loading YOLO detector from: {self.detector_path}")
        self._model = YOLO(str(self.detector_path))

    @property
    def num_classes(self) -> int:
        return len(self._model.names) if self._model is not None else 0

    def detect(
        self,
        image: Image.Image,
        conf_threshold: float,
        iou_threshold: float,
    ) -> List[DetectedBox]:
        if self._model is None:
            self.load()
        raw = self._model(image, conf=conf_threshold, iou=iou_threshold, verbose=False)[0]
        boxes: List[DetectedBox] = []
        has_masks = hasattr(raw, "masks") and raw.masks is not None
        for i, box in enumerate(raw.boxes):
            x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
            mask_data = raw.masks.data[i].cpu().numpy() if has_masks else None
            boxes.append(
                DetectedBox(
                    x1=x1,
                    y1=y1,
                    x2=x2,
                    y2=y2,
                    label=str(self._model.names[int(box.cls)]),
                    confidence=float(box.conf),
                    mask=mask_data,
                )
            )
        return boxes


class VitClassifierAdapter:
    """Production HuggingFace ViT classifier adapter loaded lazily from disk."""

    def __init__(self, classifier_dir: Path, device: Optional[str] = None):
        self.classifier_dir = Path(classifier_dir)
        self._explicit_device = device
        self.device = device or "cpu"
        self._processor = None
        self._model = None

    def load(self) -> None:
        if self._model is not None:
            return
        if not self.classifier_dir.exists():
            raise FileNotFoundError(f"Classifier directory not found at: {self.classifier_dir}")
        import torch
        from transformers import AutoImageProcessor, AutoModelForImageClassification

        self.device = self._explicit_device or ("cuda" if torch.cuda.is_available() else "cpu")
        print(f"Loading ViT classifier from: {self.classifier_dir} on device: {self.device}")
        self._processor = AutoImageProcessor.from_pretrained(str(self.classifier_dir))
        self._model = AutoModelForImageClassification.from_pretrained(str(self.classifier_dir))
        self._model = self._model.to(self.device)
        self._model.eval()

    @property
    def num_classes(self) -> int:
        return len(self._model.config.id2label) if self._model is not None else 0

    def classify(self, image: Image.Image, top_k: int = 5) -> List[Dict]:
        if self._model is None:
            self.load()
        import torch
        import torch.nn.functional as F

        inputs = self._processor(images=image.convert("RGB"), return_tensors="pt")
        inputs = {k: v.to(self.device) for k, v in inputs.items()}

        with torch.no_grad():
            logits = self._model(**inputs).logits

        probs = F.softmax(logits, dim=-1)[0]
        top_k_result = torch.topk(probs, k=min(top_k, probs.shape[0]))

        predictions = []
        for score, idx in zip(top_k_result.values, top_k_result.indices):
            raw_label = self._model.config.id2label[idx.item()]
            predictions.append(
                {
                    "label": raw_label.replace("_", " ").title(),
                    "raw_label": raw_label,
                    "confidence": round(score.item(), 4),
                }
            )
        return predictions


class NutriVisionPipeline:
    """Deep meal-analysis module with injectable detector, classifier, and VLM seams."""

    def __init__(
        self,
        detector_path: Optional[str | Path] = None,
        classifier_dir: Optional[str | Path] = None,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        detector_adapter: Optional[DetectorAdapter] = None,
        classifier_adapter: Optional[ClassifierAdapter] = None,
        vlm_fallback: Callable[[Image.Image], str] = fallback_to_vlm,
    ):
        base_dir = Path(__file__).resolve().parent.parent.parent
        self.detector_path = Path(
            os.getenv(
                "DETECTOR_MODEL_PATH",
                detector_path or (base_dir / "models" / "detector" / "nutrivis_food_detector_v2.pt"),
            )
        )
        self.classifier_dir = Path(
            os.getenv(
                "CLASSIFIER_MODEL_PATH",
                classifier_dir or (base_dir / "models" / "classifier"),
            )
        )
        self.conf_threshold = float(os.getenv("CONF_THRESHOLD", conf_threshold))
        self.iou_threshold = float(os.getenv("IOU_THRESHOLD", iou_threshold))

        self._detector_adapter = detector_adapter
        self._classifier_adapter = classifier_adapter
        self._vlm_fallback = vlm_fallback
        self.device = "cpu"
        self.loaded = bool(detector_adapter is not None and classifier_adapter is not None)

    def load(self) -> None:
        if self.loaded:
            return

        if self._detector_adapter is None:
            yolo = YoloDetectorAdapter(self.detector_path)
            yolo.load()
            self._detector_adapter = yolo
        if self._classifier_adapter is None:
            vit = VitClassifierAdapter(self.classifier_dir)
            vit.load()
            self._classifier_adapter = vit
            self.device = vit.device

        self.loaded = True
        print("NutriVision pipeline models successfully loaded.")

    def classify_food(self, image: Image.Image, top_k: int = 5) -> List[Dict]:
        if not self.loaded:
            self.load()
        return self._classifier_adapter.classify(image, top_k=top_k)

    def _crop_box(
        self,
        img_rgb: Image.Image,
        img_array: np.ndarray,
        box: DetectedBox,
        width: int,
        height: int,
    ) -> Optional[Image.Image]:
        # Reject degenerate original boxes before padding
        if (box.x2 - box.x1) < 5 or (box.y2 - box.y1) < 5:
            return None

        pad = 10
        x1_p = max(0, box.x1 - pad)
        y1_p = max(0, box.y1 - pad)
        x2_p = min(width, box.x2 + pad)
        y2_p = min(height, box.y2 + pad)

        if (x2_p - x1_p) < 5 or (y2_p - y1_p) < 5:
            return None

        if box.mask is not None:
            import cv2

            mask_resized = cv2.resize(box.mask, (width, height), interpolation=cv2.INTER_NEAREST)
            black_bg = np.zeros_like(img_array)
            black_bg[mask_resized.astype(bool)] = img_array[mask_resized.astype(bool)]
            return Image.fromarray(black_bg).crop((x1_p, y1_p, x2_p, y2_p))

        return img_rgb.crop((x1_p, y1_p, x2_p, y2_p))

    def analyse_meal_image(self, image: Image.Image) -> Dict:
        """Full detection + classification pipeline matching target schema."""
        if not self.loaded:
            self.load()

        img_rgb = image.convert("RGB")
        w, h = img_rgb.size

        img_array = np.array(img_rgb)
        brightness = float(img_array.mean())
        low_lighting = bool(brightness < 50)
        low_resolution = bool(w < 480 or h < 480)

        detected_boxes = self._detector_adapter.detect(
            img_rgb,
            conf_threshold=self.conf_threshold,
            iou_threshold=self.iou_threshold,
        )

        detections: List[Dict] = []
        single_item_fallback = len(detected_boxes) == 0

        if single_item_fallback:
            preds = self.classify_food(img_rgb, top_k=5)
            best_pred = preds[0]
            final_label = (
                best_pred["label"]
                if best_pred["confidence"] >= CLASSIFICATION_THRESHOLD
                else self._vlm_fallback(img_rgb)
            )
            detections.append(
                {
                    "food_id": "item_1",
                    "label": final_label,
                    "confidence": round(best_pred["confidence"], 4),
                    "yolo_label": None,
                    "yolo_confidence": None,
                    "top_5_alternatives": [p["label"] for p in preds[1:]],
                    "bounding_box": {"x": 0, "y": 0, "w": w, "h": h},
                }
            )
        else:
            raw_detections: List[Dict] = []
            for box in detected_boxes:
                crop = self._crop_box(img_rgb, img_array, box, w, h)
                if crop is None:
                    continue

                preds = self.classify_food(crop, top_k=5)
                best_pred = preds[0]
                final_label = (
                    best_pred["label"]
                    if best_pred["confidence"] >= CLASSIFICATION_THRESHOLD
                    else self._vlm_fallback(crop)
                )

                raw_detections.append(
                    {
                        "label": final_label,
                        "confidence": round(best_pred["confidence"], 4),
                        "yolo_label": box.label,
                        "yolo_confidence": round(float(box.confidence), 4),
                        "top_5_alternatives": [p["label"] for p in preds[1:]],
                        "bounding_box": {
                            "x": box.x1,
                            "y": box.y1,
                            "w": box.x2 - box.x1,
                            "h": box.y2 - box.y1,
                        },
                    }
                )

            raw_detections.sort(
                key=lambda d: (d["confidence"], d.get("yolo_confidence") or 0.0),
                reverse=True,
            )

            for idx, item in enumerate(raw_detections):
                item["food_id"] = f"item_{idx + 1}"
                detections.append(item)

        return {
            "detections": detections,
            "image_flags": {
                "low_lighting": low_lighting,
                "low_resolution": low_resolution,
                "single_item_fallback": single_item_fallback,
            },
            "model_version": MODEL_VERSION,
        }


# Default lazily-loaded pipeline instance (no heavy ML imports at module import time)
pipeline = NutriVisionPipeline()
