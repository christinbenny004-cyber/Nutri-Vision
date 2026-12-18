<div align="center">

# 🥗 NutriVision

### Precision Food Localization, Dual-Engine Vision Intelligence & Hybrid RAG Nutrition Analytics

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](https://opensource.org/licenses/MIT)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10+-3776AB.svg?logo=python&logoColor=white)](https://www.python.org/)
[![PyTorch](https://img.shields.io/badge/PyTorch-EE4C2C.svg?logo=pytorch&logoColor=white)](https://pytorch.org/)
[![Hugging Face](https://img.shields.io/badge/Hugging%20Face-Transformers-FFD21E.svg?logo=huggingface&logoColor=black)](https://huggingface.co/)
[![YOLOv8](https://img.shields.io/badge/Ultralytics-YOLOv8-00FFFF.svg)](https://ultralytics.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF.svg?logo=vite&logoColor=white)](https://vitejs.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-47A248.svg?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Deploy with Vercel](https://img.shields.io/badge/Deploy-Vercel-000000.svg?logo=vercel&logoColor=white)](https://vercel.com/)

<p align="center">
  <b>NutriVision</b> is an end-to-end meal vision intelligence platform. It combines a fine-tuned <b>YOLOv8n</b> spatial object detector, a fine-tuned <b>Vision Transformer (ViT)</b> 118-class classifier, and a <b>Hybrid RAG Nutrition Engine</b> (exact alias lookup + FAISS dense / BM25 sparse retrieval) to localize multi-item meals and return verified USDA &amp; IFCT 2017 nutrition profiles with zero hallucinated macros.
</p>

[System Architecture](#-system-architecture) •
[Highlights](#-highlights) •
[Quickstart](#-quickstart-running-locally) •
[Deploy to Vercel](#-cloud-deployment--vercel) •
[API Specification](#-api-specification) •
[Nutrition Engine](#-authoritative-nutrition-engine) •
[Testing](#-automated-verification-test-suite)

---

</div>

## 🌟 Highlights

* **🎯 2-Stage Dual-Engine ML Pipeline**: Decouples spatial localization (YOLOv8n) from fine-grained visual classification (ViT-Base) behind injectable `DetectorAdapter` / `ClassifierAdapter` / `VlmFallback` seams.
* **🇮🇳 118-Class Vision Taxonomy + Regional Nutrition Corpus**: Covers all 101 Food-101 classes plus 17 regional Indian dishes (Butter Naan, Masala Dosa, Idli, Samosa, Dal Makhani, Chole Bhature, Kadai Paneer, Pav Bhaji, Momos, Chapati, Chai, etc.), paired with a verified 120+ item USDA & IFCT 2017 nutrition corpus (including Biryani variants).
* **🔬 Zero-Hallucination Hybrid RAG Nutrition Engine**: Tier 1 exact normalized key/alias matching, Tier 2 hybrid dense (FAISS / NumPy via shared `TextEncoder`) + sparse (BM25Okapi) retrieval, and Tier 3 deterministic (or optional Gemini) grounded summary synthesis. Numeric macros always come verbatim from cited sources or return `null` with `needs_review: true`.
* **⚡ Deep Modular Microservice Architecture**:
  * **Backend (`backend/`)**: Express gateway with a single persistence seam (`mealStore`: MongoDB or bounded in-memory adapter), unified `inferenceClient` seam (health, multipart inference, unknown filtering, RAG + static fallback, structured `503` error handling), and hardened MIME-safe uploads (`nosniff`).
  * **Inference Service (`inference-service/`)**: FastAPI microservice (`POST /infer`, `POST /extract-food-details`, `GET /health`) with lazy model loading, safe non-pickle TF-IDF fallback, and Docker support.
  * **Frontend (`frontend/`)**: Cream/Olive/Lavender React + Vite dashboard backed by a pure `mealSession` state & projection module, interactive bounding-box canvas, Atwater macro visualizer, scan history, and human-in-the-loop correction modal.

---

## 🏛️ System Architecture

```mermaid
graph TD
    User([User / Browser]) -->|Upload Meal Photo| Frontend[React + Vite Frontend<br/>mealSession · CanvasViewer · NutrientDistribution]
    Frontend -->|POST /api/analyze · /api/feedback · /api/meals| Gateway[Node.js + Express API Gateway<br/>Port 5000]

    subgraph "Backend Seams"
        Gateway --> MealStore[mealStore Seam<br/>MongoMealAdapter / InMemoryMealAdapter]
        Gateway --> InfClient[inferenceClient Seam<br/>URL · Unknown Filter · Static Fallback]
        InfClient -.->|Offline Fallback| StaticTable[(nutrition_lookup_table.json<br/>USDA & IFCT 2017)]
    end

    subgraph "Python Inference & RAG Microservice (Port 8000)"
        InfClient -->|POST /infer| FastAPI[FastAPI Microservice]
        InfClient -->|POST /extract-food-details| FastAPI
        FastAPI --> Pipeline[NutriVisionPipeline<br/>YOLOv8n Detector + ViT-Base Classifier]
        FastAPI --> RAG[FoodDetailsExtractor<br/>Exact Alias + FAISS/BM25 Hybrid + SummaryAdapter]
        RAG --> Corpus[(RAG Index<br/>corpus.json · faiss.index · embeddings.npy)]
    end

    MealStore <--> Mongo[(MongoDB / In-Memory)]
    Gateway -->|Normalized Enriched Meal| Frontend
```

---

## 📁 Repository Structure

```
NutiVision/
├── .env.example                            # Environment variable configuration template
├── vercel.json                             # Root Vercel deployment specification (Vite auto-build)
├── requirements.txt                        # Consolidated Python dependencies
├── docker-compose.yml                      # Local MongoDB + inference-service orchestration
├── sample_meal.jpg                         # Sample verification image
│
├── models/                                 # Production model artifacts & metadata
│   ├── detector/
│   │   └── nutrivis_food_detector_v2.pt    # Fine-tuned YOLOv8n detector (mAP50: 0.882)
│   ├── classifier/
│   │   ├── model.safetensors               # 118-class ViT classifier weights (HuggingFace)
│   │   ├── config.json                     # ViT id2label mapping (118 classes)
│   │   └── preprocessor_config.json        # 224x224 normalization & feature extractor config
│   └── model_info.json                     # Pipeline specifications and benchmark metrics
│
├── dataset/                                # Taxonomy definitions
│   ├── README.md
│   └── taxonomy/
│       ├── taxonomy.yaml                   # Hierarchical food taxonomy specification
│       └── master_taxonomy.json            # Master JSON index with cuisine/category metadata
│
├── inference-service/                      # Python FastAPI Inference & Hybrid RAG Service
│   ├── Dockerfile                          # Container image for inference + RAG
│   ├── .dockerignore
│   ├── app/
│   │   ├── main.py                         # FastAPI create_app() (POST /infer, /extract-food-details, GET /health)
│   │   ├── pipeline.py                     # NutriVisionPipeline + lazy YOLO/ViT adapters
│   │   ├── schemas.py                      # Strict Pydantic request/response models
│   │   └── rag/
│   │       ├── encoders.py                 # Shared TextEncoder seam (SentenceTransformer / TF-IDF)
│   │       ├── ingest.py                   # Corpus & FAISS/NumPy index builder
│   │       ├── retriever.py                # Tier 1 exact + Tier 2 hybrid FAISS/BM25 retriever
│   │       ├── extractor.py                # Grounded FoodDetailsExtractor + SummaryAdapter seam
│   │       └── index/                      # Prebuilt corpus.json, faiss.index, embeddings.npy, metadata.json
│   ├── requirements.txt                    # Service-specific Python dependencies
│   ├── test_infer.py                       # Standalone vision pipeline smoke test
│   ├── test_rag.py                         # Hybrid RAG integration & zero-hallucination suite
│   └── tests/                              # Seam unit tests (test_rag_seams.py, test_pipeline_seam.py)
│
├── backend/                                # Node.js + Express API Gateway
│   ├── src/
│   │   ├── app.js                          # Express app factory createApp({ mealStore, inferenceClient })
│   │   ├── server.js                       # Entrypoint loading .env, DB adapter selection, HTTP listener
│   │   ├── config/db.js                    # MongoDB connector with live readyState status
│   │   ├── models/                         # Mongoose schemas (Meal.js, Feedback.js)
│   │   ├── services/
│   │   │   ├── mealStore.js                # Persistence seam (Mongo & bounded In-Memory adapters)
│   │   │   ├── inferenceClient.js          # Inference & nutrition client seam + 503 error handling
│   │   │   └── foodDetails.js              # Back-compat nutrition helper export
│   │   ├── routes/                         # Route factories: analyze.js, feedback.js, meals.js
│   │   ├── middleware/                     # MIME-safe Multer upload & request latency logger
│   │   └── data/
│   │       └── nutrition_lookup_table.json # Verified USDA & IFCT 2017 nutrition table
│   ├── tests/                              # Node built-in test suite (mealStore, inferenceClient, app)
│   ├── test_backend.js                     # Live end-to-end backend smoke script
│   └── package.json
│
├── frontend/                               # React (Vite) Analytics & Meal Dashboard
│   ├── src/
│   │   ├── App.jsx                         # Main application coordinator
│   │   ├── index.css                       # Cream/Olive/Lavender/Lime design system
│   │   ├── state/
│   │   │   └── mealSession.js              # Pure meal normalization, filtering, macro & patch module
│   │   ├── api/client.js                   # Axios API client with dynamic VITE_API_URL support
│   │   └── components/
│   │       ├── Header.jsx                  # Brand navigation & real-time engine health badge
│   │       ├── ImageUploader.jsx           # Drag/drop upload (up to 15MB) & 1-click sample loader
│   │       ├── CanvasViewer.jsx            # Interactive meal canvas with bounding boxes
│   │       ├── DetectionList.jsx           # Ranked items, RAG badges, citations & alternatives
│   │       ├── NutrientDistribution.jsx    # Item / Total Meal Atwater macro visualizer
│   │       ├── NutritionNotice.jsx         # Data provenance & verification notice banner
│   │       ├── FeedbackModal.jsx           # User label correction modal
│   │       └── RecentScans.jsx             # Persisted meal scan history viewer
│   ├── tests/
│   │   └── mealSession.test.js             # Frontend mealSession unit tests
│   ├── vercel.json                         # Subdirectory Vercel SPA rewrite specification
│   └── package.json
│
└── training_pipeline/                      # ML Training & Data Ingestion Pipelines
    ├── classifier/
    │   ├── train_vit_kaggle.py             # HuggingFace ViT fine-tuning template
    │   ├── evaluate_vit.py                 # Classification evaluation script
    │   └── vit_finetuning_kaggle.ipynb
    ├── detector/
    │   ├── copy_paste_augmentation.py      # Synthetic multi-item plate augmentation
    │   ├── evaluate_multi_item.py          # Multi-item detector evaluation
    │   ├── sweep_nms_iou.py                # NMS IoU threshold sweep
    │   ├── yolo_single_class.yaml
    │   └── yolo_multi_item_kaggle.ipynb
    └── dataset_prep/
        ├── merge_indian_datasets.py        # Indian cuisine dataset merger & normalization
        ├── fetch_usda_nutrition.py         # USDA FoodData Central API ingest (uses USDA_API_KEY env)
        └── fetch_ifct_nutrition.js         # Indian Food Composition Tables (IFCT) ingest
```

---

## ⚡ Quickstart: Running Locally

### Prerequisites
- **Python 3.10+**
- **Node.js 20+** & `npm`
- *(Optional)* **Docker** for MongoDB or containerized `inference-service`

### Step 1: Clone and Configure Environment
```bash
git clone https://github.com/christinbenny004-cyber/Nutri-Vision.git
cd Nutri-Vision
cp .env.example .env
```
*(Backend automatically loads `backend/.env` first and falls back to repo-root `.env`.)*

### Step 2: Start the Python FastAPI Inference & RAG Microservice
In **Terminal 1**:
```bash
cd inference-service
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
* Health check: `http://127.0.0.1:8000/health` (reports `healthy` when both vision models and RAG index are loaded, or `degraded` otherwise)
* Interactive API docs: `http://127.0.0.1:8000/docs`

*(Or run via Docker Compose: `docker compose up --build`)*

### Step 3: Start the Node.js Express Backend
In **Terminal 2**:
```bash
cd backend
npm install
npm start
```
* Backend base URL: `http://127.0.0.1:5000`
* Aggregated health check: `http://127.0.0.1:5000/api/health`
*(If MongoDB is offline, the backend automatically uses the bounded in-memory `mealStore` adapter.)*

### Step 4: Start the React Frontend Dashboard
In **Terminal 3**:
```bash
cd frontend
npm install
npm run dev
```
* Open **`http://localhost:5173`** in your browser.
* Click **"Try Sample Meal"** for an immediate pipeline demonstration.

---

## ☁️ Cloud Deployment / Vercel

| Layer | Recommended Host | Why |
|---|---|---|
| **Frontend** (`frontend/`) | **[Vercel](https://vercel.com)** | Global Edge CDN, automatic SSL, zero-config Vite builds via `vercel.json`. |
| **Backend API** (`backend/`) | **[Render](https://render.com)** / **[Railway](https://railway.app)** | Persistent Node.js runtime, MongoDB pooling, upload serving. |
| **Inference Microservice** (`inference-service/`) | **[Render](https://render.com)** / **[Hugging Face Spaces](https://huggingface.co/spaces)** / **Docker** | Dedicated CPU/GPU container using `inference-service/Dockerfile`. |

Set `VITE_API_URL=https://your-backend-service.onrender.com` in your Vercel project settings and deploy.

---

## 📡 API Specification

### 1. `POST /api/analyze` (Backend Gateway)
Submits a meal image for multi-object detection, ViT classification, and Hybrid RAG nutrition enrichment.

* **Content-Type**: `multipart/form-data`
* **Field**: `meal_image` or `image` (`image/jpeg`, `image/png`, `image/webp`, max **15 MB**)
* **Errors**: `400` on missing/unsupported file; `503` if the Python inference service is unreachable or models are not loaded (uploaded file is cleaned up automatically).

**Sample JSON Response:**
```json
{
  "meal_id": "6aa433921c0fb126d4b38b6e",
  "image_url": "/uploads/meal-1789146000474.jpg",
  "detections": [
    {
      "food_id": "item_1",
      "label": "Butter Naan",
      "confidence": 0.9654,
      "yolo_label": "food",
      "yolo_confidence": 0.9120,
      "top_5_alternatives": ["Chapati", "Garlic Bread", "Flatbread", "Pita"],
      "bounding_box": { "x": 120, "y": 85, "w": 410, "h": 360 },
      "nutrition": {
        "display_name": "Butter Naan",
        "calories_kcal": 310.0,
        "protein_g": 8.0,
        "fat_g": 9.0,
        "carbs_g": 48.0,
        "fiber_g": null,
        "sodium_mg": null,
        "serving_unit": "100g",
        "source": "IFCT 2017",
        "cuisine": "Indian",
        "category": "Breads",
        "summary": "Verified nutrition profile for Butter Naan (Indian — Breads), per 100g from IFCT 2017.",
        "retrieval_method": "exact",
        "retrieval_score": 1.0,
        "citations": [{ "source": "IFCT 2017", "id_or_ref": "butter_naan", "matched_label": "Butter Naan" }],
        "needs_review": false
      }
    }
  ],
  "image_flags": {
    "low_lighting": false,
    "low_resolution": false,
    "single_item_fallback": false
  },
  "model_version": "v0.4.0-detection+classification+rag",
  "nutrition_database_status": "rag_enabled_usda_ifct"
}
```

### 2. `POST /api/feedback` (Backend Gateway)
Records a user label correction, re-queries the RAG nutrition engine for the corrected label, and updates the stored meal record.

### 3. `POST /extract-food-details` (Inference Service)
Direct Hybrid RAG nutrition extraction endpoint accepting `{ "label": "...", "alternatives": [], "context": null }` and returning strictly grounded macros, citations, and retrieval metadata.

### 4. `GET /api/health` (Backend Gateway) & `GET /health` (Inference Service)
Reports live MongoDB connection state (`mongoose.connection.readyState === 1`), vision model readiness (`models_loaded`), and RAG index status (`rag_loaded`).

---

## 🔬 Authoritative Nutrition Engine

NutriVision strictly adheres to scientific data integrity: **numeric nutrition values are never generated or modified by LLMs.**

The nutrition corpus in `backend/src/data/nutrition_lookup_table.json` is cross-referenced with:
1. **USDA FoodData Central (FDC)**: Standard reference figures for Western and global food classes.
2. **Indian Food Composition Tables (IFCT 2017)**: Laboratory-analyzed nutrient profiles for regional Indian dishes published by ICMR-NIN.

Every verified record supplies `calories_kcal`, `protein_g`, `fat_g`, `carbs_g`, `serving_unit` (`100g`), and `source` (`fiber_g` and `sodium_mg` are included only when explicitly present in the underlying source; unmatched dishes return `null` macros with `needs_review: true`).

---

## 🧪 Automated Verification Test Suite

Run all automated seam & integration tests (zero live database or GPU required):

```bash
# 1. Backend tests (mealStore, inferenceClient, Express routes & uploads)
cd backend
npm test

# 2. Frontend tests & production build check
cd ../frontend
npm test
npm run build

# 3. Python Inference & Hybrid RAG tests
cd ..
python -m pytest inference-service/tests inference-service/test_rag.py -v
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
* [FAISS](https://github.com/facebookresearch/faiss) & [rank-bm25](https://github.com/dorianbrown/rank_bm25)
* [FastAPI](https://fastapi.tiangolo.com/)
* [Express.js](https://expressjs.com/)
* [React & Vite](https://vitejs.dev/)
