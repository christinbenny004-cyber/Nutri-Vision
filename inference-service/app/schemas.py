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
    model_version: str = Field("v0.4.0-detection+classification+rag", description="Pipeline model version identifier")


class FoodDetailsRequest(BaseModel):
    label: str = Field(..., description="Food label or free-text dish name to extract nutrition for")
    alternatives: List[str] = Field(default_factory=list, description="Optional top-K alternative labels from classifier")
    context: Optional[str] = Field(None, description="Optional meal or cuisine context")


class CitationItem(BaseModel):
    source: str = Field(..., description="Authoritative nutrition source citation (e.g. USDA FDC / IFCT 2017)")
    id_or_ref: str = Field(..., description="Canonical corpus ID or reference key")
    matched_label: str = Field(..., description="Display name of the matched food record")


class FoodDetailsResponse(BaseModel):
    display_name: str = Field(..., description="Display name of the matched or queried food")
    calories_kcal: Optional[float] = Field(None, description="Calories in kcal per serving unit (null if unverified)")
    protein_g: Optional[float] = Field(None, description="Protein in grams per serving unit (null if unverified)")
    fat_g: Optional[float] = Field(None, description="Total fat in grams per serving unit (null if unverified)")
    carbs_g: Optional[float] = Field(None, description="Carbohydrates in grams per serving unit (null if unverified)")
    serving_unit: str = Field("100g", description="Reference serving unit")
    source: str = Field(..., description="Primary authoritative nutrition source")
    fiber_g: Optional[float] = Field(None, description="Dietary fiber in grams (only when present in source)")
    sodium_mg: Optional[float] = Field(None, description="Sodium in milligrams (only when present in source)")
    cuisine: Optional[str] = Field(None, description="Cuisine classification from taxonomy")
    category: Optional[str] = Field(None, description="Food subcategory from taxonomy")
    summary: Optional[str] = Field(None, description="Grounded plain-language food summary")
    typical_ingredients: List[str] = Field(default_factory=list, description="Grounded ingredients list if present in source")
    retrieval_method: str = Field(..., description="Retrieval tier used: exact | hybrid_rag | none")
    retrieval_score: float = Field(..., description="Normalized retrieval similarity score (0.0 to 1.0)")
    citations: List[CitationItem] = Field(default_factory=list, description="Grounded source citations")
    needs_review: bool = Field(False, description="True if match is low-confidence or no verified source matched")
