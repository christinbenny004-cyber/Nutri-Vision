# NutriVision Multi-Dataset Food Pipeline

This directory manages the data sourcing, taxonomy mapping, and preprocessing required to expand the NutriVision ViT classifier and YOLO segmentation model to cover diverse global cuisines.

## 1. Primary Datasets for Integration

To expand beyond the initial 101 classes of Food-101, we will evaluate and map the following datasets into a unified taxonomy:

### 1.1 Classification Datasets
- **Food-101**: Baseline western fast food and staples (101 classes).
- **FoodSeg103**: Ingredient-level segmentation and classification, useful for both ViT and YOLO-seg.
- **UECFood256**: 256 classes of predominantly Japanese and Asian dishes.
- **VireoFood-172**: 172 classes of Chinese cuisine.
- **ISIA Food-500** (Optional/Future): 500 diverse global classes.
- **Indian Food Image Datasets**: (e.g., from Kaggle) to cover sub-continental cuisine.

### 1.2 Segmentation Datasets
- **FoodSeg103**: Primary target for training the YOLO instance segmentation model due to its high-quality polygon masks.

## 2. Directory Structure

- `taxonomy/`: Contains the master hierarchical taxonomy definitions (`master_taxonomy.json`) and scripts to analyze class overlap.
- `mappings/`: Contains JSON files mapping original dataset labels to the unified canonical labels defined in the master taxonomy.
- `preprocessing/`: Scripts for duplicate removal, image validation (corrupted, low-res), and class balancing.
- `validation/`: The held-out E2E evaluation dataset containing challenging multi-food, multi-cuisine plated meals.

## 3. Integration Strategy & Quality Control

### Taxonomy Mapping
1. Extract all original labels from target datasets.
2. Identify exact synonyms and map to a canonical name (e.g., "Sushi" vs "sushi_roll").
3. Map hierarchical differences (e.g., "Japanese Pizza" $\rightarrow$ "Pizza" or keep separate based on visual distinctness).

### Quality Control Pipeline
- **Duplicate Removal**: Hash-based or embedding-based deduplication to prevent identical images from appearing across training datasets.
- **Leakage Prevention**: Ensure no overlap between the combined training sets and the `validation/` set.
- **Class Balancing**: Use weighted sampling during ViT training to ensure that the 100,000 images of Food-101 do not drown out a 5,000 image Indian food dataset.
