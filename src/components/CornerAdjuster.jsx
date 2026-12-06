import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Check } from 'lucide-react';

const CORNER_KEYS = ['tl', 'tr', 'br', 'bl'];
const CORNER_LABELS = {
  tl: 'Kiri Atas',
  tr: 'Kanan Atas',
  br: 'Kanan Bawah',
  bl: 'Kiri Bawah',
};

export default function CornerAdjuster({
  imageSrc,
  imageWidth,
  imageHeight,
  initialCorners,
  onApplyCorners,
  onCancel,
}) {
  const containerRef = useRef(null);
  const [corners, setCorners] = useState(initialCorners);
  const [draggingKey, setDraggingKey] = useState(null);

  useEffect(() => {
    setCorners(initialCorners);
  }, [initialCorners]);

  const handlePointerDown = (key, e) => {
    e.preventDefault();
    setDraggingKey(key);
  };

  useEffect(() => {
    if (!draggingKey) return;

    const handleMove = (e) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const relX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const relY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      setCorners((prev) => ({
        ...prev,
        [draggingKey]: {
          x: relX * imageWidth,
          y: relY * imageHeight,
        },
      }));
    };

    const handleUp = () => setDraggingKey(null);

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('touchmove', handleMove, { passive: false });
    window.addEventListener('touchend', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleUp);
    };
  }, [draggingKey, imageWidth, imageHeight]);

  const toPct = (pt) => ({
    left: `${(pt.x / imageWidth) * 100}%`,
    top: `${(pt.y / imageHeight) * 100}%`,
  });

  const polygonPoints = CORNER_KEYS.map((k) => {
    const p = corners[k];
    return `${(p.x / imageWidth) * 100},${(p.y / imageHeight) * 100}`;
  }).join(' ');

  return (
    <div className="adjuster-panel">
      <div className="adjuster-banner">
        <span>
          Geser 4 titik merah/biru tepat ke pusat <strong>4 kotak hitam sudut LJK</strong>, lalu klik
          Terapkan.
        </span>
        <div className="btn-row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            <RotateCcw size={14} />
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onApplyCorners(corners)}
          >
            <Check size={14} />
            Terapkan & Scan Ulang
          </button>
        </div>
      </div>

      <div ref={containerRef} className="adjuster-stage">
        <img src={imageSrc} alt="Kalibrasi 4 sudut LJK" className="adjuster-img" draggable={false} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="adjuster-svg">
          <polygon
            points={polygonPoints}
            fill="rgba(37, 99, 235, 0.12)"
            stroke="#2563eb"
            strokeWidth="0.6"
            strokeDasharray="1.5 1"
          />
        </svg>

        {CORNER_KEYS.map((k) => {
          const pos = toPct(corners[k]);
          return (
            <button
              key={k}
              type="button"
              className={`corner-handle ${draggingKey === k ? 'dragging' : ''}`}
              style={pos}
              onPointerDown={(e) => handlePointerDown(k, e)}
              title={CORNER_LABELS[k]}
            >
              <span>{k.toUpperCase()}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

