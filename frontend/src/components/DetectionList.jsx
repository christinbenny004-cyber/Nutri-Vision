import React from 'react';
import { Edit3, Layers, Apple } from 'lucide-react';

export default function DetectionList({ 
  detections = [], 
  activeFoodId, 
  onSelectDetection, 
  onOpenFeedback,
  onQuickCorrect 
}) {
  if (!detections || detections.length === 0) {
    return (
      <div className="detection-card">
        <p style={{ color: 'var(--color-muted)', textAlign: 'center' }}>No food items identified.</p>
      </div>
    );
  }

  return (
    <div className="detections-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
        <h3 style={{ fontSize: '1.2rem', color: 'var(--color-dark-olive)' }}>
          Identified Food Items ({detections.length})
        </h3>
        <span style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>Sorted by confidence</span>
      </div>

      {detections.map((det) => {
        const isActive = det.food_id === activeFoodId;
        const confidencePercent = (det.confidence * 100).toFixed(1);
        const yoloConfPercent = det.yolo_confidence ? (det.yolo_confidence * 100).toFixed(1) : null;
        const displayLabel = det.user_corrected_label || det.label;
        const isCorrected = Boolean(det.user_corrected_label);

        return (
          <div 
            key={det.food_id}
            className={`detection-card ${isActive ? 'active' : ''}`}
            onClick={() => onSelectDetection && onSelectDetection(det.food_id)}
          >
            <div className="detection-header">
              <div>
                <div className="food-id-chip">{det.food_id}</div>
                <div className="food-label-title">
                  <span>{displayLabel}</span>
                  {isCorrected && (
                    <span 
                      style={{ 
                        fontSize: '0.72rem', 
                        color: 'var(--color-dark-olive)', 
                        backgroundColor: 'var(--color-lime)', 
                        padding: '0.2rem 0.6rem', 
                        borderRadius: '9999px',
                        fontWeight: 600,
                      }}
                      title={`Originally detected as: ${det.label}`}
                    >
                      Corrected
                    </span>
                  )}
                </div>
              </div>

              <div className="confidence-pill">
                {confidencePercent}%
              </div>
            </div>

            {/* Model Metadata Badges */}
            <div className="metadata-row">
              {det.yolo_label ? (
                <div className="meta-badge yolo" title="YOLO detector region localization class">
                  <Layers size={12} />
                  <span>YOLO: {det.yolo_label} ({yoloConfPercent}%)</span>
                </div>
              ) : (
                <div className="meta-badge" title="No separate YOLO region box; full image classified">
                  <span>Single-Item Fallback</span>
                </div>
              )}

              <div className="meta-badge" title="Bounding Box Coordinates">
                <span>[{det.bounding_box.x}, {det.bounding_box.y}, {det.bounding_box.w}×{det.bounding_box.h}]</span>
              </div>
            </div>

            {/* USDA Nutrition Preview (Real USDA reference, never fabricated) */}
            {det.nutrition ? (
              <div style={{
                backgroundColor: 'var(--color-lavender-light)',
                border: '1px solid var(--color-lavender)',
                borderRadius: '14px',
                padding: '0.75rem 1rem',
                margin: '0.85rem 0',
                fontSize: '0.82rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--color-dark-olive)', fontWeight: 700, marginBottom: '0.35rem' }}>
                  <Apple size={15} />
                  <span>Verified Nutrition: {det.nutrition.source || 'USDA FDC'} (per {det.nutrition.serving_unit || '100g'})</span>
                </div>
                <div style={{ display: 'flex', gap: '1.2rem', color: 'var(--color-muted)', flexWrap: 'wrap' }}>
                  <span>Calories: <strong style={{ color: 'var(--color-dark-olive)' }}>{Math.round(det.nutrition.calories_kcal)} kcal</strong></span>
                  <span>Protein: <strong style={{ color: 'var(--color-dark-olive)' }}>{det.nutrition.protein_g}g</strong></span>
                  <span>Carbs: <strong style={{ color: 'var(--color-dark-olive)' }}>{det.nutrition.carbs_g}g</strong></span>
                  <span>Fat: <strong style={{ color: 'var(--color-dark-olive)' }}>{det.nutrition.fat_g}g</strong></span>
                </div>
              </div>
            ) : (
              <div style={{
                backgroundColor: 'rgba(217, 201, 240, 0.25)',
                borderRadius: '12px',
                padding: '0.55rem 0.85rem',
                margin: '0.75rem 0',
                fontSize: '0.78rem',
                color: 'var(--color-muted)'
              }}>
                ℹ️ Nutrition data pending full USDA FoodData Central mapping for "{det.label}".
              </div>
            )}

            {/* Top Alternatives (Interactive Lime Pills) */}
            {det.top_5_alternatives && det.top_5_alternatives.length > 0 && (
              <div className="alternatives-section">
                <div className="alternatives-label">
                  ViT Top Alternatives (click to switch):
                </div>
                <div className="alternative-pills">
                  {det.top_5_alternatives.map((alt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="alt-pill"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickCorrect(det, alt);
                      }}
                      title={`Quickly correct label to ${alt}`}
                    >
                      {alt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Action Button */}
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button 
                type="button"
                className="btn btn-primary btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenFeedback(det);
                }}
              >
                <Edit3 size={13} /> Correct Label
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
