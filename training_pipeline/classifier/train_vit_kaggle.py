# Kaggle Training Script for ViT Fine-tuning
# Environment: Requires GPU (e.g. T4x2), pip install transformers datasets evaluate

import os
import yaml
import torch
import numpy as np
from datasets import load_dataset
from transformers import (
    AutoImageProcessor,
    AutoModelForImageClassification,
    TrainingArguments,
    Trainer
)
import evaluate

# --- CONFIGURATION ---
MODEL_NAME = "nateraw/food"
DATASET_DIR = "/kaggle/input/nutrivision-combined-food-dataset" # Update with actual Kaggle path
TAXONOMY_PATH = "/kaggle/input/nutrivision-taxonomy/taxonomy.yaml" # Upload taxonomy.yaml to Kaggle
OUTPUT_DIR = "/kaggle/working/vit-food-expanded"

def load_taxonomy():
    with open(TAXONOMY_PATH, 'r') as f:
        taxonomy = yaml.safe_load(f)
    # Combine base 101 and new Indian classes
    all_classes = taxonomy['base_food_101'] + taxonomy['indian_expansion']
    label2id = {label: str(i) for i, label in enumerate(all_classes)}
    id2label = {str(i): label for i, label in enumerate(all_classes)}
    return label2id, id2label, len(all_classes)

def main():
    print("Loading taxonomy and setting up classes...")
    label2id, id2label, num_classes = load_taxonomy()
    print(f"Total classes to train: {num_classes}")

    print("Loading preprocessor and model backbone...")
    image_processor = AutoImageProcessor.from_pretrained(MODEL_NAME)
    
    # Load model but replace the classification head for the new number of classes
    model = AutoModelForImageClassification.from_pretrained(
        MODEL_NAME,
        num_labels=num_classes,
        id2label=id2label,
        label2id=label2id,
        ignore_mismatched_sizes=True # Crucial: drops the old 101-class head, initializes a new N-class head
    )

    # Freeze the backbone initially (Head-only fine-tuning)
    print("Freezing the ViT backbone...")
    for param in model.vit.parameters():
        param.requires_grad = False
        
    # TODO: Load and preprocess your combined Hugging Face dataset here
    # dataset = load_dataset("imagefolder", data_dir=DATASET_DIR)
    # def transforms(examples):
    #     examples["pixel_values"] = [image_processor(img.convert("RGB"), return_tensors="pt")["pixel_values"][0] for img in examples["image"]]
    #     return examples
    # dataset = dataset.map(transforms, batched=True)
    print("WARNING: Dataset loading logic must be plugged in here based on your exact Kaggle dataset format.")
    
    metric = evaluate.load("accuracy")
    def compute_metrics(eval_pred):
        predictions, labels = eval_pred
        predictions = np.argmax(predictions, axis=1)
        return metric.compute(predictions=predictions, references=labels)

    # --- TRAINING ARGUMENTS ---
    training_args = TrainingArguments(
        output_dir=OUTPUT_DIR,
        remove_unused_columns=False,
        evaluation_strategy="epoch",
        save_strategy="epoch",
        learning_rate=5e-4, # Higher LR for training the new head
        per_device_train_batch_size=32,
        gradient_accumulation_steps=4,
        per_device_eval_batch_size=32,
        num_train_epochs=5,
        warmup_ratio=0.1, # Warmup schedule
        logging_steps=10,
        load_best_model_at_end=True,
        metric_for_best_model="accuracy",
        fp16=True, # Mixed precision
        label_smoothing_factor=0.1, # Label smoothing to prevent overconfidence
    )

    trainer = Trainer(
        model=model,
        args=training_args,
        # train_dataset=dataset["train"],
        # eval_dataset=dataset["validation"],
        compute_metrics=compute_metrics,
    )

    print("Starting Head-Only Training...")
    # trainer.train()
    
    # Example of progressive unfreezing (uncomment when ready)
    # print("Unfreezing backbone for full fine-tuning...")
    # for param in model.vit.parameters():
    #     param.requires_grad = True
    # trainer.args.learning_rate = 5e-5 # Lower LR for backbone
    # trainer.train()

    print(f"Model saved to {OUTPUT_DIR}")
    # trainer.save_model(OUTPUT_DIR)

if __name__ == "__main__":
    main()
