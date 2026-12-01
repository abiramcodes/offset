import {
  HalftoneConfig,
  applyContrast,
  hexToRgb,
} from '../models/filter.models';

/**
 * Cell-centric halftone on ImageData. Worker-safe: no DOM access.
 * Iterates grid cells (not pixels), stamps only dot bounding boxes.
 * Grayscale: single screen. CMYK: 4 screens at 15/75/0/45, multiply.
 */
export function applyHalftone(input: ImageData, rawConfig: HalftoneConfig): ImageData {
  const cfg: HalftoneConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;
  const dst32 = new Uint32Array(dst.buffer);
  const hasPaper = cfg.paperColor != null;
  if (hasPaper) {
    const pc = hexToRgb(cfg.paperColor as string);
    dst32.fill((((0xff << 24) | (pc.b << 16) | (pc.g << 8) | pc.r) >>> 0));
  } else if (cfg.mode === 'cmyk') {
    dst32.fill(0xffffffff); // multiply base; cleared to transparent after
  } else {
    dst32.fill(0); // transparent: dots only
  }

  const spacing = Math.max(2, Math.min(24, cfg.spacing || 6));
  const dotSize = Math.max(1, Math.min(12, cfg.dotSize || 3));
  const maxR = dotSize / 2 + spacing / 4;

  // Contrast (+ optional invert) as 256-entry LUTs.
  const contrast = cfg.contrast ?? 1.1;
  const chanLut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    const c = Math.round(applyContrast(v, contrast));
    chanLut[v] = cfg.inverted ? 255 - c : c;
  }

  if (cfg.mode === 'cmyk') {
    renderCmyk(w, h, src, dst, cfg, maxR, spacing, chanLut, hasPaper, dst32);
  } else if (cfg.mode === 'duotone') {
    renderDuotone(w, h, src, dst, dst32, cfg, maxR, spacing, chanLut);
  } else {
    renderGrayscale(w, h, src, dst32, cfg, maxR, spacing, chanLut);
  }
  return out;
}

const BLACK32 = 0xff000000; // opaque black, little-endian ABGR

function cellRange(w: number, h: number, cosA: number, sinA: number, spacing: number) {
  const rx = [0, w * cosA, -h * sinA, w * cosA - h * sinA];
  const ry = [0, w * sinA, h * cosA, w * sinA + h * cosA];
  return {
    cx0: Math.floor(Math.min(...rx) / spacing),
    cx1: Math.floor(Math.max(...rx) / spacing),
    cy0: Math.floor(Math.min(...ry) / spacing),
    cy1: Math.floor(Math.max(...ry) / spacing),
  };
}

function renderDuotone(
  w: number,
  h: number,
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  dst32: Uint32Array,
  cfg: HalftoneConfig,
  maxR: number,
  spacing: number,
  chanLut: Uint8Array,
) {
  const paper = hexToRgb(cfg.paperColor ?? '#f7f4ec');
  const ink = hexToRgb(cfg.inkColor || '#1a1a1a');
  const mid = cfg.midtoneColor ? hexToRgb(cfg.midtoneColor) : null;
  const blend = Math.max(0, Math.min(0.5, cfg.detailBlend ?? 0.2));
  const paper32 = (((0xff << 24) | (paper.b << 16) | (paper.g << 8) | paper.r) >>> 0);
  const ink32 = (((0xff << 24) | (ink.b << 16) | (ink.g << 8) | ink.r) >>> 0);
  dst32.fill(paper32);
  // Duotone detail base: shadows -> ink, highlights -> paper, at globalAlpha.
  if (blend > 0) {
    const inv = 1 - blend;
    for (let idx = 0, np = w * h; idx < np; idx++) {
      const i = idx * 4;
      const lum8 = (src[i] * 54 + src[i + 1] * 183 + src[i + 2] * 19) >> 8;
      const t = 1 - chanLut[Math.min(255, lum8)] / 255; // dark -> ink
      // 3-stop: t<0.5 lerps paper->mid (or ink when no mid), t>=0.5 lerps mid->ink.
      let mr: number, mg: number, mb: number;
      if (mid && t < 0.5) {
        const f = t * 2;
        mr = paper.r + (mid.r - paper.r) * f;
        mg = paper.g + (mid.g - paper.g) * f;
        mb = paper.b + (mid.b - paper.b) * f;
      } else if (mid) {
        const f = (t - 0.5) * 2;
        mr = mid.r + (ink.r - mid.r) * f;
        mg = mid.g + (ink.g - mid.g) * f;
        mb = mid.b + (ink.b - mid.b) * f;
      } else {
        mr = paper.r + (ink.r - paper.r) * t;
        mg = paper.g + (ink.g - paper.g) * t;
        mb = paper.b + (ink.b - paper.b) * t;
      }
      dst[i] = Math.round(dst[i] * inv + mr * blend);
      dst[i + 1] = Math.round(dst[i + 1] * inv + mg * blend);
      dst[i + 2] = Math.round(dst[i + 2] * inv + mb * blend);
    }
  }
  // Dot grid on top in ink color.
  const angleRad = ((cfg.angle || 45) * Math.PI) / 180;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const { cx0, cx1, cy0, cy1 } = cellRange(w, h, cosA, sinA, spacing);
  const absC = Math.abs(cosA);
  const absS = Math.abs(sinA);
  for (let cellY = cy0; cellY <= cy1; cellY++) {
    for (let cellX = cx0; cellX <= cx1; cellX++) {
      const crx = (cellX + 0.5) * spacing;
      const cry = (cellY + 0.5) * spacing;
      const ix = crx * cosA + cry * sinA;
      const iy = -crx * sinA + cry * cosA;
      const sx = Math.max(0, Math.min(w - 1, Math.round(ix)));
      const sy = Math.max(0, Math.min(h - 1, Math.round(iy)));
      const si = (sy * w + sx) * 4;
      const lum8 = (src[si] * 54 + src[si + 1] * 183 + src[si + 2] * 19) >> 8;
      const radius = (1 - chanLut[Math.min(255, lum8)] / 255) * maxR;
      if (radius <= 0.3) continue;
      stampDot(dst32, w, h, ix, iy, radius, cfg.shape, cosA, sinA, absC, absS, ink32);
    }
  }
}

