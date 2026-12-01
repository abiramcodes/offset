import {
  EngravingConfig,
  applyContrast,
  hexToRgb,
  luminance,
} from '../models/filter.models';

/**
 * Pure currency engraving on ImageData. Worker-safe: no DOM access.
 * Horizontal wave-modulated lines; darkness thickens the line width.
 */
export function applyEngraving(input: ImageData, rawConfig: EngravingConfig): ImageData {
  const cfg: EngravingConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst32 = new Uint32Array(out.data.buffer);

  const paper = hexToRgb(cfg.paperColor || '#ecebe2');
  const ink = hexToRgb(cfg.inkColor || '#162b1c');
  const paper32 = (((0xff << 24) | (paper.b << 16) | (paper.g << 8) | paper.r) >>> 0);
  const ink32 = (((0xff << 24) | (ink.b << 16) | (ink.g << 8) | ink.r) >>> 0);
  dst32.fill(paper32);

  const spacing = Math.max(2, Math.min(16, cfg.lineSpacing ?? 4));
  const maxT = Math.max(0.5, Math.min(6, cfg.maxThickness ?? 3.4));
  const amp = Math.max(0, Math.min(3, cfg.waveAmplitude ?? 0.8));
  const freq = Math.max(0, Math.min(0.3, cfg.waveFrequency ?? 0.04));
  const contrast = cfg.contrast ?? 1.3;

  // Density per row from luminance (contrast-adjusted).
  const rows = Math.ceil(h / spacing);
  const thick = new Float32Array(rows);
  for (let r = 0; r < rows; r++) {
    const y = Math.min(h - 1, Math.round((r + 0.5) * spacing));
    let sum = 0;
    let n = 0;
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      let lum = luminance(src[i], src[i + 1], src[i + 2]);
      sum += applyContrast(lum, contrast);
      n++;
    }
    const avg = n > 0 ? sum / n : 255;
    thick[r] = Math.max(0, Math.min(1, 1 - avg / 255)) * maxT;
  }

  // Stamp each horizontal wave centerline.
  const hw = Math.ceil(maxT);
  for (let r = 0; r < rows; r++) {
    const t = thick[r];
    if (t <= 0.2) continue;
    const baseY = (r + 0.5) * spacing;
    const yLo = Math.max(0, Math.floor(baseY - maxT - amp - 1));
    const yHi = Math.min(h - 1, Math.ceil(baseY + maxT + amp + 1));
    for (let y = yLo; y <= yHi; y++) {
      for (let x = 0; x < w; x++) {
        const wy = baseY + Math.sin(x * freq) * amp;
        if (Math.abs(y - wy) <= t / 2) dst32[y * w + x] = ink32;
      }
    }
  }
  return out;
}
