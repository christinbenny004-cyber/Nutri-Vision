# Evaluation Script for YOLO Multi-Item Detection
# Computes item-level Recall on a held-out dataset of multi-item plates.

import argparse
from pathlib import Path
from ultralytics import YOLO

# Configuration
MODEL_PATH = "/kaggle/working/yolo-food-detector.pt" # Update path
EVAL_DATASET = "/kaggle/working/synthetic_data/yolo_single_class.yaml" # Should point to the held-out multi-item test split

def evaluate_recall():
    print(f"Loading YOLO model from {MODEL_PATH}")
    try:
        model = YOLO(MODEL_PATH)
    except Exception as e:
        print(f"Failed to load model: {e}")
        print("Please ensure the model path is correct in Kaggle.")
        return

    print(f"Running validation on {EVAL_DATASET}...")
    # Run validation
    metrics = model.val(data=EVAL_DATASET, split="test", conf=0.25, iou=0.45)
    
    # We care specifically about Recall for multi-item detection
    # A high recall means it's finding the separate items, even if precision is slightly lower.
    recall_50 = metrics.box.r[0] if len(metrics.box.r) > 0 else 0
    map_50 = metrics.box.map50
    
    print("\n" + "="*40)
    print("Multi-Item Evaluation Results")
    print("="*40)
    print(f"Recall (@IoU=0.50): {recall_50:.4f}")
    print(f"mAP (@IoU=0.50):    {map_50:.4f}")
    print("="*40)
    
    print("NOTE: For multi-item detection, prioritize Recall to ensure no distinct foods are merged or missed.")

if __name__ == "__main__":
    evaluate_recall()
