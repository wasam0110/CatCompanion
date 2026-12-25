/**
 * Local Canvas/JS Photo-to-Character Processor & Sprite Sheet Generator.
 * Matches the Python pipeline's exact sprite-sheet layout (7 rows x 6 cols, 128x128 frames)
 * so both Python and in-browser outputs are 100% interchangeable and work completely offline.
 */

export const FRAME_SIZE = 128;
export const FRAMES_PER_ROW = 6;

export const ANIMATION_STATES = [
  { name: 'idle', label: 'Idle', row: 0, frames: 4, fps: 3.0 },
  { name: 'walking', label: 'Walking', row: 1, frames: 6, fps: 8.5 },
  { name: 'sitting', label: 'Sitting', row: 2, frames: 4, fps: 2.5 },
  { name: 'stretching', label: 'Stretching', row: 3, frames: 5, fps: 4.0 },
  { name: 'playing', label: 'Playing', row: 4, frames: 6, fps: 7.5 },
  { name: 'sleeping', label: 'Sleeping', row: 5, frames: 4, fps: 1.8 },
  { name: 'waking', label: 'Waking Up', row: 6, frames: 5, fps: 4.2 },
];

export const ANIMATION_MAP = Object.fromEntries(ANIMATION_STATES.map((s) => [s.name, s]));

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function rgbToHex(r, g, b) {
  const toH = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function hexToRgb(hex) {
  const clean = (hex || '#c78d59').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(hexA, hexB, t) {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/**
 * Sample dominant fur colors from non-transparent pixels.
 */
export function extractFurPaletteFromCanvas(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, w, h).data;
  const buckets = new Map();

  for (let i = 0; i < data.length; i += 16) {
    const a = data[i + 3];
    if (a < 150) continue;
    const r = Math.floor(data[i] / 28) * 28 + 14;
    const g = Math.floor(data[i + 1] / 28) * 28 + 14;
    const b = Math.floor(data[i + 2] / 28) * 28 + 14;
    const key = `${r},${g},${b}`;
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }

  if (buckets.size === 0) {
    return {
      primary: '#d48d57',
      secondary: '#945d36',
      belly: '#f7ece0',
      earInner: '#eba7a9',
      outline: '#3c2b21',
    };
  }

  const sorted = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k]) => k.split(',').map(Number));

  const p = sorted[0];
  let s = sorted[1] || [p[0] * 0.72, p[1] * 0.72, p[2] * 0.72];
  for (const cand of sorted.slice(1)) {
    if (colorDist(cand[0], cand[1], cand[2], p[0], p[1], p[2]) > 50) {
      s = cand;
      break;
    }
  }

  const primary = rgbToHex(p[0], p[1], p[2]);
  const secondary = rgbToHex(s[0], s[1], s[2]);
  const belly = mixHex(primary, '#fff8ef', 0.68);
  const outline = mixHex(primary, '#231914', 0.74);

  return {
    primary,
    secondary,
    belly,
    earInner: '#eba7a9',
    outline,
  };
}

/**
 * Remove background using border-seeded BFS flood-fill with soft alpha feathering.
 */
