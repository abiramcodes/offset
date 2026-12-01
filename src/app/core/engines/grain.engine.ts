import { GrainConfig, applyContrast, hexToRgb } from '../models/filter.models';

/**
 * Pure film grain on ImageData. Worker-safe: no DOM access.
 * Contrast+tint via 256-entry LUTs; block noise cached per row.
 */
export function applyGrain(input: ImageData, rawConfig: GrainConfig): ImageData {
  const cfg: GrainConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const out = new ImageData(new Uint8ClampedArray(src.length), w, h);
  const dst = out.data;

  const amount = Math.max(0, Math.min(1, cfg.amount ?? 0.35));
  const scale = Math.max(0.5, Math.min(1.5, cfg.scale ?? 1));
  const mono = cfg.monochrome ?? true;
  const contrast = cfg.contrast ?? 1;
  const tint = hexToRgb(cfg.tint || '#ffffff');
  const amp = amount * 110;

  // LUTs: contrast per byte, tint per channel.
  const cLut = new Float32Array(256);
  for (let v = 0; v < 256; v++) cLut[v] = applyContrast(v, contrast);
  const tR = new Uint8Array(256);
  const tG = new Uint8Array(256);
  const tB = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    tR[v] = Math.round((v * tint.r) / 255);
    tG[v] = Math.round((v * tint.g) / 255);
    tB[v] = Math.round((v * tint.b) / 255);
  }

  const blocksX = Math.max(1, Math.ceil(w / scale));
  const noise0 = new Float32Array(blocksX);
  const noise1 = mono ? noise0 : new Float32Array(blocksX);
  const noise2 = mono ? noise0 : new Float32Array(blocksX);
  let curGy = -1;

  for (let y = 0; y < h; y++) {
    const gy = Math.floor(y / scale);
    if (gy !== curGy) {
      curGy = gy;
      for (let gx = 0; gx < blocksX; gx++) {
        noise0[gx] = hashNoise(gx, gy, 0) * amp;
        if (!mono) {
          noise1[gx] = hashNoise(gx, gy, 1) * amp;
          noise2[gx] = hashNoise(gx, gy, 2) * amp;
        }
      }
    }
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const gx = Math.floor(x / scale);
      const i = (row + x) * 4;
      dst[i] = tR[clampIdx(cLut[src[i]] + noise0[gx])];
      dst[i + 1] = tG[clampIdx(cLut[src[i + 1]] + noise1[gx])];
      dst[i + 2] = tB[clampIdx(cLut[src[i + 2]] + noise2[gx])];
      dst[i + 3] = 255;
    }
  }
  return out;
}

function clampIdx(v: number): number {
  const r = Math.round(v);
  return r < 0 ? 0 : r > 255 ? 255 : r;
}

/** Deterministic pseudo-random in [-1, 1] from grid coords + channel. */
function hashNoise(x: number, y: number, channel: number): number {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(channel | 0, 974711)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (((n ^ (n >>> 16)) >>> 0) / 4294967295) * 2 - 1;
}
