const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createInMemoryMealStore,
  createMongoMealStore,
  isValidObjectId,
} = require('../src/services/mealStore');

test('saveMeal persists a meal with canonical meal_id/_id and image_url/imageUrl and makes it retrievable', async () => {
  const store = createInMemoryMealStore();

  const saved = await store.saveMeal({
    imageUrl: '/uploads/meal-1.jpg',
    originalFilename: 'lunch.jpg',
    detections: [{ food_id: 'item_1', label: 'Pizza', confidence: 0.92 }],
    image_flags: { low_lighting: false, low_resolution: false, single_item_fallback: false },
    model_version: 'v0.4.0-detection+classification+rag',
  });

  assert.ok(saved.meal_id);
  assert.equal(saved._id, saved.meal_id);
  assert.equal(saved.imageUrl, '/uploads/meal-1.jpg');
  assert.equal(saved.image_url, '/uploads/meal-1.jpg');

  const fetched = await store.getMeal(saved.meal_id);
  assert.equal(fetched.meal_id, saved.meal_id);
  assert.equal(fetched.detections[0].label, 'Pizza');
});

test('listMeals returns most recent meals first and respects limit', async () => {
  const store = createInMemoryMealStore();

  const first = await store.saveMeal({ imageUrl: '/uploads/1.jpg', detections: [], image_flags: {} });
  const second = await store.saveMeal({ imageUrl: '/uploads/2.jpg', detections: [], image_flags: {} });
  const third = await store.saveMeal({ imageUrl: '/uploads/3.jpg', detections: [], image_flags: {} });

  const { meals, source } = await store.listMeals(2);
  assert.equal(source, 'in-memory-fallback');
  assert.equal(meals.length, 2);
  assert.equal(meals[0].meal_id, third.meal_id);
  assert.equal(meals[1].meal_id, second.meal_id);
  assert.notEqual(meals[1].meal_id, first.meal_id);
});

test('in-memory store caps meals and feedback to avoid unbounded memory growth', async () => {
  const store = createInMemoryMealStore({ maxMeals: 2, maxFeedback: 2 });

  const m1 = await store.saveMeal({ imageUrl: '/uploads/1.jpg', detections: [], image_flags: {} });
  await store.saveMeal({ imageUrl: '/uploads/2.jpg', detections: [], image_flags: {} });
  await store.saveMeal({ imageUrl: '/uploads/3.jpg', detections: [], image_flags: {} });

  assert.equal(await store.getMeal(m1.meal_id), null);
  const { meals } = await store.listMeals(10);
  assert.equal(meals.length, 2);

  await store.recordFeedback({ mealId: 'x', foodId: 'item_1', correctedLabel: 'A' });
  await store.recordFeedback({ mealId: 'x', foodId: 'item_1', correctedLabel: 'B' });
  await store.recordFeedback({ mealId: 'x', foodId: 'item_1', correctedLabel: 'C' });

  const feedback = await store.listFeedback(10);
  assert.equal(feedback.length, 2);
  assert.equal(feedback[0].corrected_label, 'C');
});

test('recordFeedback updates the detection label and refreshed nutrition on a stored meal', async () => {
  const store = createInMemoryMealStore();

  const saved = await store.saveMeal({
    imageUrl: '/uploads/meal-2.jpg',
    detections: [
      { food_id: 'item_1', label: 'Pizza', confidence: 0.85, nutrition: { calories_kcal: 266 } },
    ],
    image_flags: {},
  });

  const refreshedNutrition = { calories_kcal: 310, protein_g: 14 };
  const fb = await store.recordFeedback({
    mealId: saved._id,
    foodId: 'item_1',
    originalLabel: 'Pizza',
    correctedLabel: 'Margherita Pizza',
    isAlternativeSelected: true,
    notes: 'Thin crust',
    nutrition: refreshedNutrition,
  });

  assert.ok(fb.feedback_id);

  const updated = await store.getMeal(saved.meal_id);
  assert.equal(updated.detections[0].user_corrected_label, 'Margherita Pizza');
  assert.deepEqual(updated.detections[0].nutrition, refreshedNutrition);
});

test('Mongo adapter rejects non-hex 24-character IDs without invoking Mongoose findById', async () => {
  let findByIdCalled = false;
  const fakeMealModel = {
    findById: async () => {
      findByIdCalled = true;
      return null;
    },
    updateOne: async () => {},
  };
  const fakeFeedbackModel = {
    create: async (doc) => ({ _id: '507f1f77bcf86cd799439011', ...doc }),
  };

  assert.equal(isValidObjectId('zzzzzzzzzzzzzzzzzzzzzzzz'), false);
  assert.equal(isValidObjectId('507f1f77bcf86cd799439011'), true);

  const store = createMongoMealStore({ MealModel: fakeMealModel, FeedbackModel: fakeFeedbackModel });
  const result = await store.getMeal('zzzzzzzzzzzzzzzzzzzzzzzz');
  assert.equal(result, null);
  assert.equal(findByIdCalled, false);
});
