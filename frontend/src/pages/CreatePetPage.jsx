import React, { useEffect, useRef, useState } from 'react';
import { Upload, Sparkles, Save, ArrowLeft, RefreshCw, Image as ImageIcon } from 'lucide-react';
import PetSprite from '../components/PetSprite.jsx';
import {
  ANIMATION_STATES,
  buildPetAssetsFromPhoto,
  generateSpriteSheetDataUrl,
  rebuildSpriteSheetFromCutout,
} from '../utils/imageProcessor.js';
import { tryPythonProcessPet } from '../utils/storageClient.js';

const DEFAULT_PALETTE = {
  primary: '#df9157',
  secondary: '#a85f30',
  belly: '#fbf0e3',
  earInner: '#eeaaa8',
  outline: '#3e291d',
};

export default function CreatePetPage({ editingPet, onSave, onCancel, pythonStatus }) {
  const fileInputRef = useRef(null);
  const [name, setName] = useState(editingPet?.name || '');
  const [style, setStyle] = useState(editingPet?.style || 'cartoon');
  const [mode, setMode] = useState(editingPet?.mode || 'hybrid');
  const [tolerance, setTolerance] = useState(44);
  const [palette, setPalette] = useState(editingPet?.palette || DEFAULT_PALETTE);
  const [sourceDataUrl, setSourceDataUrl] = useState(null);
  const [cutoutDataUrl, setCutoutDataUrl] = useState(editingPet?.cutoutDataUrl || null);
  const [spriteSheetDataUrl, setSpriteSheetDataUrl] = useState(
    editingPet?.spriteSheetDataUrl ||
      generateSpriteSheetDataUrl({
        headCanvas: null,
        palette: editingPet?.palette || DEFAULT_PALETTE,
        style: editingPet?.style || 'cartoon',
        mode: editingPet?.mode || 'hybrid',
      })
  );
  const [processingMethod, setProcessingMethod] = useState(
    editingPet?.processingMethod || 'procedural-preview'
  );
  const [previewState, setPreviewState] = useState('walking');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState('');

  // Rebuild sprite sheet live when user adjusts style/mode/palette without a new upload
  useEffect(() => {
    if (sourceDataUrl) return;
    let cancelled = false;

    const rebuild = async () => {
      if (cutoutDataUrl) {
        const sheet = await rebuildSpriteSheetFromCutout({ cutoutDataUrl, palette, style, mode });
        if (!cancelled) setSpriteSheetDataUrl(sheet);
      } else {
        const sheet = generateSpriteSheetDataUrl({ headCanvas: null, palette, style, mode });
        if (!cancelled) setSpriteSheetDataUrl(sheet);
      }
    };
    rebuild();
    return () => {
      cancelled = true;
    };
  }, [style, mode, palette, cutoutDataUrl, sourceDataUrl]);

  const processPhoto = async (photoUrl, opts = {}) => {
    const nextStyle = opts.style ?? style;
    const nextMode = opts.mode ?? mode;
    const nextTolerance = opts.tolerance ?? tolerance;
    const nextPaletteOverride = opts.paletteOverride ?? null;

    setIsProcessing(true);
    setError('');
    try {
      // Prefer Python + Pillow (+ optional rembg) inside Electron when installed and no manual color override
      if (pythonStatus?.available && pythonStatus?.pillow && !nextPaletteOverride) {
        const pyRes = await tryPythonProcessPet({
          imageDataUrl: photoUrl,
          style: nextStyle,
          mode: nextMode,
          tolerance: nextTolerance,
        });
        if (pyRes?.ok) {
          setCutoutDataUrl(pyRes.cutoutDataUrl);
          setSpriteSheetDataUrl(pyRes.spriteSheetDataUrl);
          setPalette(pyRes.palette);
          setProcessingMethod(`python-${pyRes.method}`);
          return;
        }
      }

      // 100% local zero-API Canvas fallback
      const built = await buildPetAssetsFromPhoto({
        sourceDataUrl: photoUrl,
        style: nextStyle,
        mode: nextMode,
        tolerance: nextTolerance,
        paletteOverride: nextPaletteOverride,
      });
      setCutoutDataUrl(built.cutoutDataUrl);
      setSpriteSheetDataUrl(built.spriteSheetDataUrl);
      if (!nextPaletteOverride) {
        setPalette(built.palette);
      }
      setProcessingMethod(built.method);
    } catch (err) {
      setError(`Could not process image: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a PNG, JPG, or WebP photograph of your cat.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setSourceDataUrl(dataUrl);
      if (!name.trim()) {
        const guess = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
        if (guess.length <= 24) setName(guess);
      }
      processPhoto(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please give your cat a name before saving.');
      return;
    }
    await onSave({
      id: editingPet?.id,
      name: trimmed,
      style,
      mode,
      palette,
      cutoutDataUrl,
      spriteSheetDataUrl,
      processingMethod,
      isStarter: sourceDataUrl ? false : Boolean(editingPet?.isStarter && !cutoutDataUrl),
      enabled: editingPet ? editingPet.enabled !== false : true,
      createdAt: editingPet?.createdAt,
    });
  };

  return (
    <form onSubmit={handleSave}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{editingPet ? `Edit ${editingPet.name}` : 'Create a New Pet'}</h1>
          <p className="page-subtitle">
            Upload a photo of your real cat — everything is processed locally on your computer.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>
          <button type="submit" className="btn btn-primary" disabled={isProcessing}>
            <Save size={16} />
            <span>{editingPet ? 'Save Changes' : 'Save Pet'}</span>
          </button>
        </div>
      </header>

      <div className="studio-grid">
        <div className="card card-pad">
          <div className="form-group">
            <label className="form-label" htmlFor="pet-name">
              Pet Name
            </label>
            <input
              id="pet-name"
              className="input"
              placeholder="e.g., Biscuit, Mochi, Shadow..."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Cat Photograph</label>
            <div
              className={`upload-dropzone ${isDragOver ? 'dragover' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                handleFile(e.dataTransfer.files?.[0]);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <div className="upload-icon">
                <Upload size={22} />
              </div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                {sourceDataUrl ? 'Replace cat photo' : 'Click or drag a cat photo here'}
              </div>
              <div className="form-hint" style={{ marginTop: 4 }}>
                Works best with clear lighting and a plain background (PNG, JPG, WebP)
              </div>
            </div>
          </div>

          {sourceDataUrl && (
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label">Background Removal Strength</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={isProcessing}
                  onClick={() => processPhoto(sourceDataUrl, { tolerance })}
                >
                  <RefreshCw size={13} />
                  <span>Re-process</span>
                </button>
              </div>
              <div className="range-row">
                <input
                  type="range"
                  min={0}
                  max={95}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  onMouseUp={() => processPhoto(sourceDataUrl, { tolerance })}
                  onTouchEnd={() => processPhoto(sourceDataUrl, { tolerance })}
                />
                <span className="range-val">{tolerance}</span>
              </div>
              <span className="form-hint">
                Slide to 0 to keep the photo cutout as-is, or increase to erase more background.
              </span>
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Character Style</label>
            <div className="option-grid">
              {[
                { id: 'cartoon', label: 'Cartoon' },
                { id: 'pixel', label: 'Pixel Art' },
                { id: 'natural', label: 'Photo Cutout' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-pill ${style === opt.id ? 'active' : ''}`}
                  onClick={() => {
                    setStyle(opt.id);
                    if (sourceDataUrl) processPhoto(sourceDataUrl, { style: opt.id, paletteOverride: palette });
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Animation Mode</label>
            <div className="option-grid-2">
              <button
                type="button"
                className={`option-pill ${mode === 'hybrid' ? 'active' : ''}`}
                onClick={() => {
                  setMode('hybrid');
                  if (sourceDataUrl) processPhoto(sourceDataUrl, { mode: 'hybrid', paletteOverride: palette });
                }}
              >
                Photo Head + Animated Body
              </button>
              <button
                type="button"
                className={`option-pill ${mode === 'full' ? 'active' : ''}`}
                onClick={() => {
                  setMode('full');
                  if (sourceDataUrl) processPhoto(sourceDataUrl, { mode: 'full', paletteOverride: palette });
                }}
              >
                Full Photo Cutout
              </button>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Body Fur Palette</label>
            <div className="color-input-row">
              {[
                { key: 'primary', label: 'Primary' },
                { key: 'secondary', label: 'Markings' },
                { key: 'belly', label: 'Belly' },
              ].map((c) => (
                <label key={c.key} className="color-swatch-input">
                  <input
                    type="color"
                    value={palette[c.key] || '#df9157'}
                    onChange={(e) => {
                      const next = { ...palette, [c.key]: e.target.value };
                      setPalette(next);
                      if (sourceDataUrl) {
                        processPhoto(sourceDataUrl, { paletteOverride: next });
                      }
                    }}
                  />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          </div>

          {error && (
            <div
              style={{
                marginTop: 14,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                fontSize: 13,
              }}
            >
              {error}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card card-pad">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={15} color="var(--accent)" />
                <span>Animated Character Preview</span>
              </strong>
              <span className="form-hint" style={{ fontSize: 11.5 }}>
                {isProcessing ? 'Processing...' : processingMethod}
              </span>
            </div>

            <div className="checker-stage" style={{ minHeight: 220 }}>
              {previewState === 'sleeping' && (
                <>
                  <span className="pet-zzz dark" style={{ top: 44, right: '34%' }}>
                    Z
                  </span>
                  <span className="pet-zzz dark delay" style={{ top: 40, right: '30%' }}>
                    z
                  </span>
                </>
              )}
              <PetSprite
                spriteSheetUrl={spriteSheetDataUrl}
                state={previewState}
                size={156}
                speed={1.0}
                facing={1}
                pixelated={style === 'pixel'}
              />
            </div>

            <div className="state-pills">
              {ANIMATION_STATES.map((st) => (
                <button
                  key={st.name}
                  type="button"
                  className={`state-pill ${previewState === st.name ? 'active' : ''}`}
                  onClick={() => setPreviewState(st.name)}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card card-pad">
            <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <ImageIcon size={15} color="var(--text-secondary)" />
              <span>Transparent Cutout</span>
            </strong>
            <div className="checker-stage" style={{ minHeight: 140 }}>
              {cutoutDataUrl ? (
                <img
                  src={cutoutDataUrl}
                  alt="Processed cat cutout"
                  className={style === 'pixel' ? 'pixelated' : ''}
                  style={{ maxHeight: 120, maxWidth: '80%', objectFit: 'contain' }}
                />
              ) : (
                <span className="form-hint">
                  Using procedural illustrated face — upload a photo above to insert your real cat!
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
