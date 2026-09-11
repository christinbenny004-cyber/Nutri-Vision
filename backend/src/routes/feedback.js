const express = require('express');
const router = express.Router();
const Feedback = require('../models/Feedback');
const Meal = require('../models/Meal');
const { getDBStatus } = require('../config/db');
const { fallbackMeals } = require('./analyze');

const fallbackFeedback = [];

router.post('/', async (req, res) => {
  const { meal_id, food_id, original_label, corrected_label, is_alternative_selected, notes } = req.body;

  if (!food_id || !corrected_label) {
    return res.status(400).json({
      error: 'Missing required fields: food_id and corrected_label are required.',
    });
  }

  const dbStatus = getDBStatus();
  let feedbackId = `fb_${Date.now()}`;

  if (dbStatus.connected) {
    try {
      const feedback = await Feedback.create({
        meal_id: meal_id || 'unknown',
        food_id,
        original_label: original_label || 'unknown',
        corrected_label,
        is_alternative_selected: Boolean(is_alternative_selected),
        notes: notes || '',
      });
      feedbackId = feedback._id.toString();

      // Also update the meal document if it exists in MongoDB
      if (meal_id && meal_id.length === 24) {
        await Meal.updateOne(
          { _id: meal_id, 'detections.food_id': food_id },
          { $set: { 'detections.$.user_corrected_label': corrected_label } }
        );
      }
    } catch (err) {
      console.error('[Feedback DB Error]', err.message);
    }
  } else {
    // In-memory fallback
    const fbRecord = {
      _id: feedbackId,
      meal_id: meal_id || 'unknown',
      food_id,
      original_label: original_label || 'unknown',
      corrected_label,
      is_alternative_selected: Boolean(is_alternative_selected),
      notes: notes || '',
      createdAt: new Date(),
    };
    fallbackFeedback.push(fbRecord);

    // Update in-memory meal record
    const meal = fallbackMeals.find((m) => m._id === meal_id);
    if (meal && meal.detections) {
      const det = meal.detections.find((d) => d.food_id === food_id);
      if (det) {
        det.user_corrected_label = corrected_label;
      }
    }
  }

  console.log(`[Feedback] Recorded correction for ${food_id}: '${original_label}' -> '${corrected_label}'`);

  return res.status(201).json({
    success: true,
    message: 'Feedback recorded successfully for future model retraining',
    feedback_id: feedbackId,
    food_id,
    corrected_label,
  });
});

module.exports = router;
module.exports.fallbackFeedback = fallbackFeedback;
