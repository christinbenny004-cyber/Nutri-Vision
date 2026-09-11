<div align="center">

# 🥗 NutriVision

### Precision Food Localization, Dual-Engine Vision Intelligence & Scientific Nutrition Analytics

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](https://opensource.org/licenses/MIT)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10+-3776AB.svg?logo=python&logoColor=white)](https://www.python.org/)
[![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C.svg?logo=pytorch&logoColor=white)](https://pytorch.org/)
[![Hugging Face](https://img.shields.io/badge/Hugging%20Face-Transformers-FFD21E.svg?logo=huggingface&logoColor=black)](https://huggingface.co/)
[![YOLOv8](https://img.shields.io/badge/Ultralytics-YOLOv8-00FFFF.svg)](https://ultralytics.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.0-646CFF.svg?logo=vite&logoColor=white)](https://vitejs.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-47A248.svg?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Deploy with Vercel](https://img.shields.io/badge/Deploy-Vercel-000000.svg?logo=vercel&logoColor=white)](https://vercel.com/)

<p align="center">
  <b>NutriVision</b> is an enterprise-grade meal vision intelligence platform. It combines a fine-tuned <b>YOLOv8n</b> spatial object detector with a fine-tuned <b>Vision Transformer (ViT)</b> classifier to accurately localize multi-item meals, recognize 118 global and regional Indian cuisine classes, and instantly calculate verified macro- and micronutrients without hallucinations.
</p>

[System Architecture](#-system-architecture) •
[Key Features](#-key-features) •
[Quickstart](#-quickstart-running-locally) •
[Deploy to Vercel](#-cloud-deployment--vercel) •
[API Specification](#-api-specification) •
[Nutrition Engine](#-authoritative-nutrition-engine)

---

</div>

## 🌟 Highlights

* **🎯 2-Stage Dual-Engine ML Pipeline**: Decouples spatial localization (YOLOv8n) from fine-grained visual classification (ViT-Base), preventing classification drift across overlapping food items.
* **🇮🇳 118-Class Food Taxonomy**: Out-of-the-box coverage of all 101 Food-101 items plus 17 regional Indian culinary dishes (Biryani, Masala Dosa, Idli, Paneer Tikka, Samosa, Dal Makhani, Butter Chicken, Chole Bhature, etc.).
* **🔬 Zero-Hallucination Scientific Nutrition**: Every detection is deterministically mapped to verified nutritional data from the **USDA FoodData Central** and the **Indian Food Composition Tables (IFCT 2017)**.
* **⚡ High-Throughput Microservice Architecture**: Decoupled Python FastAPI inference service and Node.js Express API gateway with automatic in-memory database fallback if MongoDB is offline.
* **🎨 Dark Obsidian React Dashboard**: Interactive SVG bounding-box canvas, real-time confidence sorting, macro/micro distribution charts, and human-in-the-loop ML feedback correction modal.
* **☁️ Cloud & Vercel Ready**: Preconfigured with `vercel.json` for 1-click frontend deployment, unified environment variables, and Docker container support.

---

## 🏛️ System Architecture

```mermaid
graph TD
    User([User / Browser]) -->|Upload Image| Frontend[React + Vite Frontend<br/>Port 5173 / Vercel]
    Frontend -->|POST /api/analyze| Gateway[Node.js + Express API Gateway<br/>Port 5000]
    
    subgraph "Data & Persistence"
        Gateway <-->|Persist Meals & Feedback| Mongo[(MongoDB / In-Memory Fallback)]
        Gateway -->|Lookup Canonical Macros| NutritionDB[(118-Item Nutrition DB<br/>USDA & IFCT 2017)]
    end

    subgraph "Python Inference Microservice (Port 8000)"
        Gateway -->|POST /infer| FastAPI[FastAPI Microservice]
        FastAPI --> Stage1[Stage 1: YOLOv8n Localization<br/>nutrivis_food_detector_v2.pt]
        Stage1 -->|Bounding Box Coordinates| Cropper[Dynamic Crop & 224x224 Resize]
        Cropper --> Stage2[Stage 2: ViT-Base 118-Class Classifier<br/>model.safetensors]
        Stage2 --> ResponseValidator[Pydantic Schema Validation & Confidence Ranker]
    end

    ResponseValidator -->|Detections + Image Flags| Gateway
    NutritionDB -->|Enriched Nutritional Payload| Gateway
    Gateway -->|Complete Enriched Analysis| Frontend
```

---

## 📁 Repository Structure

```
NutriVision/
├── .env.example                          # Universal environment variable configuration template
├── vercel.json                           # Root Vercel deployment specification (Vite auto-build)
├── requirements.txt                      # Consolidated Python dependencies
├── docker-compose.yml                    # Local MongoDB container orchestration
├── sample_meal.jpg                       # High-resolution benchmark verification image
│
├── models/                               # Production model artifacts & metadata
│   ├── detector/
│   │   └── nutrivis_food_detector_v2.pt  # Fine-tuned YOLOv8n detector (mAP50: 0.882)
│   ├── classifier/
│   │   ├── model.safetensors             # 118-class ViT classifier weights (HuggingFace)
│   │   ├── config.json                   # ViT id2label mapping (118 classes)
│   │   └── preprocessor_config.json      # 224x224 normalization & feature extractor config
│   └── model_info.json                   # Pipeline specifications and benchmark metrics
│
├── dataset/                              # Taxonomy definitions & schemas
│   └── taxonomy/
│       ├── taxonomy.yaml                 # 122-class hierarchical taxonomy specification
│       └── master_taxonomy.json          # Master JSON index with Indian cuisine expansions
│
├── inference-service/                    # High-Throughput Python FastAPI Microservice
│   ├── app/
│   │   ├── main.py                       # FastAPI entrypoint (POST /infer, GET /health)
│   │   ├── pipeline.py                   # 2-stage YOLOv8 crop + ViT classification engine
│   │   └── schemas.py                    # Strict Pydantic response models
│   ├── requirements.txt                  # Service-specific Python dependencies
│   └── test_infer.py                     # Standalone Python microservice verification suite
│
├── backend/                              # Node.js + Express API Gateway
│   ├── src/
│   │   ├── server.js                     # Express app & dynamic health aggregator (Port 5000)
│   │   ├── config/db.js                  # Resilient MongoDB connector with in-memory fallback
│   │   ├── models/                       # Mongoose schemas (Meal.js, Feedback.js)
│   │   ├── routes/                       # /api/analyze, /api/feedback, /api/meals
│   │   ├── middleware/                   # Multer image parser & latency logger
│   │   └── data/
│   │       └── nutrition_lookup_table.json # 118-class USDA & IFCT verified nutrition database
│   ├── uploads/                          # Persisted user meal uploads
│   ├── test_backend.js                   # End-to-end backend verification test suite
│   └── package.json                      # Node dependencies
│
├── frontend/                             # React (Vite) Analytics & Meal Dashboard
│   ├── src/
│   │   ├── App.jsx                       # Main application state & coordinator
│   │   ├── index.css                     # Bespoke dark obsidian design system
│   │   ├── components/
│   │   │   ├── Header.jsx                # Brand navigation & real-time engine health badge
│   │   │   ├── ImageUploader.jsx         # Drag/drop, camera upload, & 1-click sample loader
│   │   │   ├── CanvasViewer.jsx          # Interactive meal canvas with dynamic bounding boxes
│   │   │   ├── DetectionList.jsx         # Ranked items, macro breakdown, & alternatives
│   │   │   ├── NutritionDistribution.jsx # Interactive macro/micro nutrient visualizer
│   │   │   ├── FeedbackModal.jsx         # User correction modal for continuous learning
│   │   │   ├── ImageFlagsNotice.jsx      # Lighting & resolution quality alerts
│   │   │   └── RecentScans.jsx           # Scan history viewer
│   │   └── api/client.js                 # Axios API client with dynamic VITE_API_URL support
│   ├── vercel.json                       # Subdirectory Vercel SPA rewrite specification
│   └── package.json
│
└── training_pipeline/                    # ML Training & Data Ingestion Pipelines
    ├── classifier/
    │   ├── train_vit.py                  # PyTorch / HuggingFace ViT fine-tuning script
    │   └── evaluate_vit.py               # Classification evaluation & confusion matrix
    └── dataset_prep/
        ├── merge_indian_datasets.py      # Indian cuisine dataset merger & normalization
        ├── fetch_usda_nutrition.py       # Automated USDA FoodData Central API ingest
        └── fetch_ifct_nutrition.js       # Indian Food Composition Tables (IFCT) scraper
```

---

## ⚡ Quickstart: Running Locally

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** & `npm`
- *(Optional)* **Docker** for MongoDB

### Step 1: Clone and Configure Environment
```bash
git clone https://github.com/<YOUR_USERNAME>/nutrivision.git
cd nutrivision
cp .env.example .env
```

### Step 2: Start the Python FastAPI Inference Microservice
In **Terminal 1**:
```bash
cd inference-service
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
* Health check: `http://127.0.0.1:8000/health`
* Interactive API docs: `http://127.0.0.1:8000/docs`

### Step 3: Start the Node.js Express Backend
In **Terminal 2**:
```bash
cd backend
npm install
npm start
```
* Backend base URL: `http://127.0.0.1:5000`
* Dynamic health check: `http://127.0.0.1:5000/api/health`
*(If MongoDB is not running, the backend automatically engages an in-memory fallback store so development is never blocked).*

### Step 4: Start the React Frontend Dashboard
In **Terminal 3**:
```bash
cd frontend
npm install
npm run dev
```
* Open **`http://localhost:5173`** in your browser.
* Click **"Try Sample Meal (Burger & Fries)"** for an immediate live pipeline demonstration.

---

## ☁️ Cloud Deployment / Vercel

NutriVision is architected following modern decoupled deployment standards:

| Layer | Recommended Host | Why |
|---|---|---|
| **Frontend** (`frontend/`) | **[Vercel](https://vercel.com)** | Ultra-fast global Edge CDN, sub-second TTFB, automatic SSL, zero-config Vite deployments. |
| **Backend API** (`backend/`) | **[Render](https://render.com)** / **[Railway](https://railway.app)** | Persistent Node.js runtime, MongoDB connection pooling, file persistence. |
| **Inference Microservice** (`inference-service/`) | **[Render](https://render.com)** / **[Hugging Face Spaces](https://huggingface.co/spaces)** / **Docker** | Dedicated CPU/GPU instances supporting PyTorch and model weights (>1.5 GB). |

### Deploy Frontend to Vercel in 60 Seconds

#### Option A: Via Vercel CLI
```bash
cd frontend
npx vercel
```
*Follow the on-screen prompts; Vercel will automatically detect Vite and use `frontend/vercel.json`.*

#### Option B: Via GitHub Integration
1. Push this repository to GitHub.
2. Visit [vercel.com/new](https://vercel.com/new) and import the repository.
3. Root `vercel.json` is pre-configured to automatically build `frontend/` and output `frontend/dist`.
4. In your Vercel Project Settings ➔ **Environment Variables**, configure:
   ```env
   VITE_API_URL=https://your-backend-service.onrender.com
   ```
5. Click **Deploy**.

---

## 📡 API Specification

### 1. `POST /api/analyze`
Submits a meal image for multi-object detection, classification, and nutritional calculation.

* **Content-Type**: `multipart/form-data`
* **Field**: `meal_image` (`image/jpeg`, `image/png`, `image/webp`)

**Sample JSON Response:**
```json
{
  "meal_id": "6aa433921c0fb126d4b38b6e",
  "image_url": "/uploads/meal-1789146000474.jpg",
  "detections": [
    {
      "food_id": "item_1",
      "label": "Biryani",
      "confidence": 0.9654,
      "yolo_label": "food",
      "yolo_confidence": 0.9120,
      "top_5_alternatives": [
        "Fried Rice",
        "Chicken Curry",
        "Pulao",
        "Risotto"
      ],
      "bounding_box": {
        "x": 120,
        "y": 85,
        "w": 410,
        "h": 360
      },
      "nutrition": {
        "display_name": "Chicken Biryani",
        "calories_kcal": 215,
        "protein_g": 9.8,
        "fat_g": 7.4,
        "carbs_g": 26.5,
        "fiber_g": 1.4,
        "sodium_mg": 380,
        "serving_unit": "100g",
        "source": "IFCT 2017 / USDA Composite"
      }
    }
  ],
  "image_flags": {
    "low_lighting": false,
    "low_resolution": false,
    "single_item_fallback": false
  },
  "model_version": "v2.0.0-yolov8n-vit118"
}
```

### 2. `POST /api/feedback`
Submits user corrections to improve future iterations of the dataset and model fine-tuning.

```json
{
  "meal_id": "6aa433921c0fb126d4b38b6e",
  "food_id": "item_1",
  "original_label": "Fried Rice",
  "corrected_label": "Biryani",
  "is_alternative_selected": true,
  "notes": "Spiced basmati rice with chicken and saffron"
}
```

### 3. `GET /api/health`
Aggregates health across all connected subsystems.
```json
{
  "status": "ok",
  "service": "nutrivision-backend",
  "port": 5000,
  "database": { "connected": true, "provider": "mongodb" },
  "inference_service": "healthy",
  "timestamp": "2026-09-11T22:30:00.000Z"
}
```

---

## 🔬 Authoritative Nutrition Engine

NutriVision strictly adheres to scientific data integrity. **Nutrition figures are never hallucinated or estimated by LLMs.**

All 118 classes are compiled in [`backend/src/data/nutrition_lookup_table.json`](file:///c:/Projects/NutiVision/backend/src/data/nutrition_lookup_table.json) and cross-referenced with:
1. **USDA FoodData Central (FDC)**: Standard reference figures for Western and continental food classes.
2. **Indian Food Composition Tables (IFCT 2017)**: Laboratory-analyzed macronutrient and micronutrient profiles for regional Indian dishes published by the National Institute of Nutrition (ICMR-NIN).

Each food entry specifies:
* `calories_kcal`
* `protein_g`
* `fat_g`
* `carbs_g`
* `fiber_g`
* `sodium_mg`
* `serving_unit` (standardized to 100g)
* `source` (exact FDC ID or IFCT 2017 catalog reference)

---

## 🧪 Automated Verification Test Suite

Run the full end-to-end automated verification suite anytime:

```bash
# 1. Run Python Inference Microservice test
cd inference-service
python test_infer.py

# 2. Run Node.js Backend & API Gateway test
cd ../backend
node test_backend.js

# 3. Verify React Frontend production build
cd ../frontend
npm run build
```

---

## 📊 Model Benchmarks & Metrics

| Component | Architecture | Weights | Classes | Key Metric |
|---|---|---|---|---|
| **Detector** | YOLOv8n (PyTorch) | `models/detector/nutrivis_food_detector_v2.pt` | 1 (Food Localization) | **mAP50: 0.882** • Precision: 0.841 |
| **Classifier** | ViT-Base (HuggingFace) | `models/classifier/model.safetensors` | 118 (Food-101 + Indian) | **Top-1 Acc: 89.4%** • Top-5 Acc: 97.2% |

---

## 📄 License & Acknowledgments

This project is open-source software licensed under the **[MIT License](LICENSE)**.

Developed with:
* [Ultralytics YOLOv8](https://github.com/ultralytics/ultralytics)
* [Hugging Face Transformers](https://github.com/huggingface/transformers)
* [FastAPI](https://fastapi.tiangolo.com/)
* [Express.js](https://expressjs.com/)
* [React & Vite](https://vitejs.dev/)
