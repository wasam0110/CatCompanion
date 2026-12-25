import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  Save,
  ArrowLeft,
  FlipHorizontal2,
  SlidersHorizontal,
  Trash2,
  Check,
} from 'lucide-react';
import PetSprite from '../components/PetSprite.jsx';
import CutoutRefineModal from '../components/CutoutRefineModal.jsx';
import {
  ANGLE_SLOTS,
  ANIMATION_STATES,
  FRAME_SIZE,
  buildMultiAngleSpriteSheet,
  generateSpriteSheetDataUrl,
  processSingleAnglePhoto,
} from '../utils/imageProcessor.js';

const DEFAULT_PALETTE = {
  primary: '#df9157',
  secondary: '#a85f30',
  belly: '#fbf0e3',
  earInner: '#eeaaa8',
  outline: '#3e291d',
};

function initAnglesFromEditing(editingPet) {
  const initial = {};
  if (editingPet?.angleCutouts && typeof editingPet.angleCutouts === 'object') {
    for (const slot of ANGLE_SLOTS) {
      const cut = editingPet.angleCutouts[slot.id];
      if (cut) {
        initial[slot.id] = {
          sourceDataUrl: cut,
          cutoutDataUrl: cut,
          tolerance: editingPet.angleMeta?.[slot.id]?.tolerance ?? 42,
          flipX: Boolean(editingPet.angleMeta?.[slot.id]?.flipX),
          touchedUp: false,
        };
      }
    }
  } else if (editingPet?.cutoutDataUrl) {
    initial.front = {
      sourceDataUrl: editingPet.cutoutDataUrl,
      cutoutDataUrl: editingPet.cutoutDataUrl,
      tolerance: 0,
      flipX: false,
      touchedUp: false,
    };
  }
  return initial;
}

