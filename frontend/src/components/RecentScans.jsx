import React, { useEffect, useState } from 'react';
import { fetchMeals, getAssetUrl } from '../api/client';
import { filterKnownDetections } from '../state/mealSession';
import { Clock, ChevronRight, ArrowLeft } from 'lucide-react';

export default function RecentScans({ onSelectMeal, onBackToScanner }) {
  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchMeals()
      .then((data) => {
        setMeals(data.meals || []);
        setLoading(false);
      })
      .catch((err) => {
        setError('Failed to load past scans');
        setLoading(false);
      });
  }, []);

  return (
    <div style={{ maxWidth: '840px', margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', color: 'var(--color-dark-olive)' }}>Recent Meal Analyses</h2>
          <p style={{ color: 'var(--color-muted)', fontSize: '0.92rem' }}>
            Persisted in MongoDB storage
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onBackToScanner}>
          <ArrowLeft size={14} /> Back to Scanner
        </button>
      </div>

      {loading && (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--color-muted)' }}>
          Loading meal history...
        </div>
      )}

      {error && (
        <div style={{ color: 'var(--color-rose)', padding: '1rem', background: '#FFE4E6', borderRadius: '12px' }}>
          {error}
        </div>
      )}

      {!loading && meals.length === 0 && (
        <div className="detection-card" style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
          <p style={{ color: 'var(--color-muted)', marginBottom: '1.25rem' }}>No meals analyzed yet.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={onBackToScanner}>
            Scan Your First Meal
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {meals.map((meal) => {
          const formattedDate = new Date(meal.createdAt).toLocaleString();
          const visible = filterKnownDetections(meal.detections);
          const itemsCount = visible.length;
          const labelsList = visible.map(d => d.user_corrected_label || d.label).join(', ');

          return (
            <div 
              key={meal._id}
              className="detection-card"
              style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', cursor: 'pointer' }}
              onClick={() => onSelectMeal(meal)}
            >
              {(meal.imageUrl || meal.image_url) && (
                <div style={{ width: '84px', height: '84px', borderRadius: '14px', overflow: 'hidden', flexShrink: 0, background: '#FAF8ED' }}>
                  <img src={getAssetUrl(meal.imageUrl || meal.image_url)} alt="Meal" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
              )}
              <div style={{ flex: 1 }}>
                <h4 style={{ fontSize: '1.15rem', color: 'var(--color-dark-olive)', marginBottom: '0.2rem' }}>
                  {labelsList || 'Unlabeled Meal'}
                </h4>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Clock size={13} /> {formattedDate}
                  </span>
                  <span>{itemsCount} item{itemsCount === 1 ? '' : 's'} detected</span>
                </div>
              </div>
              <ChevronRight size={20} style={{ color: 'var(--color-muted)' }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
