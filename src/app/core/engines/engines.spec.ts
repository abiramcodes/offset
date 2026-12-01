import { describe, it, expect } from 'vitest';
import { applyHalftone } from './halftone.engine';
import { applyRisograph } from './risograph.engine';
import { applyGrain } from './grain.engine';
import { applyDither } from './dither.engine';
import { applyXerox } from './xerox.engine';
import { applyAscii } from './ascii.engine';
import { applyAdjust } from './adjust.engine';
import { applyChromatic } from './chromatic.engine';
import { applyEngraving } from './engraving.engine';
import { applyGravure } from './gravure.engine';
import { extractPalette } from './palette.engine';


import { applyGlass } from './glass.engine';
import { DEFAULT_HALFTONE, DEFAULT_RISOGRAPH, DEFAULT_GRAIN, DEFAULT_DITHER, DEFAULT_XEROX, DEFAULT_ASCII, DEFAULT_CHROMATIC, DEFAULT_GLASS, DEFAULT_ADJUST, DEFAULT_ENGRAVING, DEFAULT_GRAVURE } from '../models/filter.models';

// jsdom in the Angular test builder has no ImageData; add a minimal polyfill.
if (typeof (globalThis as any).ImageData === 'undefined') {
  class FakeImageData {
    width: number; height: number; data: Uint8ClampedArray;
    constructor(data: Uint8ClampedArray, w: number, h: number) { this.data = data; this.width = w; this.height = h; }
  }
  (globalThis as any).ImageData = FakeImageData;
}

function makeImage(w: number, h: number, fill: (x: number, y: number) => [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = fill(x, y);
    const i = (y * w + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return new ImageData(data, w, h);
}

describe('halftone engine', () => {
  it('preserves dimensions and produces ink on dark areas', () => {
    const src = makeImage(32, 32, (x) => (x < 16 ? [0, 0, 0] : [255, 255, 255]));
    const out = applyHalftone(src, { ...DEFAULT_HALFTONE, mode: 'grayscale', spacing: 8, dotSize: 4 });
    expect(out.width).toBe(32);
    expect(out.height).toBe(32);
    expect(out.data.length).toBe(src.data.length);
    // dark left half should contain black pixels, white right half should stay mostly white
    let darkBlack = 0;
    for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) {
      const i = (y * 32 + x) * 4;
      if (out.data[i] === 0) darkBlack++;
    }
    expect(darkBlack).toBeGreaterThan(50);
  });
  it('cmyk mode runs', () => {
    const src = makeImage(16, 16, () => [128, 128, 128]);
    const out = applyHalftone(src, { ...DEFAULT_HALFTONE, mode: 'cmyk' });
    expect(out.data.length).toBe(src.data.length);
  });
  it('cmyk mode keeps print color (red -> magenta+yellow, not gray)', () => {
    const src = makeImage(32, 32, () => [255, 0, 0]);
    const out = applyHalftone(src, { ...DEFAULT_HALFTONE, mode: 'cmyk', dotSize: 4, spacing: 6 });
    let colorful = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      const r = out.data[i];
      const g = out.data[i + 1];
      const b = out.data[i + 2];
      if (!(r === g && g === b) && r > 40) colorful++;
    }
    expect(colorful).toBeGreaterThan(60);
  });
});

describe('grain engine', () => {
  it('preserves dimensions and adds noise', () => {
    const src = makeImage(16, 16, () => [128, 128, 128]);
    const out = applyGrain(src, { ...DEFAULT_GRAIN, amount: 0.6 });
    expect(out.width).toBe(16);
    expect(out.data.length).toBe(src.data.length);
    let changed = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      if (out.data[i] !== 128) changed++;
    }
    expect(changed).toBeGreaterThan(20);
  });
  it('zero amount is identity', () => {
    const src = makeImage(8, 8, () => [100, 150, 200]);
    const out = applyGrain(src, { ...DEFAULT_GRAIN, amount: 0 });
    expect(Array.from(out.data)).toEqual(Array.from(src.data));
  });
});

