const mongoose = require('mongoose');

const BoundingBoxSchema = new mongoose.Schema(
  {
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    w: { type: Number, required: true },
    h: { type: Number, required: true },
  },
  { _id: false }
);

const DetectionSchema = new mongoose.Schema(
  {
    food_id: { type: String, required: true },
    label: { type: String, required: true },
    confidence: { type: Number, required: true },
    yolo_label: { type: String, default: null },
    yolo_confidence: { type: Number, default: null },
    top_5_alternatives: [{ type: String }],
    bounding_box: { type: BoundingBoxSchema, required: true },
    user_corrected_label: { type: String, default: null },
    nutrition: { type: Object, default: null },
  },
  { _id: false }
);

const ImageFlagsSchema = new mongoose.Schema(
  {
    low_lighting: { type: Boolean, default: false },
    low_resolution: { type: Boolean, default: false },
    single_item_fallback: { type: Boolean, default: false },
  },
  { _id: false }
);

const MealSchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true },
    originalFilename: { type: String },
    detections: [DetectionSchema],
    image_flags: { type: ImageFlagsSchema, required: true },
    model_version: { type: String, default: 'v0.3.0-detection+classification' },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Meal', MealSchema);
