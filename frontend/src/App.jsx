import React, { useEffect, useState } from 'react';
import Header from './components/Header';
import ImageUploader from './components/ImageUploader';
import CanvasViewer from './components/CanvasViewer';
import DetectionList from './components/DetectionList';
import NutrientDistribution from './components/NutrientDistribution';
import FeedbackModal from './components/FeedbackModal';
import RecentScans from './components/RecentScans';
import NutritionNotice from './components/NutritionNotice';
import { analyzeMeal, submitFeedback, getAssetUrl } from './api/client';
import {
  normalizeMeal,
  filterKnownDetections,
  applyCorrectionPatch,
} from './state/mealSession';
import { ArrowLeft, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';

export default function App() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [activeFoodId, setActiveFoodId] = useState(null);
  const [feedbackItem, setFeedbackItem] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleImageSelected = (file) => {
    setSelectedFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setAnalysisResult(null);
    setError(null);
    setActiveFoodId(null);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;

    setIsAnalyzing(true);
    setError(null);

    try {
      const raw = await analyzeMeal(selectedFile);
      const normalized = normalizeMeal(raw, getAssetUrl);
      setAnalysisResult(normalized);
      setActiveFoodId(normalized.initialActiveFoodId);
    } catch (err) {
      console.error('Analysis error:', err);
      setError(
        err.response?.data?.detail ||
        err.response?.data?.error ||
        err.message ||
        'Failed to analyze meal. Please ensure backend and inference service are running.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const applyAndSubmitCorrection = async (feedbackPayload) => {
    setAnalysisResult((prev) =>
      applyCorrectionPatch(prev, {
        foodId: feedbackPayload.food_id,
        correctedLabel: feedbackPayload.corrected_label,
      })
    );

    const feedbackRes = await submitFeedback(feedbackPayload);
    if (feedbackRes && 'nutrition' in feedbackRes) {
      setAnalysisResult((prev) =>
        applyCorrectionPatch(prev, {
          foodId: feedbackPayload.food_id,
          correctedLabel: feedbackPayload.corrected_label,
          nutrition: feedbackRes.nutrition,
          nutritionDatabaseStatus: feedbackRes.nutrition_database_status,
        })
      );
    }
  };

  const handleQuickCorrect = async (det, alternativeLabel) => {
    const previousLabel = det.user_corrected_label || det.label;
    try {
      await applyAndSubmitCorrection({
        meal_id: analysisResult?.meal_id,
        food_id: det.food_id,
        original_label: det.label,
        corrected_label: alternativeLabel,
        is_alternative_selected: true,
        notes: `Quick corrected from '${previousLabel}'`,
      });
    } catch (err) {
      console.error('Quick correction feedback failed:', err);
    }
  };

  const handleFeedbackSubmit = async (feedbackData) => {
    await applyAndSubmitCorrection({
      ...feedbackData,
      meal_id: feedbackData.meal_id || analysisResult?.meal_id,
    });
  };

  const handleReset = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setAnalysisResult(null);
    setActiveFoodId(null);
    setError(null);
  };

  const handleSelectPastMeal = (meal) => {
    const normalized = normalizeMeal(meal, getAssetUrl);
    setAnalysisResult(normalized);
    setPreviewUrl(normalized.image_url);
    setSelectedFile(null);
    setShowHistory(false);
    setActiveFoodId(normalized.initialActiveFoodId);
  };

  const visibleDetections = filterKnownDetections(analysisResult?.detections);

  return (
    <div className="app-container">
      <Header
        onToggleHistory={() => setShowHistory(!showHistory)}
        showHistory={showHistory}
      />

      <main className="main-content">
        {showHistory ? (
          <RecentScans
            onSelectMeal={handleSelectPastMeal}
            onBackToScanner={() => setShowHistory(false)}
          />
        ) : (
          <>
            {!analysisResult && !isAnalyzing && (
              <section className="symmetrical-hero">
                <div className="hero-pill-badge">
                  <Sparkles size={13} className="hero-badge-icon" />
                  <span>Dual-Engine Food Vision Intelligence</span>
                </div>
                <h1 className="hero-title-main">
                  Detect. Analyze. <span className="hero-title-accent">Nourish.</span>
                </h1>
                <p className="hero-subtitle-clean">
                  Instant food localization, 118-cuisine recognition, and verified scientific nutrition.
                </p>
              </section>
            )}

            {error && (
              <div className="error-banner-modern">
                <div className="error-left">
                  <AlertCircle size={18} />
                  <span>{error}</span>
                </div>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setError(null)}>
                  Dismiss
                </button>
              </div>
            )}

            {isAnalyzing ? (
              <div className="scanner-loading-box">
                <div className="scanner-radar">
                  <div className="radar-circle circle-1" />
                  <div className="radar-circle circle-2" />
                  <div className="radar-scan-line" />
                  <Sparkles size={36} className="radar-center-icon" />
                </div>
                <h3 className="scanner-title">Analyzing Meal Scene</h3>
                <p className="scanner-subtitle">
                  Running dual-engine inference: YOLOv8n localization + ViT-Base 118-class classifier...
                </p>
                <div className="scanner-progress-bar">
                  <div className="scanner-progress-fill" />
                </div>
              </div>
            ) : !analysisResult ? (
              <ImageUploader
                onImageSelected={handleImageSelected}
                onAnalyze={handleAnalyze}
                isAnalyzing={isAnalyzing}
                previewUrl={previewUrl}
              />
            ) : (
              <div className="results-container-modern">
                <div className="results-toolbar-modern">
                  <button type="button" className="btn btn-outline btn-sm" onClick={handleReset}>
                    <ArrowLeft size={14} /> Scan New Meal
                  </button>

                  <div className="toolbar-center-stats">
                    <span className="toolbar-stat-item">
                      <strong>{visibleDetections.length}</strong> {visibleDetections.length === 1 ? 'Food' : 'Foods'} Localized
                    </span>
                    {analysisResult.image_flags?.low_lighting && (
                      <span className="lighting-pill-warning">
                        Low Lighting Detected
                      </span>
                    )}
                    {analysisResult.image_flags?.low_resolution && (
                      <span className="lighting-pill-warning">
                        Low Resolution Image
                      </span>
                    )}
                  </div>

                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleReset}>
                    <RefreshCw size={13} /> Reset
                  </button>
                </div>

                <div className="bento-results-grid">
                  <div className="bento-col bento-col-left">
                    <CanvasViewer
                      imageUrl={analysisResult.image_url || previewUrl}
                      detections={visibleDetections}
                      activeFoodId={activeFoodId}
                      onSelectDetection={(id) => setActiveFoodId(id)}
                    />
                  </div>

                  <div className="bento-col bento-col-right">
                    <NutrientDistribution
                      detections={visibleDetections}
                      activeFoodId={activeFoodId}
                    />

                    <DetectionList
                      detections={visibleDetections}
                      activeFoodId={activeFoodId}
                      onSelectDetection={(id) => setActiveFoodId(id)}
                      onOpenFeedback={(det) => setFeedbackItem(det)}
                      onQuickCorrect={handleQuickCorrect}
                    />
                  </div>
                </div>

                <NutritionNotice
                  status={analysisResult.nutrition_database_status}
                  detections={visibleDetections}
                />
              </div>
            )}
          </>
        )}
      </main>

      {feedbackItem && (
        <FeedbackModal
          item={feedbackItem}
          mealId={analysisResult?.meal_id}
          onClose={() => setFeedbackItem(null)}
          onSubmit={handleFeedbackSubmit}
        />
      )}
    </div>
  );
}
