import React, { useState, useRef } from 'react';
import { UploadCloud, Image as ImageIcon, Sparkles, RefreshCw } from 'lucide-react';

export default function ImageUploader({ onImageSelected, onAnalyze, isAnalyzing, previewUrl }) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        onImageSelected(file);
      }
    }
  };

  const handleFileInputChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      onImageSelected(e.target.files[0]);
    }
  };

  const loadSampleMeal = async (e) => {
    e.stopPropagation();
    try {
      const res = await fetch('/sample_meal.jpg');
      const blob = await res.blob();
      const file = new File([blob], 'sample_meal.jpg', { type: 'image/jpeg' });
      onImageSelected(file);
    } catch (err) {
      console.error('Failed to load sample image:', err);
    }
  };

  return (
    <div className="collage-uploader-wrap">
      {/* Background Lavender Accent Rectangle Shape */}
      <div className="collage-lavender-shape" aria-hidden="true" />

      {/* Forefront Upload Card (Layered & Offset) */}
      <div 
        className={`uploader-card-layer ${isDragOver ? 'drag-over' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input 
          type="file" 
          ref={fileInputRef}
          onChange={handleFileInputChange}
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
        />

        {previewUrl ? (
          <div className="preview-content" onClick={(e) => e.stopPropagation()}>
            <div style={{ maxWidth: '440px', margin: '0 auto 1.5rem', borderRadius: '18px', overflow: 'hidden', boxShadow: '0 16px 36px rgba(61, 74, 42, 0.14)' }}>
              <img 
                src={previewUrl} 
                alt="Selected meal photo" 
                style={{ width: '100%', height: 'auto', display: 'block' }} 
              />
            </div>
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
              <button 
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <RefreshCw size={14} /> Change Photo
              </button>
              <button 
                type="button"
                className="btn btn-primary"
                onClick={onAnalyze}
                disabled={isAnalyzing}
              >
                <Sparkles size={16} /> {isAnalyzing ? 'Analyzing Meal...' : 'Run Vision Pipeline'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="upload-icon-circle">
              <UploadCloud size={32} />
            </div>
            <h3 className="upload-title">Drop your meal photo here</h3>
            <p className="upload-subtitle">Supports JPEG, PNG, or WebP format</p>
            <div className="upload-actions">
              <button 
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                <ImageIcon size={16} /> Choose Photo
              </button>
              <button 
                type="button"
                className="btn btn-secondary"
                onClick={loadSampleMeal}
              >
                <Sparkles size={16} /> Try Sample Meal (Burger & Fries)
              </button>
            </div>
          </>
        )}

        {/* Decorative Solid Lime Circle with Dark Star (Lower-Right) */}
        <div className="decorative-star-circle" aria-hidden="true" title="Personalized Nutrition Star">
          <svg className="star-icon-svg" viewBox="0 0 24 24">
            <path d="M12 1.5L14.7 8.3L22 9.2L16.5 14.1L18.1 21.2L12 17.5L5.9 21.2L7.5 14.1L2 9.2L9.3 8.3L12 1.5Z" />
          </svg>
        </div>
      </div>
    </div>
  );
}