export function removeBackgroundFromImage(img, tolerance = 44, maxDim = 256) {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(24, Math.round(img.width * scale));
  const h = Math.max(24, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Cluster border samples to handle gradients or slight wall variations
  const buckets = new Map();
  const step = Math.max(1, Math.floor(Math.min(w, h) / 28));
  const samplePx = (x, y) => {
    const idx = (y * w + x) * 4;
    const r = Math.floor(d[idx] / 20) * 20 + 10;
    const g = Math.floor(d[idx + 1] / 20) * 20 + 10;
    const b = Math.floor(d[idx + 2] / 20) * 20 + 10;
    const key = `${r},${g},${b}`;
    buckets.set(key, (buckets.get(key) || 0) + 1);
  };
  for (let x = 0; x < w; x += step) {
    samplePx(x, 0);
    samplePx(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    samplePx(0, y);
    samplePx(w - 1, y);
  }
  const bgRefs = [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k.split(',').map(Number));

  const isBg = (idx) => {
    if (d[idx + 3] < 20) return true;
    const r = d[idx];
    const g = d[idx + 1];
    const b = d[idx + 2];
    for (const ref of bgRefs) {
      if (colorDist(r, g, b, ref[0], ref[1], ref[2]) <= tolerance) return true;
    }
    return false;
  };

  if (tolerance > 0) {
    const visited = new Uint8Array(w * h);
    const bgMask = new Uint8Array(w * h);
    const queue = new Int32Array(w * h * 2);
    let head = 0;
    let tail = 0;

    const push = (x, y) => {
      const p = y * w + x;
      if (visited[p]) return;
      visited[p] = 1;
      queue[tail++] = x;
      queue[tail++] = y;
    };

    for (let x = 0; x < w; x++) {
      push(x, 0);
      push(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      push(0, y);
      push(w - 1, y);
    }

    while (head < tail) {
      const x = queue[head++];
      const y = queue[head++];
      const p = y * w + x;
      if (isBg(p * 4)) {
        bgMask[p] = 1;
        if (x > 0) push(x - 1, y);
        if (x < w - 1) push(x + 1, y);
        if (y > 0) push(x, y - 1);
        if (y < h - 1) push(x, y + 1);
      }
    }

    // Soften 1px fringe around subject
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (bgMask[p]) {
          d[p * 4 + 3] = 0;
        } else {
          let bgNeighbors = 0;
          if (x > 0 && bgMask[p - 1]) bgNeighbors++;
          if (x < w - 1 && bgMask[p + 1]) bgNeighbors++;
          if (y > 0 && bgMask[p - w]) bgNeighbors++;
          if (y < h - 1 && bgMask[p + w]) bgNeighbors++;
          if (bgNeighbors >= 2) {
            d[p * 4 + 3] = Math.round(d[p * 4 + 3] * 0.45);
          } else if (bgNeighbors === 1) {
            d[p * 4 + 3] = Math.round(d[p * 4 + 3] * 0.8);
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return cropTransparentCanvas(canvas);
}

export function cropTransparentCanvas(srcCanvas, padRatio = 0.06) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 28) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return srcCanvas;

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * padRatio);
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(16, sw);
  out.height = Math.max(16, sh);
  out.getContext('2d').drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

/**
 * Apply cartoon / pixel-art / natural styling to a cutout canvas.
 */
export function applyStyleToCanvas(srcCanvas, style = 'cartoon') {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });

  if (style === 'pixel') {
    const target = 34;
    const ratio = target / Math.max(w, h);
    const nw = Math.max(12, Math.round(w * ratio));
    const nh = Math.max(12, Math.round(h * ratio));
    const tiny = document.createElement('canvas');
    tiny.width = nw;
    tiny.height = nh;
    const tctx = tiny.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(srcCanvas, 0, 0, nw, nh);

    const td = tctx.getImageData(0, 0, nw, nh);
    for (let i = 0; i < td.data.length; i += 4) {
      td.data[i] = Math.round(td.data[i] / 32) * 32;
      td.data[i + 1] = Math.round(td.data[i + 1] / 32) * 32;
      td.data[i + 2] = Math.round(td.data[i + 2] / 32) * 32;
      td.data[i + 3] = td.data[i + 3] > 110 ? 255 : 0;
    }
    tctx.putImageData(td, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tiny, 0, 0, w, h);
    return out;
  }

  if (style === 'cartoon') {
    ctx.filter = 'saturate(1.22) contrast(1.12)';
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.filter = 'none';

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    // Gentle posterization preserves markings while giving a cohesive illustrated look
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 24) continue;
      d[i] = Math.round(d[i] / 26) * 26;
      d[i + 1] = Math.round(d[i + 1] / 26) * 26;
      d[i + 2] = Math.round(d[i + 2] / 26) * 26;
    }
    ctx.putImageData(imgData, 0, 0);

    // Subtle warm outline around silhouette
    const sil = document.createElement('canvas');
    sil.width = w;
    sil.height = h;
    const sctx = sil.getContext('2d');
    sctx.drawImage(out, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#3b2b23';
    sctx.fillRect(0, 0, w, h);

    const outlined = document.createElement('canvas');
    outlined.width = w;
    outlined.height = h;
    const octx = outlined.getContext('2d');
    const offsets = [
      [-2, 0], [2, 0], [0, -2], [0, 2],
      [-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5],
    ];
    for (const [ox, oy] of offsets) {
      octx.drawImage(sil, ox, oy);
    }
    octx.drawImage(out, 0, 0);
    return outlined;
  }

  // natural
  ctx.filter = 'saturate(1.06) contrast(1.03)';
  ctx.drawImage(srcCanvas, 0, 0);
  ctx.filter = 'none';
  return out;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawTail(ctx, x, y, angleDeg, len, primary, outline) {
  const rad = (angleDeg * Math.PI) / 180;
  const mx = x - Math.cos(rad) * (len * 0.55);
  const my = y - Math.sin(rad) * (len * 0.55) - 6;
  const ex = x - Math.cos(rad - 0.35) * len;
  const ey = y - Math.sin(rad - 0.35) * len - 12;

  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(mx, my, ex, ey);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 13;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(mx, my, ex, ey);
  ctx.strokeStyle = primary;
  ctx.lineWidth = 8.5;
  ctx.stroke();
}

function drawIllustratedHead(ctx, cx, cy, size, palette, eyesClosed = false, blink = false, tiltDeg = 0) {
  const { primary, secondary, belly, earInner, outline } = palette;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  const r = size * 0.44;

  // Ears
  const drawEar = (dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * r * 0.88, -r * 0.25);
    ctx.lineTo(dir * r * 0.62, -r * 1.18);
    ctx.lineTo(dir * r * 0.14, -r * 0.68);
    ctx.closePath();
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = outline;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(dir * r * 0.72, -r * 0.36);
    ctx.lineTo(dir * r * 0.57, -r * 0.94);
    ctx.lineTo(dir * r * 0.27, -r * 0.62);
    ctx.closePath();
    ctx.fillStyle = earInner || '#eba7a9';
    ctx.fill();
  };
  drawEar(-1);
  drawEar(1);

  // Face oval
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.06, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = primary;
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = outline;
  ctx.stroke();

  // Forehead markings
  ctx.strokeStyle = secondary;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.78);
  ctx.lineTo(0, -r * 0.48);
  ctx.moveTo(-r * 0.22, -r * 0.72);
  ctx.lineTo(-r * 0.16, -r * 0.48);
  ctx.moveTo(r * 0.22, -r * 0.72);
  ctx.lineTo(r * 0.16, -r * 0.48);
  ctx.stroke();

  // Soft muzzle patch
  ctx.beginPath();
  ctx.ellipse(r * 0.12, r * 0.24, r * 0.46, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fillStyle = belly;
  ctx.fill();

  // Eyes
  const ex1 = -r * 0.22;
  const ex2 = r * 0.42;
  const ey = -r * 0.06;
  if (eyesClosed || blink) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(ex1, ey + 1, r * 0.14, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ex2, ey + 1, r * 0.14, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else {
    for (const ex of [ex1, ex2]) {
      ctx.beginPath();
      ctx.ellipse(ex, ey, r * 0.13, r * 0.15, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#241d19';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex - r * 0.04, ey - r * 0.05, r * 0.045, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }
  }

  // Cute nose & smile
  ctx.beginPath();
  ctx.moveTo(r * 0.07, r * 0.12);
  ctx.lineTo(r * 0.2, r * 0.12);
  ctx.lineTo(r * 0.135, r * 0.22);
  ctx.closePath();
  ctx.fillStyle = '#e58e91';
  ctx.fill();

  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(r * 0.05, r * 0.24, r * 0.1, 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.22, r * 0.24, r * 0.1, 0.15, Math.PI * 0.85);
  ctx.stroke();

  // Whiskers
  ctx.strokeStyle = 'rgba(60, 43, 33, 0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.58, r * 0.14);
  ctx.lineTo(-r * 0.98, r * 0.06);
  ctx.moveTo(-r * 0.58, r * 0.26);
  ctx.lineTo(-r * 0.96, r * 0.28);
  ctx.moveTo(r * 0.68, r * 0.14);
  ctx.lineTo(r * 1.04, r * 0.08);
  ctx.moveTo(r * 0.68, r * 0.26);
  ctx.lineTo(r * 1.02, r * 0.29);
  ctx.stroke();

  ctx.restore();
}

function drawCutoutHead(ctx, headCanvas, cx, cy, size, tiltDeg = 0, squashY = 1) {
  const aspect = headCanvas.width / Math.max(1, headCanvas.height);
  let w;
  let h;
  if (aspect >= 1) {
    w = size;
    h = Math.max(14, (size / aspect) * squashY);
  } else {
    h = Math.max(14, size * squashY);
    w = Math.max(14, size * aspect);
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.drawImage(headCanvas, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function renderSpriteFrame({ headCanvas, palette, state, frameIdx, totalFrames, style, mode }) {
  const canvas = document.createElement('canvas');
  canvas.width = FRAME_SIZE;
  canvas.height = FRAME_SIZE;
  const ctx = canvas.getContext('2d');
  const t = frameIdx / Math.max(1, totalFrames);
  const phase = t * Math.PI * 2;
  const groundY = 112;

  const primary = palette.primary || '#d48d57';
  const secondary = palette.secondary || '#945d36';
  const belly = palette.belly || '#f7ece0';
  const outline = palette.outline || '#3c2b21';

  // Soft ground contact shadow
  ctx.fillStyle = 'rgba(28, 20, 16, 0.22)';
  ctx.beginPath();
  ctx.ellipse(64, groundY, state === 'sleeping' ? 32 : 25, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawHead = (cx, cy, size, tilt = 0, squashY = 1, closed = false, blink = false) => {
    if (headCanvas) {
      drawCutoutHead(ctx, headCanvas, cx, cy, size, tilt, squashY);
    } else {
      drawIllustratedHead(ctx, cx, cy, size, palette, closed, blink, tilt);
    }
  };

  if (mode === 'full' && headCanvas) {
    let bob = 0;
    let tilt = 0;
    let squash = 1;
    let size = 82;
    if (state === 'idle') {
      bob = Math.sin(phase) * 2;
      squash = 1 + Math.sin(phase) * 0.028;
    } else if (state === 'walking') {
      bob = -Math.abs(Math.sin(phase)) * 6;
      tilt = Math.sin(phase) * 5;
    } else if (state === 'sitting') {
      bob = 6;
      squash = 0.94;
    } else if (state === 'stretching') {
      bob = 10;
      squash = 0.8;
      tilt = -10;
    } else if (state === 'playing') {
      bob = -Math.abs(Math.sin(phase)) * 18;
      tilt = Math.sin(phase) * 14;
    } else if (state === 'sleeping') {
      bob = 18;
      squash = 0.7;
      tilt = -7;
    } else if (state === 'waking') {
      bob = 14 * (1 - t);
      squash = 0.76 + 0.24 * t;
      tilt = Math.sin(phase) * 6 * (1 - t);
    }
    drawHead(64, 70 + bob, size, tilt, squash);
    return canvas;
  }

  // Hybrid mode: stylized fur-matched animated cat body + real cutout photo head (or cute illustrated head)
  if (state === 'sleeping') {
    const breath = Math.sin(phase) * 2.2;
    drawTail(ctx, 40, 96, 15, 22, primary, outline);
    ctx.beginPath();
    ctx.ellipse(63, 94 - breath * 0.5, 36, 19 + breath * 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(64, 98, 22, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = belly;
    ctx.fill();
    drawHead(82, 79 + breath * 0.35, 50, -10, 0.93, true, false);
  } else if (state === 'sitting') {
    const tailSway = Math.sin(phase) * 16;
    drawTail(ctx, 44, 100, 26 + tailSway, 30, primary, outline);
    ctx.beginPath();
    ctx.ellipse(63, 86, 23, 27, 0, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(65, 90, 13, 17, 0, 0, Math.PI * 2);
    ctx.fillStyle = belly;
    ctx.fill();
    // Paws
    for (const px of [50, 68]) {
      drawRoundedRect(ctx, px, 101, 12, 12, 6);
      ctx.fillStyle = belly;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
    const blink = frameIdx === totalFrames - 1;
    drawHead(66, 48, 56, Math.sin(phase) * 4.5, 1, false, blink);
  } else if (state === 'stretching') {
    const s = Math.sin(t * Math.PI);
    const drop = s * 11;
    drawTail(ctx, 32, 76 - s * 10, 74, 30, primary, outline);
    // Back legs
    drawRoundedRect(ctx, 29, 76, 12, 36, 5);
    ctx.fillStyle = secondary;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
    drawRoundedRect(ctx, 37, 78, 12, 34, 5);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.stroke();
    // Front paws reaching forward
    drawRoundedRect(ctx, 76 + s * 10, 99, 20 + s * 6, 13, 6);
    ctx.fillStyle = belly;
    ctx.fill();
    ctx.stroke();
    // Arched torso
    ctx.beginPath();
    ctx.moveTo(30, 74 - s * 4);
    ctx.quadraticCurveTo(56, 62 + drop * 1.4, 88 + s * 6, 94);
    ctx.lineTo(84 + s * 6, 102);
    ctx.quadraticCurveTo(55, 86 + drop * 0.6, 34, 92);
    ctx.closePath();
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = outline;
    ctx.stroke();
    drawHead(86 + s * 6, 68 + drop * 0.75, 52, -9 * s);
  } else if (state === 'waking') {
    drawTail(ctx, 36, 95 - t * 14, 18 + t * 38, 28, primary, outline);
    ctx.beginPath();
    ctx.ellipse(62, 94 - t * 12, 30, 17 + t * 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();
    drawHead(79, 73 - t * 18, 54, Math.sin(t * Math.PI) * 9, 0.94 + t * 0.06, t < 0.35, false);
  } else {
    // idle / walking / playing
    let bob = 0;
    let legSwing = 0;
    let tailAngle = 48 + Math.sin(phase) * 14;
    let tilt = 0;
    let blink = false;
    if (state === 'walking') {
      bob = -Math.abs(Math.sin(phase)) * 5;
      legSwing = Math.sin(phase) * 9.5;
      tailAngle = 55 + Math.sin(phase * 1.5) * 18;
      tilt = Math.sin(phase) * 3.5;
    } else if (state === 'playing') {
      bob = -Math.abs(Math.sin(phase)) * 15;
      legSwing = Math.sin(phase) * 11;
      tailAngle = 68 + Math.sin(phase * 2) * 24;
      tilt = Math.sin(phase) * 11;
    } else {
      bob = Math.sin(phase) * 1.6;
      blink = frameIdx === 2;
    }

    drawTail(ctx, 36, 78 + bob, tailAngle, 30, primary, outline);

    const legs = [
      { x: 38 - legSwing * 0.6, col: secondary, lift: state === 'idle' ? 0 : Math.max(0, -legSwing * 0.4) },
      { x: 48 + legSwing * 0.6, col: primary, lift: state === 'idle' ? 0 : Math.max(0, legSwing * 0.4) },
      { x: 68 - legSwing, col: secondary, lift: state === 'idle' ? 0 : Math.max(0, legSwing * 0.45) },
      { x: 78 + legSwing, col: primary, lift: state === 'idle' ? 0 : Math.max(0, -legSwing * 0.45) },
    ];
    for (const leg of legs) {
      drawRoundedRect(ctx, leg.x - 5.5, 84 + bob, 11, 28 - leg.lift, 5);
      ctx.fillStyle = leg.col;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }

    // Torso
    ctx.beginPath();
    ctx.ellipse(61, 80 + bob, 29, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();

    // Soft belly
    ctx.beginPath();
    ctx.ellipse(63, 86 + bob, 19, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = belly;
    ctx.fill();

    // Tabby stripes on back
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(50, 64 + bob);
    ctx.lineTo(52, 72 + bob);
    ctx.moveTo(59, 63 + bob);
    ctx.lineTo(60, 72 + bob);
    ctx.moveTo(68, 64 + bob);
    ctx.lineTo(67, 72 + bob);
    ctx.stroke();

    drawHead(82, 50 + bob, 56, tilt, 1, false, blink);
  }

  if (style === 'pixel') {
    const tiny = document.createElement('canvas');
    tiny.width = 40;
    tiny.height = 40;
    const tctx = tiny.getContext('2d');
    tctx.imageSmoothingEnabled = false;
    tctx.drawImage(canvas, 0, 0, 40, 40);

    const pix = document.createElement('canvas');
    pix.width = FRAME_SIZE;
    pix.height = FRAME_SIZE;
    const pctx = pix.getContext('2d');
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(tiny, 0, 0, FRAME_SIZE, FRAME_SIZE);
    return pix;
  }

  return canvas;
}

export function generateSpriteSheetDataUrl({ headCanvas = null, palette, style = 'cartoon', mode = 'hybrid' }) {
  const sheet = document.createElement('canvas');
  sheet.width = FRAME_SIZE * FRAMES_PER_ROW;
  sheet.height = FRAME_SIZE * ANIMATION_STATES.length;
  const ctx = sheet.getContext('2d');

  for (const anim of ANIMATION_STATES) {
    for (let f = 0; f < anim.frames; f++) {
      const frameCanvas = renderSpriteFrame({
        headCanvas,
        palette,
        state: anim.name,
        frameIdx: f,
        totalFrames: anim.frames,
        style,
        mode,
      });
      ctx.drawImage(frameCanvas, f * FRAME_SIZE, anim.row * FRAME_SIZE);
    }
  }
  return sheet.toDataURL('image/png');
}

export async function buildPetAssetsFromPhoto({
  sourceDataUrl,
  style = 'cartoon',
  mode = 'hybrid',
  tolerance = 44,
  paletteOverride = null,
}) {
  const img = await loadImage(sourceDataUrl);
  const cutoutCanvas = removeBackgroundFromImage(img, tolerance, 256);
  const extractedPalette = extractFurPaletteFromCanvas(cutoutCanvas);
  const palette = paletteOverride || extractedPalette;
  const styledCutout = applyStyleToCanvas(cutoutCanvas, style);
  const cutoutDataUrl = styledCutout.toDataURL('image/png');
  const spriteSheetDataUrl = generateSpriteSheetDataUrl({
    headCanvas: styledCutout,
    palette,
    style,
    mode,
  });

  return {
    cutoutDataUrl,
    spriteSheetDataUrl,
    palette,
    method: 'canvas-local',
  };
}

export async function rebuildSpriteSheetFromCutout({ cutoutDataUrl, palette, style = 'cartoon', mode = 'hybrid' }) {
  const img = await loadImage(cutoutDataUrl);
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return generateSpriteSheetDataUrl({ headCanvas: c, palette, style, mode });
}