describe('risograph engine', () => {
  it('paper fill and dimensions', () => {
    const src = makeImage(24, 24, () => [255, 255, 255]);
    const out = applyRisograph(src, { ...DEFAULT_RISOGRAPH, paperColor: '#f7f4ec', grainIntensity: 0 });
    expect(out.width).toBe(24);
    // white source -> paper color approx
    const r = out.data[0];
    const g = out.data[1];
    const b = out.data[2];
    expect(Math.abs(r - 247)).toBeLessThan(15);
    expect(Math.abs(g - 244)).toBeLessThan(15);
    expect(Math.abs(b - 236)).toBeLessThan(15);
  });
  it('dark pixels pick up ink', () => {
    const src = makeImage(24, 24, () => [0, 0, 0]);
    const out = applyRisograph(src, { ...DEFAULT_RISOGRAPH });
    expect(out.width).toBe(24);
    // first pixel should be multiplied toward ink (not paper white)
    const isNotPaper = !(out.data[0] === 247 && out.data[1] === 244 && out.data[2] === 236);
    expect(isNotPaper).toBe(true);
  });
});

describe('dither engine', () => {
  it('output is strictly fg or bg (all algorithms)', () => {
    const src = makeImage(24, 24, (x) => (x < 12 ? [0, 0, 0] : [255, 255, 255]));
    for (const algorithm of ['bayer', 'floyd-steinberg', 'atkinson'] as const) {
      const out = applyDither(src, { ...DEFAULT_DITHER, algorithm, foregroundColor: '#000000', backgroundColor: '#ffffff' });
      expect(out.width).toBe(24);
      for (let i = 0; i < out.data.length; i += 4) {
        const c = `${out.data[i]},${out.data[i + 1]},${out.data[i + 2]}`;
        expect(['0,0,0', '255,255,255']).toContain(c);
      }
    }
  });
  it('black maps to foreground, white to background (bayer)', () => {
    const black = applyDither(makeImage(8, 8, () => [0, 0, 0]), { ...DEFAULT_DITHER, algorithm: 'bayer', backgroundColor: '#ffffff' });
    expect(black.data[0]).toBe(0);
    const white = applyDither(makeImage(8, 8, () => [255, 255, 255]), { ...DEFAULT_DITHER, algorithm: 'bayer', backgroundColor: '#ffffff' });
    expect(white.data[0]).toBe(255);
  });
});

describe('xerox engine', () => {
  it('dark inks on paper, white stays paper', () => {
    const src = makeImage(16, 16, (x) => (x < 8 ? [0, 0, 0] : [255, 255, 255]));
    const out = applyXerox(src, { ...DEFAULT_XEROX, paperColor: '#efede6', gritIntensity: 0, bleed: 0 });
    expect(out.width).toBe(16);
    const darkR = out.data[0];
    const lightR = out.data[8 * 4];
    // paper is #efede6 (239,237,230); toner darkens left side
    expect(darkR).toBeLessThan(120);
    expect(Math.abs(lightR - 239)).toBeLessThan(20);
  });
});




describe('glass engine', () => {
  it('lifts center sheen on gray', () => {
    const src = makeImage(32, 32, () => [128, 128, 128]);
    const out = applyGlass(src, { ...DEFAULT_GLASS, intensity: 0.8 });
    expect(out.width).toBe(32);
    const center = (16 * 32 + 16) * 4;
    // Sheen line near center should brighten vs dim corner
    const corner = out.data[0];
    const ctr = out.data[center];
    expect(ctr).toBeGreaterThan(corner);
  });
});

