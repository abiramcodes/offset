import {
  AsciiConfig,
  applyContrast,
  hexToRgb,
  luminance,
} from '../models/filter.models';

const RAMPS: Record<AsciiConfig['charset'], string> = {
  standard: ' .:-=+*#%@',
  blocks: ' ░▒▓█',
  minimal: ' .:+#',
  binary: ' 01',
};

/**
 * ASCII art on ImageData. Prefers canvas text (OffscreenCanvas in the
 * worker, canvas on the main thread); falls back to a dot-matrix ImageData
 * fill where no canvas exists (tests, older workers).
 */
export function applyAscii(input: ImageData, rawConfig: AsciiConfig): ImageData {
  const cfg: AsciiConfig = { ...rawConfig };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const cell = Math.max(4, Math.min(24, Math.round(cfg.cellSize ?? 8)));
  const ramp = RAMPS[cfg.charset ?? 'standard'] ?? RAMPS.standard;
  const fg = hexToRgb(cfg.foregroundColor || '#ffffff');
  const midCol = cfg.midtoneColor ? hexToRgb(cfg.midtoneColor) : null;
  const bg = hexToRgb(cfg.backgroundColor || '#0b0e14');
  const contrast = cfg.contrast ?? 1.25;
  const inverted = cfg.inverted ?? false;
  const mode = cfg.colorMode ?? 'original';
  const blend = Math.max(0, Math.min(0.5, cfg.detailBlend ?? 0.2));

  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  // Per-cell average RGB + density (0 = light/empty, 1 = dark/full).
  const avgR = new Uint8Array(cols * rows);
  const avgG = new Uint8Array(cols * rows);
  const avgB = new Uint8Array(cols * rows);
  const dens = new Float32Array(cols * rows);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let sr = 0, sg = 0, sb = 0, n = 0;
      const x0 = cx * cell;
      const y0 = cy * cell;
      const x1 = Math.min(w, x0 + cell);
      const y1 = Math.min(h, y0 + cell);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          sr += src[i]; sg += src[i + 1]; sb += src[i + 2]; n++;
        }
      }
      const idx = cy * cols + cx;
      const ar = Math.round(sr / n);
      const ag = Math.round(sg / n);
      const ab = Math.round(sb / n);
      avgR[idx] = ar; avgG[idx] = ag; avgB[idx] = ab;
      let lum = luminance(ar, ag, ab) / 255;
      lum = applyContrast(lum * 255, contrast) / 255;
      if (inverted) lum = 1 - lum;
      dens[idx] = Math.max(0, Math.min(1, 1 - lum));
    }
  }

  const canvasOut = renderViaCanvas(w, h, cell, cols, rows, ramp, fg, bg, avgR, avgG, avgB, dens, mode, blend, midCol);
  if (canvasOut) return canvasOut;
  return renderViaPixels(w, h, cell, cols, rows, fg, bg, avgR, avgG, avgB, dens, mode, blend, midCol);
}

function charAt(density: number, ramp: string): string {
  const idx = Math.min(ramp.length - 1, Math.floor(density * ramp.length));
  return ramp[idx];
}

