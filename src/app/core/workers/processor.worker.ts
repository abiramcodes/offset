/// <reference lib="webworker" />
import { getEngine } from '../engines/engine.registry';
import type { FilterMode, AdjustConfig, HalftoneConfig, RisographConfig, GrainConfig, DitherConfig, XeroxConfig, AsciiConfig, ChromaticConfig, GlassConfig, EngravingConfig, GravureConfig } from '../models/filter.models';

interface RenderRequest {
  id: number;
  mode: FilterMode;
  config: AdjustConfig | HalftoneConfig | RisographConfig | GrainConfig | DitherConfig | XeroxConfig | AsciiConfig | ChromaticConfig | GlassConfig | EngravingConfig | GravureConfig;
  width: number;
  height: number;
  data: ArrayBuffer;
}

interface RenderResponse {
  id: number;
  width: number;
  height: number;
  data: ArrayBuffer;
}

self.onmessage = (ev: MessageEvent<RenderRequest>) => {
  const req = ev.data;
  const engine = getEngine(req.mode);
  const imageData = new ImageData(new Uint8ClampedArray(req.data), req.width, req.height);
  const result = engine(imageData, req.config);
  const payload: RenderResponse = {
    id: req.id,
    width: result.width,
    height: result.height,
    data: result.data.buffer as ArrayBuffer,
  };
  (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(payload, [payload.data]);
};

export {};
