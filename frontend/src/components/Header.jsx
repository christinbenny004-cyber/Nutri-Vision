import React, { useEffect, useState } from 'react';
import { Activity, Database, History, Camera, X } from 'lucide-react';
import { fetchHealth } from '../api/client';

export default function Header({ onToggleHistory, showHistory }) {
  const [health, setHealth] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then(data => setHealth(data))
      .catch(() => setHealth({ status: 'offline', inference_service: 'unreachable' }));
  }, []);

  const isHealthy = health?.status === 'ok' && health?.inference_service === 'healthy';

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          {/* Top-Left Brand Logo */}
          <div className="brand-wrap" onClick={() => window.location.reload()}>
            <span className="brand-text">A. Caldwell</span>
            <span className="brand-subtitle">NutriVision • Food AI</span>
          </div>

          {/* Desktop Navigation */}
          <nav className="header-nav" aria-label="Header Actions">
            <div className="status-pill">
              <span className="status-dot" />
              <span>{isHealthy ? 'Models Online' : 'Engine Starting...'}</span>
            </div>

            <div className="status-pill lavender" title="USDA FoodData Central and IFCT 2017 verified databases active">
              <Database size={13} />
              <span>USDA & IFCT: Active</span>
            </div>

            <button 
              type="button"
              className={`btn btn-sm ${showHistory ? 'btn-secondary' : 'btn-primary'}`}
              onClick={onToggleHistory}
            >
              <History size={14} />
              <span>{showHistory ? 'Back to Scanner' : 'Recent History'}</span>
            </button>
          </nav>

          {/* Mobile Hamburger Toggle */}
          <button 
            type="button"
            className={`hamburger-toggle ${mobileMenuOpen ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Navigation"
          >
            <span className="hamburger-line" />
            <span className="hamburger-line" />
            <span className="hamburger-line" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer Overlay */}
      <div className={`mobile-drawer ${mobileMenuOpen ? 'open' : ''}`} onClick={() => setMobileMenuOpen(false)}>
        <div className="mobile-drawer-content" onClick={(e) => e.stopPropagation()}>
          <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="brand-text">A. Caldwell</span>
            <button 
              type="button" 
              className="btn btn-sm btn-outline" 
              onClick={() => setMobileMenuOpen(false)}
            >
              <X size={16} />
            </button>
          </div>

          <button 
            type="button" 
            className="btn btn-primary"
            onClick={() => {
              onToggleHistory();
              setMobileMenuOpen(false);
            }}
          >
            <History size={16} />
            <span>{showHistory ? 'Food Scanner' : 'Meal History'}</span>
          </button>

          <div className="status-pill" style={{ justifyContent: 'center' }}>
            <span className="status-dot" />
            <span>{isHealthy ? 'YOLO + ViT Online' : 'Engine Starting...'}</span>
          </div>

          <div className="status-pill lavender" style={{ justifyContent: 'center' }}>
            <Database size={14} />
            <span>USDA & IFCT: Active</span>
          </div>
        </div>
      </div>
    </>
  );
}
