const express = require('express');
const fs = require('fs');
const defaultUpload = require('../middleware/upload');
const { isConnectionError } = require('../services/inferenceClient');

const safeUnlink = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (err) {
    console.warn('[Analyze] Failed to clean up uploaded file:', err.message);
  }
};

const createAnalyzeRouter = ({ mealStore, inferenceClient, upload = defaultUpload }) => {
  const router = express.Router();

  const uploadFields = upload.fields([
    { name: 'meal_image', maxCount: 1 },
    { name: 'image', maxCount: 1 },
  ]);

  const uploadMiddleware = (req, res, next) => {
    uploadFields(req, res, (err) => {
      if (err) {
        const status = err.status || (err.name === 'MulterError' ? 400 : 400);
        return res.status(status).json({ error: err.message });
      }
      const files = req.files || {};
      req.file = (files.meal_image && files.meal_image[0]) || (files.image && files.image[0]) || null;
      return next();
    });
  };

  router.post('/', uploadMiddleware, async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        error: 'No image uploaded. Please provide a file with field name "meal_image" or "image".',
      });
    }

    const filePath = req.file.path;
    const imageUrl = `/uploads/${req.file.filename}`;

    try {
      const analysis = await inferenceClient.analyzeMealImage({
        filePath,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
      });

      const saved = await mealStore.saveMeal({
        imageUrl,
        originalFilename: req.file.originalname,
        detections: analysis.detections,
        image_flags: analysis.image_flags,
        model_version: analysis.model_version,
      });

      return res.json({
        meal_id: saved.meal_id,
        image_url: saved.image_url,
        detections: analysis.detections,
        image_flags: analysis.image_flags,
        model_version: analysis.model_version,
        nutrition_database_status: analysis.nutrition_database_status,
      });
    } catch (error) {
      safeUnlink(filePath);
      console.error('[Analyze Error]', error.response?.data || error.message);
      const unreachable = error.code === 'INFERENCE_UNREACHABLE' || isConnectionError(error);
      const status = unreachable ? 503 : error.statusCode || error.response?.status || 500;
      const detail = unreachable
        ? error.code === 'INFERENCE_UNREACHABLE'
          ? error.message
          : `Inference service is unreachable (${error.message}). Start the Python inference service on port 8000.`
        : error.response?.data?.detail || error.message || 'Error processing meal image';
      return res.status(status).json({
        error: unreachable ? 'Inference service unreachable' : 'Inference proxy failure',
        detail,
      });
    }
  });

  return router;
};

module.exports = { createAnalyzeRouter };
