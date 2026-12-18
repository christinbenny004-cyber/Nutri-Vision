import os
import json
import time
import requests
from pathlib import Path
from tqdm import tqdm

# --- CONFIGURATION ---
USDA_API_KEY = os.getenv("USDA_API_KEY", "").strip()
if not USDA_API_KEY:
    raise RuntimeError("USDA_API_KEY environment variable is required. Set it in .env before running.")
BASE_DIR = Path(__file__).resolve().parent.parent.parent
CONFIG_PATH = BASE_DIR / "models" / "classifier" / "config.json"
OUTPUT_PATH = BASE_DIR / "backend" / "src" / "data" / "nutrition_lookup_table.json"

USDA_SEARCH_URL = "https://api.nal.usda.gov/fdc/v1/foods/search"

# Nutrient IDs used by USDA FoodData Central
NUTRIENT_IDS = {
    "Energy": 1008,          # kcal
    "Protein": 1003,         # g
    "Fat": 1004,             # Total lipid (fat) g
    "Carbohydrate": 1005     # Carbohydrate, by difference g
}

def load_base_classes():
    if not CONFIG_PATH.exists():
        print(f"Error: Could not find model config at {CONFIG_PATH}")
        return []
    with open(CONFIG_PATH, 'r') as f:
        config = json.load(f)
    return list(config.get("label2id", {}).keys())

def clean_label(label):
    return label.replace("_", " ").title()

def fetch_nutrition_for_food(food_name):
    params = {
        "api_key": USDA_API_KEY,
        "query": food_name,
        "pageSize": 1,         # We only want the top result
        "dataType": "Foundation,SR Legacy,Survey (FNDDS)", # Highly verified data sources
        "requireAllWords": "true"
    }
    
    try:
        response = requests.get(USDA_SEARCH_URL, params=params)
        response.raise_for_status()
        data = response.json()
        
        if "foods" not in data or len(data["foods"]) == 0:
            # Fallback: try removing 'requireAllWords' if first attempt fails
            params["requireAllWords"] = "false"
            response = requests.get(USDA_SEARCH_URL, params=params)
            data = response.json()
            
            if "foods" not in data or len(data["foods"]) == 0:
                return None
            
        top_food = data["foods"][0]
        fdc_id = top_food.get("fdcId")
        nutrients_list = top_food.get("foodNutrients", [])
        
        # Extract desired nutrients
        extracted = {
            "calories_kcal": 0,
            "protein_g": 0,
            "fat_g": 0,
            "carbs_g": 0,
            "source": f"USDA FDC {fdc_id}"
        }
        
        for n in nutrients_list:
            nid = n.get("nutrientId")
            val = n.get("value", 0)
            if nid == NUTRIENT_IDS["Energy"]:
                extracted["calories_kcal"] = val
            elif nid == NUTRIENT_IDS["Protein"]:
                extracted["protein_g"] = val
            elif nid == NUTRIENT_IDS["Fat"]:
                extracted["fat_g"] = val
            elif nid == NUTRIENT_IDS["Carbohydrate"]:
                extracted["carbs_g"] = val
                
        return extracted
    except Exception as e:
        print(f"\nError fetching {food_name}: {e}")
        return None

def main():
    print(f"Starting USDA FDC fetching using API Key: {USDA_API_KEY[:5]}***")
    classes = load_base_classes()
    print(f"Found {len(classes)} base Food-101 classes to process.")
    
    table = {
        "_NOTICE": "NUTRITION LOOKUP TABLE (USDA)",
        "_COMMENT": "Auto-generated from USDA FDC API. All values per 100g.",
        "items": {}
    }
    
    missing_classes = []
    
    # Process each class
    for cls in tqdm(classes, desc="Fetching USDA data"):
        clean_name = clean_label(cls)
        data = fetch_nutrition_for_food(clean_name)
        
        if data:
            table["items"][cls] = {
                "display_name": clean_name,
                "calories_kcal": data["calories_kcal"],
                "protein_g": data["protein_g"],
                "fat_g": data["fat_g"],
                "carbs_g": data["carbs_g"],
                "serving_unit": "100g",
                "source": data["source"]
            }
        else:
            missing_classes.append(cls)
            table["items"][cls] = {
                "display_name": clean_name,
                "calories_kcal": 0,
                "protein_g": 0,
                "fat_g": 0,
                "carbs_g": 0,
                "serving_unit": "100g",
                "source": "USDA-Missing"
            }
            
        # Rate limit protection (USDA recommends not exceeding 3600 requests / hour)
        time.sleep(0.5) 
        
    with open(OUTPUT_PATH, 'w') as f:
        json.dump(table, f, indent=2)
        
    print("\n--- FETCH COMPLETE ---")
    print(f"Successfully fetched: {len(classes) - len(missing_classes)}")
    print(f"Missing/No matches: {len(missing_classes)}")
    if missing_classes:
        print("Missing classes list:")
        for m in missing_classes:
            print(f"  - {m}")
            
    print(f"\nSaved USDA seed data to: {OUTPUT_PATH}")
    print("Next step: Update fetch_ifct_nutrition.js to use this new seed instead of TODO_nutrition_seed.json")

if __name__ == "__main__":
    main()
