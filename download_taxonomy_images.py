import os
import re
import json
import time
import subprocess
import unicodedata
from PIL import Image

TAXONOMY_FILE = os.path.join("dataset", "taxonomy", "master_taxonomy.json")
OUTPUT_DIR = "taxonomy_images"
METADATA_FILE = os.path.join(OUTPUT_DIR, "metadata.json")

# Custom alias map for better image matching on Unsplash
ALIASES = {
    "Paani Puri": "pani-puri",
    "Kaathi Rolls": "kathi-roll",
    "Pakode": "pakora",
    "Chai": "masala-chai",
    "Chapati": "chapati-roti",
    "Momos": "momo-dumplings",
    "Kulfi": "kulfi-ice-cream",
    "Butter Naan": "naan-bread",
    "Mutton Biryani": "mutton-biryani",
    "Veg Biryani": "vegetable-biryani",
    "Chicken Biryani": "chicken-biryani",
}

def slugify(text):
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode('utf-8')
    text = text.lower().replace('&', 'and')
    text = re.sub(r'[^a-z0-9]+', '-', text).strip('-')
    return text

def extract_food_items(taxonomy_path):
    with open(taxonomy_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    
    items = []
    def _extract(obj):
        if isinstance(obj, list):
            items.extend(obj)
        elif isinstance(obj, dict):
            for k, v in obj.items():
                if k not in ["version", "total_classes"]:
                    _extract(v)
    _extract(data)
    # Deduplicate while preserving case
    seen = set()
    unique = []
    for item in items:
        if item not in seen:
            seen.add(item)
            unique.append(item)
    return sorted(unique)

def search_unsplash_photos(slug):
    url = f"https://unsplash.com/s/photos/{slug}"
    cmd = ["curl.exe", "-s", url]
    res = subprocess.run(cmd, capture_output=True)
    html = res.stdout.decode("utf-8", errors="ignore")
    matches = re.findall(r'https://images\.unsplash\.com/photo-[a-zA-Z0-9\-_]+', html)
    return list(dict.fromkeys(matches))

def download_image(url, out_path):
    # High resolution Unsplash download URL
    dl_url = f"{url}?w=800&auto=format&fit=crop&q=80"
    cmd = ["curl.exe", "-s", "-o", out_path, dl_url]
    subprocess.run(cmd)

def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    items = extract_food_items(TAXONOMY_FILE)
    print(f"============================================================")
    print(f" NutriVision Unsplash Food Taxonomy Image Downloader")
    print(f" Target classes: {len(items)} items")
    print(f" Output folder : {os.path.abspath(OUTPUT_DIR)}")
    print(f"============================================================\n")

    metadata = []
    success_count = 0
    fail_count = 0

    for idx, item in enumerate(items, 1):
        slug = slugify(item)
        clean_name = slug.replace("-", "_")
        filename = f"{clean_name}.jpg"
        filepath = os.path.join(OUTPUT_DIR, filename)

        # Check if already downloaded and valid
        if os.path.exists(filepath) and os.path.getsize(filepath) > 10000:
            try:
                with Image.open(filepath) as im:
                    print(f"[{idx:03d}/{len(items):03d}] [EXISTS] {item} -> {filename} ({im.size[0]}x{im.size[1]})")
                    metadata.append({
                        "food_name": item,
                        "filename": filename,
                        "slug": slug,
                        "filepath": filepath,
                        "width": im.size[0],
                        "height": im.size[1],
                        "size_bytes": os.path.getsize(filepath),
                        "status": "downloaded"
                    })
                    success_count += 1
                    continue
            except Exception:
                pass

        # Search candidates
        search_slugs = []
        if item in ALIASES:
            search_slugs.append(ALIASES[item])
        search_slugs.append(slug)
        search_slugs.append(f"{slug}-food")
        search_slugs.append(f"{slug}-dish")

        matches = []
        used_slug = slug
        for s in search_slugs:
            matches = search_unsplash_photos(s)
            if matches:
                used_slug = s
                break
            time.sleep(0.15)

        if not matches:
            print(f"[{idx:03d}/{len(items):03d}] [NOT FOUND] {item} (tried: {search_slugs})")
            fail_count += 1
            metadata.append({
                "food_name": item,
                "filename": None,
                "slug": slug,
                "status": "not_found"
            })
            continue

        # Download the top match
        top_url = matches[0]
        download_image(top_url, filepath)

        # Verify image integrity
        try:
            with Image.open(filepath) as im:
                w, h = im.size
                fsize = os.path.getsize(filepath)
                if fsize < 10000:
                    raise ValueError(f"Downloaded file too small: {fsize} bytes")
                
                print(f"[{idx:03d}/{len(items):03d}] [OK] {item} -> {filename} ({w}x{h}, {fsize//1024} KB) from {top_url}")
                metadata.append({
                    "food_name": item,
                    "filename": filename,
                    "slug": used_slug,
                    "filepath": filepath,
                    "unsplash_url": top_url,
                    "width": w,
                    "height": h,
                    "size_bytes": fsize,
                    "status": "downloaded"
                })
                success_count += 1
        except Exception as e:
            print(f"[{idx:03d}/{len(items):03d}] [CORRUPT] {item}: {e}")
            if os.path.exists(filepath):
                os.remove(filepath)
            fail_count += 1
            metadata.append({
                "food_name": item,
                "filename": None,
                "slug": slug,
                "status": f"corrupt: {e}"
            })

        # Polite delay to avoid rate limiting
        time.sleep(0.3)

    # Save metadata
    with open(METADATA_FILE, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print(f"\n============================================================")
    print(f" DOWNLOAD SUMMARY")
    print(f" Total taxonomy items : {len(items)}")
    print(f" Successfully downloaded : {success_count}")
    print(f" Failed / Not found      : {fail_count}")
    print(f" Metadata saved to       : {METADATA_FILE}")
    print(f"============================================================")

if __name__ == "__main__":
    main()
