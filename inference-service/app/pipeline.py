import os
from pathlib import Path
from typing import Dict, List, Optional
import numpy as np
import cv2
import torch
import torch.nn.functional as F
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForImageClassification
from ultralytics import YOLO

CLASSIFICATION_THRESHOLD = 0.50

def fallback_to_vlm(crop_image: Image.Image) -> str:
    # Mock VLM fallback for low confidence predictions.
    # In production, this would call a CLIP model or external VLM API.
    return "Unknown Food"


class NutriVisionPipeline:
    def __init__(
        self,
        detector_path: Optional[str | Path] = None,
        classifier_dir: Optional[str | Path] = None,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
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

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.detector = None
        self.classifier = None
        self.processor = None
        self.loaded = False

    def load(self):
        if self.loaded:
            return

        if not self.detector_path.exists():
            raise FileNotFoundError(f"Detector weights not found at: {self.detector_path}")
        if not self.classifier_dir.exists():
            raise FileNotFoundError(f"Classifier directory not found at: {self.classifier_dir}")

        print(f"Loading YOLO detector from: {self.detector_path}")
        self.detector = YOLO(str(self.detector_path))

        print(f"Loading ViT classifier from: {self.classifier_dir} on device: {self.device}")
        self.processor = AutoImageProcessor.from_pretrained(str(self.classifier_dir))
        self.classifier = AutoModelForImageClassification.from_pretrained(str(self.classifier_dir))
        self.classifier = self.classifier.to(self.device)
        self.classifier.eval()

        self.loaded = True
        print(f"NutriVision pipeline models successfully loaded. Detector classes: {len(self.detector.names)}, Classifier classes: {len(self.classifier.config.id2label)}")

    def classify_food(self, image: Image.Image, top_k: int = 5) -> List[Dict]:
        """
        Classify a food image/crop and return top-K predictions.
        """
        inputs = self.processor(images=image.convert("RGB"), return_tensors="pt")
        inputs = {k: v.to(self.device) for k, v in inputs.items()}

        with torch.no_grad():
            logits = self.classifier(**inputs).logits

        probs = F.softmax(logits, dim=-1)[0]
        top_k_result = torch.topk(probs, k=min(top_k, probs.shape[0]))

        predictions = []
        for score, idx in zip(top_k_result.values, top_k_result.indices):
            raw_label = self.classifier.config.id2label[idx.item()]
            label_clean = raw_label.replace("_", " ").title()
            predictions.append({
                "label": label_clean,
                "raw_label": raw_label,
                "confidence": round(score.item(), 4),
            })

        return predictions

    def analyse_meal_image(self, image: Image.Image) -> Dict:
        """
        Full detection + classification pipeline matching target schema.
        """
        if not self.loaded:
            self.load()

        img_rgb = image.convert("RGB")
        w, h = img_rgb.size

        # Image quality flags
        img_array = np.array(img_rgb)
        brightness = float(img_array.mean())
        low_lighting = bool(brightness < 50)
        low_resolution = bool(w < 480 or h < 480)

        # Step 1: Detect food regions with YOLO (with NMS IoU threshold)
        detections_raw = self.detector(
            img_rgb,
            conf=self.conf_threshold,
            iou=self.iou_threshold,
            verbose=False,
        )[0]

        detections = []
        single_item_fallback = len(detections_raw.boxes) == 0

        if single_item_fallback:
            # Fallback: classify entire image as single item
            preds = self.classify_food(img_rgb, top_k=5)
            best_pred = preds[0]
            
            final_label = best_pred["label"] if best_pred["confidence"] >= CLASSIFICATION_THRESHOLD else fallback_to_vlm(img_rgb)
            
            detections.append({
                "food_id": "item_1",
                "label": final_label,
                "confidence": best_pred["confidence"],
                "yolo_label": None,
                "yolo_confidence": None,
                "top_5_alternatives": [p["label"] for p in preds[1:]],
                "bounding_box": {"x": 0, "y": 0, "w": w, "h": h},
            })
        else:
            # Step 2: Classify each detected region
            raw_detections = []
            for i, box in enumerate(detections_raw.boxes):
                x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())

                pad = 10
                x1_p = max(0, x1 - pad)
                y1_p = max(0, y1 - pad)
                x2_p = min(w, x2 + pad)
                y2_p = min(h, y2 + pad)

                # Defensive check against degenerate bounding boxes
                if (x2_p - x1_p) < 5 or (y2_p - y1_p) < 5:
                    continue
                
                # Check for masks (Instance Segmentation)
                if hasattr(detections_raw, 'masks') and detections_raw.masks is not None:
                    # Mask-aware cropping
                    mask_data = detections_raw.masks.data[i].cpu().numpy()
                    # Resize mask to original image dimensions
                    mask_resized = cv2.resize(mask_data, (w, h), interpolation=cv2.INTER_NEAREST)
                    
                    # Create black background image
                    black_bg = np.zeros_like(img_array)
                    
                    # Apply mask
                    mask_bool = mask_resized.astype(bool)
                    black_bg[mask_bool] = img_array[mask_bool]
                    
                    masked_img = Image.fromarray(black_bg)
                    crop = masked_img.crop((x1_p, y1_p, x2_p, y2_p))
                else:
                    # Standard bounding box cropping
                    crop = img_rgb.crop((x1_p, y1_p, x2_p, y2_p))

                preds = self.classify_food(crop, top_k=5)
                best_pred = preds[0]
                
                final_label = best_pred["label"] if best_pred["confidence"] >= CLASSIFICATION_THRESHOLD else fallback_to_vlm(crop)

                yolo_label = self.detector.names[int(box.cls)]
                yolo_conf = float(box.conf)

                raw_detections.append({
                    "label": final_label,
                    "confidence": round(best_pred["confidence"], 4),
                    "yolo_label": yolo_label,
                    "yolo_confidence": round(yolo_conf, 4),
                    "top_5_alternatives": [p["label"] for p in preds[1:]],
                    "bounding_box": {"x": x1, "y": y1, "w": x2 - x1, "h": y2 - y1},
                })

            # Sort so the item with the highest percentage/confidence is item_1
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
            "model_version": "v0.3.0-detection+classification",
        }


# Global pipeline instance
pipeline = NutriVisionPipeline()