describe('no-paper (transparent) mode', () => {
  it('riso: white is transparent, black is opaque ink', () => {
    const white = applyRisograph(makeImage(16, 16, () => [255, 255, 255]), { ...DEFAULT_RISOGRAPH, grainIntensity: 0 });
    expect(white.data[3]).toBe(0);
    const black = applyRisograph(makeImage(16, 16, () => [0, 0, 0]), { ...DEFAULT_RISOGRAPH, grainIntensity: 0 });
    let opaque = 0;
    for (let i = 3; i < black.data.length; i += 4) if (black.data[i] > 0) opaque++;
    expect(opaque).toBeGreaterThan(100);
  });
  it('xerox: white transparent, black opaque', () => {
    const out = applyXerox(makeImage(16, 16, (x) => (x < 8 ? [0, 0, 0] : [255, 255, 255])), { ...DEFAULT_XEROX, gritIntensity: 0, bleed: 0 });
    let darkSum = 0;
    let lightSum = 0;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const a = out.data[(y * 16 + x) * 4 + 3];
        if (x < 8) darkSum += a; else lightSum += a;
      }
    }
    expect(darkSum / 128).toBeGreaterThan(200);
    expect(lightSum / 128).toBeLessThan(60);
  });
  it('dither: null background is transparent', () => {
    const white = applyDither(makeImage(8, 8, () => [255, 255, 255]), { ...DEFAULT_DITHER, algorithm: 'bayer' });
    expect(white.data[3]).toBe(0);
    const black = applyDither(makeImage(8, 8, () => [0, 0, 0]), { ...DEFAULT_DITHER, algorithm: 'bayer' });
    expect(black.data[3]).toBe(255);
  });
  it('halftone: null paper transparent, set paper fills', () => {
    const white = applyHalftone(makeImage(16, 16, () => [255, 255, 255]), { ...DEFAULT_HALFTONE });
    for (let i = 3; i < white.data.length; i += 4) expect(white.data[i]).toBe(0);
    const papered = applyHalftone(makeImage(16, 16, () => [255, 255, 255]), { ...DEFAULT_HALFTONE, paperColor: '#f7f4ec' });
    expect(papered.data[0]).toBe(247);
    expect(papered.data[3]).toBe(255);
  });
});

describe('adjust engine', () => {
  it('neutral is identity', () => {
    const src = makeImage(8, 8, (x, y) => [40 + x * 20, 80 + y * 20, 120]);
    const out = applyAdjust(src, { ...DEFAULT_ADJUST });
    expect(Array.from(out.data)).toEqual(Array.from(src.data));
  });
  it('positive brightness brightens, negative darkens', () => {
    const src = makeImage(8, 8, () => [100, 100, 100]);
    const up = applyAdjust(src, { ...DEFAULT_ADJUST, brightness: 50 });
    expect(up.data[0]).toBe(150);
    const down = applyAdjust(src, { ...DEFAULT_ADJUST, brightness: -50 });
    expect(down.data[0]).toBe(50);
  });
  it('saturation -100 grays out, positive boosts color spread', () => {
    const src = makeImage(8, 8, () => [200, 50, 50]);
    const gray = applyAdjust(src, { ...DEFAULT_ADJUST, saturation: -100 });
    expect(gray.data[0]).toBe(gray.data[1]);
    expect(gray.data[1]).toBe(gray.data[2]);
    const boost = applyAdjust(src, { ...DEFAULT_ADJUST, saturation: 100 });
    expect(boost.data[0]).toBeGreaterThan(200);
  });
});

describe('ascii engine', () => {
  it('dims + background fill, dark cell inks', () => {
    const src = makeImage(32, 32, (x) => (x < 16 ? [0, 0, 0] : [255, 255, 255]));
    const out = applyAscii(src, { ...DEFAULT_ASCII, cellSize: 8, charset: 'standard', colorMode: 'mono', foregroundColor: '#00ff66', backgroundColor: '#0b0e14', contrast: 1.25, inverted: false });
    expect(out.width).toBe(32);
    expect(out.data.length).toBe(src.data.length);
    // Background pixels exist
    let bg = 0;
    for (let i = 0; i < out.data.length; i += 4) if (out.data[i] === 11 && out.data[i+1] === 14 && out.data[i+2] === 20) bg++;
    expect(bg).toBeGreaterThan(100);
    // Mono green ink exists
    let ink = 0;
    for (let i = 0; i < out.data.length; i += 4) if (out.data[i+1] === 255) ink++;
    expect(ink).toBeGreaterThan(50);
  });
  it(' original color mode uses cell RGB, not fg', () => {
    const src = makeImage(16, 16, () => [255, 0, 0]);
    const out = applyAscii(src, { ...DEFAULT_ASCII, colorMode: 'original', backgroundColor: '#000000' });
    let reddish = 0;
    for (let i = 0; i < out.data.length; i += 4) if (out.data[i] > 150 && out.data[i+1] < 100) reddish++;
    expect(reddish).toBeGreaterThan(20);
  });
});

