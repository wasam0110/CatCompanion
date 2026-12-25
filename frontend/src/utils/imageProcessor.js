/**
 * CatCompanion HD Multi-Angle Photo-to-Character Processor & Sprite Sheet Generator (v2.0)
 *
 * Layout: 7 rows x 6 cols, 256x256 HD frames (4x sharper on high-DPI Windows displays!)
 * Supports up to 4 dedicated angle photos:
 *   - front:    used for Sitting & looking at user
 *   - side:     used for Walking & Stretching
 *   - sleeping: used for Sleeping & Waking Up transition
 *   - playful:  used for Playing & Idle
 * Missing slots automatically fall back to the best available photo.
 */

export const FRAME_SIZE = 256;
export const FRAMES_PER_ROW = 6;

export const ANGLE_SLOTS = [
  {
    id: 'front',
    label: 'Front / Face',
    hint: 'Sitting & looking at you',
    example: 'Clear portrait facing the camera',
    usedFor: ['sitting'],
  },
  {
    id: 'side',
    label: 'Side Profile',
    hint: 'Walking & stretching',
    example: 'Full body shot facing right or left',
    usedFor: ['walking', 'stretching'],
  },
  {
    id: 'sleeping',
    label: 'Sleeping / Curled',
    hint: 'Sleeping & waking up',
    example: 'Curled up or loafing nap photo',
    usedFor: ['sleeping', 'waking'],
  },
  {
    id: 'playful',
    label: 'Playful / Standing',
    hint: 'Playing & idle',
    example: 'Standing, pawing, or happy pose',
    usedFor: ['playing', 'idle'],
  },
];

