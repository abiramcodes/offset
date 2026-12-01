import {
  RisographConfig,
  hexToRgb,
  multiplyBlend,
} from '../models/filter.models';

/**
 * Pure risograph: paper fill, spot plates, halftone screening,
 * misregistration, multiply composite, paper grain.
 * Fast path: per-plate 256-entry LUTs + incremental rotation.
 */
export function applyRisograph(input: ImageData, rawConfig: RisographConfig): ImageData {
  const cfg: RisographConfig = {
    ...rawConfig,
    inkColors: (rawConfig.inkColors && rawConfig.inkColors.length > 0 ? rawConfig.inkColors : ['#3D5588']).slice(0, 3),
  };
  const w = input.width;
  const h = input.height;
  const src = input.data;
  const hasPaper = cfg.paperColor != null;
  const paper = hasPaper ? hexToRgb(cfg.paperColor as string) : null;
  const opacity = Math.max(0, Math.min(1, cfg.inkOpacity ?? 0.9));
  const grain = Math.max(0, Math.min(0.6, cfg.grainIntensity ?? 0.12));
  const misX = Math.round(cfg.misregistrationX ?? 0);
  const misY = Math.round(cfg.misregistrationY ?? 0);
  const scale = Math.max(1, Math.min(5, cfg.halftoneScale ?? 4));

  const out = new ImageData(new Uint8ClampedArray(w * h * 4), w, h);
  const dst = out.data;
  const inks = cfg.inkColors.map(hexToRgb);
  const nP = inks.length;

  // Integer luminance cache (0..255).
  const lum8 = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum8[i] = Math.min(255, (src[i * 4] * 54 + src[i * 4 + 1] * 183 + src[i * 4 + 2] * 19) >> 8);
  }

  const spacing = 4 * scale;
  const invSpacing = 1 / spacing;
  const maxR = spacing / 2.1;
  const dotScale = maxR * (0.7 + 0.6 * opacity);
  const grainBase = (1 - grain) * 0.25;

  // Per-plate LUTs indexed by lum8.
  const dotR2: Float32Array[] = [];
  const inkIn: Float32Array[] = [];
  const inkOut: Float32Array[] = [];
  const thrIn: Float32Array[] = [];
  const thrOut: Float32Array[] = [];
  const cosArr: number[] = [];
  const sinArr: number[] = [];
  const offX: number[] = [];
  const offY: number[] = [];
  for (let p = 0; p < nP; p++) {
    const ang = ((45 + p * 30) * Math.PI) / 180;
    cosArr.push(Math.cos(ang));
    sinArr.push(Math.sin(ang));
    offX.push(p === 0 ? misX : p === 1 ? -misX : 0);
    offY.push(p === 0 ? misY : p === 1 ? -misY : 0);
    const d2 = new Float32Array(256);
    const iIn = new Float32Array(256);
    const iOut = new Float32Array(256);
    const tIn = new Float32Array(256);
    const tOut = new Float32Array(256);
    for (let lv = 0; lv < 256; lv++) {
      const lum = lv / 255;
      let mask: number;
      if (nP === 1) mask = 1 - lum;
      else if (nP === 2) mask = p === 0 ? Math.max(0, Math.min(1, (0.55 - lum) * 3)) : Math.max(0, Math.min(1, (0.85 - lum) * 2 - 0.15));
      else if (p === 0) mask = Math.max(0, Math.min(1, (0.45 - lum) * 3.5));
      else if (p === 1) mask = Math.max(0, Math.min(1, (0.7 - lum) * 3));
      else mask = Math.max(0, Math.min(1, (0.95 - lum) * 2 - 0.2));
      if (mask <= 0) { d2[lv] = -1; continue; }
      const dr = mask * dotScale;
      d2[lv] = dr * dr;
      const sIn = 0.75 + mask * 0.25;
      const sOut = mask * 0.25;
      iIn[lv] = Math.min(1, sIn) * opacity;
      iOut[lv] = Math.min(1, sOut) * opacity;
      tIn[lv] = sIn + grainBase;
      tOut[lv] = sOut + grainBase;
    }
    dotR2.push(d2);
    inkIn.push(iIn);
    inkOut.push(iOut);
    thrIn.push(tIn);
    thrOut.push(tOut);
  }

  const paperAmt = new Float32Array(w * h);
  const rxArr = new Float64Array(nP);
  const ryArr = new Float64Array(nP);
  const syArr = new Int32Array(nP);

  for (let y = 0; y < h; y++) {
    for (let p = 0; p < nP; p++) {
      rxArr[p] = -y * sinArr[p];
      ryArr[p] = y * cosArr[p];
      syArr[p] = Math.max(0, Math.min(h - 1, y - offY[p]));
    }
    for (let x = 0; x < w; x++) {
      let pr = paper ? paper.r : 255;
      let pg = paper ? paper.g : 255;
      let pb = paper ? paper.b : 255;
      const pix = y * w + x;
      const oIdx = pix * 4;
      let gn = (Math.imul(pix | 0, 374761393) + 668265263) | 0;
      gn = Math.imul(gn ^ (gn >>> 13), 1274126177);
      const grainAt = ((gn ^ (gn >>> 16)) >>> 0) / 4294967295;

      let coverage = 0;
      let noPaperVis = 0;
      for (let p = 0; p < nP; p++) {
        const rx = rxArr[p];
        const ry = ryArr[p];
        rxArr[p] += cosArr[p];
        ryArr[p] += sinArr[p];
        const sx = Math.max(0, Math.min(w - 1, x - offX[p]));
        const lv = lum8[syArr[p] * w + sx];
        const d2 = dotR2[p][lv];
        if (d2 < 0) continue;
        const cx = (Math.floor(rx * invSpacing) + 0.5) * spacing;
        const cy = (Math.floor(ry * invSpacing) + 0.5) * spacing;
        const inside = (rx - cx) * (rx - cx) + (ry - cy) * (ry - cy) <= d2;
        const inkAmt = grainAt < (inside ? thrIn[p][lv] : thrOut[p][lv])
          ? (inside ? inkIn[p][lv] : inkOut[p][lv])
          : 0;
        if (inkAmt > 0) coverage = 1 - (1 - coverage) * (1 - inkAmt);
        if (inkAmt > 0) {
          const ink = inks[p];
          const mr = multiplyBlend(paper ? pr : 255, ink.r);
          const mg = multiplyBlend(paper ? pg : 255, ink.g);
          const mb = multiplyBlend(paper ? pb : 255, ink.b);
          if (paper) {
            pr = Math.round(pr + (mr - pr) * inkAmt);
            pg = Math.round(pg + (mg - pg) * inkAmt);
            pb = Math.round(pb + (mb - pb) * inkAmt);
          }
        }
      }

      const grainShift = (grainAt - 0.5) * 18 * grain * 2;
      if (hasPaper) {
        dst[oIdx] = clamp(pr + grainShift);
        dst[oIdx + 1] = clamp(pg + grainShift);
        dst[oIdx + 2] = clamp(pb + grainShift);
        dst[oIdx + 3] = 255;
      } else {
        paperAmt[pix] = coverage;
        if (coverage <= 0) {
          dst[oIdx] = 0; dst[oIdx + 1] = 0; dst[oIdx + 2] = 0; dst[oIdx + 3] = 0;
        } else {
          // Per-pixel whiteComposite from multiply: coverage-weighted.
          const covW = coverage;
          const backR = 255 * (1 - covW);
          const backG = 255 * (1 - covW);
          const backB = 255 * (1 - covW);
          dst[oIdx] = clamp((pr + grainShift - backR) / covW);
          dst[oIdx + 1] = clamp((pg + grainShift - backG) / covW);
          dst[oIdx + 2] = clamp((pb + grainShift - backB) / covW);
          dst[oIdx + 3] = Math.round(covW * 255);
          void noPaperVis;
        }
      }
    }
  }
  return out;
}

function clamp(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}
