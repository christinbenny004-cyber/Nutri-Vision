# Copy-Paste Augmentation Script for YOLO Multi-Item Training
# Generates synthetic multi-food plate images to improve YOLO overlapping detection.

import os
import cv2
import random
import numpy as np
from pathlib import Path
from tqdm import tqdm

# Configuration
BG_DIR = Path("/kaggle/input/empty-plates")        # Directory of empty plate/table backgrounds
FG_DIR = Path("/kaggle/input/single-food-items")     # Directory of segmented single foods
OUTPUT_IMAGES_DIR = Path("/kaggle/working/synthetic_data/images")
OUTPUT_LABELS_DIR = Path("/kaggle/working/synthetic_data/labels")

NUM_SYNTHETIC_IMAGES = 1000
ITEMS_PER_IMAGE_RANGE = (2, 5) # Number of items to paste per image

def create_dirs():
    OUTPUT_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_LABELS_DIR.mkdir(parents=True, exist_ok=True)

def random_scale(img, min_scale=0.3, max_scale=0.7):
    scale = random.uniform(min_scale, max_scale)
    new_w = int(img.shape[1] * scale)
    new_h = int(img.shape[0] * scale)
    return cv2.resize(img, (new_w, new_h))

def paste_with_mask(bg, fg, x, y):
    """Pastes foreground with optional alpha channel onto background."""
    if fg.ndim == 2:
        fg = cv2.cvtColor(fg, cv2.COLOR_GRAY2BGR)
    if fg.shape[2] == 4:
        alpha_s = fg[:, :, 3] / 255.0
        alpha_l = 1.0 - alpha_s
        for c in range(0, 3):
            bg[y:y+fg.shape[0], x:x+fg.shape[1], c] = (alpha_s * fg[:, :, c] +
                                                       alpha_l * bg[y:y+fg.shape[0], x:x+fg.shape[1], c])
    else:
        bg[y:y+fg.shape[0], x:x+fg.shape[1]] = fg
    return bg

def generate_synthetic_image(bg_paths, fg_paths, image_id):
    bg_path = random.choice(bg_paths)
    bg = cv2.imread(str(bg_path))
    if bg is None: return
    
    bg_h, bg_w = bg.shape[:2]
    
    num_items = random.randint(*ITEMS_PER_IMAGE_RANGE)
    labels = []
    
    for _ in range(num_items):
        fg_path = random.choice(fg_paths)
        # Ideally, fg image should be a PNG with an alpha channel isolating the food
        fg = cv2.imread(str(fg_path), cv2.IMREAD_UNCHANGED)
        if fg is None: continue
        
        fg = random_scale(fg)
        fg_h, fg_w = fg.shape[:2]
        
        # Ensure it fits
        if fg_w >= bg_w or fg_h >= bg_h: continue
        
        x = random.randint(0, bg_w - fg_w)
        y = random.randint(0, bg_h - fg_h)
        
        bg = paste_with_mask(bg, fg, x, y)
        
        # YOLO bounding box format (class x_center y_center width height)
        # Assuming single class "0" for all food
        x_center = (x + fg_w / 2.0) / bg_w
        y_center = (y + fg_h / 2.0) / bg_h
        w_norm = fg_w / bg_w
        h_norm = fg_h / bg_h
        labels.append(f"0 {x_center:.6f} {y_center:.6f} {w_norm:.6f} {h_norm:.6f}\n")
        
    out_img_path = OUTPUT_IMAGES_DIR / f"synth_{image_id}.jpg"
    out_lbl_path = OUTPUT_LABELS_DIR / f"synth_{image_id}.txt"
    
    cv2.imwrite(str(out_img_path), bg)
    with open(out_lbl_path, "w") as f:
        f.writelines(labels)

def main():
    print("Initializing Copy-Paste Augmentation...")
    create_dirs()
    
    if not BG_DIR.exists() or not FG_DIR.exists():
        print("WARNING: Input directories not found. Update Kaggle input paths before running.")
        return
        
    bg_paths = list(BG_DIR.glob("*.jpg")) + list(BG_DIR.glob("*.png"))
    fg_paths = list(FG_DIR.glob("*.png")) # Prefer PNGs with alpha masks
    
    if not bg_paths or not fg_paths:
        print("WARNING: No images found in input directories.")
        return

    print(f"Generating {NUM_SYNTHETIC_IMAGES} synthetic images...")
    for i in tqdm(range(NUM_SYNTHETIC_IMAGES)):
        generate_synthetic_image(bg_paths, fg_paths, i)
        
    print(f"Successfully generated synthetic dataset at {OUTPUT_IMAGES_DIR}")

if __name__ == "__main__":
    main()
