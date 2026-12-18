import React from 'react';
import { Edit3, Layers, BookOpen, AlertTriangle } from 'lucide-react';
import { filterKnownDetections } from '../state/mealSession';

const RETRIEVAL_META = {
  exact: { label: 'Exact Match', className: 'rag-badge rag-badge-exact' },
  hybrid_rag: { label: 'Hybrid RAG', className: 'rag-badge rag-badge-hybrid' },
  none: { label: 'Unverified', className: 'rag-badge rag-badge-none' },
};

export default function DetectionList({ 
  detections = [], 
  activeFoodId, 
  onSelectDetection, 
  onOpenFeedback,
  onQuickCorrect 
}) {
  const visibleDetections = filterKnownDetections(detections);

  if (visibleDetections.length === 0) {
    return (
      <div className="detection-empty-card">
        <p className="empty-title">No recognizable food items detected</p>
        <p className="empty-subtitle">
          Unknown food regions have been hidden. Try uploading a clearer photo with good lighting.
        </p>
      </div>
    );
  }

  return (
    <div className="detections-container-modern">
      <div className="detections-header-modern">
        <div className="detections-title-wrap">
          <Layers size={18} className="detections-icon" />
          <h3 className="detections-title">Detected Food Items</h3>
        </div>
        <span className="detections-count-pill">{visibleDetections.length} Classified</span>
      </div>

      <div className="detection-cards-stack">
        {visibleDetections.map((det) => {
          const isActive = det.food_id === activeFoodId;
          const confidencePercent = Math.round(det.confidence * 100);
          const displayLabel = det.user_corrected_label || det.label;
          const isCorrected = Boolean(det.user_corrected_label);
          const nutr = det.nutrition;
          const hasMacros = nutr && typeof nutr.calories_kcal === 'number';
          const retrievalInfo = nutr?.retrieval_method
            ? RETRIEVAL_META[nutr.retrieval_method] || null
            : null;
          const taxonomyLabel = [nutr?.cuisine, nutr?.category].filter(Boolean).join(' • ');
          const citations = Array.isArray(nutr?.citations) ? nutr.citations : [];

          return (
            <div 
              key={det.food_id}
              className={`detection-card-modern ${isActive ? 'active' : ''}`}
              onClick={() => onSelectDetection && onSelectDetection(det.food_id)}
            >
              {/* Top Row: Label, Confidence, and Action */}
              <div className="detection-card-top-row">
                <div className="detection-name-block">
                  <div className="detection-meta-row">
                    <span className="item-id-tag">{det.food_id.replace('_', ' ').toUpperCase()}</span>
                    {taxonomyLabel && (
                      <span className="rag-taxonomy-pill">{taxonomyLabel}</span>
                    )}
                    {retrievalInfo && (
                      <span
                        className={retrievalInfo.className}
                        title={
                          typeof nutr.retrieval_score === 'number'
                            ? `Retrieval score: ${(nutr.retrieval_score * 100).toFixed(0)}%`
                            : retrievalInfo.label
                        }
                      >
                        {retrievalInfo.label}
                      </span>
                    )}
                    {nutr?.needs_review && (
                      <span className="rag-review-pill" title="Approximate or unmatched nutrition record">
                        <AlertTriangle size={11} /> Needs Review
                      </span>
                    )}
                  </div>
                  <h4 className="food-name-heading">
                    {displayLabel}
                    {isCorrected && <span className="corrected-badge">Corrected</span>}
                  </h4>
                </div>

                <div className="detection-badges-right">
                  <span className="confidence-chip" title="Vision Transformer Classifier Confidence">
                    {confidencePercent}% match
                  </span>
                  <button
                    type="button"
                    className="quick-edit-icon-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenFeedback && onOpenFeedback(det);
                    }}
                    title="Correct this food label"
                  >
                    <Edit3 size={14} />
                  </button>
                </div>
              </div>

              {/* Middle Row: Quick Macro Summary or Unverified Notice */}
              {hasMacros ? (
                <div className="detection-macro-snippet">
                  <span>{nutr.calories_kcal} kcal</span>
                  <span>•</span>
                  <span>{nutr.protein_g}g protein</span>
                  <span>•</span>
                  <span>{nutr.carbs_g}g carbs</span>
                  <span>•</span>
                  <span>{nutr.fat_g}g fat</span>
                </div>
              ) : (
                <div className="detection-macro-snippet rag-unverified-note">
                  <span>No verified macro match — edit label to look up another dish</span>
                </div>
              )}

              {/* Grounded RAG Summary & Citations */}
              {nutr?.summary && (
                <p className="rag-summary-text">{nutr.summary}</p>
              )}

              {citations.length > 0 && (
                <div className="rag-citations-row">
                  <BookOpen size={12} className="rag-citation-icon" />
                  <span>
                    {citations
                      .map((c) => `${c.source} (${c.matched_label})`)
                      .join(' · ')}
                  </span>
                </div>
              )}

              {/* Bottom Row: ViT Alternatives Pills */}
              {det.top_5_alternatives && det.top_5_alternatives.length > 0 && (
                <div className="alternatives-wrapper">
                  <span className="alternatives-caption">Alternatives:</span>
                  <div className="alternatives-chips">
                    {det.top_5_alternatives.slice(0, 3).map((alt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="alt-chip-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickCorrect && onQuickCorrect(det, alt);
                        }}
                        title={`Correct label to '${alt}'`}
                      >
                        {alt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