function renderGrayscale(
  w: number,
  h: number,
  src: Uint8ClampedArray,
  dst32: Uint32Array,
  cfg: HalftoneConfig,
  maxR: number,
  spacing: number,
  chanLut: Uint8Array,
) {
  const angleRad = ((cfg.angle || 45) * Math.PI) / 180;
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const { cx0, cx1, cy0, cy1 } = cellRange(w, h, cosA, sinA, spacing);
  const absC = Math.abs(cosA);
  const absS = Math.abs(sinA);

  for (let cellY = cy0; cellY <= cy1; cellY++) {
    for (let cellX = cx0; cellX <= cx1; cellX++) {
      const crx = (cellX + 0.5) * spacing;
      const cry = (cellY + 0.5) * spacing;
      const ix = crx * cosA + cry * sinA;
      const iy = -crx * sinA + cry * cosA;
      const sx = Math.max(0, Math.min(w - 1, Math.round(ix)));
      const sy = Math.max(0, Math.min(h - 1, Math.round(iy)));
      const si = (sy * w + sx) * 4;
      // Integer luminance -> contrast LUT (weights 54/183/19 ~= .2126/.7152/.0722)
      const lum8 = (src[si] * 54 + src[si + 1] * 183 + src[si + 2] * 19) >> 8;
      const radius = (1 - chanLut[Math.min(255, lum8)] / 255) * maxR;
      if (radius <= 0.3) continue;
      stampDot(dst32, w, h, ix, iy, radius, cfg.shape, cosA, sinA, absC, absS, BLACK32);
    }
  }
}

function stampDot(
  dst32: Uint32Array,
  w: number,
  h: number,
  ix: number,
  iy: number,
  radius: number,
  shape: HalftoneConfig['shape'],
  cosA: number,
  sinA: number,
  absC: number,
  absS: number,
  color32: number,
) {
  if (shape === 'circle') {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(ix - radius));
    const x1 = Math.min(w - 1, Math.ceil(ix + radius));
    const y0 = Math.max(0, Math.floor(iy - radius));
    const y1 = Math.min(h - 1, Math.ceil(iy + radius));
    for (let y = y0; y <= y1; y++) {
      const dy = y - iy;
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        const dx = x - ix;
        if (dx * dx + dy * dy <= r2) dst32[row + x] = color32;
      }
    }
    return;
  }
  const hx = shape === 'square' ? radius : radius * 1.6;
  const hy = shape === 'square' ? radius : radius * 0.45;
  const halfW = hx * absC + hy * absS;
  const halfH = hx * absS + hy * absC;
  const x0 = Math.max(0, Math.floor(ix - halfW));
  const x1 = Math.min(w - 1, Math.ceil(ix + halfW));
  const y0 = Math.max(0, Math.floor(iy - halfH));
  const y1 = Math.min(h - 1, Math.ceil(iy + halfH));
  for (let y = y0; y <= y1; y++) {
    const dyi = y - iy;
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      const dxi = x - ix;
      const dx = dxi * cosA - dyi * sinA;
      const dy = dxi * sinA + dyi * cosA;
      if (Math.abs(dx) <= hx && Math.abs(dy) <= hy) dst32[row + x] = color32;
    }
  }
}

