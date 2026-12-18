import React, { useEffect, useState } from 'react';
import { Sparkles, History, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { fetchHealth } from '../api/client';

export default function Header({ onToggleHistory, showHistory }) {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    fetchHealth()
      .then(data => setHealth(data))
      .catch(() => setHealth({ status: 'offline', inference_service: 'unreachable' }));
  }, []);

  const isHealthy = health?.status === 'ok' && health?.inference_service === 'healthy';

  return (
    <header className="site-header">
      <div className="header-inner">
        {/* Left: Brand Identity */}
        <div className="brand-wrap" onClick={() => window.location.reload()} role="button" tabIndex={0}>
          <div className="brand-icon-box">
            <Sparkles size={18} className="brand-sparkle" />
          </div>
          <div className="brand-titles">
            <span className="brand-title">NutriVision</span>
            <span className="brand-badge">Food AI</span>
          </div>
        </div>

        {/* Center: Symmetrical System Health Pill */}
        <div className="header-center">
          <div className={`status-pill ${isHealthy ? 'status-online' : 'status-pending'}`}>
            <span className="status-dot" />
            <span className="status-label">{isHealthy ? 'Dual-Engine ML Ready' : 'Connecting Engine...'}</span>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="header-actions">
          <button 
            type="button"
            className={`btn btn-sm ${showHistory ? 'btn-secondary' : 'btn-primary'}`}
            onClick={onToggleHistory}
          >
            {showHistory ? (
              <>
                <ArrowLeft size={14} />
                <span>Scanner</span>
              </>
            ) : (
              <>
                <History size={14} />
                <span>Recent Scans</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