export const ANIMATION_STATES = [
  { name: 'idle', label: 'Idle', row: 0, frames: 4, fps: 3.2 },
  { name: 'walking', label: 'Walking', row: 1, frames: 6, fps: 9.0 },
  { name: 'sitting', label: 'Sitting', row: 2, frames: 4, fps: 2.6 },
  { name: 'stretching', label: 'Stretching', row: 3, frames: 5, fps: 4.0 },
  { name: 'playing', label: 'Playing', row: 4, frames: 6, fps: 8.0 },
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

// Perceptually weighted RGB distance (redmean) — much better at separating warm fur from cream walls
function perceptualDist(r1, g1, b1, r2, g2, b2) {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db
  ) / 3.0;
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
 * Sample dominant fur colors from one or more cutout canvases combined.
 */
export function extractFurPaletteFromCanvases(canvases) {
  const list = Array.isArray(canvases) ? canvases.filter(Boolean) : [canvases].filter(Boolean);
  const buckets = new Map();

  for (const canvas of list) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const data = ctx.getImageData(0, 0, w, h).data;
    const step = Math.max(12, Math.floor((w * h) / 6000) * 4);
    for (let i = 0; i < data.length; i += step) {
      if (data[i + 3] < 170) continue;
      const r = Math.floor(data[i] / 24) * 24 + 12;
      const g = Math.floor(data[i + 1] / 24) * 24 + 12;
      const b = Math.floor(data[i + 2] / 24) * 24 + 12;
      const key = `${r},${g},${b}`;
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }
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
    .slice(0, 10)
    .map(([k]) => k.split(',').map(Number));

  const p = sorted[0];
  let s = sorted[1] || [p[0] * 0.72, p[1] * 0.72, p[2] * 0.72];
  for (const cand of sorted.slice(1)) {
    if (perceptualDist(cand[0], cand[1], cand[2], p[0], p[1], p[2]) > 28) {
      s = cand;
      break;
    }
  }

  const primary = rgbToHex(p[0], p[1], p[2]);
  const secondary = rgbToHex(s[0], s[1], s[2]);
  const belly = mixHex(primary, '#fffaf2', 0.72);
  const outline = mixHex(primary, '#231914', 0.76);

  return { primary, secondary, belly, earInner: '#eba7a9', outline };
}

export function extractFurPaletteFromCanvas(canvas) {
  return extractFurPaletteFromCanvases([canvas]);
}

/**
 * Enhanced border-seeded flood-fill background removal with:
 * - Perceptual color distance
 * - Multi-cluster border sampling
 * - Soft feathered fringe + edge decontamination (prevents white/wall halo on dark wallpapers)
 */
export function removeBackgroundFromImage(img, tolerance = 42, maxDim = 420, flipX = false) {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(32, Math.round(img.width * scale));
  const h = Math.max(32, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (flipX) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, 0, 0, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Cluster border pixels
  const buckets = new Map();
  const step = Math.max(1, Math.floor(Math.min(w, h) / 36));
  const samplePx = (x, y) => {
    const idx = (y * w + x) * 4;
    if (d[idx + 3] < 40) return;
    const r = Math.floor(d[idx] / 18) * 18 + 9;
    const g = Math.floor(d[idx + 1] / 18) * 18 + 9;
    const b = Math.floor(d[idx + 2] / 18) * 18 + 9;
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
    .slice(0, 6)
    .map(([k]) => k.split(',').map(Number));

  // Scale slider (0..95) into perceptual distance range
  const distLimit = tolerance * 0.62;
  const isBg = (idx) => {
    if (d[idx + 3] < 24) return true;
    const r = d[idx];
    const g = d[idx + 1];
    const b = d[idx + 2];
    for (const ref of bgRefs) {
      if (perceptualDist(r, g, b, ref[0], ref[1], ref[2]) <= distLimit) return true;
    }
    return false;
  };

  if (tolerance > 0 && bgRefs.length > 0) {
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

    // Remove isolated small dust islands & feather outer halo cleanly
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const i = p * 4;
        if (bgMask[p]) {
          d[i + 3] = 0;
        } else {
          let bgN = 0;
          if (x > 0 && bgMask[p - 1]) bgN++;
          if (x < w - 1 && bgMask[p + 1]) bgN++;
          if (y > 0 && bgMask[p - w]) bgN++;
          if (y < h - 1 && bgMask[p + w]) bgN++;
          if (bgN >= 3) {
            d[i + 3] = 0;
          } else if (bgN === 2) {
            d[i + 3] = Math.round(d[i + 3] * 0.42);
            // Gently pull edge color inward to kill bright wall fringe
            d[i] = Math.round(d[i] * 0.9);
            d[i + 1] = Math.round(d[i + 1] * 0.9);
            d[i + 2] = Math.round(d[i + 2] * 0.9);
          } else if (bgN === 1) {
            d[i + 3] = Math.round(d[i + 3] * 0.82);
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return cropTransparentCanvas(canvas);
}

export function cropTransparentCanvas(srcCanvas, padRatio = 0.05) {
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
  out.width = Math.max(24, sw);
  out.height = Math.max(24, sh);
  out.getContext('2d').drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out;
}

/**
 * Apply cartoon / pixel-art / natural styling to a cutout canvas.
 */
export function applyStyleToCanvas(srcCanvas, style = 'natural') {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (style === 'pixel') {
    const target = 44;
    const ratio = target / Math.max(w, h);
    const nw = Math.max(16, Math.round(w * ratio));
    const nh = Math.max(16, Math.round(h * ratio));
    const tiny = document.createElement('canvas');
    tiny.width = nw;
    tiny.height = nh;
    const tctx = tiny.getContext('2d', { willReadFrequently: true });
    tctx.drawImage(srcCanvas, 0, 0, nw, nh);

    const td = tctx.getImageData(0, 0, nw, nh);
    for (let i = 0; i < td.data.length; i += 4) {
      td.data[i] = Math.round(td.data[i] / 28) * 28;
      td.data[i + 1] = Math.round(td.data[i + 1] / 28) * 28;
      td.data[i + 2] = Math.round(td.data[i + 2] / 28) * 28;
      td.data[i + 3] = td.data[i + 3] > 110 ? 255 : 0;
    }
    tctx.putImageData(td, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tiny, 0, 0, w, h);
    return out;
  }

  if (style === 'cartoon') {
    ctx.filter = 'saturate(1.18) contrast(1.08)';
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.filter = 'none';

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 24) continue;
      d[i] = Math.round(d[i] / 22) * 22;
      d[i + 1] = Math.round(d[i + 1] / 22) * 22;
      d[i + 2] = Math.round(d[i + 2] / 22) * 22;
    }
    ctx.putImageData(imgData, 0, 0);

    // Crisp warm illustrated sticker outline
    const sil = document.createElement('canvas');
    sil.width = w;
    sil.height = h;
    const sctx = sil.getContext('2d');
    sctx.drawImage(out, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#382a22';
    sctx.fillRect(0, 0, w, h);

    const outlined = document.createElement('canvas');
    outlined.width = w;
    outlined.height = h;
    const octx = outlined.getContext('2d');
    const r = Math.max(2, Math.round(Math.max(w, h) * 0.012));
    const offsets = [
      [-r, 0], [r, 0], [0, -r], [0, r],
      [-r * 0.72, -r * 0.72], [r * 0.72, -r * 0.72],
      [-r * 0.72, r * 0.72], [r * 0.72, r * 0.72],
    ];
    for (const [ox, oy] of offsets) octx.drawImage(sil, ox, oy);
    octx.drawImage(out, 0, 0);
    return outlined;
  }

  // Natural HD cutout — gentle polish + subtle crisp dark-warm rim so fur reads on any wallpaper
  ctx.filter = 'saturate(1.07) contrast(1.04)';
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

function drawTail(ctx, x, y, angleDeg, len, primary, secondary, outline) {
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
  ctx.lineWidth = 14;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(mx, my, ex, ey);
  ctx.strokeStyle = primary;
  ctx.lineWidth = 9;
  ctx.stroke();

  // Soft tip stripe
  ctx.beginPath();
  ctx.arc(ex, ey, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = secondary;
  ctx.fill();
}

function drawIllustratedHead(ctx, cx, cy, size, palette, eyesClosed = false, blink = false, tiltDeg = 0) {
  const { primary, secondary, belly, earInner, outline } = palette;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  const r = size * 0.44;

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

  const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r * 1.15);
  grad.addColorStop(0, mixHex(primary, '#fff8ef', 0.18));
  grad.addColorStop(1, primary);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.06, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = outline;
  ctx.stroke();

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

  ctx.beginPath();
  ctx.ellipse(r * 0.12, r * 0.24, r * 0.46, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fillStyle = belly;
  ctx.fill();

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

/**
 * Draw a real cat photo cutout anchored nicely at its bottom center (so paws always touch the taskbar!).
 */
function drawAnchoredPhoto(ctx, photoCanvas, anchorX, anchorY, maxBox, {
  scaleX = 1,
  scaleY = 1,
  tiltDeg = 0,
  alpha = 1,
  dropShadow = true,
} = {}) {
  const aspect = photoCanvas.width / Math.max(1, photoCanvas.height);
  let w;
  let h;
  if (aspect >= 1) {
    w = maxBox;
    h = maxBox / aspect;
  } else {
    h = maxBox;
    w = maxBox * aspect;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(anchorX, anchorY);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.scale(scaleX, scaleY);
  if (dropShadow) {
    ctx.shadowColor = 'rgba(20, 14, 10, 0.26)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photoCanvas, -w / 2, -h, w, h);
  ctx.restore();
}

function drawCutoutHeadCentered(ctx, headCanvas, cx, cy, size, tiltDeg = 0, squashY = 1) {
  const aspect = headCanvas.width / Math.max(1, headCanvas.height);
  let w;
  let h;
  if (aspect >= 1) {
    w = size;
    h = Math.max(16, (size / aspect) * squashY);
  } else {
    h = Math.max(16, size * squashY);
    w = Math.max(16, size * aspect);
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.shadowColor = 'rgba(24, 16, 12, 0.22)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(headCanvas, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/**
 * Resolve which angle photo to use for a given animation state, with smart fallback.
 */
function pickAngleCanvas(angles, state) {
  const fallbackOrder = {
    sitting: ['front', 'playful', 'side', 'sleeping'],
    walking: ['side', 'playful', 'front', 'sleeping'],
    stretching: ['side', 'sleeping', 'playful', 'front'],
    playing: ['playful', 'side', 'front', 'sleeping'],
    idle: ['playful', 'front', 'side', 'sleeping'],
    sleeping: ['sleeping', 'side', 'front', 'playful'],
    waking: ['sleeping', 'front', 'playful', 'side'],
  };
  const order = fallbackOrder[state] || ['front', 'side', 'playful', 'sleeping'];
  for (const key of order) {
    if (angles[key]) return angles[key];
  }
  return null;
}

function renderSpriteFrame({ angles = {}, palette, state, frameIdx, totalFrames, style, mode }) {
  const canvas = document.createElement('canvas');
  canvas.width = FRAME_SIZE;
  canvas.height = FRAME_SIZE;
  const ctx = canvas.getContext('2d');

  // Scale our logical 128x128 coordinate system cleanly up to 256x256 HD
  const SCALE = FRAME_SIZE / 128;
  ctx.save();
  ctx.scale(SCALE, SCALE);

  const t = frameIdx / Math.max(1, totalFrames);
  const phase = t * Math.PI * 2;
  const groundY = 115;

  const primary = palette.primary || '#d48d57';
  const secondary = palette.secondary || '#945d36';
  const belly = palette.belly || '#f7ece0';
  const outline = palette.outline || '#3c2b21';

  const activePhoto = pickAngleCanvas(angles, state);

  // Soft ground contact shadow
  let shadowW = state === 'sleeping' ? 40 : state === 'walking' ? 34 : 30;
  let lift = 0;
  if (state === 'playing') lift = Math.abs(Math.sin(phase)) * 13;
  else if (state === 'walking') lift = Math.abs(Math.sin(phase)) * 4.5;

  ctx.fillStyle = `rgba(24, 16, 12, ${Math.max(0.11, 0.25 - lift * 0.008)})`;
  ctx.beginPath();
  ctx.ellipse(64, groundY, Math.max(16, shadowW - lift * 0.55), 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // FULL MULTI-ANGLE PHOTO MODE — real cat photo for every angle with crisp organic motion!
  if (mode === 'full' && activePhoto) {
    let scaleX = 1;
    let scaleY = 1;
    let tilt = 0;
    let bobY = 0;
    let maxBox = 98;
    let drawPhoto = activePhoto;
    let alpha = 1;

    if (state === 'idle') {
      scaleY = 1 + Math.sin(phase) * 0.025;
      scaleX = 1 - Math.sin(phase) * 0.015;
      tilt = Math.sin(phase) * 1.4;
    } else if (state === 'walking') {
      bobY = -Math.abs(Math.sin(phase)) * 5.2;
      tilt = Math.sin(phase) * 4.2;
      scaleY = 1 + Math.cos(phase * 2) * 0.028;
      scaleX = 1 - Math.cos(phase * 2) * 0.022;
      maxBox = 102;
    } else if (state === 'sitting') {
      scaleY = 1 + Math.sin(phase) * 0.02;
      tilt = Math.sin(phase) * 2.8;
      maxBox = 96;
    } else if (state === 'stretching') {
      const s = Math.sin(t * Math.PI);
      scaleX = 1 + s * 0.18;
      scaleY = 1 - s * 0.14;
      tilt = -s * 6;
      maxBox = 102;
    } else if (state === 'playing') {
      const jump = Math.abs(Math.sin(phase));
      bobY = -jump * 14;
      tilt = Math.sin(phase) * 8.5;
      scaleY = jump > 0.35 ? 1.07 : 0.93;
      scaleX = jump > 0.35 ? 0.95 : 1.06;
      maxBox = 98;
    } else if (state === 'sleeping') {
      const breath = Math.sin(phase);
      scaleY = 0.88 + breath * 0.032;
      scaleX = 1.04 - breath * 0.02;
      maxBox = 98;
    } else if (state === 'waking') {
      // Smooth blend from sleeping photo -> front/idle photo!
      const awakePhoto = angles.front || angles.playful || activePhoto;
      if (t < 0.45) {
        scaleY = 0.88 + t * 0.2;
        tilt = Math.sin(phase) * 5;
        drawPhoto = activePhoto;
      } else {
        scaleY = 0.95 + (t - 0.45) * 0.09;
        tilt = Math.sin(t * Math.PI) * 5;
        drawPhoto = awakePhoto;
      }
      alpha = 1;
    }

    drawAnchoredPhoto(ctx, drawPhoto, 64, groundY + bobY - 1, maxBox, {
      scaleX,
      scaleY,
      tiltDeg: tilt,
      alpha,
    });

    ctx.restore();
    if (style === 'pixel') return pixelateCanvas(canvas, 48);
    return canvas;
  }

  // HYBRID MODE — shaded animated fur-matched body + real photo head per angle (or starter illustrated head)
  const drawHead = (cx, cy, size, tilt = 0, squashY = 1, closed = false, blink = false) => {
    if (activePhoto) {
      drawCutoutHeadCentered(ctx, activePhoto, cx, cy, size * 1.12, tilt, squashY);
    } else {
      drawIllustratedHead(ctx, cx, cy, size, palette, closed, blink, tilt);
    }
  };

  if (state === 'sleeping') {
    const breath = Math.sin(phase) * 2.2;
    drawTail(ctx, 38, 98, 15, 22, primary, secondary, outline);
    const bodyGrad = ctx.createLinearGradient(0, 74, 0, 114);
    bodyGrad.addColorStop(0, mixHex(primary, '#fff8ef', 0.14));
    bodyGrad.addColorStop(1, primary);
    ctx.beginPath();
    ctx.ellipse(63, 96 - breath * 0.5, 36, 19 + breath * 0.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(64, 100, 22, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = belly;
    ctx.fill();
    drawHead(82, 80 + breath * 0.35, 50, -10, 0.93, true, false);
  } else if (state === 'sitting') {
    const tailSway = Math.sin(phase) * 16;
    drawTail(ctx, 44, 102, 26 + tailSway, 30, primary, secondary, outline);
    const bodyGrad = ctx.createLinearGradient(40, 60, 86, 114);
    bodyGrad.addColorStop(0, mixHex(primary, '#fff8ef', 0.16));
    bodyGrad.addColorStop(1, primary);
    ctx.beginPath();
    ctx.ellipse(63, 88, 23, 27, 0, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(65, 91, 13, 17, 0, 0, Math.PI * 2);
    ctx.fillStyle = belly;
    ctx.fill();
    for (const px of [50, 68]) {
      drawRoundedRect(ctx, px, 103, 12, 12, 6);
      ctx.fillStyle = belly;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
    const blink = frameIdx === totalFrames - 1;
    drawHead(66, 50, 56, Math.sin(phase) * 4.5, 1, false, blink);
  } else if (state === 'stretching') {
    const s = Math.sin(t * Math.PI);
    const drop = s * 11;
    drawTail(ctx, 32, 78 - s * 10, 74, 30, primary, secondary, outline);
    drawRoundedRect(ctx, 29, 78, 12, 36, 5);
    ctx.fillStyle = secondary;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
    drawRoundedRect(ctx, 37, 80, 12, 34, 5);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, 76 + s * 10, 101, 20 + s * 6, 13, 6);
    ctx.fillStyle = belly;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(30, 76 - s * 4);
    ctx.quadraticCurveTo(56, 64 + drop * 1.4, 88 + s * 6, 96);
    ctx.lineTo(84 + s * 6, 104);
    ctx.quadraticCurveTo(55, 88 + drop * 0.6, 34, 94);
    ctx.closePath();
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = outline;
    ctx.stroke();
    drawHead(86 + s * 6, 70 + drop * 0.75, 52, -9 * s);
  } else if (state === 'waking') {
    drawTail(ctx, 36, 97 - t * 14, 18 + t * 38, 28, primary, secondary, outline);
    ctx.beginPath();
    ctx.ellipse(62, 96 - t * 12, 30, 17 + t * 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();
    drawHead(79, 75 - t * 18, 54, Math.sin(t * Math.PI) * 9, 0.94 + t * 0.06, t < 0.35, false);
  } else {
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

    drawTail(ctx, 36, 80 + bob, tailAngle, 30, primary, secondary, outline);

    const legs = [
      { x: 38 - legSwing * 0.6, col: secondary, lift: state === 'idle' ? 0 : Math.max(0, -legSwing * 0.4) },
      { x: 48 + legSwing * 0.6, col: primary, lift: state === 'idle' ? 0 : Math.max(0, legSwing * 0.4) },
      { x: 68 - legSwing, col: secondary, lift: state === 'idle' ? 0 : Math.max(0, legSwing * 0.45) },
      { x: 78 + legSwing, col: primary, lift: state === 'idle' ? 0 : Math.max(0, -legSwing * 0.45) },
    ];
    for (const leg of legs) {
      drawRoundedRect(ctx, leg.x - 5.5, 86 + bob, 11, 28 - leg.lift, 5);
      ctx.fillStyle = leg.col;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }

    const torsoGrad = ctx.createLinearGradient(0, 62 + bob, 0, 100 + bob);
    torsoGrad.addColorStop(0, mixHex(primary, '#fff8ef', 0.16));
    torsoGrad.addColorStop(1, primary);
    ctx.beginPath();
    ctx.ellipse(61, 82 + bob, 29, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = torsoGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = outline;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(63, 88 + bob, 19, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = belly;
    ctx.fill();

    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(50, 66 + bob);
    ctx.lineTo(52, 74 + bob);
    ctx.moveTo(59, 65 + bob);
    ctx.lineTo(60, 74 + bob);
    ctx.moveTo(68, 66 + bob);
    ctx.lineTo(67, 74 + bob);
    ctx.stroke();

    drawHead(82, 52 + bob, 56, tilt, 1, false, blink);
  }

  ctx.restore();
  if (style === 'pixel') return pixelateCanvas(canvas, 44);
  return canvas;
}

function pixelateCanvas(srcCanvas, grid = 44) {
  const tiny = document.createElement('canvas');
  tiny.width = grid;
  tiny.height = grid;
  const tctx = tiny.getContext('2d');
  tctx.imageSmoothingEnabled = false;
  tctx.drawImage(srcCanvas, 0, 0, grid, grid);

  const pix = document.createElement('canvas');
  pix.width = FRAME_SIZE;
  pix.height = FRAME_SIZE;
  const pctx = pix.getContext('2d');
  pctx.imageSmoothingEnabled = false;
  pctx.drawImage(tiny, 0, 0, FRAME_SIZE, FRAME_SIZE);
  return pix;
}

/**
 * Generate a 7x6 HD sprite sheet (1536x1792 PNG) from angle canvases or starter palette.
 */
export function generateSpriteSheetDataUrl({
  headCanvas = null,
  angleCanvases = null,
  palette,
  style = 'cartoon',
  mode = 'hybrid',
}) {
  const angles = angleCanvases || (headCanvas ? { front: headCanvas } : {});
  const sheet = document.createElement('canvas');
  sheet.width = FRAME_SIZE * FRAMES_PER_ROW;
  sheet.height = FRAME_SIZE * ANIMATION_STATES.length;
  const ctx = sheet.getContext('2d');

  for (const anim of ANIMATION_STATES) {
    for (let f = 0; f < anim.frames; f++) {
      const frameCanvas = renderSpriteFrame({
        angles,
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

/**
 * Process one uploaded angle photo into a styled transparent PNG cutout.
 */
export async function processSingleAnglePhoto({
  sourceDataUrl,
  style = 'natural',
  tolerance = 42,
  flipX = false,
}) {
  const img = await loadImage(sourceDataUrl);
  const rawCutout = removeBackgroundFromImage(img, tolerance, 420, flipX);
  const styled = applyStyleToCanvas(rawCutout, style);
  const palette = extractFurPaletteFromCanvas(rawCutout);
  return {
    cutoutDataUrl: styled.toDataURL('image/png'),
    palette,
    width: styled.width,
    height: styled.height,
  };
}

/**
 * Build an HD multi-angle sprite sheet from up to 4 angle cutout data URLs.
 */
export async function buildMultiAngleSpriteSheet({
  angleCutouts = {},
  palette = null,
  style = 'natural',
  mode = 'full',
}) {
  const loadedCanvases = {};
  const validList = [];

  for (const slot of ANGLE_SLOTS) {
    const url = angleCutouts[slot.id];
    if (!url) continue;
    const img = await loadImage(url);
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    loadedCanvases[slot.id] = c;
    validList.push(c);
  }

  const finalPalette = palette || extractFurPaletteFromCanvases(validList);
  const spriteSheetDataUrl = generateSpriteSheetDataUrl({
    angleCanvases: loadedCanvases,
    palette: finalPalette,
    style,
    mode: validList.length > 0 ? mode : 'hybrid',
  });

  return {
    spriteSheetDataUrl,
    palette: finalPalette,
    angleCount: validList.length,
    frameSize: FRAME_SIZE,
  };
}

export async function buildPetAssetsFromPhoto({
  sourceDataUrl,
  style = 'cartoon',
  mode = 'hybrid',
  tolerance = 42,
  paletteOverride = null,
}) {
  const single = await processSingleAnglePhoto({ sourceDataUrl, style, tolerance });
  const built = await buildMultiAngleSpriteSheet({
    angleCutouts: { front: single.cutoutDataUrl },
    palette: paletteOverride || single.palette,
    style,
    mode,
  });
  return {
    cutoutDataUrl: single.cutoutDataUrl,
    spriteSheetDataUrl: built.spriteSheetDataUrl,
    palette: built.palette,
    method: 'canvas-local-hd',
  };
}

export async function rebuildSpriteSheetFromCutout({ cutoutDataUrl, palette, style = 'cartoon', mode = 'hybrid' }) {
  const built = await buildMultiAngleSpriteSheet({
    angleCutouts: { front: cutoutDataUrl },
    palette,
    style,
    mode,
  });
  return built.spriteSheetDataUrl;
}