function renderCmyk(
  w: number,
  h: number,
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  cfg: HalftoneConfig,
  maxR: number,
  spacing: number,
  chanLut: Uint8Array,
  hasPaper: boolean,
  dst32: Uint32Array,
) {
  const inked = hasPaper ? null : new Uint8Array(w * h);
  // Ink channels are 0/255 only, so multiply = zero the inked channels.
  const screens = [
    { angle: 15, zero: [true, false, false] as const }, // Cyan kills R
    { angle: 75, zero: [false, true, false] as const }, // Magenta kills G
    { angle: 0, zero: [false, false, true] as const }, // Yellow kills B
    { angle: 45, zero: [true, true, true] as const }, // Key kills all
  ];
  for (let s = 0; s < 4; s++) {
    const ang = (screens[s].angle * Math.PI) / 180;
    const cA = Math.cos(ang);
    const sA = Math.sin(ang);
    const absC = Math.abs(cA);
    const absS = Math.abs(sA);
    const zero = screens[s].zero;
    const { cx0, cx1, cy0, cy1 } = cellRange(w, h, cA, sA, spacing);
    for (let cellY = cy0; cellY <= cy1; cellY++) {
      for (let cellX = cx0; cellX <= cx1; cellX++) {
        const crx = (cellX + 0.5) * spacing;
        const cry = (cellY + 0.5) * spacing;
        const ix = crx * cA + cry * sA;
        const iy = -crx * sA + cry * cA;
        const sx = Math.max(0, Math.min(w - 1, Math.round(ix)));
        const sy = Math.max(0, Math.min(h - 1, Math.round(iy)));
        const si = (sy * w + sx) * 4;
        const r = chanLut[src[si]];
        const g = chanLut[src[si + 1]];
        const b = chanLut[src[si + 2]];
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        const k = 1 - Math.max(rn, gn, bn);
        let inkAmt: number;
        if (k >= 0.999) inkAmt = s === 3 ? 1 : 0;
        else if (s === 0) inkAmt = (1 - rn - k) / (1 - k);
        else if (s === 1) inkAmt = (1 - gn - k) / (1 - k);
        else if (s === 2) inkAmt = (1 - bn - k) / (1 - k);
        else inkAmt = k;
        const radius = inkAmt * maxR;
        if (radius <= 0.3) continue;
        stampMultiply(dst, w, h, ix, iy, radius, cfg.shape, cA, sA, absC, absS, zero, inked);
      }
    }
  }
  if (inked) {
    for (let i = 0; i < inked.length; i++) if (!inked[i]) dst32[i] = 0;
  }
}

function stampMultiply(
  dst: Uint8ClampedArray,
  w: number,
  h: number,
  ix: number,
  iy: number,
  radius: number,
  shape: HalftoneConfig['shape'],
  cosA: number,
  sinA: number,
  absC: number,
  absS: number,
  zero: readonly [boolean, boolean, boolean],
  inked: Uint8Array | null,
) {
  const apply = (idx: number) => {
    if (inked) inked[idx >> 2] = 1;
    if (zero[0]) dst[idx] = 0;
    if (zero[1]) dst[idx + 1] = 0;
    if (zero[2]) dst[idx + 2] = 0;
  };
  if (shape === 'circle') {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(ix - radius));
    const x1 = Math.min(w - 1, Math.ceil(ix + radius));
    const y0 = Math.max(0, Math.floor(iy - radius));
    const y1 = Math.min(h - 1, Math.ceil(iy + radius));
    for (let y = y0; y <= y1; y++) {
      const dy = y - iy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - ix;
        if (dx * dx + dy * dy <= r2) apply((y * w + x) * 4);
      }
    }
    return;
  }
  const hx = shape === 'square' ? radius : radius * 1.6;
  const hy = shape === 'square' ? radius : radius * 0.45;
  const halfW = hx * absC + hy * absS;
  const halfH = hx * absS + hy * absC;
  const x0 = Math.max(0, Math.floor(ix - halfW));
  const x1 = Math.min(w - 1, Math.ceil(ix + halfW));
  const y0 = Math.max(0, Math.floor(iy - halfH));
  const y1 = Math.min(h - 1, Math.ceil(iy + halfH));
  for (let y = y0; y <= y1; y++) {
    const dyi = y - iy;
    for (let x = x0; x <= x1; x++) {
      const dxi = x - ix;
      const dx = dxi * cosA - dyi * sinA;
      const dy = dxi * sinA + dyi * cosA;
      if (Math.abs(dx) <= hx && Math.abs(dy) <= hy) apply((y * w + x) * 4);
    }
  }
}
