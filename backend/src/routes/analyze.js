const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const upload = require('../middleware/upload');
const Meal = require('../models/Meal');
const { getDBStatus } = require('../config/db');

// In-memory fallback repository for offline dev when MongoDB is not running
const fallbackMeals = [];

// Load verified USDA & IFCT Nutrition table
const NUTRITION_FILE_NAME = 'nutrition_lookup_table.json';
const nutritionSeedPath = path.join(__dirname, '..', 'data', NUTRITION_FILE_NAME);
let nutritionSeed = { items: {} };
try {
  if (fs.existsSync(nutritionSeedPath)) {
    const raw = fs.readFileSync(nutritionSeedPath, 'utf8');
    nutritionSeed = JSON.parse(raw);
  }
} catch (e) {
  console.warn('[Nutrition] Could not load nutrition seed:', e.message);
}

const lookupNutrition = (label) => {
  if (!label) return null;
  const normalizedKey = label.toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (nutritionSeed.items) {
    if (nutritionSeed.items[normalizedKey]) {
      return nutritionSeed.items[normalizedKey];
    }
    // Handle fallback for unknown/mixed foods
    if (normalizedKey.includes('unknown') && nutritionSeed.items['unknown_food']) {
      return nutritionSeed.items['unknown_food'];
    }
  }
  return null;
};

// Accept either 'meal_image' or 'image' field
const uploadMiddleware = (req, res, next) => {
  const single = upload.single('meal_image');
  single(req, res, (err) => {
    if (err) {
      // If error or field name was 'image', try 'image'
      const fallbackUpload = upload.single('image');
      return fallbackUpload(req, res, next);
    }
    next();
  });
};

router.post('/', uploadMiddleware, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      error: 'No image uploaded. Please provide a file with field name "meal_image" or "image".',
    });
  }

  const pythonServiceUrl = process.env.INFERENCE_SERVICE_URL || 'http://127.0.0.1:8000/infer';
  const filePath = req.file.path;
  const imageUrl = `/uploads/${req.file.filename}`;

  try {
    // 1. Forward image to Python FastAPI inference service
    const form = new FormData();
    form.append('file', fs.createReadStream(filePath), {
      filename: req.file.originalname,
      contentType: req.file.mimetype,
    });

    const pythonResponse = await axios.post(pythonServiceUrl, form, {
      headers: {
        ...form.getHeaders(),
      },
      timeout: 30000,
    });

    const inferenceData = pythonResponse.data;

    // 2. Attach nutrition data if present in seed table (never fabricate)
    const enrichedDetections = (inferenceData.detections || []).map((det) => {
      const nutrition = lookupNutrition(det.label);
      return {
        ...det,
        nutrition: nutrition || null,
      };
    });

    // Ensure detections are strictly sorted by confidence descending with item_1 as highest
    enrichedDetections.sort((a, b) => {
      const confA = a.confidence ?? 0;
      const confB = b.confidence ?? 0;
      if (confB !== confA) {
        return confB - confA;
      }
      return (b.yolo_confidence ?? 0) - (a.yolo_confidence ?? 0);
    });

    enrichedDetections.forEach((det, idx) => {
      det.food_id = `item_${idx + 1}`;
    });

    // 3. Persist to MongoDB (or fallback store)
    let mealId = `local_${Date.now()}`;
    const dbStatus = getDBStatus();

    if (dbStatus.connected) {
      try {
        const savedMeal = await Meal.create({
          imageUrl,
          originalFilename: req.file.originalname,
          detections: enrichedDetections,
          image_flags: inferenceData.image_flags,
          model_version: inferenceData.model_version,
        });
        mealId = savedMeal._id.toString();
      } catch (dbErr) {
        console.error('[MongoDB] Error saving meal:', dbErr.message);
      }
    } else {
      const fallbackRecord = {
        _id: mealId,
        imageUrl,
        originalFilename: req.file.originalname,
        detections: enrichedDetections,
        image_flags: inferenceData.image_flags,
        model_version: inferenceData.model_version,
        createdAt: new Date(),
      };
      fallbackMeals.unshift(fallbackRecord);
    }

    // 4. Return enriched response strictly containing pipeline output + meal metadata
    return res.json({
      meal_id: mealId,
      image_url: imageUrl,
      detections: enrichedDetections,
      image_flags: inferenceData.image_flags,
      model_version: inferenceData.model_version,
      nutrition_database_status: 'partial_seed_only_needs_usda_data',
    });
  } catch (error) {
    console.error('[Analyze Error]', error.response?.data || error.message);
    const status = error.response?.status || 500;
    const detail = error.response?.data?.detail || error.message || 'Error processing meal image';
    return res.status(status).json({
      error: 'Inference proxy failure',
      detail,
    });
  }
});

module.exports = router;
module.exports.fallbackMeals = fallbackMeals;
