import React, { useState } from 'react';
import Header from './components/Header';
import ImageUploader from './components/ImageUploader';
import CanvasViewer from './components/CanvasViewer';
import DetectionList from './components/DetectionList';
import ImageFlagsNotice from './components/ImageFlagsNotice';
import NutritionNotice from './components/NutritionNotice';
import NutrientDistribution from './components/NutrientDistribution';
import FeedbackModal from './components/FeedbackModal';
import RecentScans from './components/RecentScans';
import { analyzeMeal, submitFeedback, getAssetUrl } from './api/client';
import { ArrowLeft, AlertTriangle } from 'lucide-react';

export default function App() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [activeFoodId, setActiveFoodId] = useState(null);
  const [feedbackItem, setFeedbackItem] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState(null);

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
      const data = await analyzeMeal(selectedFile);
      setAnalysisResult(data);
      if (data.detections && data.detections.length > 0) {
        setActiveFoodId(data.detections[0].food_id);
      }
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

  const handleQuickCorrect = async (det, alternativeLabel) => {
    const previousLabel = det.user_corrected_label || det.label;

    setAnalysisResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        detections: prev.detections.map((d) =>
          d.food_id === det.food_id ? { ...d, user_corrected_label: alternativeLabel } : d
        ),
      };
    });

    try {
      await submitFeedback({
        meal_id: analysisResult.meal_id,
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
    setAnalysisResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        detections: prev.detections.map((d) =>
          d.food_id === feedbackData.food_id
            ? { ...d, user_corrected_label: feedbackData.corrected_label }
            : d
        ),
      };
    });

    await submitFeedback(feedbackData);
  };

  const handleReset = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setAnalysisResult(null);
    setActiveFoodId(null);
    setError(null);
  };

  const handleSelectPastMeal = (meal) => {
    setAnalysisResult(meal);
    setPreviewUrl(getAssetUrl(meal.imageUrl || meal.image_url));
    setSelectedFile(null);
    setShowHistory(false);
    if (meal.detections && meal.detections.length > 0) {
      setActiveFoodId(meal.detections[0].food_id);
    }
  };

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
            {/* Hero Section */}
            {!analysisResult && !isAnalyzing && (
              <section className="hero-wrapper">
                {/* Organic Blob Icon Badge */}
                <div className="organic-blob-badge">
                  <svg className="organic-blob-icon" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                    <path d="M24 4C26.5 14 34 16.5 44 19C34 21.5 26.5 24 24 34C21.5 24 14 21.5 4 19C14 16.5 21.5 14 24 4Z" />
                    <circle cx="24" cy="24" r="5" />
                  </svg>
                </div>

                <h1 className="hero-heading">NutriVision</h1>
                <p className="hero-subheading">Customized Meal Plans & Dual-Engine Food Vision</p>
              </section>
            )}

            {/* Error Message */}
            {error && (
              <div 
                style={{
                  backgroundColor: '#FFE4E6',
                  border: '1px solid #FDA4AF',
                  color: '#9F1239',
                  padding: '1rem 1.25rem',
                  borderRadius: '16px',
                  marginBottom: '1.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <AlertTriangle size={20} style={{ color: '#E11D48', flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <strong>Error:</strong> {error}
                </div>
                <button type="button" className="btn btn-sm btn-outline" onClick={() => setError(null)}>
                  Dismiss
                </button>
              </div>
            )}

            {/* Upload or Loading Box */}
            {isAnalyzing ? (
              <div className="loading-box">
                <div className="spinner" />
                <h3 style={{ fontSize: '1.4rem', color: 'var(--color-dark-olive)', marginBottom: '0.4rem' }}>
                  Analyzing Meal Photo...
                </h3>
                <p style={{ color: 'var(--color-muted)', fontSize: '0.92rem' }}>
                  Localizing food boundaries with YOLOv8 and classifying dish crops with ViT Food-101.
                </p>
                <div className="progress-steps">
                  <div className="progress-step active">
                    <span>⚡ Forwarding image to FastAPI inference worker</span>
                  </div>
                  <div className="progress-step active">
                    <span>🎯 YOLOv8n localizing food bounding boxes</span>
                  </div>
                  <div className="progress-step active">
                    <span>🧠 ViT Food-101 generating top predictions & alternatives</span>
                  </div>
                  <div className="progress-step">
                    <span>💾 Enriching with USDA reference table & persisting to MongoDB</span>
                  </div>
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
              /* Results View */
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleReset}>
                    <ArrowLeft size={14} /> Scan Another Photo
                  </button>
                  <div style={{ fontSize: '0.82rem', color: 'var(--color-muted)', fontWeight: 500 }}>
                    Model: <code style={{ color: 'var(--color-dark-olive)', fontWeight: 700 }}>{analysisResult.model_version}</code>
                  </div>
                </div>

                {/* Plain-Language Image Flags Notice */}
                <ImageFlagsNotice imageFlags={analysisResult.image_flags} />

                {/* Nutrition Database Notice */}
                <NutritionNotice />

                {/* Nutrients and Calories Distribution */}
                <NutrientDistribution
                  detections={analysisResult.detections || []}
                  activeFoodId={activeFoodId}
                  onSelectDetection={(id) => setActiveFoodId(id)}
                />

                {/* 2-Column Results Grid */}
                <div className="results-grid">
                  <CanvasViewer
                    imageUrl={analysisResult.image_url || previewUrl}
                    detections={analysisResult.detections || []}
                    activeFoodId={activeFoodId}
                    onSelectDetection={(id) => setActiveFoodId(id)}
                  />

                  <DetectionList
                    detections={analysisResult.detections || []}
                    activeFoodId={activeFoodId}
                    onSelectDetection={(id) => setActiveFoodId(id)}
                    onOpenFeedback={(det) => setFeedbackItem(det)}
                    onQuickCorrect={handleQuickCorrect}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Feedback / Correction Modal */}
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
