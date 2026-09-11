import React, { useState } from 'react';
import { Flame, PieChart, ShieldCheck, Layers, Award } from 'lucide-react';

export default function NutrientDistribution({ 
  detections = [], 
  activeFoodId, 
  onSelectDetection 
}) {
  const [viewMode, setViewMode] = useState('active'); // 'active' | 'total'

  if (!detections || detections.length === 0) {
    return null;
  }

  // Active item
  const activeItem = detections.find((d) => d.food_id === activeFoodId) || detections[0];
  const activeNutrition = activeItem?.nutrition;

  // Meal totals
  const validNutritions = detections
    .map((d) => d.nutrition)
    .filter((n) => n && typeof n.calories_kcal === 'number');

  const totalCalories = validNutritions.reduce((acc, n) => acc + (n.calories_kcal || 0), 0);
  const totalProtein = validNutritions.reduce((acc, n) => acc + (n.protein_g || 0), 0);
  const totalFat = validNutritions.reduce((acc, n) => acc + (n.fat_g || 0), 0);
  const totalCarbs = validNutritions.reduce((acc, n) => acc + (n.carbs_g || 0), 0);

  // Determine current active metrics based on view mode
  const isTotal = viewMode === 'total';
  const currentTitle = isTotal 
    ? `Entire Meal (${validNutritions.length} items logged)`
    : `${activeItem?.food_id ? activeItem.food_id.toUpperCase() + ': ' : ''}${activeItem?.user_corrected_label || activeItem?.label || 'Selected Item'}`;

  const currentCalories = isTotal 
    ? totalCalories 
    : (activeNutrition?.calories_kcal ?? 0);

  const currentProtein = isTotal 
    ? totalProtein 
    : (activeNutrition?.protein_g ?? 0);

  const currentFat = isTotal 
    ? totalFat 
    : (activeNutrition?.fat_g ?? 0);

  const currentCarbs = isTotal 
    ? totalCarbs 
    : (activeNutrition?.carbs_g ?? 0);

  const currentSource = isTotal 
    ? 'Aggregated from USDA FoodData Central & IFCT 2017' 
    : (activeNutrition?.source || 'USDA FDC / IFCT Reference');

  const servingText = isTotal
    ? `Cumulative sum across ${validNutritions.length} detected regions`
    : `Standard reference serving: ${activeNutrition?.serving_unit || '100g'}`;

  // Calculate Macronutrient Energy Split
  // Protein = 4 kcal/g, Carbs = 4 kcal/g, Fat = 9 kcal/g
  const proteinKcal = currentProtein * 4;
  const carbsKcal = currentCarbs * 4;
  const fatKcal = currentFat * 9;
  const sumKcal = proteinKcal + carbsKcal + fatKcal;

  let proteinPct = 0;
  let carbsPct = 0;
  let fatPct = 0;

  if (sumKcal > 0) {
    proteinPct = Math.round((proteinKcal / sumKcal) * 100);
    carbsPct = Math.round((carbsKcal / sumKcal) * 100);
    // ensure sum adds to 100
    fatPct = Math.max(0, 100 - (proteinPct + carbsPct));
  }

  const hasNutritionData = isTotal ? validNutritions.length > 0 : Boolean(activeNutrition);

  return (
    <div className="nutrient-distribution-card">
      {/* Top Header & View Mode Switcher */}
      <div className="dist-header">
        <div className="dist-title-wrap">
          <div className="dist-icon-circle">
            <Flame size={18} />
          </div>
          <div>
            <h3 className="dist-title">Nutrients & Calories Distribution</h3>
            <p className="dist-subtitle">Authentic reference macros & energy breakdown</p>
          </div>
        </div>

        <div className="dist-toggle-group">
          <button
            type="button"
            className={`dist-toggle-btn ${viewMode === 'active' ? 'active' : ''}`}
            onClick={() => setViewMode('active')}
          >
            Selected Item
          </button>
          <button
            type="button"
            className={`dist-toggle-btn ${viewMode === 'total' ? 'active' : ''}`}
            onClick={() => setViewMode('total')}
          >
            Full Meal Total
          </button>
        </div>
      </div>

      {!hasNutritionData ? (
        <div className="dist-empty-state">
          <p>Nutrition reference data pending for this item. Select an alternative or edit label to view macros.</p>
        </div>
      ) : (
        <>
          {/* Main Calorie & Target Display */}
          <div className="dist-calories-hero">
            <div className="dist-hero-left">
              <span className="dist-target-badge">{currentTitle}</span>
              <div className="dist-cal-number-row">
                <span className="dist-cal-val">{Math.round(currentCalories)}</span>
                <span className="dist-cal-unit">kcal</span>
              </div>
              <span className="dist-serving-note">{servingText}</span>
            </div>

            <div className="dist-hero-right">
              <div className="dist-source-pill">
                <ShieldCheck size={14} />
                <span>{currentSource}</span>
              </div>
            </div>
          </div>

          {/* Calorie Macro Distribution Segmented Bar */}
          <div className="dist-bar-section">
            <div className="dist-bar-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-dark-olive)' }}>
                <PieChart size={14} />
                <span>Calorie Energy Distribution (% of kcal)</span>
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                4 kcal/g (P, C) • 9 kcal/g (F)
              </span>
            </div>

            <div className="dist-progress-bar">
              <div 
                className="dist-progress-seg seg-carbs" 
                style={{ width: `${carbsPct}%` }}
                title={`Carbohydrates: ${carbsPct}% (${Math.round(carbsKcal)} kcal)`}
              />
              <div 
                className="dist-progress-seg seg-protein" 
                style={{ width: `${proteinPct}%` }}
                title={`Protein: ${proteinPct}% (${Math.round(proteinKcal)} kcal)`}
              />
              <div 
                className="dist-progress-seg seg-fat" 
                style={{ width: `${fatPct}%` }}
                title={`Fat: ${fatPct}% (${Math.round(fatKcal)} kcal)`}
              />
            </div>

            {/* Distribution Legend */}
            <div className="dist-legend-row">
              <div className="dist-legend-item">
                <span className="dist-legend-dot dot-carbs" />
                <span className="dist-legend-label">Carbs:</span>
                <strong>{carbsPct}%</strong>
                <span className="dist-legend-grams">({currentCarbs.toFixed(1)}g)</span>
              </div>
              <div className="dist-legend-item">
                <span className="dist-legend-dot dot-protein" />
                <span className="dist-legend-label">Protein:</span>
                <strong>{proteinPct}%</strong>
                <span className="dist-legend-grams">({currentProtein.toFixed(1)}g)</span>
              </div>
              <div className="dist-legend-item">
                <span className="dist-legend-dot dot-fat" />
                <span className="dist-legend-label">Fat:</span>
                <strong>{fatPct}%</strong>
                <span className="dist-legend-grams">({currentFat.toFixed(1)}g)</span>
              </div>
            </div>
          </div>

          {/* 3 Macro Cards */}
          <div className="dist-macros-grid">
            <div className="dist-macro-card card-carbs">
              <div className="macro-card-top">
                <span className="macro-emoji">🍞</span>
                <span className="macro-name">Carbohydrates</span>
              </div>
              <div className="macro-val-row">
                <span className="macro-val">{currentCarbs.toFixed(1)}</span>
                <span className="macro-g">g</span>
              </div>
              <div className="macro-cal-sub">
                {Math.round(carbsKcal)} kcal • {carbsPct}% energy
              </div>
            </div>

            <div className="dist-macro-card card-protein">
              <div className="macro-card-top">
                <span className="macro-emoji">🥩</span>
                <span className="macro-name">Protein</span>
              </div>
              <div className="macro-val-row">
                <span className="macro-val">{currentProtein.toFixed(1)}</span>
                <span className="macro-g">g</span>
              </div>
              <div className="macro-cal-sub">
                {Math.round(proteinKcal)} kcal • {proteinPct}% energy
              </div>
            </div>

            <div className="dist-macro-card card-fat">
              <div className="macro-card-top">
                <span className="macro-emoji">🥑</span>
                <span className="macro-name">Total Fat</span>
              </div>
              <div className="macro-val-row">
                <span className="macro-val">{currentFat.toFixed(1)}</span>
                <span className="macro-g">g</span>
              </div>
              <div className="macro-cal-sub">
                {Math.round(fatKcal)} kcal • {fatPct}% energy
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
