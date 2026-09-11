# NMS IoU Sweep Script
# Evaluates YOLO multi-item detection performance across multiple Non-Maximum Suppression IoU thresholds.

import matplotlib.pyplot as plt
from pathlib import Path
from ultralytics import YOLO

MODEL_PATH = "/kaggle/working/yolo-food-detector.pt"
EVAL_DATASET = "/kaggle/working/synthetic_data/yolo_single_class.yaml"
IOU_THRESHOLDS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7]

def sweep_iou():
    print("Loading YOLO model...")
    try:
        model = YOLO(MODEL_PATH)
    except Exception as e:
        print(f"Failed to load model: {e}")
        return

    recalls = []
    maps = []
    
    print(f"Sweeping NMS IoU Thresholds: {IOU_THRESHOLDS}")
    print("="*50)
    
    for iou in IOU_THRESHOLDS:
        print(f"\nEvaluating IoU threshold: {iou}")
        # Run validation with specific IoU
        metrics = model.val(data=EVAL_DATASET, split="test", conf=0.25, iou=iou, verbose=False)
        
        recall = metrics.box.r[0] if len(metrics.box.r) > 0 else 0
        map50 = metrics.box.map50
        
        recalls.append(recall)
        maps.append(map50)
        print(f"-> Recall: {recall:.4f} | mAP50: {map50:.4f}")

    print("\n" + "="*50)
    print("Sweep Complete. Plotting Results...")
    
    # Plotting
    plt.figure(figsize=(10, 5))
    plt.plot(IOU_THRESHOLDS, recalls, marker='o', label="Recall", color='blue')
    plt.plot(IOU_THRESHOLDS, maps, marker='s', label="mAP50", color='green')
    
    plt.title("YOLO NMS IoU Sweep on Multi-Item Plates")
    plt.xlabel("NMS IoU Threshold")
    plt.ylabel("Metric Score")
    plt.grid(True, linestyle="--", alpha=0.6)
    plt.legend()
    
    output_path = "iou_sweep_results.png"
    plt.savefig(output_path, dpi=300)
    print(f"Saved plot to {output_path}")

if __name__ == "__main__":
    sweep_iou()
