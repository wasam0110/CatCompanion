import React, { useEffect, useRef, useState, useCallback } from 'react';
import PetSprite from './PetSprite.jsx';
import { ANIMATION_STATES } from '../utils/imageProcessor.js';
import { playChirp, playMeow } from '../utils/soundFx.js';
import { setOverlayInteractive } from '../utils/storageClient.js';

const FLOOR_OFFSET_OVERLAY = 0;

function pickNextState(current, settings) {
  const walkW = Math.max(0.1, settings.walkingFrequency ?? 0.55);
  const sleepW = Math.max(0.05, settings.sleepingFrequency ?? 0.35);

  if (current === 'sleeping') return { state: 'waking', duration: 1.5 };
  if (current === 'waking') return { state: 'idle', duration: 2.0 };

  const r = Math.random();
  if (r < walkW * 0.58) return { state: 'walking', duration: 3.5 + Math.random() * 5.0 };
  if (r < walkW * 0.58 + 0.14) return { state: 'sitting', duration: 3.5 + Math.random() * 4.5 };
  if (r < walkW * 0.58 + 0.24) return { state: 'stretching', duration: 1.8 + Math.random() * 1.1 };
  if (r < walkW * 0.58 + 0.34) return { state: 'playing', duration: 2.6 + Math.random() * 2.4 };
  if (r < walkW * 0.58 + 0.34 + sleepW * 0.35) return { state: 'sleeping', duration: 7.0 + Math.random() * 7.0 };
  return { state: 'idle', duration: 2.4 + Math.random() * 3.0 };
}

/**
 * Shared autonomous multi-pet world engine.
 * Used identically inside both the Dashboard mini-desktop preview and the real
 * transparent Electron Desktop Overlay (#/overlay).
 */
