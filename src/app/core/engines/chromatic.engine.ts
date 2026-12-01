import { ChromaticConfig } from '../models/filter.models';

/**
 * Pure RGB chromatic aberration on ImageData. Worker-safe.
 * Center-weighted channel shifts, optional scanlines + vignette.
 */
export function applyChromatic(input: ImageData, rawConfig: ChromaticConfig): ImageData {
  const cfg: ChromaticConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;

  const ox = Math.max(-32, Math.min(32, cfg.offsetX ?? 6));
  const oy = Math.max(-16, Math.min(16, cfg.offsetY ?? 1));
  const falloff = Math.max(0, Math.min(1, cfg.radialFalloff ?? 0.85));
  const scan = Math.max(0, Math.min(1, cfg.scanlineOpacity ?? 0));
  const vig = Math.max(0, Math.min(1, cfg.vignette ?? 0.35));
  const redCyan = (cfg.mode ?? 'rgb') === 'red-cyan';

  const cx0 = w / 2;
  const cy0 = h / 2;
  const maxD = Math.sqrt(cx0 * cx0 + cy0 * cy0) || 1;

  for (let y = 0; y < h; y++) {
    const scanF = scan > 0 && y % 2 === 1 ? 1 - scan : 1;
    for (let x = 0; x < w; x++) {
      const dx = x - cx0;
      const dy = y - cy0;
      const d = Math.sqrt(dx * dx + dy * dy) / maxD;
      const scale = 1 - falloff + falloff * d * d;
      const sx = ox * scale;
      const sy = oy * scale;

      let rx: number, gx: number, bx: number;
      if (redCyan) {
        rx = sample(src, w, h, x - sx, y - sy, 0);
        gx = sample(src, w, h, x + sx, y + sy, 1);
        bx = sample(src, w, h, x + sx, y + sy, 2);
      } else {
        rx = sample(src, w, h, x - sx, y - sy, 0);
        gx = sample(src, w, h, x, y, 1);
        bx = sample(src, w, h, x + sx, y + sy, 2);
      }

      let vf = 1;
      if (vig > 0) vf = Math.max(0, 1 - vig * Math.pow(d, 2.2) * 0.85);
      const f = scanF * vf;
      const i = (y * w + x) * 4;
      dst[i] = clamp(rx * f);
      dst[i + 1] = clamp(gx * f);
      dst[i + 2] = clamp(bx * f);
      dst[i + 3] = 255;
    }
  }
  return out;
}

function sample(src: Uint8ClampedArray, w: number, h: number, fx: number, fy: number, ch: number): number {
  const x = Math.max(0, Math.min(w - 1, Math.round(fx)));
  const y = Math.max(0, Math.min(h - 1, Math.round(fy)));
  return src[(y * w + x) * 4 + ch];
}

function clamp(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}
