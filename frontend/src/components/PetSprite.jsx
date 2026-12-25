import React, { useEffect, useState } from 'react';
import { ANIMATION_MAP, FRAMES_PER_ROW, ANIMATION_STATES } from '../utils/imageProcessor.js';

/**
 * Renders one animated frame from a CatCompanion 7x6 sprite sheet.
 * Uses CSS background-position stepping driven by a lightweight timer scaled by animationSpeed.
 */
export default function PetSprite({
  spriteSheetUrl,
  state = 'idle',
  size = 112,
  speed = 1.0,
  facing = 1,
  pixelated = false,
  className = '',
  style = {},
}) {
  const anim = ANIMATION_MAP[state] || ANIMATION_MAP.idle;
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    setFrame(0);
    const fps = Math.max(1, anim.fps * Math.max(0.25, speed));
    const intervalMs = 1000 / fps;
    const timer = window.setInterval(() => {
      setFrame((prev) => (prev + 1) % anim.frames);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [anim.name, anim.frames, anim.fps, speed]);

  if (!spriteSheetUrl) return null;

  const totalRows = ANIMATION_STATES.length;
  const bgWidth = size * FRAMES_PER_ROW;
  const bgHeight = size * totalRows;
  const posX = -(frame * size);
  const posY = -(anim.row * size);

  return (
    <div
      className={`${pixelated ? 'pixelated' : ''} ${className}`.trim()}
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${spriteSheetUrl})`,
        backgroundSize: `${bgWidth}px ${bgHeight}px`,
        backgroundPosition: `${posX}px ${posY}px`,
        backgroundRepeat: 'no-repeat',
        transform: `scaleX(${facing >= 0 ? 1 : -1})`,
        transformOrigin: 'center center',
        pointerEvents: 'none',
        ...style,
      }}
    />
  );
}