export default function PetWorld({
  pets,
  settings,
  isOverlay = false,
  floorHeight = FLOOR_OFFSET_OVERLAY,
  onEditPet,
  onHidePet,
  onHideAll,
  onOpenStudio,
}) {
  const containerRef = useRef(null);
  const activePets = pets.filter((p) => p.enabled !== false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [entities, setEntities] = useState([]);
  const entitiesRef = useRef([]);
  const dragRef = useRef(null);
  const hoverCountRef = useRef(0);
  const [menu, setMenu] = useState(null);
  const menuRef = useRef(null);
  menuRef.current = menu;

  // Sync entity list when pets change without resetting positions of existing pets
  useEffect(() => {
    const width = containerRef.current?.clientWidth || window.innerWidth || 900;
    const petSize = isOverlay ? settingsRef.current.petSize || 112 : Math.min(92, Math.max(66, (settingsRef.current.petSize || 112) * 0.78));
    setEntities((prev) => {
      const prevMap = new Map(prev.map((e) => [e.id, e]));
      const next = activePets.map((pet, idx) => {
        const existing = prevMap.get(pet.id);
        if (existing) {
          return { ...existing, pet };
        }
        const spread = Math.max(120, width - petSize - 40);
        const startX = Math.min(
          Math.max(20, Math.round((spread / Math.max(1, activePets.length)) * idx + 40 + Math.random() * 60)),
          Math.max(20, width - petSize - 20)
        );
        return {
          id: pet.id,
          pet,
          x: startX,
          y: 0, // vertical lift above floor (for dragging / gravity)
          facing: Math.random() > 0.5 ? 1 : -1,
          state: idx % 2 === 0 ? 'walking' : 'sitting',
          timer: 2.5 + Math.random() * 3.5,
          speed: 38 + Math.random() * 20,
          emote: null,
          emoteKey: 0,
          socialCooldown: 4 + Math.random() * 4,
          dragging: false,
        };
      });
      entitiesRef.current = next;
      return next;
    });
  }, [activePets.map((p) => `${p.id}:${p.updatedAt}:${p.enabled}`).join('|'), isOverlay]);

  const updateInteractive = useCallback(() => {
    if (!isOverlay) return;
    const shouldCapture = hoverCountRef.current > 0 || Boolean(dragRef.current) || Boolean(menuRef.current);
    setOverlayInteractive(shouldCapture);
  }, [isOverlay]);

  useEffect(() => {
    updateInteractive();
  }, [menu, updateInteractive]);

  // Close context menu on outside click / Escape
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  // Animation & autonomous behavior loop (~30fps idle/walk, full 60fps while dragging for low CPU)
  useEffect(() => {
    let rafId = null;
    let lastTime = performance.now();
    let lastCommit = 0;

    const tick = (now) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      const s = settingsRef.current;
      const width = containerRef.current?.clientWidth || window.innerWidth || 900;
      const petSize = isOverlay ? s.petSize || 112 : Math.min(92, Math.max(66, (s.petSize || 112) * 0.78));
      const speedMult = Math.max(0.3, s.animationSpeed || 1.0);
      const minX = 8;
      const maxX = Math.max(minX, width - petSize - 8);
      const interactRadius = s.interactionRadius || 130;

      const cur = entitiesRef.current;
      if (cur.length > 0) {
        const next = cur.map((ent) => ({ ...ent }));

        // Step movement, timers, and gravity
        for (const ent of next) {
          if (ent.dragging) continue;

          // Smooth gravity return to taskbar/floor
          if (ent.y > 0) {
            ent.y = Math.max(0, ent.y - 420 * dt);
          }

          ent.socialCooldown = Math.max(0, ent.socialCooldown - dt);
          ent.timer -= dt;

          if (ent.state === 'walking') {
            ent.x += ent.facing * ent.speed * speedMult * dt;
            if (ent.x <= minX) {
              ent.x = minX;
              ent.facing = 1;
            } else if (ent.x >= maxX) {
              ent.x = maxX;
              ent.facing = -1;
            } else if (Math.random() < 0.0025 * dt * 60) {
              ent.facing *= -1;
            }
          }

          if (ent.timer <= 0) {
            const pick = pickNextState(ent.state, s);
            ent.state = pick.state;
            ent.timer = pick.duration;
            if (ent.state === 'walking' && Math.random() < 0.45) {
              ent.facing *= -1;
            }
          }
        }

        // Collision avoidance & pet-to-pet social interaction
        for (let i = 0; i < next.length; i++) {
          for (let j = i + 1; j < next.length; j++) {
            const a = next[i];
            const b = next[j];
            if (a.dragging || b.dragging) continue;
            const dx = b.x - a.x;
            const dist = Math.abs(dx);
            const minSep = petSize * 0.62;

            // Gentle separation so pets don't stack on top of each other
            if (dist < minSep && a.y < 10 && b.y < 10) {
              const push = (minSep - dist) * 0.5;
              const dir = dx >= 0 ? 1 : -1;
              a.x = Math.max(minX, Math.min(maxX, a.x - dir * push));
              b.x = Math.max(minX, Math.min(maxX, b.x + dir * push));
              if (a.state === 'walking') a.facing = -dir;
              if (b.state === 'walking') b.facing = dir;
            }

            // Friendly social interaction when nearby
            if (
              dist < interactRadius &&
              a.socialCooldown <= 0 &&
              b.socialCooldown <= 0 &&
              a.state !== 'sleeping' &&
              b.state !== 'sleeping'
            ) {
              const dir = dx >= 0 ? 1 : -1;
              a.facing = dir;
              b.facing = -dir;
              a.state = Math.random() > 0.4 ? 'playing' : 'sitting';
              b.state = Math.random() > 0.4 ? 'playing' : 'idle';
              a.timer = 2.6;
              b.timer = 2.6;
              a.socialCooldown = 14 + Math.random() * 8;
              b.socialCooldown = 14 + Math.random() * 8;
              const icon = Math.random() > 0.5 ? '💖' : '✨';
              a.emote = icon;
              b.emote = icon;
              a.emoteKey += 1;
              b.emoteKey += 1;
              if (isOverlay && Math.random() > 0.55) {
                playChirp(s.soundEnabled);
              }
            }
          }
        }

        entitiesRef.current = next;
        const isDraggingAny = Boolean(dragRef.current);
        if (isDraggingAny || now - lastCommit >= 33) {
          lastCommit = now;
          setEntities(next);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isOverlay]);

  const setEntityState = (id, state, duration = 5, emote = null) => {
    const next = entitiesRef.current.map((e) =>
      e.id === id
        ? {
            ...e,
            state,
            timer: duration,
            emote: emote || e.emote,
            emoteKey: emote ? e.emoteKey + 1 : e.emoteKey,
          }
        : e
    );
    entitiesRef.current = next;
    setEntities(next);
  };

  const handlePointerDown = (e, ent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setMenu(null);
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      id: ent.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: ent.x,
      startY: ent.y,
      moved: false,
      pointerId: e.pointerId,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateInteractive();
  };

  const handlePointerMove = (e, ent) => {
    const d = dragRef.current;
    if (!d || d.id !== ent.id) return;
    const dx = e.clientX - d.startClientX;
    const dy = d.startClientY - e.clientY;
    if (!d.moved && Math.hypot(dx, dy) > 5) {
      d.moved = true;
    }
    if (!d.moved) return;

    const width = containerRef.current?.clientWidth || window.innerWidth;
    const height = containerRef.current?.clientHeight || window.innerHeight;
    const petSize = isOverlay ? settings.petSize || 112 : Math.min(92, Math.max(66, (settings.petSize || 112) * 0.78));
    const maxY = Math.max(40, height - floorHeight - petSize);

    const next = entitiesRef.current.map((item) =>
      item.id === ent.id
        ? {
            ...item,
            dragging: true,
            state: 'playing',
            x: Math.max(4, Math.min(width - petSize - 4, d.startX + dx)),
            y: Math.max(0, Math.min(maxY, d.startY + dy)),
            facing: Math.abs(dx) > 4 ? (dx > 0 ? 1 : -1) : item.facing,
          }
        : item
    );
    entitiesRef.current = next;
    setEntities(next);
  };

  const handlePointerUp = (e, ent) => {
    const d = dragRef.current;
    if (!d || d.id !== ent.id) return;
    const wasMoved = d.moved;
    dragRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    const next = entitiesRef.current.map((item) =>
      item.id === ent.id ? { ...item, dragging: false } : item
    );
    entitiesRef.current = next;
    setEntities(next);

    if (!wasMoved) {
      // Single click reaction!
      playMeow(settings.soundEnabled);
      const reactions = ['💖', '🐾', '✨', '😺'];
      const chosen = reactions[Math.floor(Math.random() * reactions.length)];
      setEntityState(
        ent.id,
        ent.state === 'sleeping' ? 'waking' : 'playing',
        ent.state === 'sleeping' ? 1.5 : 1.9,
        chosen
      );
    } else {
      playChirp(settings.soundEnabled);
    }
    updateInteractive();
  };

  const handleDoubleClick = (e, ent) => {
    e.stopPropagation();
    setMenu(null);
    onEditPet?.(ent.pet);
  };

  const handleContextMenu = (e, ent) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 196);
    const y = Math.min(e.clientY, window.innerHeight - 310);
    setMenu({ pet: ent.pet, entityId: ent.id, x: Math.max(8, x), y: Math.max(8, y) });
  };

  const petSize = isOverlay
    ? settings.petSize || 112
    : Math.min(92, Math.max(66, (settings.petSize || 112) * 0.78));

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        bottom: floorHeight,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      {entities.map((ent) => (
        <div
          key={ent.id}
          className={`pet-entity ${ent.dragging ? 'dragging' : ''} ${settings.showNameTags ? 'show-tag' : ''}`}
          style={{
            left: ent.x,
            bottom: ent.y,
            width: petSize,
            height: petSize,
            pointerEvents: 'auto',
          }}
          onPointerEnter={() => {
            hoverCountRef.current += 1;
            updateInteractive();
          }}
          onPointerLeave={() => {
            hoverCountRef.current = Math.max(0, hoverCountRef.current - 1);
            updateInteractive();
          }}
          onPointerDown={(e) => handlePointerDown(e, ent)}
          onPointerMove={(e) => handlePointerMove(e, ent)}
          onPointerUp={(e) => handlePointerUp(e, ent)}
          onDoubleClick={(e) => handleDoubleClick(e, ent)}
          onContextMenu={(e) => handleContextMenu(e, ent)}
          title={`${ent.pet.name} — Click to pet, drag to move, right-click for actions`}
        >
          <span className="pet-name-tag">{ent.pet.name}</span>

          {ent.state === 'sleeping' && (
            <>
              <span className="pet-zzz">Z</span>
              <span className="pet-zzz delay">z</span>
            </>
          )}

          {ent.emote && (
            <span key={ent.emoteKey} className="pet-emote">
              {ent.emote}
            </span>
          )}

          <PetSprite
            spriteSheetUrl={ent.pet.spriteSheetDataUrl}
            state={ent.state}
            size={petSize}
            speed={settings.animationSpeed || 1}
            facing={ent.facing}
            pixelated={ent.pet.style === 'pixel'}
          />
        </div>
      ))}

      {menu && (
        <div
          className="pet-context-menu"
          style={{ left: menu.x, top: menu.y, pointerEvents: 'auto' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="menu-header">{menu.pet.name}</div>
          {ANIMATION_STATES.map((st) => (
            <button
              key={st.name}
              className="menu-btn"
              onClick={() => {
                setEntityState(
                  menu.entityId,
                  st.name,
                  st.name === 'sleeping' ? 12 : 5,
                  st.name === 'playing' ? '✨' : null
                );
                setMenu(null);
              }}
            >
              <span>{st.label}</span>
            </button>
          ))}
          <div className="menu-sep" />
          <button
            className="menu-btn"
            onClick={() => {
              const target = menu.pet;
              setMenu(null);
              onEditPet?.(target);
            }}
          >
            <span>Edit Pet Settings</span>
          </button>
          {onOpenStudio && (
            <button
              className="menu-btn"
              onClick={() => {
                setMenu(null);
                onOpenStudio();
              }}
            >
              <span>Open Studio</span>
            </button>
          )}
          <button
            className="menu-btn danger"
            onClick={() => {
              const id = menu.pet.id;
              setMenu(null);
              onHidePet?.(id);
            }}
          >
            <span>Hide {menu.pet.name}</span>
          </button>
          {isOverlay && onHideAll && (
            <button
              className="menu-btn danger"
              onClick={() => {
                setMenu(null);
                onHideAll();
              }}
            >
              <span>Hide All Pets</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
