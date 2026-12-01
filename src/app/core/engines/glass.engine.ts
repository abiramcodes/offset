import { GlassConfig } from '../models/filter.models';

/**
 * Pure glass effect on ImageData. Worker-safe: no DOM access.
 * Diagonal sheen (LUT gaussian band) + edge vignette.
 */
export function applyGlass(input: ImageData, rawConfig: GlassConfig): ImageData {
  const cfg: GlassConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;

  const intensity = Math.max(0, Math.min(1, cfg.intensity ?? 0.5));
  const angle = ((cfg.angle ?? 135) * Math.PI) / 180;
  const softness = Math.max(0.15, Math.min(1, cfg.softness ?? 0.6));
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const diag = Math.sqrt(w * w + h * h) / 2;
  const band = Math.max(8, diag * softness * 0.35);

  // Sheen LUT over t = perp/band in [-4, 4]; beyond that exp ~ 0.
  const LUT_N = 1024;
  const sheenLut = new Float32Array(LUT_N + 1);
  for (let k = 0; k <= LUT_N; k++) {
    const t = -4 + (8 * k) / LUT_N;
    sheenLut[k] = Math.exp(-t * t) * intensity * 0.55;
  }
  const invBand = 1 / Math.max(1, band);

  for (let y = 0; y < h; y++) {
    const dy = y - h / 2;
    const ey = Math.abs(dy) / (h / 2);
    // perp at x=0 for this row; step per x is -sinA.
    let perp = -(-w / 2) * sinA + dy * cosA;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const t = perp * invBand;
      perp += -sinA;
      const lift = t <= -4 || t >= 4 ? 0 : sheenLut[Math.round(((t + 4) / 8) * LUT_N)];
      const ex = Math.abs(x - w / 2) / (w / 2);
      const vig = intensity * 0.28 * Math.max(0, Math.max(ex, ey) - 0.55);
      const keep = 1 - vig;
      const add = 255 * lift;
      dst[i] = clamp(src[i] * keep + add);
      dst[i + 1] = clamp(src[i + 1] * keep + add);
      dst[i + 2] = clamp(src[i + 2] * keep + add);
      dst[i + 3] = 255;
    }
  }
  return out;
}

function clamp(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}
