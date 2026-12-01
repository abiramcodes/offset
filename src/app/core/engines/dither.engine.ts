import {
  DitherConfig,
  hexToRgb,
  luminance,
} from '../models/filter.models';

/**
 * Pure 1-bit dithering on ImageData. Worker-safe: no DOM access.
 * Downscales by pixelScale, grayscales, dithers, then nearest-neighbor
 * upscales back to full size (emulating imageSmoothingEnabled = false).
 */
export function applyDither(input: ImageData, rawConfig: DitherConfig): ImageData {
  const cfg: DitherConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;

  const scale = Math.max(1, Math.min(10, Math.round(cfg.pixelScale ?? 3)));
  const threshold = Math.max(0, Math.min(1, cfg.threshold ?? 0.5));
  const fg = hexToRgb(cfg.foregroundColor || '#000000');
  const bg = hexToRgb(cfg.backgroundColor || '#ffffff');

  const lw = Math.max(1, Math.ceil(w / scale));
  const lh = Math.max(1, Math.ceil(h / scale));

  // Low-res grayscale in 0..1
  const low = new Float32Array(lw * lh);
  for (let ly = 0; ly < lh; ly++) {
    for (let lx = 0; lx < lw; lx++) {
      const sx = Math.min(w - 1, lx * scale + (scale >> 1));
      const sy = Math.min(h - 1, ly * scale + (scale >> 1));
      const i = (sy * w + sx) * 4;
      low[ly * lw + lx] = luminance(src[i], src[i + 1], src[i + 2]) / 255;
    }
  }

  // 1-bit: 1 = paper (light), 0 = ink (dark)
  const bits = new Uint8Array(lw * lh);
  const algo = cfg.algorithm ?? 'bayer';
  if (algo === 'bayer') {
    for (let ly = 0; ly < lh; ly++) {
      for (let lx = 0; lx < lw; lx++) {
        const m = BAYER4[(ly % 4) * 4 + (lx % 4)] / 16;
        const cutoff = clamp01(m * threshold * 2);
        bits[ly * lw + lx] = low[ly * lw + lx] > cutoff ? 1 : 0;
      }
    }
  } else if (algo === 'floyd-steinberg') {
    const buf = new Float32Array(low);
    for (let ly = 0; ly < lh; ly++) {
      for (let lx = 0; lx < lw; lx++) {
        const idx = ly * lw + lx;
        const v = clamp01(buf[idx]);
        const b = v > threshold ? 1 : 0;
        bits[idx] = b;
        const err = v - b;
        spread(buf, lx, ly, lw, lh, err, 7 / 16, 1, 0);
        spread(buf, lx, ly, lw, lh, err, 3 / 16, -1, 1);
        spread(buf, lx, ly, lw, lh, err, 5 / 16, 0, 1);
        spread(buf, lx, ly, lw, lh, err, 1 / 16, 1, 1);
      }
    }
  } else {
    // atkinson: 1/8 error to 6 neighbors
    const buf = new Float32Array(low);
    for (let ly = 0; ly < lh; ly++) {
      for (let lx = 0; lx < lw; lx++) {
        const idx = ly * lw + lx;
        const v = clamp01(buf[idx]);
        const b = v > threshold ? 1 : 0;
        bits[idx] = b;
        const err = (v - b) / 8;
        spread(buf, lx, ly, lw, lh, err, 1, 1, 0);
        spread(buf, lx, ly, lw, lh, err, 1, 2, 0);
        spread(buf, lx, ly, lw, lh, err, 1, -1, 1);
        spread(buf, lx, ly, lw, lh, err, 1, 0, 1);
        spread(buf, lx, ly, lw, lh, err, 1, 1, 1);
        spread(buf, lx, ly, lw, lh, err, 1, 0, 2);
      }
    }
  }

  // Nearest-neighbor upscale via Uint32 block fills (smoothing off).
  const dst32 = new Uint32Array(dst.buffer);
  const fg32 = ((0xff << 24) | (fg.b << 16) | (fg.g << 8) | fg.r) >>> 0;
  const bg32 = cfg.backgroundColor ? (((0xff << 24) | (bg.b << 16) | (bg.g << 8) | bg.r) >>> 0) : 0;
  for (let ly = 0; ly < lh; ly++) {
    const y0 = ly * scale;
    const y1 = Math.min(h, y0 + scale);
    for (let lx = 0; lx < lw; lx++) {
      const c = bits[ly * lw + lx] ? bg32 : fg32;
      const x0 = lx * scale;
      const x1 = Math.min(w, x0 + scale);
      for (let y = y0; y < y1; y++) dst32.fill(c, y * w + x0, y * w + x1);
    }
  }
  return out;
}

const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

function spread(
  buf: Float32Array, x: number, y: number, lw: number, lh: number,
  err: number, weight: number, ox: number, oy: number,
) {
  const nx = x + ox;
  const ny = y + oy;
  if (nx < 0 || nx >= lw || ny < 0 || ny >= lh) return;
  buf[ny * lw + nx] += err * weight;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
