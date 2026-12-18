import io
import os
import time
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from app.pipeline import MODEL_VERSION, pipeline as default_pipeline
from app.rag.extractor import rag_extractor as default_rag_extractor
from app.schemas import FoodDetailsRequest, FoodDetailsResponse, InferenceResponse

_UNSET = object()


def _resolve_cors_settings():
    raw_origins = os.getenv("CORS_ORIGINS", "*").strip()
    origins = [o.strip() for o in raw_origins.split(",") if o.strip()] or ["*"]
    is_wildcard = "*" in origins
    # Fetch CORS spec forbids allow_credentials=True with wildcard origins
    return origins, not is_wildcard


def create_app(
    pipeline_instance: Any = _UNSET,
    rag_extractor_instance: Any = _UNSET,
    pipeline_error: Optional[str] = None,
) -> FastAPI:
    active_pipeline = default_pipeline if pipeline_instance is _UNSET else pipeline_instance
    active_rag = default_rag_extractor if rag_extractor_instance is _UNSET else rag_extractor_instance
    load_error: Dict[str, Optional[str]] = {"message": pipeline_error}

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        print("Starting NutriVision Inference Service...")
        start_time = time.time()
        if active_rag is not None:
            active_rag.load()
        if active_pipeline is not None:
            try:
                active_pipeline.load()
            except Exception as exc:
                load_error["message"] = str(exc)
                print(
                    f"Warning: Vision pipeline failed to load ({exc}). "
                    "RAG endpoint remains active; /health reports degraded."
                )
        elapsed = time.time() - start_time
        print(f"Service initialized in {elapsed:.2f}s")
        yield
        print("Shutting down NutriVision Inference Service.")

    fastapi_app = FastAPI(
        title="NutriVision Internal Inference Service",
        description="Food detection (YOLOv8) + classification (ViT) + Hybrid RAG food-details API",
        version="0.4.0",
        lifespan=lifespan,
    )

    cors_origins, allow_credentials = _resolve_cors_settings()
    fastapi_app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=allow_credentials,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @fastapi_app.get("/health")
    async def health_check():
        models_loaded = bool(active_pipeline and active_pipeline.loaded)
        rag_loaded = bool(active_rag and active_rag.loaded)
        overall_status = "healthy" if (models_loaded and rag_loaded) else "degraded"
        return {
            "status": overall_status,
            "service": "nutrivision-inference",
            "models_loaded": models_loaded,
            "rag_loaded": rag_loaded,
            "device": active_pipeline.device if active_pipeline else "cpu",
            "version": MODEL_VERSION,
        }

    @fastapi_app.get("/")
    async def root():
        return {
            "service": "NutriVision Inference Service",
            "endpoints": {
                "infer": "POST /infer",
                "extract_food_details": "POST /extract-food-details",
                "health": "GET /health",
            },
        }

    @fastapi_app.post("/extract-food-details", response_model=FoodDetailsResponse)
    async def extract_food_details(payload: FoodDetailsRequest):
        """
        Hybrid RAG food details & verified nutrition extraction endpoint.
        Never hallucinates nutrition numbers; returns null macros if no verified source matches.
        """
        try:
            if not active_rag.loaded:
                active_rag.load()
            return active_rag.extract(
                label=payload.label,
                alternatives=payload.alternatives,
                context=payload.context,
            )
        except Exception as e:
            import traceback

            traceback.print_exc()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"RAG extraction error: {str(e)}",
            )

    @fastapi_app.post("/infer", response_model=InferenceResponse)
    async def infer_meal(file: UploadFile = File(...)):
        """
        Accepts an uploaded meal image and executes the detection + classification pipeline.
        Returns the exact target JSON schema with food items and image flags.
        """
        if active_pipeline is None or not active_pipeline.loaded:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Vision pipeline unavailable: {load_error['message'] or 'models not loaded'}",
            )
        if not file.content_type or not file.content_type.startswith("image/"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid file type '{file.content_type}'. Please upload an image (JPEG, PNG, WebP).",
            )

        try:
            contents = await file.read()
            image = Image.open(io.BytesIO(contents))
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Could not decode image file: {str(e)}",
            )

        try:
            return active_pipeline.analyse_meal_image(image)
        except Exception as e:
            import traceback

            traceback.print_exc()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Inference error: {str(e)}",
            )

    return fastapi_app


# Module-level ASGI app for uvicorn & integration tests
app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False)
