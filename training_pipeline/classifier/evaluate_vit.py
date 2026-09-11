# Kaggle Evaluation Script for ViT
# Generates Confusion Matrix to analyze cross-cuisine misclassifications

import torch
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.metrics import confusion_matrix, classification_report
from transformers import AutoImageProcessor, AutoModelForImageClassification
from datasets import load_dataset
from tqdm import tqdm

MODEL_DIR = "/kaggle/working/vit-food-expanded"
DATASET_DIR = "/kaggle/input/nutrivision-eval-dataset"

def main():
    print(f"Loading trained model from {MODEL_DIR}...")
    processor = AutoImageProcessor.from_pretrained(MODEL_DIR)
    model = AutoModelForImageClassification.from_pretrained(MODEL_DIR)
    model.eval()
    
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)

    # TODO: Load Evaluation Dataset
    # dataset = load_dataset("imagefolder", data_dir=DATASET_DIR, split="test")
    # print(f"Evaluating on {len(dataset)} images...")

    all_preds = []
    all_labels = []

    # Mock evaluation loop (Replace with actual dataset iteration)
    # for item in tqdm(dataset):
    #     image = item["image"].convert("RGB")
    #     label = item["label"]
    #     
    #     inputs = processor(images=image, return_tensors="pt").to(device)
    #     with torch.no_grad():
    #         outputs = model(**inputs)
    #         pred = outputs.logits.argmax(-1).item()
    #         
    #     all_preds.append(pred)
    #     all_labels.append(label)
    
    print("WARNING: Replace the mock loop with your actual dataset iteration logic.")

    # Calculate confusion matrix
    # labels_list = list(model.config.id2label.values())
    # cm = confusion_matrix(all_labels, all_preds)
    # 
    # plt.figure(figsize=(24, 24))
    # sns.heatmap(cm, annot=False, fmt='d', cmap='Blues', 
    #             xticklabels=labels_list, yticklabels=labels_list)
    # plt.ylabel('Actual Label')
    # plt.xlabel('Predicted Label')
    # plt.title('Confusion Matrix - ViT Food Classification')
    # plt.xticks(rotation=90, fontsize=8)
    # plt.yticks(rotation=0, fontsize=8)
    # plt.tight_layout()
    # plt.savefig('confusion_matrix.png', dpi=300)
    # print("Saved confusion_matrix.png")
    # 
    # print("\nClassification Report:")
    # print(classification_report(all_labels, all_preds, target_names=labels_list))

if __name__ == "__main__":
    main()