function glyphColor(mode: AsciiConfig['colorMode'], blend: number, idx: number, fg: { r: number; g: number; b: number }, bg: { r: number; g: number; b: number }, avgR: Uint8Array, avgG: Uint8Array, avgB: Uint8Array, dens: Float32Array, mid: { r: number; g: number; b: number } | null): { r: number; g: number; b: number } {
  if (mode === 'mono') return fg;
  if (mode !== 'duotone') return { r: avgR[idx], g: avgG[idx], b: avgB[idx] };
  const d = dens[idx];
  // 3-stop: paper -> (mid) -> ink. Without mid, paper -> ink directly.
  let cr: number, cg: number, cb: number;
  if (mid) {
    if (d < 0.5) {
      const f = d * 2;
      cr = bg.r + (mid.r - bg.r) * f;
      cg = bg.g + (mid.g - bg.g) * f;
      cb = bg.b + (mid.b - bg.b) * f;
    } else {
      const f = (d - 0.5) * 2;
      cr = mid.r + (fg.r - mid.r) * f;
      cg = mid.g + (fg.g - mid.g) * f;
      cb = mid.b + (fg.b - mid.b) * f;
    }
  } else {
    cr = bg.r + (fg.r - bg.r) * d;
    cg = bg.g + (fg.g - bg.g) * d;
    cb = bg.b + (fg.b - bg.b) * d;
  }
  return {
    r: Math.round(cr + (avgR[idx] - cr) * blend),
    g: Math.round(cg + (avgG[idx] - cg) * blend),
    b: Math.round(cb + (avgB[idx] - cb) * blend),
  };
}

function renderViaCanvas(
  w: number, h: number, cell: number, cols: number, rows: number,
  ramp: string, fg: { r: number; g: number; b: number }, bg: { r: number; g: number; b: number },
  avgR: Uint8Array, avgG: Uint8Array, avgB: Uint8Array, dens: Float32Array, mode: AsciiConfig['colorMode'], blend: number, mid: { r: number; g: number; b: number } | null,
): ImageData | null {
  try {
    const Ctor = (globalThis as unknown as { OffscreenCanvas?: typeof OffscreenCanvas }).OffscreenCanvas;
    if (!Ctor) return null;
    const canvas = new Ctor(w, h);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null;
    if (!ctx) return null;
    ctx.fillStyle = `rgb(${bg.r},${bg.g},${bg.b})`;
    ctx.fillRect(0, 0, w, h);
    ctx.font = `700 ${cell}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const idx = cy * cols + cx;
        const ch = charAt(dens[idx], ramp);
        if (ch === ' ') continue;
        const col = glyphColor(mode, blend, idx, fg, bg, avgR, avgG, avgB, dens, mid);
        ctx.fillStyle = `rgb(${col.r},${col.g},${col.b})`;
        ctx.fillText(ch, cx * cell + cell / 2, cy * cell + cell / 2);
      }
    }
    return ctx.getImageData(0, 0, w, h);
  } catch {
    return null;
  }
}

function renderViaPixels(
  w: number, h: number, cell: number, cols: number, rows: number,
  fg: { r: number; g: number; b: number }, bg: { r: number; g: number; b: number },
  avgR: Uint8Array, avgG: Uint8Array, avgB: Uint8Array, dens: Float32Array, mode: AsciiConfig['colorMode'], blend: number, mid: { r: number; g: number; b: number } | null,
): ImageData {
  const out = new ImageData(new Uint8ClampedArray(w * h * 4), w, h);
  const dst32 = new Uint32Array(out.data.buffer);
  const bg32 = (((0xff << 24) | (bg.b << 16) | (bg.g << 8) | bg.r) >>> 0);
  dst32.fill(bg32);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const idx = cy * cols + cx;
      const d = dens[idx];
      if (d <= 0.05) continue;
      const col = glyphColor(mode, blend, idx, fg, bg, avgR, avgG, avgB, dens, mid);
      const r = col.r;
      const g = col.g;
      const b = col.b;
      const col32 = (((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0);
      // Dot radius proportional to cell density, centered in cell.
      const rad = (cell / 2) * d;
      const ccx = cx * cell + cell / 2;
      const ccy = cy * cell + cell / 2;
      const x0 = Math.max(0, Math.floor(ccx - rad));
      const x1 = Math.min(w - 1, Math.ceil(ccx + rad));
      const y0 = Math.max(0, Math.floor(ccy - rad));
      const y1 = Math.min(h - 1, Math.ceil(ccy + rad));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - ccx;
          const dy = y - ccy;
          if (dx * dx + dy * dy <= rad * rad) dst32[y * w + x] = col32;
        }
      }
    }
  }
  return out;
}
