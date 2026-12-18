import React from 'react';
import { Database, Sparkles, AlertTriangle } from 'lucide-react';

export default function NutritionNotice({ status, detections = [] }) {
  const isRag = status === 'rag_enabled_usda_ifct';
  const isFallback = status === 'fallback_static_table';

  const exactCount = detections.filter((d) => d.nutrition?.retrieval_method === 'exact').length;
  const ragCount = detections.filter((d) => d.nutrition?.retrieval_method === 'hybrid_rag').length;
  const reviewCount = detections.filter((d) => d.nutrition?.needs_review).length;

  return (
    <div className="nutrition-banner">
      {isRag ? (
        <Sparkles size={18} style={{ flexShrink: 0, color: 'var(--color-dark-olive)' }} />
      ) : isFallback ? (
        <AlertTriangle size={18} style={{ flexShrink: 0, color: 'var(--color-amber)' }} />
      ) : (
        <Database size={18} style={{ flexShrink: 0, color: 'var(--color-dark-olive)' }} />
      )}
      <div>
        <strong>
          {isRag
            ? 'Hybrid RAG Nutrition Extraction Active:'
            : isFallback
              ? 'Static Nutrition Fallback Active:'
              : 'Verified Nutrition Lookup:'}
        </strong>{' '}
        {isRag
          ? 'Grounded retrieval against USDA FoodData Central & IFCT 2017 (per 100g). Numeric values are never hallucinated.'
          : isFallback
            ? 'RAG service was unreachable; exact static lookup from USDA FDC & IFCT 2017 was used.'
            : 'Nutrition values are sourced verbatim from USDA FoodData Central & IFCT 2017 (per 100g).'}
        {detections.length > 0 && (
          <span className="nutrition-banner-stats">
            {' '}
            ({exactCount} exact · {ragCount} hybrid RAG
            {reviewCount > 0 ? ` · ${reviewCount} needs review` : ''})
          </span>
        )}
      </div>
    </div>
  );
}
