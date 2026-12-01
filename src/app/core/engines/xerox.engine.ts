import {
  XeroxConfig,
  hexToRgb,
  multiplyBlend,
} from '../models/filter.models';

/**
 * Pure photocopy / xerox on ImageData. Worker-safe: no DOM access.
 * Steep S-curve crush → box blur (bleed) → threshold (toner) →
 * vertical streaks + speckle (grit) → multiply onto paperColor.
 */
export function applyXerox(input: ImageData, rawConfig: XeroxConfig): ImageData {
  const cfg: XeroxConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;

  const hasPaper = cfg.paperColor != null;
  const paper = hasPaper ? hexToRgb(cfg.paperColor as string) : null;
  const toner = Math.max(0, Math.min(1, cfg.tonerDensity ?? 0.9));
  const contrast = Math.max(0, Math.min(1, cfg.contrast ?? 0.7));
  const bleed = Math.max(0, Math.min(3, Math.round(cfg.bleed ?? 1)));
  const grit = Math.max(0, Math.min(1, cfg.gritIntensity ?? 0.3));
  const strength = 1 + contrast * 4;

  // 1) Steep S-curve crush → ink mask via 256-entry LUT (pow runs 256x, not per px)
  const inkLut = new Float32Array(256);
  {
    const cutoff = 0.62 - toner * 0.35;
    const denom = Math.max(0.08, 0.35 - contrast * 0.18);
    const powExp = 1 + contrast * 1.5;
    for (let lv = 0; lv < 256; lv++) {
      let v = (lv / 255 - 0.5) * strength + 0.5;
      v = Math.max(0, Math.min(1, v));
      v = v > 0.5 ? 1 - Math.pow(1 - v, powExp) : Math.pow(v, powExp);
      inkLut[lv] = Math.max(0, Math.min(1, (cutoff - v) / denom));
    }
  }
  const mask = new Float32Array(w * h);
  for (let idx = 0, np = w * h; idx < np; idx++) {
    const i = idx * 4;
    const lum8 = Math.min(255, (src[i] * 54 + src[i + 1] * 183 + src[i + 2] * 19) >> 8);
    mask[idx] = Math.min(1, inkLut[lum8] + (paper ? 0 : 0.12));
  }

  // 2) Box blur (bleed radius)
  const blurred = bleed > 0 ? boxBlur(mask, w, h, bleed) : mask;

  // 3) Vertical streaks + speckle, then multiply onto paper
  const colSeed = new Float32Array(w);
  for (let x = 0; x < w; x++) colSeed[x] = hash(x, 17, 0) * 0.5 + 0.5;

  const streakRowAmt = new Float32Array(w);
  let curStreakRow = -1;
  for (let y = 0; y < h; y++) {
    const streakRows = Math.floor(y / 3);
    if (streakRows !== curStreakRow) {
      curStreakRow = streakRows;
      for (let x = 0; x < w; x++) {
        const col = colSeed[x];
        const streak = hash(x, streakRows, 1) * 0.5 + 0.5;
        streakRowAmt[x] = ((col > 0.82 ? (col - 0.82) * 3 : 0) * 0.6 + (streak > 0.86 ? (streak - 0.86) * 4 : 0)) * grit * 0.55;
      }
    }
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const i = idx * 4;
      let ink = blurred[idx] ?? 0;
      ink = clamp01(ink + streakRowAmt[x]);

      // Speckle noise
      const speck = hash(x, y, 2) * 0.5 + 0.5;
      if (speck > 0.985) ink = clamp01(ink + grit * 0.5);
      ink = clamp01(ink * (1 + grit * 0.25));
      ink = clamp01(ink * toner * 1.15);

      {
        const lift = 1 - ink;
        const pr = paper ? paper.r : 255;
        const pg = paper ? paper.g : 255;
        const pb = paper ? paper.b : 255;
        dst[i] = clamp(multiplyBlend(pr, Math.round(255 * lift)));
        dst[i + 1] = clamp(multiplyBlend(pg, Math.round(255 * lift)));
        dst[i + 2] = clamp(multiplyBlend(pb, Math.round(255 * lift)));
        dst[i + 3] = hasPaper ? 255 : Math.round(clamp01(ink) * 255);
      }
    }
  }
  return out;
}

function boxBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  // Separable sliding window (edge-clamped), O(2n) instead of O(n r^2).
  const size = radius * 2 + 1;
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let dx = -radius; dx <= radius; dx++) {
      const xx = Math.max(0, Math.min(w - 1, dx));
      sum += src[y * w + xx];
    }
    tmp[y * w] = sum / size;
    for (let x = 1; x < w; x++) {
      const xOut = Math.max(0, Math.min(w - 1, x - radius - 1));
      const xIn = Math.max(0, Math.min(w - 1, x + radius));
      sum += src[y * w + xIn] - src[y * w + xOut];
      tmp[y * w + x] = sum / size;
    }
  }
  const out = new Float32Array(w * h);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      const yy = Math.max(0, Math.min(h - 1, dy));
      sum += tmp[yy * w + x];
    }
    out[x] = sum / size;
    for (let y = 1; y < h; y++) {
      const yOut = Math.max(0, Math.min(h - 1, y - radius - 1));
      const yIn = Math.max(0, Math.min(h - 1, y + radius));
      sum += tmp[yIn * w + x] - tmp[yOut * w + x];
      out[y * w + x] = sum / size;
    }
  }
  return out;
}

function hash(x: number, y: number, channel: number): number {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(channel | 0, 974711)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clamp(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}
