import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isUnknownFood,
  filterKnownDetections,
  normalizeMeal,
  computeMacroSummary,
  applyCorrectionPatch,
} from '../src/state/mealSession.js';

test('filterKnownDetections removes unknown food entries and respects user_corrected_label', () => {
  assert.equal(isUnknownFood({ label: 'Unknown Food' }), true);
  assert.equal(isUnknownFood({ label: 'unknown_food' }), true);
  assert.equal(isUnknownFood({ label: 'Unknown Food', user_corrected_label: 'Samosa' }), false);

  const visible = filterKnownDetections([
    { food_id: 'item_1', label: 'Unknown Food' },
    { food_id: 'item_2', label: 'Pizza' },
    { food_id: 'item_3', label: '' },
  ]);
  assert.deepEqual(
    visible.map((d) => d.food_id),
    ['item_2']
  );
});

test('normalizeMeal unifies _id/meal_id and resolves imageUrl/image_url for remote deployments', () => {
  const resolveAsset = (p) => (p.startsWith('http') ? p : `https://api.nutrivision.app${p}`);

  const pastMeal = normalizeMeal(
    {
      _id: '507f1f77bcf86cd799439011',
      imageUrl: '/uploads/meal-99.jpg',
      detections: [
        { food_id: 'item_1', label: 'Unknown Food' },
        { food_id: 'item_2', label: 'Butter Naan' },
      ],
    },
    resolveAsset
  );

  assert.equal(pastMeal.meal_id, '507f1f77bcf86cd799439011');
  assert.equal(pastMeal._id, '507f1f77bcf86cd799439011');
  assert.equal(pastMeal.image_url, 'https://api.nutrivision.app/uploads/meal-99.jpg');
  assert.equal(pastMeal.detections.length, 1);
  assert.equal(pastMeal.initialActiveFoodId, 'item_2');
});

test('computeMacroSummary calculates active and total meal calories and Atwater percentages', () => {
  const detections = [
    {
      food_id: 'item_1',
      label: 'Chicken Curry',
      nutrition: { calories_kcal: 200, protein_g: 20, carbs_g: 10, fat_g: 8 },
    },
    {
      food_id: 'item_2',
      label: 'Butter Naan',
      nutrition: { calories_kcal: 300, protein_g: 8, carbs_g: 48, fat_g: 9 },
    },
    {
      food_id: 'item_3',
      label: 'Unverified Dish',
      nutrition: { calories_kcal: null, protein_g: null, carbs_g: null, fat_g: null },
    },
  ];

  const summary = computeMacroSummary(detections, 'item_2');
  assert.equal(summary.activeItem.food_id, 'item_2');
  assert.equal(summary.active.calories, 300);
  assert.equal(summary.total.verifiedCount, 2);
  assert.equal(summary.total.calories, 500);
  assert.equal(summary.total.protein, 28);
  assert.equal(summary.total.carbs, 58);
  assert.equal(summary.total.fat, 17);
  assert.equal(summary.total.proteinPct + summary.total.carbsPct + summary.total.fatPct, 100);
});

test('applyCorrectionPatch updates label, nutrition, and database status immutably', () => {
  const meal = {
    meal_id: 'm1',
    nutrition_database_status: 'fallback_static_table',
    detections: [
      { food_id: 'item_1', label: 'Pizza', nutrition: { calories_kcal: 266 } },
      { food_id: 'item_2', label: 'Salad', nutrition: { calories_kcal: 120 } },
    ],
  };

  const optimistic = applyCorrectionPatch(meal, {
    foodId: 'item_1',
    correctedLabel: 'Margherita Pizza',
  });
  assert.equal(optimistic.detections[0].user_corrected_label, 'Margherita Pizza');
  assert.equal(optimistic.detections[0].nutrition.calories_kcal, 266);
  assert.equal(meal.detections[0].user_corrected_label, undefined);

  const refreshed = applyCorrectionPatch(optimistic, {
    foodId: 'item_1',
    correctedLabel: 'Margherita Pizza',
    nutrition: { calories_kcal: 290 },
    nutritionDatabaseStatus: 'rag_enabled_usda_ifct',
  });
  assert.equal(refreshed.detections[0].nutrition.calories_kcal, 290);
  assert.equal(refreshed.nutrition_database_status, 'rag_enabled_usda_ifct');
});
