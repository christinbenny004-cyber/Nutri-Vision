import io
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

from app.pipeline import pipeline
from app.schemas import InferenceResponse


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load ML models once at startup
    print("Starting NutriVision Inference Service...")
    start_time = time.time()
    pipeline.load()
    elapsed = time.time() - start_time
    print(f"Models initialized and ready in {elapsed:.2f}s")
    yield
    print("Shutting down NutriVision Inference Service.")


app = FastAPI(
    title="NutriVision Internal Inference Service",
    description="Food detection (YOLOv8) + classification (ViT Food-101) pipeline API",
    version="0.3.0",
    lifespan=lifespan,
)

# Enable CORS for internal or development access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "nutrivision-inference",
        "models_loaded": pipeline.loaded,
        "device": pipeline.device,
        "version": "v0.3.0-detection+classification",
    }


@app.get("/")
async def root():
    return {
        "service": "NutriVision Inference Service",
        "endpoints": {
            "infer": "POST /infer",
            "health": "GET /health",
        },
    }


@app.post("/infer", response_model=InferenceResponse)
async def infer_meal(file: UploadFile = File(...)):
    """
    Accepts an uploaded meal image and executes the detection + classification pipeline.
    Returns the exact target JSON schema with food items and image flags.
    """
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
        result = pipeline.analyse_meal_image(image)
        return result
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Inference error: {str(e)}",
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False)