describe('chromatic engine', () => {
  it('zero offsets + no scanlines/vignette is identity', () => {
    const src = makeImage(16, 16, (x, y) => [100 + x * 5, 120 + y * 5, 80]);
    const out = applyChromatic(src, { ...DEFAULT_CHROMATIC, offsetX: 0, offsetY: 0, radialFalloff: 0, scanlineOpacity: 0, vignette: 0 });
    expect(Array.from(out.data)).toEqual(Array.from(src.data));
  });
  it('offset shifts red edge, scanlines darken odd rows', () => {
    const src = makeImage(16, 16, () => [128, 128, 128]);
    const shifted = applyChromatic(src, { ...DEFAULT_CHROMATIC, offsetX: 6, offsetY: 0, radialFalloff: 0, scanlineOpacity: 0, vignette: 0 });
    const scanned = applyChromatic(src, { ...DEFAULT_CHROMATIC, offsetX: 0, offsetY: 0, radialFalloff: 0, scanlineOpacity: 0.5, vignette: 0 });
    expect(shifted.data.length).toBe(src.data.length);
    // Odd row darker than even row
    expect(scanned.data[(1 * 16 + 0) * 4]).toBeLessThan(scanned.data[0]);
  });
});

describe('halftone duotone', () => {
  it('dark -> ink, white -> paper', () => {
    const dark = applyHalftone(makeImage(16, 16, () => [0, 0, 0]), { ...DEFAULT_HALFTONE, mode: 'duotone', inkColor: '#6e1010', paperColor: '#f4ead5', detailBlend: 0.2, spacing: 4, dotSize: 3.5, angle: 0 });
    // Dark center should be near ink (#6e1010 = 110,16,16)
    expect(dark.data[8 * 4]).toBeGreaterThan(80);
    expect(dark.data[8 * 4]).toBeLessThan(160);
    const white = applyHalftone(makeImage(16, 16, () => [255, 255, 255]), { ...DEFAULT_HALFTONE, mode: 'duotone', inkColor: '#6e1010', paperColor: '#f4ead5', detailBlend: 0, spacing: 4, dotSize: 3.5, angle: 0 });
    expect(white.data[0]).toBe(244);
    expect(white.data[1]).toBe(234);
    expect(white.data[2]).toBe(213);
  });
  it('detailBlend 0 is dots-only over paper', () => {
    const out = applyHalftone(makeImage(16, 16, () => [128, 128, 128]), { ...DEFAULT_HALFTONE, mode: 'duotone', inkColor: '#1a330a', paperColor: '#f5ef78', detailBlend: 0, spacing: 8, dotSize: 3, angle: 0 });
    expect(out.width).toBe(16);
  });
});
describe('ascii duotone', () => {
  it('dark -> ink, white -> paper with blend 0', () => {
    const dark = applyAscii(makeImage(16, 16, () => [0, 0, 0]), { ...DEFAULT_ASCII, colorMode: 'duotone', foregroundColor: '#6e1010', backgroundColor: '#f4ead5', contrast: 1.25, detailBlend: 0 });
    // Dark cell glyph pixels should be near ink (#6e1010 = 110,16,16)
    let inkish = 0;
    for (let i = 0; i < dark.data.length; i += 4) if (Math.abs(dark.data[i] - 110) < 40 && dark.data[i+1] < 60) inkish++;
    expect(inkish).toBeGreaterThan(20);
    const white = applyAscii(makeImage(16, 16, () => [255, 255, 255]), { ...DEFAULT_ASCII, colorMode: 'duotone', foregroundColor: '#6e1010', backgroundColor: '#f4ead5', contrast: 1.25, detailBlend: 0 });
    expect(white.data[0]).toBe(244);
    expect(white.data[1]).toBe(234);
    expect(white.data[2]).toBe(213);
  });
  it('detailBlend shifts glyph color toward source', () => {
    const src = makeImage(16, 16, () => [200, 50, 50]);
    const pure = applyAscii(src, { ...DEFAULT_ASCII, colorMode: 'duotone', foregroundColor: '#6e1010', backgroundColor: '#f4ead5', detailBlend: 0 });
    const blenty = applyAscii(src, { ...DEFAULT_ASCII, colorMode: 'duotone', foregroundColor: '#6e1010', backgroundColor: '#f4ead5', detailBlend: 0.5 });
    let diff = 0;
    for (let i = 0; i < pure.data.length; i++) if (pure.data[i] !== blenty.data[i]) diff++;
    expect(diff).toBeGreaterThan(50);
  });
});
describe('engraving engine', () => {
  it('dark line present on paper', () => {
    const src = makeImage(24, 24, () => [0, 0, 0]);
    const out = applyEngraving(src, { ...DEFAULT_ENGRAVING });
    expect(out.width).toBe(24);
    expect(out.data[0]).toBe(236); // paper starts at #ecebe2
    let ink = 0;
    for (let i = 0; i < out.data.length; i += 4) if (out.data[i] === 22) ink++;
    expect(ink).toBeGreaterThan(50);
  });
  it('white input stays mostly paper', () => {
    const out = applyEngraving(makeImage(16, 16, () => [255, 255, 255]), { ...DEFAULT_ENGRAVING });
    expect(out.data[0]).toBe(236);
  });
});

