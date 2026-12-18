import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { filterKnownDetections } from '../state/mealSession';

const PALETTE = [
  { border: '#3D4A2A', fill: 'rgba(61, 74, 42, 0.22)', tagBg: '#3D4A2A', tagText: '#FFFFFF' },
  { border: '#84CC16', fill: 'rgba(132, 204, 22, 0.25)', tagBg: '#84CC16', tagText: '#1E293B' },
  { border: '#9333EA', fill: 'rgba(147, 51, 234, 0.22)', tagBg: '#9333EA', tagText: '#FFFFFF' },
  { border: '#D97706', fill: 'rgba(217, 119, 6, 0.22)', tagBg: '#D97706', tagText: '#FFFFFF' },
  { border: '#E11D48', fill: 'rgba(225, 29, 72, 0.22)', tagBg: '#E11D48', tagText: '#FFFFFF' },
];

export default function CanvasViewer({ imageUrl, detections = [], activeFoodId, onSelectDetection }) {
  const canvasRef = useRef(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageObj, setImageObj] = useState(null);
  const [hoveredFoodId, setHoveredFoodId] = useState(null);

  const visibleDetections = useMemo(
    () => filterKnownDetections(detections),
    [detections]
  );

  useEffect(() => {
    if (!imageUrl) return;
    setImageLoaded(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageUrl;
    img.onload = () => {
      setImageObj(img);
      setImageLoaded(true);
    };
  }, [imageUrl]);

  useEffect(() => {
    if (!imageLoaded || !imageObj || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const { naturalWidth, naturalHeight } = imageObj;

    canvas.width = naturalWidth;
    canvas.height = naturalHeight;

    ctx.clearRect(0, 0, naturalWidth, naturalHeight);
    ctx.drawImage(imageObj, 0, 0, naturalWidth, naturalHeight);

    visibleDetections.forEach((det, index) => {
      const { x, y, w, h } = det.bounding_box;
      const colorScheme = PALETTE[index % PALETTE.length];
      const isHighlighted = det.food_id === activeFoodId || det.food_id === hoveredFoodId;

      ctx.save();

      ctx.fillStyle = isHighlighted
        ? colorScheme.fill.replace('0.22', '0.4').replace('0.25', '0.45')
        : colorScheme.fill;
      ctx.fillRect(x, y, w, h);

      ctx.lineWidth = isHighlighted
        ? Math.max(5, Math.round(naturalWidth * 0.006))
        : Math.max(3, Math.round(naturalWidth * 0.0035));
      ctx.strokeStyle = colorScheme.border;
      if (isHighlighted) {
        ctx.shadowColor = colorScheme.border;
        ctx.shadowBlur = 12;
      }
      ctx.strokeRect(x, y, w, h);

      const labelText = `${det.user_corrected_label || det.label} (${Math.round(det.confidence * 100)}%)`;
      const fontSize = Math.max(14, Math.round(naturalWidth * 0.024));
      ctx.font = `600 ${fontSize}px Poppins, sans-serif`;

      const textMetrics = ctx.measureText(labelText);
      const tagPaddingX = 10;
      const tagHeight = fontSize + 10;
      const tagWidth = textMetrics.width + tagPaddingX * 2;

      const tagX = x;
      let tagY = y - tagHeight - 4;
      if (tagY < 0) {
        tagY = y + 4;
      }

      ctx.shadowBlur = 0;
      ctx.fillStyle = colorScheme.tagBg;
      ctx.beginPath();
      ctx.roundRect(tagX, tagY, tagWidth, tagHeight, 6);
      ctx.fill();

      ctx.fillStyle = colorScheme.tagText;
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, tagX + tagPaddingX, tagY + tagHeight / 2);

      ctx.restore();
    });
  }, [imageLoaded, imageObj, visibleDetections, activeFoodId, hoveredFoodId]);

  const findHitDetection = (e) => {
    if (!canvasRef.current || !imageObj) return null;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const mouseY = ((e.clientY - rect.top) * canvas.height) / rect.height;

    return (
      visibleDetections.find((det) => {
        const { x, y, w, h } = det.bounding_box;
        return mouseX >= x && mouseX <= x + w && mouseY >= y && mouseY <= y + h;
      }) || null
    );
  };

  const handleMouseMove = (e) => {
    const hit = findHitDetection(e);
    if (canvasRef.current) {
      canvasRef.current.style.cursor = hit ? 'pointer' : 'default';
    }
    setHoveredFoodId(hit ? hit.food_id : null);
  };

  const handleClick = (e) => {
    const hit = findHitDetection(e);
    if (hit && onSelectDetection) {
      onSelectDetection(hit.food_id);
    }
  };

  const activeItem = visibleDetections.find((d) => d.food_id === activeFoodId) || visibleDetections[0];

  return (
    <div className="viewer-card-modern">
      <div className="viewer-header-modern">
        <div className="viewer-title-group">
          <Eye size={18} className="viewer-icon" />
          <h3 className="viewer-title">Visual Localization</h3>
        </div>
        <div className="viewer-badge-chip">
          <span>{visibleDetections.length} Food Region{visibleDetections.length === 1 ? '' : 's'}</span>
        </div>
      </div>

      <div className="canvas-wrapper-modern">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredFoodId(null)}
          onClick={handleClick}
        />
        {activeItem && (
          <div className="active-item-floating-pill">
            <span className="dot-pulse" />
            <span>Active: <strong>{activeItem.user_corrected_label || activeItem.label}</strong></span>
          </div>
        )}
      </div>

      <div className="canvas-footer-hints">
        <span>Click on any bounding box to inspect item macros</span>
      </div>
    </div>
  );
}
