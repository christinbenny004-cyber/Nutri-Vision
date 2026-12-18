const mongoose = require('mongoose');

const DEFAULT_MAX_MEALS = 200;
const DEFAULT_MAX_FEEDBACK = 500;
const OBJECT_ID_HEX_RE = /^[a-f\d]{24}$/i;

const isValidObjectId = (id) => {
  if (typeof id !== 'string') return false;
  return OBJECT_ID_HEX_RE.test(id) && mongoose.Types.ObjectId.isValid(id);
};

const toPlainMeal = (doc) => {
  if (!doc) return null;
  const raw = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const id = raw.meal_id || (raw._id != null ? String(raw._id) : null);
  const imageUrl = raw.imageUrl || raw.image_url || '';
  return {
    ...raw,
    _id: id,
    meal_id: id,
    imageUrl,
    image_url: imageUrl,
  };
};

const createInMemoryMealStore = ({
  maxMeals = DEFAULT_MAX_MEALS,
  maxFeedback = DEFAULT_MAX_FEEDBACK,
} = {}) => {
  const meals = [];
  const feedback = [];
  let seq = 0;

  return {
    provider: 'in-memory-fallback',

    async saveMeal({
      imageUrl,
      originalFilename,
      detections = [],
      image_flags = {},
      model_version,
    }) {
      seq += 1;
      const id = `local_${Date.now()}_${seq}`;
      const record = toPlainMeal({
        _id: id,
        meal_id: id,
        imageUrl,
        image_url: imageUrl,
        originalFilename,
        detections: detections.map((det) => ({ ...det })),
        image_flags,
        model_version,
        createdAt: new Date(),
      });
      meals.unshift(record);
      if (meals.length > maxMeals) {
        meals.length = maxMeals;
      }
      return record;
    },

    async listMeals(limit = 20) {
      return {
        meals: meals.slice(0, limit).map(toPlainMeal),
        source: 'in-memory-fallback',
      };
    },

    async getMeal(id) {
      if (!id) return null;
      const found = meals.find((m) => m._id === id || m.meal_id === id);
      return found ? toPlainMeal(found) : null;
    },

    async recordFeedback({
      mealId,
      foodId,
      originalLabel = 'unknown',
      correctedLabel,
      isAlternativeSelected = false,
      notes = '',
      nutrition = null,
    }) {
      seq += 1;
      const feedbackId = `fb_${Date.now()}_${seq}`;
      const fbRecord = {
        _id: feedbackId,
        feedback_id: feedbackId,
        meal_id: mealId || 'unknown',
        food_id: foodId,
        original_label: originalLabel || 'unknown',
        corrected_label: correctedLabel,
        is_alternative_selected: Boolean(isAlternativeSelected),
        notes: notes || '',
        createdAt: new Date(),
      };
      feedback.unshift(fbRecord);
      if (feedback.length > maxFeedback) {
        feedback.length = maxFeedback;
      }

      if (mealId) {
        const meal = meals.find((m) => m._id === mealId || m.meal_id === mealId);
        if (meal && Array.isArray(meal.detections)) {
          const det = meal.detections.find((d) => d.food_id === foodId);
          if (det) {
            det.user_corrected_label = correctedLabel;
            det.nutrition = nutrition;
          }
        }
      }

      return fbRecord;
    },

    async listFeedback(limit = 50) {
      return feedback.slice(0, limit);
    },
  };
};

const createMongoMealStore = ({ MealModel, FeedbackModel }) => ({
  provider: 'mongodb',

  async saveMeal({
    imageUrl,
    originalFilename,
    detections = [],
    image_flags = {},
    model_version,
  }) {
    const saved = await MealModel.create({
      imageUrl,
      originalFilename,
      detections,
      image_flags,
      model_version,
    });
    return toPlainMeal(saved);
  },

  async listMeals(limit = 20) {
    const docs = await MealModel.find().sort({ createdAt: -1 }).limit(limit);
    return {
      meals: docs.map(toPlainMeal),
      source: 'mongodb',
    };
  },

  async getMeal(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await MealModel.findById(id);
    return toPlainMeal(doc);
  },

  async recordFeedback({
    mealId,
    foodId,
    originalLabel = 'unknown',
    correctedLabel,
    isAlternativeSelected = false,
    notes = '',
    nutrition = null,
  }) {
    const saved = await FeedbackModel.create({
      meal_id: mealId || 'unknown',
      food_id: foodId,
      original_label: originalLabel || 'unknown',
      corrected_label: correctedLabel,
      is_alternative_selected: Boolean(isAlternativeSelected),
      notes: notes || '',
    });

    if (isValidObjectId(mealId)) {
      await MealModel.updateOne(
        { _id: mealId, 'detections.food_id': foodId },
        {
          $set: {
            'detections.$.user_corrected_label': correctedLabel,
            'detections.$.nutrition': nutrition,
          },
        }
      );
    }

    const id = String(saved._id);
    return {
      _id: id,
      feedback_id: id,
      meal_id: mealId || 'unknown',
      food_id: foodId,
      original_label: originalLabel || 'unknown',
      corrected_label: correctedLabel,
    };
  },

  async listFeedback(limit = 50) {
    return FeedbackModel.find().sort({ createdAt: -1 }).limit(limit);
  },
});

module.exports = {
  createInMemoryMealStore,
  createMongoMealStore,
  isValidObjectId,
  toPlainMeal,
};