export default function CreatePetPage({ editingPet, onSave, onCancel }) {
  const fileRefs = useRef({});
  const [name, setName] = useState(editingPet?.name || '');
  const [style, setStyle] = useState(editingPet?.style || (editingPet ? 'cartoon' : 'natural'));
  const [mode, setMode] = useState(editingPet?.mode || (editingPet ? 'hybrid' : 'full'));
  const [palette, setPalette] = useState(editingPet?.palette || DEFAULT_PALETTE);
  const [paletteLocked, setPaletteLocked] = useState(Boolean(editingPet?.palette));
  const [angles, setAngles] = useState(() => initAnglesFromEditing(editingPet));
  const [dragOverSlot, setDragOverSlot] = useState(null);
  const [busySlot, setBusySlot] = useState(null);
  const [refiningSlot, setRefiningSlot] = useState(null);
  const [previewState, setPreviewState] = useState('walking');
  const [spriteSheetDataUrl, setSpriteSheetDataUrl] = useState(
    editingPet?.spriteSheetDataUrl ||
      generateSpriteSheetDataUrl({
        headCanvas: null,
        palette: editingPet?.palette || DEFAULT_PALETTE,
        style: editingPet?.style || 'cartoon',
        mode: 'hybrid',
      })
  );
  const [isBuildingSheet, setIsBuildingSheet] = useState(false);
  const [error, setError] = useState('');

  const filledCount = ANGLE_SLOTS.filter((s) => angles[s.id]?.cutoutDataUrl).length;

  // Rebuild HD 256x256 multi-angle sprite sheet whenever angles, style, mode, or palette change
  useEffect(() => {
    let cancelled = false;
    const angleCutouts = {};
    for (const slot of ANGLE_SLOTS) {
      if (angles[slot.id]?.cutoutDataUrl) {
        angleCutouts[slot.id] = angles[slot.id].cutoutDataUrl;
      }
    }

    const rebuild = async () => {
      setIsBuildingSheet(true);
      try {
        if (Object.keys(angleCutouts).length === 0) {
          const sheet = generateSpriteSheetDataUrl({
            headCanvas: null,
            palette,
            style: style === 'natural' ? 'cartoon' : style,
            mode: 'hybrid',
          });
          if (!cancelled) setSpriteSheetDataUrl(sheet);
        } else {
          const built = await buildMultiAngleSpriteSheet({
            angleCutouts,
            palette: paletteLocked ? palette : null,
            style,
            mode,
          });
          if (!cancelled) {
            setSpriteSheetDataUrl(built.spriteSheetDataUrl);
            if (!paletteLocked && built.palette) {
              setPalette(built.palette);
            }
          }
        }
      } finally {
        if (!cancelled) setIsBuildingSheet(false);
      }
    };
    const timer = window.setTimeout(rebuild, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [angles, style, mode, paletteLocked, palette.primary, palette.secondary, palette.belly]);

  const processSlot = async (slotId, sourceDataUrl, tolerance, flipX, styleOverride = style) => {
    setBusySlot(slotId);
    setError('');
    try {
      const processed = await processSingleAnglePhoto({
        sourceDataUrl,
        style: styleOverride,
        tolerance,
        flipX,
      });
      setAngles((prev) => ({
        ...prev,
        [slotId]: {
          sourceDataUrl,
          cutoutDataUrl: processed.cutoutDataUrl,
          tolerance,
          flipX,
          touchedUp: false,
        },
      }));
    } catch (err) {
      setError(`Could not process ${slotId} photo: ${err.message}`);
    } finally {
      setBusySlot(null);
    }
  };

  const reprocessAllAngles = async (nextStyle) => {
    const filled = ANGLE_SLOTS.filter((s) => angles[s.id]?.sourceDataUrl && !angles[s.id]?.touchedUp);
    for (const slot of filled) {
      const cur = angles[slot.id];
      await processSlot(slot.id, cur.sourceDataUrl, cur.tolerance, cur.flipX, nextStyle);
    }
  };

  const handleFile = (slotId, file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a PNG, JPG, or WebP photograph.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (!name.trim()) {
        const guess = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
        if (guess.length <= 22) setName(guess);
      }
      // First real photo defaults to crisp natural multi-angle full cutout mode
      if (filledCount === 0 && !editingPet) {
        setStyle('natural');
        setMode('full');
        setPaletteLocked(false);
        processSlot(slotId, dataUrl, 40, false, 'natural');
      } else {
        processSlot(slotId, dataUrl, angles[slotId]?.tolerance ?? 40, angles[slotId]?.flipX ?? false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveSlot = (slotId) => {
    setAngles((prev) => {
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please give your cat a name before saving.');
      return;
    }

    const angleCutouts = {};
    const angleMeta = {};
    for (const slot of ANGLE_SLOTS) {
      const item = angles[slot.id];
      if (item?.cutoutDataUrl) {
        angleCutouts[slot.id] = item.cutoutDataUrl;
        angleMeta[slot.id] = {
          tolerance: item.tolerance,
          flipX: item.flipX,
        };
      }
    }

    const primaryCutout =
      angleCutouts.front || angleCutouts.playful || angleCutouts.side || angleCutouts.sleeping || null;

    await onSave({
      id: editingPet?.id,
      name: trimmed,
      style,
      mode: filledCount > 0 ? mode : 'hybrid',
      palette,
      frameSize: FRAME_SIZE,
      cutoutDataUrl: primaryCutout,
      angleCutouts,
      angleMeta,
      angleCount: filledCount,
      spriteSheetDataUrl,
      processingMethod: filledCount >= 2 ? `multi-angle-hd (${filledCount} angles)` : filledCount === 1 ? 'canvas-local-hd' : 'procedural-starter',
      isStarter: filledCount === 0 && Boolean(editingPet?.isStarter),
      enabled: editingPet ? editingPet.enabled !== false : true,
      createdAt: editingPet?.createdAt,
    });
  };

  const activeRefining = refiningSlot ? angles[refiningSlot] : null;
  const activeRefiningMeta = refiningSlot ? ANGLE_SLOTS.find((s) => s.id === refiningSlot) : null;

  return (
    <form onSubmit={handleSave}>
      <header className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span>{editingPet ? `Edit ${editingPet.name}` : 'Multi-Angle Cat Studio'}</span>
            <span className="hd-badge">HD 256×256</span>
          </h1>
          <p className="page-subtitle">
            Upload 1 to 4 photos of your cat from different angles — each pose powers its matching animation locally.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>
          <button type="submit" className="btn btn-primary" disabled={isBuildingSheet || Boolean(busySlot)}>
            <Save size={16} />
            <span>{editingPet ? 'Save Changes' : 'Save HD Pet'}</span>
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
              placeholder="e.g., Mango, Biscuit, Mochi..."
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Cat Photos by Angle ({filledCount}/4 uploaded)</label>
              <span className="form-hint">More angles = more realistic animations</span>
            </div>

            <div className="angle-grid">
              {ANGLE_SLOTS.map((slot) => {
                const entry = angles[slot.id];
                const isBusy = busySlot === slot.id;
                return (
                  <div
                    key={slot.id}
                    className={`angle-slot ${entry ? 'filled' : ''} ${dragOverSlot === slot.id ? 'dragover' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverSlot(slot.id);
                    }}
                    onDragLeave={() => setDragOverSlot(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverSlot(null);
                      handleFile(slot.id, e.dataTransfer.files?.[0]);
                    }}
                  >
                    <div className="angle-slot-header">
                      <div>
                        <div className="angle-slot-title">{slot.label}</div>
                        <div className="angle-slot-hint">{slot.hint}</div>
                      </div>
                      {entry && <Check size={15} color="var(--sage)" />}
                    </div>

                    <div
                      className="angle-drop-area"
                      onClick={() => fileRefs.current[slot.id]?.click()}
                      title={`Upload ${slot.label} photo`}
                    >
                      <input
                        ref={(el) => (fileRefs.current[slot.id] = el)}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => {
                          handleFile(slot.id, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      {entry?.cutoutDataUrl ? (
                        <img
                          src={entry.cutoutDataUrl}
                          alt={`${slot.label} cutout`}
                          className={style === 'pixel' ? 'pixelated' : ''}
                          style={{ opacity: isBusy ? 0.4 : 1 }}
                        />
                      ) : (
                        <>
                          <Upload size={18} color="var(--accent)" />
                          <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {isBusy ? 'Processing...' : 'Drop or click'}
                          </span>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{slot.example}</span>
                        </>
                      )}
                    </div>

                    {entry && (
                      <div className="angle-controls">
                        <div className="range-row" style={{ gap: 6 }}>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>BG</span>
                          <input
                            type="range"
                            min={0}
                            max={95}
                            value={entry.tolerance}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setAngles((prev) => ({
                                ...prev,
                                [slot.id]: { ...prev[slot.id], tolerance: val },
                              }));
                            }}
                            onMouseUp={(e) =>
                              processSlot(slot.id, entry.sourceDataUrl, Number(e.currentTarget.value), entry.flipX)
                            }
                            onTouchEnd={(e) =>
                              processSlot(slot.id, entry.sourceDataUrl, Number(e.currentTarget.value), entry.flipX)
                            }
                          />
                          <span className="range-val" style={{ minWidth: 24, fontSize: 11 }}>
                            {entry.tolerance}
                          </span>
                        </div>
                        <div className="angle-btn-row">
                          <button
                            type="button"
                            className="angle-mini-btn"
                            onClick={() => setRefiningSlot(slot.id)}
                            title="Erase leftover background or restore missed fur"
                          >
                            <SlidersHorizontal size={11} />
                            <span>Touch Up</span>
                          </button>
                          <button
                            type="button"
                            className={`angle-mini-btn ${entry.flipX ? 'active' : ''}`}
                            onClick={() =>
                              processSlot(slot.id, entry.sourceDataUrl, entry.tolerance, !entry.flipX)
                            }
                            title="Flip horizontally so side profile faces right"
                          >
                            <FlipHorizontal2 size={11} />
                            <span>Flip</span>
                          </button>
                          <button
                            type="button"
                            className="angle-mini-btn danger"
                            onClick={() => handleRemoveSlot(slot.id)}
                            title="Remove angle"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <span className="form-hint">
              Tip: Plain wall or floor backgrounds cut out cleanest. Use <strong>Touch Up</strong> to erase any remaining furniture or blanket edges!
            </span>
          </div>

          <div className="form-group">
            <label className="form-label">Character Mode</label>
            <div className="option-grid-2">
              <button
                type="button"
                className={`option-pill ${mode === 'full' ? 'active' : ''}`}
                onClick={() => setMode('full')}
              >
                Real Multi-Angle Cat (Recommended)
              </button>
              <button
                type="button"
                className={`option-pill ${mode === 'hybrid' ? 'active' : ''}`}
                onClick={() => setMode('hybrid')}
              >
                Photo Head + Animated Body
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Visual Style</label>
            <div className="option-grid">
              {[
                { id: 'natural', label: 'Natural HD' },
                { id: 'cartoon', label: 'Cartoon Sticker' },
                { id: 'pixel', label: 'Pixel Art' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-pill ${style === opt.id ? 'active' : ''}`}
                  onClick={() => {
                    setStyle(opt.id);
                    reprocessAllAngles(opt.id);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Fur Palette (for starter / hybrid body)</label>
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
                      setPaletteLocked(true);
                      setPalette((prev) => ({ ...prev, [c.key]: e.target.value }));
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
                <span>Live HD Sprite Preview</span>
              </strong>
              <span className="form-hint" style={{ fontSize: 11.5 }}>
                {isBuildingSheet ? 'Generating HD sheet...' : `${filledCount} angle${filledCount === 1 ? '' : 's'} active`}
              </span>
            </div>

            <div className="checker-stage" style={{ minHeight: 260 }}>
              {previewState === 'sleeping' && (
                <>
                  <span className="pet-zzz dark" style={{ top: 44, right: '32%' }}>
                    Z
                  </span>
                  <span className="pet-zzz dark delay" style={{ top: 40, right: '28%' }}>
                    z
                  </span>
                </>
              )}
              <PetSprite
                spriteSheetUrl={spriteSheetDataUrl}
                state={previewState}
                size={188}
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
            <strong style={{ fontSize: 14, display: 'block', marginBottom: 8 }}>
              How Your Angles Map to Animations
            </strong>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <div>• <strong>Front</strong> → Sitting & looking</div>
              <div>• <strong>Side</strong> → Walking & stretching</div>
              <div>• <strong>Sleeping</strong> → Sleeping & waking</div>
              <div>• <strong>Playful</strong> → Playing & idle</div>
            </div>
            <p className="form-hint" style={{ marginTop: 10, marginBottom: 0 }}>
              Missing angles automatically reuse your closest uploaded photo, so even 2–3 photos look great right away.
            </p>
          </div>
        </div>
      </div>

      {activeRefining && activeRefiningMeta && (
        <CutoutRefineModal
          angleLabel={activeRefiningMeta.label}
          sourceDataUrl={activeRefining.sourceDataUrl}
          cutoutDataUrl={activeRefining.cutoutDataUrl}
          flipX={activeRefining.flipX}
          onClose={() => setRefiningSlot(null)}
          onApply={(updatedCutout) => {
            setAngles((prev) => ({
              ...prev,
              [refiningSlot]: {
                ...prev[refiningSlot],
                cutoutDataUrl: updatedCutout,
                touchedUp: true,
              },
            }));
            setRefiningSlot(null);
          }}
        />
      )}
    </form>
  );
}