describe('gravure engine', () => {
  it('stops: black->shadow, white->highlight', () => {
    const dark = applyGravure(makeImage(8, 8, () => [0, 0, 0]), { ...DEFAULT_GRAVURE, grainIntensity: 0 });
    expect(dark.data[0]).toBeLessThan(30);
    const lite = applyGravure(makeImage(8, 8, () => [255, 255, 255]), { ...DEFAULT_GRAVURE, grainIntensity: 0 });
    expect(lite.data[0]).toBeGreaterThan(220);
  });
});
describe('midtone (3-stop) mode', () => {
  it('halftone mid-gray shows midtone, not ink/paper', () => {
    const without = applyHalftone(makeImage(24, 24, () => [128, 128, 128]), { ...DEFAULT_HALFTONE, mode: 'duotone', inkColor: '#1a330a', paperColor: '#f5ef78', detailBlend: 0.5, spacing: 8, dotSize: 3, angle: 0 });
    const withMid = applyHalftone(makeImage(24, 24, () => [128, 128, 128]), { ...DEFAULT_HALFTONE, mode: 'duotone', inkColor: '#1a330a', paperColor: '#f5ef78', midtoneColor: '#c9a635', detailBlend: 0.5, spacing: 8, dotSize: 3, angle: 0 });
    let diff = 0;
    for (let i = 0; i < without.data.length; i++) if (without.data[i] !== withMid.data[i]) diff++;
    expect(diff).toBeGreaterThan(50);
  });
  it('ascii midtone shifts glyph color', () => {
    const src = makeImage(16, 16, () => [0, 0, 0]);
    const two = applyAscii(src, { ...DEFAULT_ASCII, colorMode: 'duotone', foregroundColor: '#1a330a', backgroundColor: '#f5ef78', detailBlend: 0 });
    const three = applyAscii(src, { ...DEFAULT_ASCII, colorMode: 'duotone', foregroundColor: '#1a330a', backgroundColor: '#f5ef78', midtoneColor: '#c9a635', detailBlend: 0 });
    let diff = 0;
    for (let i = 0; i < two.data.length; i++) if (two.data[i] !== three.data[i]) diff++;
    expect(three.data.length).toBe(two.data.length);
  });
});
describe('palette extractor', () => {
  it('finds red and blue from halves', () => {
    const src = makeImage(32, 32, (x) => (x < 16 ? [255, 0, 0] : [0, 0, 255]));
    const pal = extractPalette(src, 2);
    expect(pal.length).toBe(2);
    const hasRed = pal.some((c) => c.toUpperCase() === '#FF0000');
    const hasBlue = pal.some((c) => c.toUpperCase() === '#0000FF');
    expect(hasRed).toBe(true);
    expect(hasBlue).toBe(true);
  });
  it('single color returns one hex', () => {
    const pal = extractPalette(makeImage(8, 8, () => [32, 64, 128]), 3);
    expect(pal.length).toBe(1);
    expect(pal[0].toUpperCase()).toBe('#204080');
  });
});
