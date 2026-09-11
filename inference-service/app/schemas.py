from typing import List, Optional
from pydantic import BaseModel, Field


class BoundingBox(BaseModel):
    x: int = Field(..., description="Top-left X coordinate in pixels")
    y: int = Field(..., description="Top-left Y coordinate in pixels")
    w: int = Field(..., description="Bounding box width in pixels")
    h: int = Field(..., description="Bounding box height in pixels")


class DetectionItem(BaseModel):
    food_id: str = Field(..., description="Identifier for detection item, e.g. item_1")
    label: str = Field(..., description="Classified food label")
    confidence: float = Field(..., description="Classification confidence score (0.0 to 1.0)")
    yolo_label: Optional[str] = Field(None, description="YOLO detector class label")
    yolo_confidence: Optional[float] = Field(None, description="YOLO detection confidence score")
    top_5_alternatives: List[str] = Field(..., description="Alternative class predictions from classifier")
    bounding_box: BoundingBox = Field(..., description="Bounding box coordinates")


class ImageFlags(BaseModel):
    low_lighting: bool = Field(..., description="True if mean brightness < 50")
    low_resolution: bool = Field(..., description="True if width or height < 480px")
    single_item_fallback: bool = Field(..., description="True if YOLO found zero regions and entire image was classified")


class InferenceResponse(BaseModel):
    detections: List[DetectionItem] = Field(..., description="List of detected and classified food items")
    image_flags: ImageFlags = Field(..., description="Image quality and pipeline fallback flags")
    model_version: str = Field("v0.3.0-detection+classification", description="Pipeline model version identifier")
