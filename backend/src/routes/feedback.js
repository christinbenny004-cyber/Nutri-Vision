const express = require('express');

const createFeedbackRouter = ({ mealStore, inferenceClient }) => {
  const router = express.Router();

  router.post('/', async (req, res) => {
    const {
      meal_id,
      food_id,
      original_label,
      corrected_label,
      is_alternative_selected,
      notes,
    } = req.body || {};

    if (!food_id || !corrected_label) {
      return res.status(400).json({
        error: 'Missing required fields: food_id and corrected_label are required.',
      });
    }

    const { nutrition: refreshedNutrition, usedRag } = await inferenceClient.resolveFoodNutrition({
      label: corrected_label,
      alternatives: [],
      context: notes || null,
    });

    const recorded = await mealStore.recordFeedback({
      mealId: meal_id,
      foodId: food_id,
      originalLabel: original_label,
      correctedLabel: corrected_label,
      isAlternativeSelected: Boolean(is_alternative_selected),
      notes: notes || '',
      nutrition: refreshedNutrition,
    });

    console.log(
      `[Feedback] Recorded correction for ${food_id}: '${original_label}' -> '${corrected_label}'`
    );

    return res.status(201).json({
      success: true,
      message: 'Feedback recorded successfully and nutrition refreshed',
      feedback_id: recorded.feedback_id,
      food_id,
      corrected_label,
      nutrition: refreshedNutrition,
      nutrition_database_status: usedRag ? 'rag_enabled_usda_ifct' : 'fallback_static_table',
    });
  });

  return router;
};

module.exports = { createFeedbackRouter };
