export const isUnknownFood = (det) => {
  if (!det) return true;
  const lbl = String(det.user_corrected_label || det.label || '').trim().toLowerCase();
  return !lbl || lbl === 'unknown food' || lbl === 'unknown_food' || lbl.startsWith('unknown');
};

export const filterKnownDetections = (detections = []) =>
  (detections || []).filter((det) => !isUnknownFood(det));

export const normalizeMeal = (raw, resolveAssetUrl = (p) => p || '') => {
  if (!raw) return null;
  const mealId = raw.meal_id || (raw._id != null ? String(raw._id) : null);
  const rawImageUrl = raw.image_url || raw.imageUrl || '';
  const resolvedImageUrl = rawImageUrl ? resolveAssetUrl(rawImageUrl) : '';
  const detections = filterKnownDetections(raw.detections || []);

  return {
    ...raw,
    _id: mealId,
    meal_id: mealId,
    image_url: resolvedImageUrl,
    imageUrl: resolvedImageUrl,
    detections,
    initialActiveFoodId: detections.length > 0 ? detections[0].food_id : null,
  };
};

const computeMacroPcts = (protein, carbs, fat) => {
  const proteinKcal = protein * 4;
  const carbsKcal = carbs * 4;
  const fatKcal = fat * 9;
  const sumKcal = proteinKcal + carbsKcal + fatKcal;
  if (sumKcal <= 0) {
    return { proteinKcal, carbsKcal, fatKcal, proteinPct: 0, carbsPct: 0, fatPct: 0 };
  }
  const proteinPct = Math.round((proteinKcal / sumKcal) * 100);
  const carbsPct = Math.round((carbsKcal / sumKcal) * 100);
  const fatPct = Math.max(0, 100 - (proteinPct + carbsPct));
  return { proteinKcal, carbsKcal, fatKcal, proteinPct, carbsPct, fatPct };
};

export const computeMacroSummary = (detections = [], activeFoodId = null) => {
  const visible = filterKnownDetections(detections);
  const activeItem = visible.find((d) => d.food_id === activeFoodId) || visible[0] || null;
  const activeNutrition = activeItem?.nutrition || null;

  const validNutritions = visible
    .map((d) => d.nutrition)
    .filter((n) => n && typeof n.calories_kcal === 'number');

  const totalCalories = validNutritions.reduce((acc, n) => acc + (n.calories_kcal || 0), 0);
  const totalProtein = validNutritions.reduce((acc, n) => acc + (n.protein_g || 0), 0);
  const totalFat = validNutritions.reduce((acc, n) => acc + (n.fat_g || 0), 0);
  const totalCarbs = validNutritions.reduce((acc, n) => acc + (n.carbs_g || 0), 0);

  const activeHasMacros = Boolean(
    activeNutrition && typeof activeNutrition.calories_kcal === 'number'
  );
  const activeProtein = activeNutrition?.protein_g ?? 0;
  const activeCarbs = activeNutrition?.carbs_g ?? 0;
  const activeFat = activeNutrition?.fat_g ?? 0;

  return {
    visible,
    activeItem,
    activeNutrition,
    active: {
      calories: activeHasMacros ? activeNutrition.calories_kcal : null,
      protein: activeProtein,
      carbs: activeCarbs,
      fat: activeFat,
      ...computeMacroPcts(activeProtein, activeCarbs, activeFat),
    },
    total: {
      verifiedCount: validNutritions.length,
      calories: totalCalories,
      protein: totalProtein,
      carbs: totalCarbs,
      fat: totalFat,
      ...computeMacroPcts(totalProtein, totalCarbs, totalFat),
    },
  };
};

export const applyCorrectionPatch = (
  meal,
  { foodId, correctedLabel, nutrition, nutritionDatabaseStatus }
) => {
  if (!meal) return meal;
  const hasNutrition = nutrition !== undefined;
  return {
    ...meal,
    nutrition_database_status: nutritionDatabaseStatus || meal.nutrition_database_status,
    detections: (meal.detections || []).map((det) =>
      det.food_id === foodId
        ? {
            ...det,
            user_corrected_label: correctedLabel,
            ...(hasNutrition ? { nutrition } : {}),
          }
        : det
    ),
  };
};
