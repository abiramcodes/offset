import { EngineFn, FilterMode } from '../models/filter.models';
import { applyAdjust } from './adjust.engine';
import { applyHalftone } from './halftone.engine';
import { applyRisograph } from './risograph.engine';
import { applyGrain } from './grain.engine';
import { applyDither } from './dither.engine';
import { applyXerox } from './xerox.engine';
import { applyGlass } from './glass.engine';
import { applyAscii } from './ascii.engine';
import { applyChromatic } from './chromatic.engine';
import { applyEngraving } from './engraving.engine';
import { applyGravure } from './gravure.engine';

export type { EngineFn };

/** Central registry: FilterMode -> engine. Extend by adding an entry. */
export const ENGINE_REGISTRY: Record<FilterMode, EngineFn> = {
  adjust: (input: ImageData, config) => applyAdjust(input, config as any),
  halftone: (input: ImageData, config) => applyHalftone(input, config as any),
  risograph: (input: ImageData, config) => applyRisograph(input, config as any),
  grain: (input: ImageData, config) => applyGrain(input, config as any),
  dither: (input: ImageData, config) => applyDither(input, config as any),
  xerox: (input: ImageData, config) => applyXerox(input, config as any),
  ascii: (input: ImageData, config) => applyAscii(input, config as any),
  chromatic: (input: ImageData, config) => applyChromatic(input, config as any),
  engraving: (input: ImageData, config) => applyEngraving(input, config as any),
  gravure: (input: ImageData, config) => applyGravure(input, config as any),
  glass: (input: ImageData, config) => applyGlass(input, config as any),
};

export function getEngine(mode: FilterMode): EngineFn {
  return ENGINE_REGISTRY[mode];
}
