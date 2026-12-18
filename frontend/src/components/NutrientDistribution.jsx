import React, { useState } from 'react';
import { Flame } from 'lucide-react';
import { computeMacroSummary } from '../state/mealSession';

export default function NutrientDistribution({ detections = [], activeFoodId }) {
  const [viewMode, setViewMode] = useState('active'); // 'active' | 'total'

  const summary = computeMacroSummary(detections, activeFoodId);
  if (summary.visible.length === 0) {
    return null;
  }

  const isTotal = viewMode === 'total';
  const metrics = isTotal ? summary.total : summary.active;
  const { activeItem, activeNutrition } = summary;

  const currentTitle = isTotal
    ? `Entire Meal (${summary.total.verifiedCount} Items)`
    : activeItem?.user_corrected_label || activeItem?.label || 'Selected Item';

  return (
    <div className="macro-card-modern">
      <div className="macro-card-header">
        <div className="macro-title-group">
          <div className="macro-flame-icon">
            <Flame size={16} />
          </div>
          <div>
            <h3 className="macro-card-title">{currentTitle}</h3>
            <span className="macro-card-subtitle">
              {isTotal
                ? 'Cumulative nutrition across meal'
                : `Reference: ${activeNutrition?.serving_unit || '100g serving'}`}
            </span>
          </div>
        </div>

        <div className="macro-toggle-pill">
          <button
            type="button"
            className={`toggle-btn ${!isTotal ? 'active' : ''}`}
            onClick={() => setViewMode('active')}
          >
            Item
          </button>
          <button
            type="button"
            className={`toggle-btn ${isTotal ? 'active' : ''}`}
            onClick={() => setViewMode('total')}
          >
            Total Meal
          </button>
        </div>
      </div>

      <div className="calorie-metric-row">
        <div className="calorie-number-group">
          <span className="calorie-huge">
            {metrics.calories !== null ? Math.round(metrics.calories) : '—'}
          </span>
          <span className="calorie-unit">
            {metrics.calories !== null ? 'kcal' : 'unverified'}
          </span>
        </div>
        <div className="macro-legend-pills">
          <span className="legend-chip chip-carbs">🍞 Carbs {metrics.carbsPct}%</span>
          <span className="legend-chip chip-protein">🥩 Protein {metrics.proteinPct}%</span>
          <span className="legend-chip chip-fat">🥑 Fat {metrics.fatPct}%</span>
        </div>
      </div>

      <div className="energy-split-bar" aria-label="Energy Distribution Bar">
        <div className="bar-carbs" style={{ width: `${metrics.carbsPct}%` }} title={`Carbs: ${metrics.carbsPct}%`} />
        <div className="bar-protein" style={{ width: `${metrics.proteinPct}%` }} title={`Protein: ${metrics.proteinPct}%`} />
        <div className="bar-fat" style={{ width: `${metrics.fatPct}%` }} title={`Fat: ${metrics.fatPct}%`} />
      </div>

      <div className="macro-bento-row">
        <div className="bento-macro-item item-carbs">
          <span className="bento-label">Carbs</span>
          <span className="bento-grams">{metrics.carbs.toFixed(1)}g</span>
          <span className="bento-sub">{Math.round(metrics.carbsKcal)} kcal</span>
        </div>

        <div className="bento-macro-item item-protein">
          <span className="bento-label">Protein</span>
          <span className="bento-grams">{metrics.protein.toFixed(1)}g</span>
          <span className="bento-sub">{Math.round(metrics.proteinKcal)} kcal</span>
        </div>

        <div className="bento-macro-item item-fat">
          <span className="bento-label">Total Fat</span>
          <span className="bento-grams">{metrics.fat.toFixed(1)}g</span>
          <span className="bento-sub">{Math.round(metrics.fatKcal)} kcal</span>
        </div>
      </div>

      <div className="macro-card-footer-note">
        <span>
          Authoritative Source:{' '}
          {isTotal
            ? 'USDA FDC / IFCT 2017 (verified items only)'
            : activeNutrition?.citations?.[0]?.source ||
              activeNutrition?.source ||
              'No verified source match'}
          {!isTotal && activeNutrition?.retrieval_method && (
            <>
              {' · '}
              {activeNutrition.retrieval_method === 'exact'
                ? 'Exact Match'
                : activeNutrition.retrieval_method === 'hybrid_rag'
                ? 'Hybrid RAG'
                : 'Unverified'}
            </>
          )}
        </span>
      </div>
    </div>
  );
}
