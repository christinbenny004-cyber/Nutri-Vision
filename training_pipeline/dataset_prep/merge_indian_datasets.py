import os
import json
import yaml
from datasets import load_dataset
from pathlib import Path

# Base paths
BASE_DIR = Path(__file__).resolve().parent.parent.parent
TAXONOMY_DIR = BASE_DIR / "dataset" / "taxonomy"
TAXONOMY_DIR.mkdir(parents=True, exist_ok=True)
CONFIG_PATH = BASE_DIR / "models" / "classifier" / "config.json"
OUTPUT_YAML = TAXONOMY_DIR / "taxonomy.yaml"

def load_base_classes():
    """Load the original 101 Food-101 classes from the ViT config."""
    if not CONFIG_PATH.exists():
        print(f"Warning: {CONFIG_PATH} not found. Using an empty base list.")
        return []
    
    with open(CONFIG_PATH, 'r') as f:
        config = json.load(f)
    
    # Extract the string labels
    labels = list(config.get("label2id", {}).keys())
    return labels

def normalize_label(label):
    """Normalize label strings to lowercase with underscores."""
    return str(label).strip().lower().replace(" ", "_").replace("-", "_")

def fetch_and_merge_indian_datasets():
    print("Fetching Indian food datasets from Hugging Face...")
    
    # Dataset 1: rajistics/indian_food_images
    print("Loading rajistics/indian_food_images...")
    try:
        ds1 = load_dataset("rajistics/indian_food_images", split="train")
        # In this dataset, the label is usually in the 'label' or 'image' path.
        # Assuming there's a feature for labels, or extracting from dataset features.
        # We'll extract unique labels safely.
        if "label" in ds1.features:
            labels1 = ds1.features["label"].names
        else:
            # Fallback if names aren't in features
            labels1 = list(set([normalize_label(item['label']) for item in ds1 if 'label' in item]))
    except Exception as e:
        print(f"Error loading ds1: {e}")
        labels1 = []

    # Dataset 2: SKSKCulinaryAI/Indian_Food_Images_Dataset
    print("Loading SKSKCulinaryAI/Indian_Food_Images_Dataset...")
    try:
        ds2 = load_dataset("SKSKCulinaryAI/Indian_Food_Images_Dataset", split="train")
        if "label" in ds2.features:
            labels2 = ds2.features["label"].names
        else:
            labels2 = list(set([normalize_label(item['label']) for item in ds2 if 'label' in item]))
    except Exception as e:
        print(f"Error loading ds2: {e}")
        labels2 = []

    # Normalize and deduplicate
    norm_labels1 = set(normalize_label(l) for l in labels1)
    norm_labels2 = set(normalize_label(l) for l in labels2)
    
    indian_classes = norm_labels1.union(norm_labels2)
    print(f"Found {len(indian_classes)} unique Indian food classes.")
    return list(indian_classes)

def generate_taxonomy():
    base_classes = load_base_classes()
    print(f"Loaded {len(base_classes)} base Food-101 classes.")
    
    indian_classes = fetch_and_merge_indian_datasets()
    
    # Deduplicate against base classes (e.g. "samosa" is already in Food-101!)
    base_set = set(base_classes)
    new_indian_classes = [c for c in indian_classes if c not in base_set]
    print(f"Adding {len(new_indian_classes)} strictly new classes.")
    
    # Construct taxonomy dictionary
    taxonomy = {
        "base_food_101": base_classes,
        "indian_expansion": new_indian_classes
    }
    
    # Write to YAML
    with open(OUTPUT_YAML, 'w') as f:
        yaml.dump(taxonomy, f, default_flow_style=False, sort_keys=False)
        
    print(f"Taxonomy successfully written to {OUTPUT_YAML}")
    print(f"Total taxonomy size: {len(base_classes) + len(new_indian_classes)} classes.")

if __name__ == "__main__":
    # Required pip packages for this script:
    # pip install datasets pyyaml
    generate_taxonomy()
