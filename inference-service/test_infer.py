import json
import sys
from pathlib import Path
from PIL import Image

# Ensure inference-service is in sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.pipeline import pipeline
from app.schemas import InferenceResponse


def main():
    print("=" * 60)
    print("NutriVision Inference Pipeline Verification Test")
    print("=" * 60)

    # 1. Test normal meal image
    image_path = Path(__file__).resolve().parent.parent / "sample_meal.jpg"
    if not image_path.exists():
        print(f"Error: Test image not found at {image_path}")
        sys.exit(1)

    print(f"\n1. Loading test image: {image_path}")
    image = Image.open(image_path)
    print(f"   Image format: {image.format}, size: {image.size}, mode: {image.mode}")

    print("\n2. Executing analyse_meal_image()...")
    output = pipeline.analyse_meal_image(image)

    print("\n3. Validating output with Pydantic InferenceResponse schema...")
    validated = InferenceResponse(**output)
    print("   [SUCCESS] Schema validation passed!")

    print("\n4. Pipeline JSON Output:")
    print(json.dumps(output, indent=2))

    # Assert no portion/weight fields
    for det in output["detections"]:
        assert "estimated_weight_g" not in det, "Violation: estimated_weight_g must not exist"
        assert "weight_confidence_band" not in det, "Violation: weight_confidence_band must not exist"
        assert "estimation_method" not in det, "Violation: estimation_method must not exist"

    # 2. Test fallback mode (e.g. on a black image where YOLO detects 0 boxes and lighting is low)
    print("\n5. Testing Single-Item Fallback Mode (black image)...")
    blank_image = Image.new("RGB", (640, 480), color=(0, 0, 0))
    fallback_output = pipeline.analyse_meal_image(blank_image)
    fallback_validated = InferenceResponse(**fallback_output)
    assert fallback_output["image_flags"]["single_item_fallback"] is True, "Fallback flag should be true"
    assert fallback_output["image_flags"]["low_lighting"] is True, "Low lighting flag should be true"
    assert len(fallback_output["detections"]) == 1, "Fallback should produce 1 detection"
    assert fallback_output["detections"][0]["bounding_box"] == {"x": 0, "y": 0, "w": 640, "h": 480}
    print("   [SUCCESS] Fallback mode validated!")
    print(json.dumps(fallback_output, indent=2))

    print("\n" + "=" * 60)
    print("ALL INFERENCE SERVICE TESTS PASSED!")
    print("=" * 60)


if __name__ == "__main__":
    main()
