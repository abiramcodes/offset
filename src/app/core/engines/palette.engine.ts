import { hexToRgb } from '../models/filter.models';

/**
 * Tiny median-cut quantizer: downsamples pixels, splits boxes by
 * largest channel range, averages each box. Deterministic, dependency-free.
 * Returns `count` hex colors sorted dark -> light (luminance).
 */
export function extractPalette(data: ImageData, count = 5): string[] {
  const w = data.width;
  const h = data.height;
  const px = data.data;
  const total = w * h;
  const want = Math.max(1, Math.min(8, Math.round(count)));

  // Sample at most ~1600 pixels (stride) for speed.
  const stride = Math.max(1, Math.floor(total / 1600));
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < total; i += stride) {
    const j = i * 4;
    if (px[j + 3] < 16) continue; // skip fully transparent
    samples.push([px[j], px[j + 1], px[j + 2]]);
  }
  if (samples.length === 0) return ['#000000'];

  interface Box { pts: Array<[number, number, number]>; }
  const boxes: Box[] = [{ pts: samples }];
  while (boxes.length < want) {
    // Pick box with widest channel range (most pixels as tiebreak).
    let best = -1;
    let bestRange = -1;
    let bestCh = 0;
    for (let b = 0; b < boxes.length; b++) {
      const pts = boxes[b].pts;
      if (pts.length < 2) continue;
      let r0 = 255, r1 = 0, g0 = 255, g1 = 0, b0 = 255, b1 = 0;
      for (const [r, g, bb] of pts) {
        if (r < r0) r0 = r; if (r > r1) r1 = r;
        if (g < g0) g0 = g; if (g > g1) g1 = g;
        if (bb < b0) b0 = bb; if (bb > b1) b1 = bb;
      }
      const ranges = [r1 - r0, g1 - g0, b1 - b0];
      const range = Math.max(...ranges);
      if (range > bestRange) { bestRange = range; best = b; bestCh = ranges.indexOf(range); }
    }
    if (best < 0) break;
    const box = boxes.splice(best, 1)[0];
    box.pts.sort((a, b) => a[bestCh] - b[bestCh]);
    const mid = Math.floor(box.pts.length / 2);
    boxes.push({ pts: box.pts.slice(0, mid) }, { pts: box.pts.slice(mid) });
  }

  const colors = boxes.map((b) => {
    let r = 0, g = 0, bl = 0;
    for (const [pr, pg, pb] of b.pts) { r += pr; g += pg; bl += pb; }
    const n = Math.max(1, b.pts.length);
    return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(bl / n) };
  });
  colors.sort((a, b) => lum(a) - lum(b));
  const hexes = colors.map(toHex);
  return [...new Set(hexes)]; // single-color images collapse to one swatch
}

function lum(c: { r: number; g: number; b: number }): number {
  return c.r * 54 + c.g * 183 + c.b * 19;
}

function toHex(c: { r: number; g: number; b: number }): string {
  const h = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0').toUpperCase();
  void hexToRgb;
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}
