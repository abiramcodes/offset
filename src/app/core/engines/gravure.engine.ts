import {
  GravureConfig,
  applyContrast,
  hexToRgb,
} from '../models/filter.models';

/**
 * Pure 3-stop gradient map + micro-grain on ImageData. Worker-safe.
 */
export function applyGravure(input: ImageData, rawConfig: GravureConfig): ImageData {
  const cfg: GravureConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;

  const shadow = hexToRgb(cfg.shadowColor || '#0d0d0d');
  const mid = hexToRgb(cfg.midtoneColor || '#6e6c68');
  const high = hexToRgb(cfg.highlightColor || '#f2efe9');
  const contrast = cfg.contrast ?? 1.2;
  const grit = Math.max(0, Math.min(1, cfg.grainIntensity ?? 0.18));
  const amp = grit * 32;

  const lutR = new Uint8Array(256);
  const lutG = new Uint8Array(256);
  const lutB = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    let t = applyContrast(v, contrast) / 255;
    t = Math.max(0, Math.min(1, t));
    let r: number, g: number, b: number;
    if (t <= 0.5) {
      const f = t * 2;
      r = shadow.r + (mid.r - shadow.r) * f;
      g = shadow.g + (mid.g - shadow.g) * f;
      b = shadow.b + (mid.b - shadow.b) * f;
    } else {
      const f = (t - 0.5) * 2;
      r = mid.r + (high.r - mid.r) * f;
      g = mid.g + (high.g - mid.g) * f;
      b = mid.b + (high.b - mid.b) * f;
    }
    lutR[v] = clamp(r);
    lutG[v] = clamp(g);
    lutB[v] = clamp(b);
  }

  for (let idx = 0, np = w * h; idx < np; idx++) {
    const i = idx * 4;
    const lum8 = Math.min(255, (src[i] * 54 + src[i + 1] * 183 + src[i + 2] * 19) >> 8);
    const n = hash01(idx) * amp;
    dst[i] = clamp(lutR[lum8] + n);
    dst[i + 1] = clamp(lutG[lum8] + n);
    dst[i + 2] = clamp(lutB[lum8] + n);
    dst[i + 3] = 255;
  }
  return out;
}

function hash01(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  return (((x ^ (x >>> 16)) >>> 0) / 4294967295) * 2 - 1;
}

function clamp(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}
