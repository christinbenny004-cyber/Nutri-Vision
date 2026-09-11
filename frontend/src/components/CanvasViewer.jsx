import React, { useEffect, useRef, useState } from 'react';
import { MousePointer } from 'lucide-react';

const PALETTE = [
  { border: '#3D4A2A', fill: 'rgba(61, 74, 42, 0.22)', tagBg: '#3D4A2A', tagText: '#FFFFFF' },
  { border: '#84CC16', fill: 'rgba(132, 204, 22, 0.25)', tagBg: '#84CC16', tagText: '#1E293B' },
  { border: '#9333EA', fill: 'rgba(147, 51, 234, 0.22)', tagBg: '#9333EA', tagText: '#FFFFFF' },
  { border: '#D97706', fill: 'rgba(217, 119, 6, 0.22)', tagBg: '#D97706', tagText: '#FFFFFF' },
  { border: '#E11D48', fill: 'rgba(225, 29, 72, 0.22)', tagBg: '#E11D48', tagText: '#FFFFFF' },
];

export default function CanvasViewer({ imageUrl, detections = [], activeFoodId, onSelectDetection }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageObj, setImageObj] = useState(null);
  const [hoveredFoodId, setHoveredFoodId] = useState(null);

  useEffect(() => {
    if (!imageUrl) return;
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
    const { naturalWidth: nw, naturalHeight: nh } = imageObj;

    canvas.width = nw;
    canvas.height = nh;

    ctx.clearRect(0, 0, nw, nh);
    ctx.drawImage(imageObj, 0, 0, nw, nh);

    detections.forEach((det, index) => {
      const { x, y, w, h } = det.bounding_box;
      const colorScheme = PALETTE[index % PALETTE.length];
      const isSelected = det.food_id === activeFoodId;
      const isHovered = det.food_id === hoveredFoodId;
      const isHighlighted = isSelected || isHovered;

      ctx.save();

      // Semi-transparent box fill
      ctx.fillStyle = isHighlighted ? colorScheme.fill.replace('0.22', '0.4').replace('0.25', '0.45') : colorScheme.fill;
      ctx.fillRect(x, y, w, h);

      // Box outline
      ctx.lineWidth = isHighlighted ? Math.max(5, Math.round(nw * 0.006)) : Math.max(3, Math.round(nw * 0.0035));
      ctx.strokeStyle = colorScheme.border;
      if (isHighlighted) {
        ctx.shadowColor = colorScheme.border;
        ctx.shadowBlur = 16;
      }
      ctx.strokeRect(x, y, w, h);

      // Label Tag Chip
      const confPercent = Math.round(det.confidence * 100);
      const displayLabel = det.user_corrected_label || det.label;
      const tagText = `${displayLabel} • ${confPercent}%`;

      const fontSize = Math.max(16, Math.min(32, Math.round(nw * 0.024)));
      ctx.font = `600 ${fontSize}px 'Poppins', sans-serif`;
      const textMetrics = ctx.measureText(tagText);
      const paddingX = fontSize * 0.6;
      const paddingY = fontSize * 0.35;
      const tagWidth = textMetrics.width + paddingX * 2;
      const tagHeight = fontSize + paddingY * 2;

      let tagX = x;
      let tagY = y - tagHeight - 6;
      if (tagY < 0) {
        tagY = y + 6;
      }
      if (tagX + tagWidth > nw) {
        tagX = nw - tagWidth - 6;
      }

      // Tag pill background
      ctx.fillStyle = isHighlighted ? '#3D4A2A' : colorScheme.tagBg;
      ctx.beginPath();
      const r = 999;
      ctx.roundRect(tagX, tagY, tagWidth, tagHeight, r);
      ctx.fill();

      // Tag text
      ctx.fillStyle = isHighlighted ? '#D4EE8F' : colorScheme.tagText;
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, tagX + paddingX, tagY + tagHeight / 2);

      ctx.restore();
    });
  }, [imageLoaded, imageObj, detections, activeFoodId, hoveredFoodId]);

  const handleMouseMove = (e) => {
    if (!canvasRef.current || !imageObj) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const mouseX = (e.clientX - rect.left) * scaleX;
    const mouseY = (e.clientY - rect.top) * scaleY;

    const hit = detections.find(det => {
      const { x, y, w, h } = det.bounding_box;
      return mouseX >= x && mouseX <= x + w && mouseY >= y && mouseY <= y + h;
    });

    if (hit) {
      setHoveredFoodId(hit.food_id);
      canvas.style.cursor = 'pointer';
    } else {
      setHoveredFoodId(null);
      canvas.style.cursor = 'default';
    }
  };

  const handleClick = (e) => {
    if (!canvasRef.current || !imageObj) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const mouseX = (e.clientX - rect.left) * scaleX;
    const mouseY = (e.clientY - rect.top) * scaleY;

    const hit = detections.find(det => {
      const { x, y, w, h } = det.bounding_box;
      return mouseX >= x && mouseX <= x + w && mouseY >= y && mouseY <= y + h;
    });

    if (hit && onSelectDetection) {
      onSelectDetection(hit.food_id);
    }
  };

  return (
    <div className="viewer-card" ref={containerRef}>
      <div className="viewer-header">
        <h3 style={{ fontSize: '1.2rem', color: 'var(--color-dark-olive)' }}>
          Meal Scene Inspection
        </h3>
        <span style={{ fontSize: '0.82rem', color: 'var(--color-muted)', fontWeight: 500 }}>
          {detections.length} food region{detections.length === 1 ? '' : 's'} localized
        </span>
      </div>

      <div className="canvas-wrapper">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredFoodId(null)}
          onClick={handleClick}
        />
      </div>

      <div className="canvas-hint">
        <MousePointer size={14} />
        <span>Click or hover on any food bounding box to inspect and correct label</span>
      </div>
    </div>
  );
}
