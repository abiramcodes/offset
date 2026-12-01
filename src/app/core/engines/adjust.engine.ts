import { AdjustConfig, applyContrast } from '../models/filter.models';

/**
 * Pure tone adjust on ImageData. Worker-safe: no DOM access.
 * `brightness` -100..100 offset, `contrast` -100..100, `saturation` -100..100.
 */
export function applyAdjust(input: ImageData, rawConfig: AdjustConfig): ImageData {
  const cfg: AdjustConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;

  const brightness = Math.max(-100, Math.min(100, cfg.brightness ?? 0));
  const contrastPct = Math.max(-100, Math.min(100, cfg.contrast ?? 0));
  const satPct = Math.max(-100, Math.min(100, cfg.saturation ?? 0));
  const contrast = Math.max(0.2, Math.min(3, 1 + contrastPct / 100));
  const sat = Math.max(0, 1 + satPct / 100);

  // Combined brightness+contrast LUT.
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    const c = Math.round(applyContrast(v, contrast)) + brightness;
    lut[v] = c < 0 ? 0 : c > 255 ? 255 : c;
  }

  for (let idx = 0, np = w * h; idx < np; idx++) {
    const i = idx * 4;
    const r = lut[src[i]];
    const g = lut[src[i + 1]];
    const b = lut[src[i + 2]];
    if (sat === 1) {
      dst[i] = r; dst[i + 1] = g; dst[i + 2] = b;
    } else {
      const gray = (r * 54 + g * 183 + b * 19) >> 8;
      dst[i] = clamp(Math.round(gray + (r - gray) * sat));
      dst[i + 1] = clamp(Math.round(gray + (g - gray) * sat));
      dst[i + 2] = clamp(Math.round(gray + (b - gray) * sat));
    }
    dst[i + 3] = 255;
  }
  return out;
}

function clamp(v: number): number {
  return Math.max(0, Math.min(255, v));
}
