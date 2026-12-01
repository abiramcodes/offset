export type FilterMode = 'adjust' | 'halftone' | 'risograph' | 'grain' | 'dither' | 'xerox' | 'ascii' | 'chromatic' | 'glass' | 'engraving' | 'gravure';

export type HalftoneColorMode = 'grayscale' | 'cmyk' | 'duotone';
export type HalftoneShape = 'circle' | 'square' | 'line';

export type DitherAlgorithm = 'atkinson' | 'floyd-steinberg' | 'bayer';
export type AsciiCharset = 'standard' | 'blocks' | 'minimal' | 'binary';
export type AsciiColorMode = 'original' | 'mono' | 'duotone';
export type ChromaMode = 'rgb' | 'red-cyan';

export interface HalftoneConfig {
  mode: HalftoneColorMode;
  dotSize: number;
  spacing: number;
  angle: number;
  shape: HalftoneShape;
  contrast: number;
  inverted: boolean;
  paperColor: string | null;
  inkColor: string;
  midtoneColor: string | null;
  detailBlend: number;
}

export interface RisographConfig {
  inkColors: string[];
  paperColor: string | null;
  grainIntensity: number;
  misregistrationX: number;
  misregistrationY: number;
  inkOpacity: number;
  halftoneScale: number;
}

export interface AdjustConfig {
  brightness: number;
  contrast: number;
  saturation: number;
}

export interface GrainConfig {
  amount: number;
  scale: number;
  monochrome: boolean;
  contrast: number;
  tint: string;
}

export interface DitherConfig {
  algorithm: DitherAlgorithm;
  threshold: number;
  pixelScale: number;
  foregroundColor: string;
  backgroundColor: string | null;
}

export interface XeroxConfig {
  tonerDensity: number;
  contrast: number;
  bleed: number;
  gritIntensity: number;
  paperColor: string | null;
}

export interface AsciiConfig {
  cellSize: number;
  charset: AsciiCharset;
  colorMode: AsciiColorMode;
  foregroundColor: string;
  backgroundColor: string;
  contrast: number;
  inverted: boolean;
  detailBlend: number;
  midtoneColor: string | null;
}

export interface ChromaticConfig {
  offsetX: number;
  offsetY: number;
  radialFalloff: number;
  scanlineOpacity: number;
  vignette: number;
  mode: ChromaMode;
}

export interface GlassConfig {
  intensity: number;
  angle: number;
  softness: number;
}

export interface EngravingConfig {
  lineSpacing: number;
  maxThickness: number;
  waveAmplitude: number;
  waveFrequency: number;
  contrast: number;
  inkColor: string;
  paperColor: string;
}

export interface GravureConfig {
  shadowColor: string;
  midtoneColor: string;
  highlightColor: string;
  contrast: number;
  grainIntensity: number;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  mode: FilterMode;
  halftone: Partial<HalftoneConfig>;
  risograph: Partial<RisographConfig>;
  adjust?: Partial<AdjustConfig>;
  grain?: Partial<GrainConfig>;
  dither?: Partial<DitherConfig>;
  xerox?: Partial<XeroxConfig>;
  ascii?: Partial<AsciiConfig>;
  chromatic?: Partial<ChromaticConfig>;
  glass?: Partial<GlassConfig>;
  engraving?: Partial<EngravingConfig>;
  gravure?: Partial<GravureConfig>;
}

export const DEFAULT_ADJUST: AdjustConfig = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
};

export const DEFAULT_HALFTONE: HalftoneConfig = {
  mode: 'grayscale',
  dotSize: 3,
  spacing: 6,
  angle: 45,
  shape: 'circle',
  contrast: 1.1,
  inverted: false,
  paperColor: null,
  inkColor: '#1a1a1a',
  midtoneColor: null,
  detailBlend: 0.2,
};

export const DEFAULT_RISOGRAPH: RisographConfig = {
  inkColors: ['#FF48B0', '#3D5588'],
  paperColor: null,
  grainIntensity: 0.12,
  misregistrationX: 2,
  misregistrationY: 1,
  inkOpacity: 0.9,
  halftoneScale: 1.4,
};

export const DEFAULT_GRAIN: GrainConfig = {
  amount: 0.35,
  scale: 1,
  monochrome: true,
  contrast: 1,
  tint: '#ffffff',
};

export const DEFAULT_DITHER: DitherConfig = {
  algorithm: 'bayer',
  threshold: 0.5,
  pixelScale: 3,
  foregroundColor: '#000000',
  backgroundColor: null,
};

export const DEFAULT_XEROX: XeroxConfig = {
  tonerDensity: 0.9,
  contrast: 0.7,
  bleed: 1,
  gritIntensity: 0.3,
  paperColor: null,
};

export const DEFAULT_ASCII: AsciiConfig = {
  cellSize: 8,
  charset: 'standard',
  colorMode: 'original',
  foregroundColor: '#ffffff',
  backgroundColor: '#0b0e14',
  contrast: 1.25,
  inverted: false,
  detailBlend: 0.2,
  midtoneColor: null,
};

export const DEFAULT_CHROMATIC: ChromaticConfig = {
  offsetX: 6,
  offsetY: 1,
  radialFalloff: 0.85,
  scanlineOpacity: 0,
  vignette: 0.35,
  mode: 'rgb',
};

export const DEFAULT_ENGRAVING: EngravingConfig = {
  lineSpacing: 4,
  maxThickness: 3.4,
  waveAmplitude: 0.8,
  waveFrequency: 0.04,
  contrast: 1.3,
  inkColor: '#162b1c',
  paperColor: '#ecebe2',
};

export const DEFAULT_GRAVURE: GravureConfig = {
  shadowColor: '#0d0d0d',
  midtoneColor: '#6e6c68',
  highlightColor: '#f2efe9',
  contrast: 1.2,
  grainIntensity: 0.18,
};

export const DEFAULT_GLASS: GlassConfig = {
  intensity: 0.5,
  angle: 135,
  softness: 0.6,
};

export const RISO_INKS: Array<{ name: string; hex: string }> = [
  { name: 'Fluorescent Pink', hex: '#FF48B0' },
  { name: 'Federal Blue', hex: '#3D5588' },
  { name: 'Sunflower', hex: '#FFB511' },
  { name: 'Teal', hex: '#00838A' },
  { name: 'Black', hex: '#1B1B1B' },
  { name: 'Red', hex: '#FF3138' },
  { name: 'Yellow', hex: '#FFE800' },
  { name: 'Burgundy', hex: '#91345A' },
];

export const PREVIEW_MAX_DIMENSION = 1200;
export const DEBOUNCE_MS = 50;

/** Engine signature: pure ImageData -> ImageData, worker-safe. */
export type EngineFn = (
  input: ImageData,
  config: AdjustConfig | HalftoneConfig | RisographConfig | GrainConfig | DitherConfig | XeroxConfig | AsciiConfig | ChromaticConfig | GlassConfig | EngravingConfig | GravureConfig,
) => ImageData;

export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function applyContrast(value: number, contrast: number): number {
  const c = Math.max(0.2, Math.min(3, contrast));
  const v = value / 255;
  const adjusted = Math.min(1, Math.max(0, (v - 0.5) * c + 0.5)) * 255;
  return adjusted;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

export function multiplyBlend(base: number, blend: number): number {
  return Math.round((base * blend) / 255);
}
