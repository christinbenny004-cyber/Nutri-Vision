import React, { useState } from 'react';
import { X, Check } from 'lucide-react';

export default function FeedbackModal({ item, mealId, onClose, onSubmit }) {
  const [selectedLabel, setSelectedLabel] = useState(item.user_corrected_label || item.label);
  const [notes, setNotes] = useState('');
  const [isAlternative, setIsAlternative] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!item) return null;

  const handleAlternativeClick = (alt) => {
    setSelectedLabel(alt);
    setIsAlternative(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedLabel.trim()) return;

    setIsSubmitting(true);
    try {
      await onSubmit({
        meal_id: mealId,
        food_id: item.food_id,
        original_label: item.label,
        corrected_label: selectedLabel.trim(),
        is_alternative_selected: isAlternative,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      console.error('Feedback submit error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span style={{ fontSize: '0.74rem', color: 'var(--color-muted)', fontWeight: 700, textTransform: 'uppercase' }}>
              {item.food_id} Correction
            </span>
            <h3 style={{ fontSize: '1.35rem', color: 'var(--color-dark-olive)' }}>Correct Food Label</h3>
          </div>
          <button 
            type="button" 
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-dark-olive)' }}
            onClick={onClose}
          >
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ backgroundColor: 'var(--color-lavender-light)', padding: '0.85rem 1.15rem', borderRadius: '14px', marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--color-muted)' }}>Original model prediction:</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-dark-olive)' }}>
              {item.label} <span style={{ fontSize: '0.82rem', color: 'var(--color-muted)', fontWeight: 500 }}>({(item.confidence * 100).toFixed(1)}%)</span>
            </div>
          </div>

          {item.top_5_alternatives && item.top_5_alternatives.length > 0 && (
            <div className="form-group">
              <label className="form-label">Pick from ViT Alternatives:</label>
              <div className="alternative-pills">
                {item.top_5_alternatives.map((alt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`alt-pill ${selectedLabel === alt ? 'active' : ''}`}
                    onClick={() => handleAlternativeClick(alt)}
                  >
                    {alt}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Or Enter Correct Food Name:</label>
            <input
              type="text"
              className="form-input"
              value={selectedLabel}
              onChange={(e) => {
                setSelectedLabel(e.target.value);
                setIsAlternative(false);
              }}
              placeholder="e.g. Avocado Toast"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Notes for ML Training (optional):</label>
            <input
              type="text"
              className="form-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. homemade recipe with special sauce"
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting || !selectedLabel.trim()}>
              <Check size={16} /> {isSubmitting ? 'Saving...' : 'Confirm Correction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
