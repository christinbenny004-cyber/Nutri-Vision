import React, { useState, useRef } from 'react';
import { UploadCloud, Image as ImageIcon, Sparkles, RefreshCw, ArrowRight } from 'lucide-react';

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
    <div className="symmetrical-uploader-container">
      <div 
        className={`uploader-box ${isDragOver ? 'drag-over' : ''} ${previewUrl ? 'has-preview' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !previewUrl && fileInputRef.current?.click()}
      >
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileInputChange} 
          accept="image/jpeg,image/png,image/webp" 
          style={{ display: 'none' }} 
        />

        {previewUrl ? (
          /* Symmetrical Image Selected Preview */
          <div className="preview-container">
            <div className="preview-image-wrapper">
              <img src={previewUrl} alt="Selected meal preview" className="preview-image" />
            </div>
            <div className="preview-actions">
              <button 
                type="button" 
                className="btn btn-outline btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                <RefreshCw size={14} /> Change Photo
              </button>
              <button 
                type="button" 
                className="btn btn-primary btn-lg analyze-btn-glow"
                onClick={(e) => {
                  e.stopPropagation();
                  onAnalyze();
                }}
                disabled={isAnalyzing}
              >
                <Sparkles size={18} /> Analyze Meal Now <ArrowRight size={16} />
              </button>
            </div>
          </div>
        ) : (
          /* Symmetrical Empty State Dropzone */
          <div className="dropzone-empty">
            <div className="dropzone-icon-circle">
              <UploadCloud size={32} />
            </div>
            <h3 className="dropzone-title">Upload Your Meal Photo</h3>
            <p className="dropzone-subtitle">
              Drag & drop your meal photo here, or click to browse
            </p>
            <div className="dropzone-buttons">
              <button 
                type="button" 
                className="btn btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                <ImageIcon size={16} /> Choose Image
              </button>
              <button 
                type="button" 
                className="btn btn-secondary sample-btn"
                onClick={loadSampleMeal}
                title="Load a pre-configured sample meal (Burger & Fries)"
              >
                <Sparkles size={16} /> Try Sample Meal
              </button>
            </div>
            <div className="dropzone-specs">
              <span>Supports JPG, PNG, WebP</span>
              <span>•</span>
              <span>Up to 15MB</span>
            </div>
          </div>
        )}
      </div>

      {/* Symmetrical 3-Card Value Proposition Feature Grid */}
      <div className="feature-grid-symmetrical">
        <div className="feature-mini-card">
          <span className="feature-emoji">🎯</span>
          <h4>Dual-Engine Vision</h4>
          <p>YOLOv8n localization + ViT fine-grained classification</p>
        </div>
        <div className="feature-mini-card">
          <span className="feature-emoji">🥗</span>
          <h4>118-Cuisine Coverage</h4>
          <p>Full Food-101 taxonomy + regional Indian specialties</p>
        </div>
        <div className="feature-mini-card">
          <span className="feature-emoji">🔬</span>
          <h4>Scientific Macros</h4>
          <p>Zero hallucinations — backed by USDA & IFCT 2017</p>
        </div>
      </div>
    </div>
  );
}
