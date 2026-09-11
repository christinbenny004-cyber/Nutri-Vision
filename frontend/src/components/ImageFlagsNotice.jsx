import React from 'react';
import { SunMedium, ImageDown, Layers } from 'lucide-react';

export default function ImageFlagsNotice({ imageFlags }) {
  if (!imageFlags) return null;

  const { low_lighting, low_resolution, single_item_fallback } = imageFlags;

  if (!low_lighting && !low_resolution && !single_item_fallback) {
    return null;
  }

  return (
    <div className="flags-container">
      {low_lighting && (
        <div className="flag-alert">
          <SunMedium size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div className="flag-alert-content">
            <h4>Low Lighting Detected</h4>
            <p>This photo appears dim (mean brightness &lt; 50). Fine-grained classification accuracy may be slightly reduced in low light.</p>
          </div>
        </div>
      )}

      {low_resolution && (
        <div className="flag-alert">
          <ImageDown size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div className="flag-alert-content">
            <h4>Low Resolution Image</h4>
            <p>Image dimensions are under 480px. High-definition photos allow YOLO and ViT to capture finer food textures.</p>
          </div>
        </div>
      )}

      {single_item_fallback && (
        <div className="flag-alert info">
          <Layers size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div className="flag-alert-content">
            <h4>Single-Item Fallback Active</h4>
            <p>YOLO detected no separate food boundaries in this photo. The entire meal scene was classified directly as a single dish.</p>
          </div>
        </div>
      )}
    </div>
  );
}
