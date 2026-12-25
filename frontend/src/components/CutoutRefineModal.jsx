import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Brush, RotateCcw, Check, X } from 'lucide-react';
import { cropTransparentCanvas, loadImage } from '../utils/imageProcessor.js';

/**
 * Interactive Erase / Restore brush modal to polish any cat cutout before building the HD sprite sheet.
 */
export default function CutoutRefineModal({
  angleLabel,
  sourceDataUrl,
  cutoutDataUrl,
  flipX = false,
  onApply,
  onClose,
}) {
  const canvasRef = useRef(null);
  const origCanvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPosRef = useRef(null);

  const [tool, setTool] = useState('erase'); // 'erase' | 'restore'
  const [brushSize, setBrushSize] = useState(24);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const [srcImg, cutImg] = await Promise.all([
        loadImage(sourceDataUrl),
        loadImage(cutoutDataUrl),
      ]);
      if (cancelled || !canvasRef.current) return;

      const maxDim = 420;
      const scale = Math.min(1, maxDim / Math.max(srcImg.width, srcImg.height));
      const w = Math.max(32, Math.round(srcImg.width * scale));
      const h = Math.max(32, Math.round(srcImg.height * scale));

      // Keep flipped original source for Restore brush
      const orig = document.createElement('canvas');
      orig.width = w;
      orig.height = h;
      const octx = orig.getContext('2d');
      if (flipX) {
        octx.translate(w, 0);
        octx.scale(-1, 1);
      }
      octx.drawImage(srcImg, 0, 0, w, h);
      origCanvasRef.current = orig;

      const main = canvasRef.current;
      main.width = cutImg.width;
      main.height = cutImg.height;
      const mctx = main.getContext('2d');
      mctx.clearRect(0, 0, main.width, main.height);
      mctx.drawImage(cutImg, 0, 0);
      setReady(true);
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [sourceDataUrl, cutoutDataUrl, flipX]);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const paintStroke = (from, to) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, brushSize * 0.25)));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      if (tool === 'erase') {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (origCanvasRef.current) {
        // Restore pixels from the original photo aligned onto the canvas
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(origCanvasRef.current, 0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
    }
  };

  const handleReset = () => {
    if (!origCanvasRef.current || !canvasRef.current) return;
    const c = canvasRef.current;
    c.width = origCanvasRef.current.width;
    c.height = origCanvasRef.current.height;
    c.getContext('2d').drawImage(origCanvasRef.current, 0, 0);
  };

  const handleApply = () => {
    if (!canvasRef.current) return;
    const cropped = cropTransparentCanvas(canvasRef.current, 0.04);
    onApply(cropped.toDataURL('image/png'));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Touch Up Cutout — {angleLabel}</h3>
            <p className="form-hint" style={{ margin: '2px 0 0' }}>
              Erase leftover background bits or restore missed fur/ears.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="refine-toolbar">
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`option-pill ${tool === 'erase' ? 'active' : ''}`}
              style={{ padding: '7px 12px', display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={() => setTool('erase')}
            >
              <Eraser size={14} />
              <span>Erase</span>
            </button>
            <button
              type="button"
              className={`option-pill ${tool === 'restore' ? 'active' : ''}`}
              style={{ padding: '7px 12px', display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={() => setTool('restore')}
            >
              <Brush size={14} />
              <span>Restore</span>
            </button>
          </div>

          <div className="range-row" style={{ minWidth: 165 }}>
            <span className="form-hint">Size</span>
            <input
              type="range"
              min={6}
              max={64}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
            />
            <span className="range-val" style={{ minWidth: 34 }}>
              {brushSize}
            </span>
          </div>

          <button type="button" className="btn btn-secondary btn-sm" onClick={handleReset}>
            <RotateCcw size={13} />
            <span>Reset Full</span>
          </button>
        </div>

        <div className="checker-stage refine-stage">
          <canvas
            ref={canvasRef}
            style={{
              maxWidth: '100%',
              maxHeight: 360,
              cursor: 'crosshair',
              touchAction: 'none',
              opacity: ready ? 1 : 0.4,
            }}
            onPointerDown={(e) => {
              if (!ready) return;
              drawingRef.current = true;
              const p = getPoint(e);
              lastPosRef.current = p;
              paintStroke(p, p);
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!drawingRef.current || !lastPosRef.current) return;
              const p = getPoint(e);
              paintStroke(lastPosRef.current, p);
              lastPosRef.current = p;
            }}
            onPointerUp={(e) => {
              drawingRef.current = false;
              lastPosRef.current = null;
              e.currentTarget.releasePointerCapture?.(e.pointerId);
            }}
            onPointerLeave={() => {
              drawingRef.current = false;
              lastPosRef.current = null;
            }}
          />
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleApply}>
            <Check size={15} />
            <span>Apply Cutout</span>
          </button>
        </div>
      </div>
    </div>
  );
}
