import { Service, signal, computed, effect, untracked } from '@angular/core';
import {
  FilterMode,
  AdjustConfig,
  HalftoneConfig,
  RisographConfig,
  GrainConfig,
  DitherConfig,
  XeroxConfig,
  AsciiConfig,
  ChromaticConfig,
  GlassConfig,
  EngravingConfig,
  GravureConfig,
  DEFAULT_ADJUST,
  DEFAULT_HALFTONE,
  DEFAULT_RISOGRAPH,
  DEFAULT_GRAIN,
  DEFAULT_DITHER,
  DEFAULT_XEROX,
  DEFAULT_ASCII,
  DEFAULT_CHROMATIC,
  DEFAULT_GLASS,
  DEFAULT_ENGRAVING,
  DEFAULT_GRAVURE,
  RISO_INKS,
  PREVIEW_MAX_DIMENSION,
  DEBOUNCE_MS,
} from '../models/filter.models';
import { Preset } from '../models/filter.models';
import { getEngine } from '../engines/engine.registry';
import { extractPalette } from '../engines/palette.engine';
import { PRESETS } from '../presets/presets.data';
import { toast } from '@ui-sdk/angular/toast';
import { createPreference, createLocalStorage } from '@ui-sdk/core';
import { usePreference } from '@ui-sdk/angular/preferences';

@Service()
export class EditorStore {
  readonly activeMode = signal<FilterMode>('adjust');
  readonly adjustConfig = signal<AdjustConfig>({ ...DEFAULT_ADJUST });
  readonly halftoneConfig = signal<HalftoneConfig>({ ...DEFAULT_HALFTONE });
  readonly risographConfig = signal<RisographConfig>({
    ...DEFAULT_RISOGRAPH,
    inkColors: [...DEFAULT_RISOGRAPH.inkColors],
  });
  readonly grainConfig = signal<GrainConfig>({ ...DEFAULT_GRAIN });
  readonly ditherConfig = signal<DitherConfig>({ ...DEFAULT_DITHER });
  readonly xeroxConfig = signal<XeroxConfig>({ ...DEFAULT_XEROX });
  readonly asciiConfig = signal<AsciiConfig>({ ...DEFAULT_ASCII });
  readonly chromaticConfig = signal<ChromaticConfig>({ ...DEFAULT_CHROMATIC });
  readonly glassConfig = signal<GlassConfig>({ ...DEFAULT_GLASS });
  readonly engravingConfig = signal<EngravingConfig>({ ...DEFAULT_ENGRAVING });
  readonly gravureConfig = signal<GravureConfig>({ ...DEFAULT_GRAVURE });
  readonly activePresetName = signal<string>('');
  readonly extractedPalette = signal<string[]>([]);
  readonly paletteThumb = signal<string | null>(null);
  private readonly thumbMap = signal<ReadonlyMap<string, string>>(new Map());
  readonly isProcessing = signal<boolean>(false);
  readonly showOriginal = signal<boolean>(false);

  readonly originalBitmap = signal<ImageBitmap | null>(null);
  readonly previewBitmap = signal<ImageBitmap | null>(null);
  readonly resultBitmap = signal<ImageBitmap | null>(null);
  readonly fileName = signal<string>('sample — procedural studio test');
  readonly statusMessage = signal<string>('');

  // Preferences + localStorage: remember-filters toggle (local-first, no backend).
  readonly rememberPref = createPreference({
    values: ['on', 'off'],
    defaultValue: 'on',
    attribute: 'data-remember-filters',
    storage: createLocalStorage('offset:remember-filters'),
  });
  private readonly rememberState = usePreference(this.rememberPref);
  readonly rememberFilters = computed(() => this.rememberState().value === 'on');
  private static readonly SAVE_KEY = 'offset:filters:v1';
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  setRememberFilters(on: boolean) {
    this.rememberPref.set(on ? 'on' : 'off');
    if (!on) {
      try { localStorage.removeItem(EditorStore.SAVE_KEY); } catch { /* noop */ }
    } else {
      this.scheduleSave();
    }
  }

  readonly dimensions = computed(() => {
    const b = this.originalBitmap();
    return b ? { w: b.width, h: b.height } : { w: 0, h: 0 };
  });

  // Unified history for any action (image + filter): full snapshots of
  // bitmap ref + mode + all 6 configs. Bitmaps are shared refs, capped.
  private readonly MAX_HISTORY = 20;
  private readonly pastStack = signal<Snapshot[]>([]);
  private readonly futureStack = signal<Snapshot[]>([]);
  readonly canUndo = computed(() => this.pastStack().length > 0);
  readonly canRedo = computed(() => this.futureStack().length > 0);
  private historySuspended = false;
  private lastConfigPush = 0;

  private worker: Worker | null = null;
  private requestId = 0;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private cachedPreview: ImageBitmap | null = null;
  private cachedPreviewData: ImageData | null = null;
  private pendingResultResolve: ((v: ImageData) => void) | null = null;
  private pendingResultReject: ((e: unknown) => void) | null = null;
  private pendingId = 0;
  private engineBusy = false;

  constructor() {
    this.loadSaved();
    // Persist last configs locally (debounced), gated by remember preference.
    effect(() => {
      this.activeMode();
      this.halftoneConfig();
      this.risographConfig();
      this.grainConfig();
      this.ditherConfig();
      this.xeroxConfig();
      this.asciiConfig();
      this.chromaticConfig();
      this.adjustConfig();
      this.glassConfig();
      this.engravingConfig();
      this.gravureConfig();
      this.rememberFilters();
      this.scheduleSave();
    });
    // Debounced effect: any config or bitmap change schedules a preview render.
    effect(() => {
      // subscribe
      this.activeMode();
      this.halftoneConfig();
      this.risographConfig();
      this.grainConfig();
      this.ditherConfig();
      this.xeroxConfig();
      this.asciiConfig();
      this.chromaticConfig();
      this.adjustConfig();
      this.glassConfig();
      this.engravingConfig();
      this.gravureConfig();
      this.previewBitmap();
      this.scheduleRender();
    });
  }

  private snapshot(): Snapshot {
    return {
      original: this.originalBitmap(),
      fileName: this.fileName(),
      mode: this.activeMode(),
      halftone: { ...this.halftoneConfig() },
      risograph: { ...this.risographConfig(), inkColors: [...this.risographConfig().inkColors] },
      grain: { ...this.grainConfig() },
      dither: { ...this.ditherConfig() },
      xerox: { ...this.xeroxConfig() },
      ascii: { ...this.asciiConfig() },
      chromatic: { ...this.chromaticConfig() },
      adjust: { ...this.adjustConfig() },
      glass: { ...this.glassConfig() },
      engraving: { ...this.engravingConfig() },
      gravure: { ...this.gravureConfig() },
      presetName: this.activePresetName(),
    };
  }

  /** Record the pre-change state. Config slider drags coalesce (<800ms). */
  private pushHistory(force = false) {
    if (this.historySuspended) return;
    if (!force && !this.originalBitmap()) return;
    const now = Date.now();
    if (!force && now - this.lastConfigPush < 800) return;
    this.lastConfigPush = now;
    this.pastStack.update((s) => [...s.slice(-(this.MAX_HISTORY - 1)), this.snapshot()]);
    this.futureStack.set([]);
  }

  private async restore(s: Snapshot) {
    this.historySuspended = true;
    this.originalBitmap.set(s.original);
    this.fileName.set(s.fileName);
    this.activeMode.set(s.mode);
    this.halftoneConfig.set({ ...s.halftone });
    this.risographConfig.set({ ...s.risograph, inkColors: [...s.risograph.inkColors] });
    this.grainConfig.set({ ...s.grain });
    this.ditherConfig.set({ ...s.dither });
    this.xeroxConfig.set({ ...s.xerox });
    this.asciiConfig.set({ ...s.ascii });
    this.chromaticConfig.set({ ...s.chromatic });
    this.adjustConfig.set({ ...s.adjust });
    this.glassConfig.set({ ...s.glass });
    this.engravingConfig.set({ ...s.engraving });
    this.gravureConfig.set({ ...s.gravure });
    this.activePresetName.set(s.presetName);
    if (s.original) this.previewBitmap.set(await this.capBitmap(s.original, PREVIEW_MAX_DIMENSION));
    this.lastConfigPush = 0;
    this.historySuspended = false;
  }

  private loadSaved() {
    try {
      if (typeof localStorage === 'undefined') return;
      if (this.rememberPref.get().value !== 'on') return;
      const raw = localStorage.getItem(EditorStore.SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Record<string, unknown>;
      this.historySuspended = true;
      const VALID_MODES: FilterMode[] = ['adjust', 'grain', 'risograph', 'dither', 'xerox', 'ascii', 'chromatic', 'glass', 'engraving', 'gravure', 'halftone'];
      if (typeof data['mode'] === 'string' && VALID_MODES.includes(data['mode'] as FilterMode)) this.activeMode.set(data['mode'] as FilterMode);
      else this.activeMode.set('adjust');
      if (data['halftone']) this.halftoneConfig.set({ ...DEFAULT_HALFTONE, ...(data['halftone'] as HalftoneConfig) });
      if (data['risograph']) {
        const r = data['risograph'] as RisographConfig;
        this.risographConfig.set({ ...DEFAULT_RISOGRAPH, ...r, inkColors: [...(r.inkColors ?? DEFAULT_RISOGRAPH.inkColors)] });
      }
      if (data['adjust']) this.adjustConfig.set({ ...DEFAULT_ADJUST, ...(data['adjust'] as AdjustConfig) });
      if (data['grain']) this.grainConfig.set({ ...DEFAULT_GRAIN, ...(data['grain'] as GrainConfig) });
      if (data['dither']) this.ditherConfig.set({ ...DEFAULT_DITHER, ...(data['dither'] as DitherConfig) });
      if (data['xerox']) this.xeroxConfig.set({ ...DEFAULT_XEROX, ...(data['xerox'] as XeroxConfig) });
      if (data['ascii']) this.asciiConfig.set({ ...DEFAULT_ASCII, ...(data['ascii'] as AsciiConfig) });
      if (data['chromatic']) this.chromaticConfig.set({ ...DEFAULT_CHROMATIC, ...(data['chromatic'] as ChromaticConfig) });
      if (data['glass']) this.glassConfig.set({ ...DEFAULT_GLASS, ...(data['glass'] as GlassConfig) });
      if (data['engraving']) this.engravingConfig.set({ ...DEFAULT_ENGRAVING, ...(data['engraving'] as EngravingConfig) });
      if (data['gravure']) this.gravureConfig.set({ ...DEFAULT_GRAVURE, ...(data['gravure'] as GravureConfig) });
      this.historySuspended = false;
    } catch { this.historySuspended = false; }
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        if (typeof localStorage === 'undefined') return;
        if (!this.rememberFilters()) return;
        const payload = {
          mode: this.activeMode(),
          halftone: this.halftoneConfig(),
          risograph: this.risographConfig(),
          grain: this.grainConfig(),
          dither: this.ditherConfig(),
          xerox: this.xeroxConfig(),
          ascii: this.asciiConfig(),
          chromatic: this.chromaticConfig(),
          adjust: this.adjustConfig(),
          glass: this.glassConfig(),
          engraving: this.engravingConfig(),
          gravure: this.gravureConfig(),
        };
        localStorage.setItem(EditorStore.SAVE_KEY, JSON.stringify(payload));
      } catch { /* noop: private mode / quota */ }
    }, 300);
  }

  // ---- mutations ----
  setMode(mode: FilterMode) {
    if (mode === this.activeMode()) return;
    this.pushHistory();
    this.activeMode.set(mode);
  }

  updateAdjust(patch: Partial<AdjustConfig>) {
    this.pushHistory();
    this.adjustConfig.update((c) => ({ ...c, ...patch }));
  }

  updateHalftone(patch: Partial<HalftoneConfig>) {
    this.pushHistory();
    this.halftoneConfig.update((c) => ({ ...c, ...patch }));
  }

  updateRisograph(patch: Partial<RisographConfig>) {
    this.pushHistory();
    this.risographConfig.update((c) => ({ ...c, ...patch, inkColors: patch.inkColors ? [...patch.inkColors] : c.inkColors }));
  }

  updateGrain(patch: Partial<GrainConfig>) {
    this.pushHistory();
    this.grainConfig.update((c) => ({ ...c, ...patch }));
  }

  updateDither(patch: Partial<DitherConfig>) {
    this.pushHistory();
    this.ditherConfig.update((c) => ({ ...c, ...patch }));
  }

  updateXerox(patch: Partial<XeroxConfig>) {
    this.pushHistory();
    this.xeroxConfig.update((c) => ({ ...c, ...patch }));
  }

  updateAscii(patch: Partial<AsciiConfig>) {
    this.pushHistory();
    this.asciiConfig.update((c) => ({ ...c, ...patch }));
  }

  updateChromatic(patch: Partial<ChromaticConfig>) {
    this.pushHistory();
    this.chromaticConfig.update((c) => ({ ...c, ...patch }));
  }

  updateGlass(patch: Partial<GlassConfig>) {
    this.pushHistory();
    this.glassConfig.update((c) => ({ ...c, ...patch }));
  }

  updateEngraving(patch: Partial<EngravingConfig>) {
    this.pushHistory();
    this.engravingConfig.update((c) => ({ ...c, ...patch }));
  }

  updateGravure(patch: Partial<GravureConfig>) {
    this.pushHistory();
    this.gravureConfig.update((c) => ({ ...c, ...patch }));
  }

  /** Current config for the active mode. Replaces `mode === 'halftone' ? ... : ...` ternaries. */
  private activeConfig():
    | AdjustConfig
    | HalftoneConfig
    | RisographConfig
    | GrainConfig
    | DitherConfig
    | XeroxConfig
    | AsciiConfig
    | ChromaticConfig
    | GlassConfig
    | EngravingConfig
    | GravureConfig {
    const mode = this.activeMode();
    if (mode === 'adjust') return this.adjustConfig();
    if (mode === 'halftone') return this.halftoneConfig();
    if (mode === 'risograph') return this.risographConfig();
    if (mode === 'grain') return this.grainConfig();
    if (mode === 'dither') return this.ditherConfig();
    if (mode === 'xerox') return this.xeroxConfig();
    if (mode === 'ascii') return this.asciiConfig();
    if (mode === 'chromatic') return this.chromaticConfig();
    if (mode === 'engraving') return this.engravingConfig();
    if (mode === 'gravure') return this.gravureConfig();
    return this.glassConfig();
  }

  configOf(mode: FilterMode):
    | AdjustConfig
    | HalftoneConfig
    | RisographConfig
    | GrainConfig
    | DitherConfig
    | XeroxConfig
    | AsciiConfig
    | ChromaticConfig
    | GlassConfig
    | EngravingConfig
    | GravureConfig {
    if (mode === 'adjust') return this.adjustConfig();
    if (mode === 'halftone') return this.halftoneConfig();
    if (mode === 'risograph') return this.risographConfig();
    if (mode === 'grain') return this.grainConfig();
    if (mode === 'dither') return this.ditherConfig();
    if (mode === 'xerox') return this.xeroxConfig();
    if (mode === 'ascii') return this.asciiConfig();
    if (mode === 'chromatic') return this.chromaticConfig();
    if (mode === 'engraving') return this.engravingConfig();
    if (mode === 'gravure') return this.gravureConfig();
    return this.glassConfig();
  }

  /** Apply a shared recipe payload (URL `?p=`), validated by UrlStateService. */
  applyRecipe(payload: { mode: FilterMode; config: Record<string, unknown>; name?: string }) {
    this.pushHistory(true);
    this.historySuspended = true;
    this.activeMode.set(payload.mode);
    const c = payload.config as Record<string, unknown>;
    const put = <K extends FilterMode>(mode: K) => {
      if (payload.mode === mode) {
        const sig = {
          adjust: this.adjustConfig, halftone: this.halftoneConfig, risograph: this.risographConfig,
          grain: this.grainConfig, dither: this.ditherConfig, xerox: this.xeroxConfig,
          ascii: this.asciiConfig, chromatic: this.chromaticConfig, glass: this.glassConfig,
          engraving: this.engravingConfig, gravure: this.gravureConfig,
        }[mode];
        sig.set({ ...sig(), ...c } as never);
      }
    };
    (['adjust', 'halftone', 'risograph', 'grain', 'dither', 'xerox', 'ascii', 'chromatic', 'glass', 'engraving', 'gravure'] as FilterMode[]).forEach(put);
    if (payload.name) this.activePresetName.set(payload.name);
    this.historySuspended = false;
    this.lastConfigPush = 0;
  }

  applyPreset(preset: Preset) {
    this.pushHistory(true);
    this.historySuspended = true;
    this.activeMode.set(preset.mode);
    if (Object.keys(preset.halftone).length > 0) this.halftoneConfig.update((c) => ({ ...c, ...preset.halftone }));
    if (Object.keys(preset.risograph).length > 0) {
      const patch = preset.risograph;
      this.risographConfig.update((c) => ({ ...c, ...patch, inkColors: patch.inkColors ? [...patch.inkColors] : c.inkColors }));
    }
    if (preset.adjust && Object.keys(preset.adjust).length > 0) this.adjustConfig.update((c) => ({ ...c, ...preset.adjust }));
    if (preset.grain && Object.keys(preset.grain).length > 0) this.grainConfig.update((c) => ({ ...c, ...preset.grain }));
    if (preset.dither && Object.keys(preset.dither).length > 0) this.ditherConfig.update((c) => ({ ...c, ...preset.dither }));
    if (preset.xerox && Object.keys(preset.xerox).length > 0) this.xeroxConfig.update((c) => ({ ...c, ...preset.xerox }));
    if (preset.ascii && Object.keys(preset.ascii).length > 0) this.asciiConfig.update((c) => ({ ...c, ...preset.ascii }));
    if (preset.chromatic && Object.keys(preset.chromatic).length > 0) this.chromaticConfig.update((c) => ({ ...c, ...preset.chromatic }));
    if (preset.glass && Object.keys(preset.glass).length > 0) this.glassConfig.update((c) => ({ ...c, ...preset.glass }));
    if (preset.engraving && Object.keys(preset.engraving).length > 0) this.engravingConfig.update((c) => ({ ...c, ...preset.engraving }));
    if (preset.gravure && Object.keys(preset.gravure).length > 0) this.gravureConfig.update((c) => ({ ...c, ...preset.gravure }));
    this.activePresetName.set(preset.name);
    this.historySuspended = false;
    this.lastConfigPush = 0;
    this.statusMessage.set(`Preset: ${preset.name}`);
  }

  /** Extract dominant colors from a reference image and feed Riso/Gravure. */
  async stealPalette(source: File | Blob) {
    let bmp: ImageBitmap;
    try {
      bmp = await createImageBitmap(source);
    } catch {
      this.statusMessage.set('Could not read that reference image.');
      toast.error('Could not read reference', { duration: 2800 });
      return;
    }
    const side = 128;
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d')!;
    // Cover-fit so the sample represents the whole poster.
    const s = Math.min(bmp.width, bmp.height);
    ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, side, side);
    const data = ctx.getImageData(0, 0, side, side);
    const palette = extractPalette(data, 5);
    this.extractedPalette.set(palette);
    this.paletteThumb.set(canvas.toDataURL('image/jpeg', 0.7));
    this.pushHistory(true);
    this.historySuspended = true;
    // Riso inks: darkest three. Gravure: dark / mid / light.
    this.risographConfig.update((c) => ({ ...c, inkColors: palette.slice(0, 3) }));
    this.gravureConfig.set({ ...this.gravureConfig(), shadowColor: palette[0]!, midtoneColor: palette[2] ?? palette[1]!, highlightColor: palette[palette.length - 1]! });
    this.historySuspended = false;
    this.lastConfigPush = 0;
    this.statusMessage.set(`Palette stolen: ${palette.length} colors -> Riso + Gravure`);
    toast.success('Palette stolen', { description: palette.join('  '), duration: 2800 });
  }

  thumbUrl(id: string): string | undefined {
    return this.thumbMap().get(id);
  }

  private configForPreset(preset: Preset): { mode: FilterMode; config: Record<string, unknown> } {
    const mode = preset.mode;
    const base = { ...(this.configOf(mode) as unknown as Record<string, unknown>) };
    const partial = (mode === 'adjust' ? preset.adjust : mode === 'halftone' ? preset.halftone : mode === 'risograph' ? preset.risograph : mode === 'grain' ? preset.grain : mode === 'dither' ? preset.dither : mode === 'xerox' ? preset.xerox : mode === 'ascii' ? preset.ascii : mode === 'chromatic' ? preset.chromatic : mode === 'glass' ? preset.glass : mode === 'engraving' ? preset.engraving : preset.gravure) as Record<string, unknown> | undefined;
    return { mode, config: { ...base, ...(partial ?? {}) } };
  }

  randomize() {
    const allModes: FilterMode[] = ['adjust', 'grain', 'risograph', 'dither', 'xerox', 'ascii', 'chromatic', 'glass', 'engraving', 'gravure', 'halftone'];
    const mode = allModes[Math.floor(Math.random() * allModes.length)];
    this.pushHistory(true);
    this.historySuspended = true;
    this.activeMode.set(mode);
    if (mode === 'adjust') {
      this.adjustConfig.set({ brightness: ri(-60, 60), contrast: ri(-60, 60), saturation: ri(-60, 60) });
    } else if (mode === 'grain') {
      this.grainConfig.set({ amount: rf(0.1, 0.8), scale: rf(0.5, 1.5), monochrome: maybe(0.5), contrast: rf(0.8, 1.4), tint: pick([...PAPERS, '#ffffff']) });
    } else if (mode === 'risograph') {
      const count = pick([1, 2, 2, 2, 3]);
      const pool = shuffle(RISO_INKS.map((k) => k.hex));
      this.risographConfig.set({
        inkColors: pool.slice(0, count),
        paperColor: maybe(0.6) ? pick(PAPERS) : null,
        grainIntensity: rf(0, 0.4),
        misregistrationX: ri(-4, 4),
        misregistrationY: ri(-4, 4),
        inkOpacity: rf(0.6, 1),
        halftoneScale: rf(1, 1.5),
      });
    } else if (mode === 'dither') {
      this.ditherConfig.set({
        algorithm: pick(['bayer', 'floyd-steinberg', 'atkinson'] as const),
        threshold: rf(0.25, 0.75),
        pixelScale: ri(2, 6),
        foregroundColor: pick(['#000000', ...RISO_INKS.map((k) => k.hex)]),
        backgroundColor: maybe(0.5) ? pick(PAPERS) : null,
      });
    } else if (mode === 'xerox') {
      this.xeroxConfig.set({ tonerDensity: rf(0.5, 1), contrast: rf(0.3, 1), bleed: ri(0, 2), gritIntensity: rf(0, 0.8), paperColor: maybe(0.5) ? pick(PAPERS) : null });
    } else if (mode === 'ascii') {
      this.asciiConfig.set({
        cellSize: ri(5, 12),
        charset: pick(['standard', 'blocks', 'minimal', 'binary'] as const),
        colorMode: pick(['original', 'mono'] as const),
        foregroundColor: pick(RISO_INKS.map((k) => k.hex)),
        backgroundColor: pick([...PAPERS, '#0b0e14', '#061109', '#000000']),
        contrast: rf(1, 1.6),
        inverted: maybe(0.3),
        detailBlend: rf(0, 0.5),
        midtoneColor: maybe(0.5) ? pick(RISO_INKS.map((k) => k.hex)) : null,
      });
    } else if (mode === 'chromatic') {
      this.chromaticConfig.set({
        offsetX: ri(2, 12),
        offsetY: ri(0, 4),
        radialFalloff: rf(0.1, 0.9),
        scanlineOpacity: maybe(0.5) ? 0 : rf(0.1, 0.4),
        vignette: rf(0, 0.6),
        mode: pick(['rgb', 'red-cyan'] as const),
      });
    } else if (mode === 'glass') {
      this.glassConfig.set({ intensity: rf(0.2, 0.8), angle: ri(0, 180, 5), softness: rf(0.3, 0.9) });
    } else if (mode === 'engraving') {
      this.engravingConfig.set({ lineSpacing: rf(3, 8), maxThickness: rf(2, 4), waveAmplitude: rf(0, 1.5), waveFrequency: rf(0, 0.08), contrast: rf(1.1, 1.5), inkColor: pick(RISO_INKS.map((k) => k.hex)), paperColor: pick(PAPERS) });
    } else if (mode === 'gravure') {
      this.gravureConfig.set({ shadowColor: pick(['#0d0d0d', '#1c1612', '#071738']), midtoneColor: pick(['#6e6c68', '#8a7968', '#295d8a']), highlightColor: pick(['#f2efe9', '#f6f0e4', '#e6f2f5']), contrast: rf(1.1, 1.35), grainIntensity: rf(0.12, 0.3) });
    } else if (mode === 'halftone') {
      this.halftoneConfig.set({
        mode: pick(['grayscale', 'cmyk', 'duotone'] as const),
        dotSize: rf(1, 7),
        spacing: rf(3, 12),
        angle: ri(0, 180, 5),
        shape: pick(['circle', 'square', 'line'] as const),
        contrast: rf(0.8, 1.6),
        inverted: maybe(0.3),
        paperColor: maybe(0.4) ? pick(PAPERS) : null,
        inkColor: '#1a1a1a',
        midtoneColor: maybe(0.5) ? pick(RISO_INKS.map((k) => k.hex)) : null,
        detailBlend: 0.2,
      });
    }
    this.historySuspended = false;
    this.lastConfigPush = 0;
    this.statusMessage.set(`Random: ${mode}`);
  }

  toggleShowOriginal() {
    this.showOriginal.update((v) => !v);
  }

  setShowOriginal(v: boolean) {
    this.showOriginal.set(v);
  }

  // ---- image loading ----
  async loadFile(file: File) {
    this.statusMessage.set(`Loading ${file.name}…`);
    try {
      const bitmap = await createImageBitmap(file);
      await this.loadImageBitmap(bitmap, file.name);
    } catch (e) {
      this.statusMessage.set('Could not read that image.');
    }
  }

  async loadBlob(blob: Blob, name = 'pasted image') {
    try {
      const bitmap = await createImageBitmap(blob);
      await this.loadImageBitmap(bitmap, name);
    } catch {
      this.statusMessage.set('Pasted content is not an image.');
    }
  }

  async loadImageBitmap(bitmap: ImageBitmap, name = 'uploaded image') {
    if (this.originalBitmap()) this.pushHistory(true);
    this.originalBitmap.set(bitmap);
    this.fileName.set(name);
    const capped = await this.capBitmap(bitmap, PREVIEW_MAX_DIMENSION);
    this.previewBitmap.set(capped);
    void this.refreshThumbnails();
    this.statusMessage.set(`Loaded ${bitmap.width}×${bitmap.height} — preview capped to ${capped.width}×${capped.height}`);
    this.renderPreview();
  }

  async undoImage(): Promise<void> {
    const past = this.pastStack();
    if (!past.length) return;
    const prev = past[past.length - 1];
    this.pastStack.set(past.slice(0, -1));
    this.futureStack.update((f) => [...f, this.snapshot()]);
    await this.restore(prev);
    this.statusMessage.set('Undo');
    this.renderPreview();
  }

  async redoImage(): Promise<void> {
    const fut = this.futureStack();
    if (!fut.length) return;
    const next = fut[fut.length - 1];
    this.futureStack.set(fut.slice(0, -1));
    this.pastStack.update((s) => [...s, this.snapshot()]);
    await this.restore(next);
    this.statusMessage.set('Redo');
    this.renderPreview();
  }

  private thumbGen = 0;
  private thumbWorker: Worker | null = null;
  private thumbPending = new Map<number, ((v: ImageData) => void) | null>();
  private thumbSeq = 0;

  private getThumbWorker(): Worker | null {
    if (this.thumbWorker) return this.thumbWorker;
    try {
      if (typeof Worker === 'undefined') return null;
      this.thumbWorker = new Worker(new URL('../workers/processor.worker.ts', import.meta.url), { type: 'module' });
      this.thumbWorker.onmessage = (ev: MessageEvent) => {
        const data = ev.data as { id: number; width: number; height: number; data: ArrayBuffer };
        const resolve = this.thumbPending.get(data.id);
        this.thumbPending.delete(data.id);
        if (resolve) resolve(new ImageData(new Uint8ClampedArray(data.data), data.width, data.height));
      };
      this.thumbWorker.onerror = () => {
        try { this.thumbWorker?.terminate(); } catch { /* noop */ }
        this.thumbWorker = null;
      };
    } catch {
      this.thumbWorker = null;
    }
    return this.thumbWorker;
  }

  private runThumbEngine(mode: FilterMode, config: Record<string, unknown>, input: ImageData): Promise<ImageData> {
    const wkr = this.getThumbWorker();
    if (!wkr) {
      const engine = getEngine(mode);
      return Promise.resolve(engine(input, config as never));
    }
    const id = ++this.thumbSeq;
    return new Promise<ImageData>((resolve) => {
      this.thumbPending.set(id, resolve);
      const copy = new Uint8ClampedArray(input.data);
      wkr.postMessage({ id, mode, config, width: input.width, height: input.height, data: copy.buffer as ArrayBuffer }, [copy.buffer as ArrayBuffer]);
    });
  }

  private async thumbInput(src: ImageBitmap): Promise<ImageData> {
    const side = 96;
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext('2d')!;
    const s = Math.min(src.width, src.height);
    ctx.drawImage(src, (src.width - s) / 2, (src.height - s) / 2, s, s, 0, 0, side, side);
    return ctx.getImageData(0, 0, side, side);
  }

  /** Render one 96x96 thumbnail per preset in the (thumb) worker, progressively. */
  private async refreshThumbnails() {
    const gen = ++this.thumbGen;
    const src = this.previewBitmap();
    if (!src) return;
    this.thumbMap.set(new Map());
    const input = await this.thumbInput(src);
    const next = new Map<string, string>();
    for (const preset of PRESETS) {
      if (gen !== this.thumbGen) return;
      const { mode, config } = this.configForPreset(preset);
      try {
        const result = await this.runThumbEngine(mode, config, input);
        if (gen !== this.thumbGen) return;
        const canvas = document.createElement('canvas');
        canvas.width = result.width;
        canvas.height = result.height;
        canvas.getContext('2d')!.putImageData(result, 0, 0);
        next.set(preset.id, canvas.toDataURL('image/jpeg', 0.7));
        this.thumbMap.set(new Map(next));
      } catch {
        /* single preset failed; keep browsing others */
      }
    }
  }

  /** Bundled default sample: procedural gradient + grid so sliders are testable immediately. */
  async ensureSample() {
    if (this.originalBitmap()) return;
    try {
      const w = 800;
      const h = 800;
      const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      if (!canvas) return;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      // diagonal bands
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#ffe08a');
      grad.addColorStop(0.5, '#ff8ab5');
      grad.addColorStop(1, '#3d5588');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // circles + text blocks for halftone texture
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const r = 12 + ((x + y) % 4) * 10;
          ctx.beginPath();
          ctx.arc(60 + x * 95, 60 + y * 95, r, 0, Math.PI * 2);
          ctx.fillStyle = (x + y) % 2 === 0 ? '#0f0f0f' : '#ffffff';
          ctx.fill();
        }
      }
      ctx.fillStyle = '#101010';
      ctx.font = 'bold 64px system-ui';
      ctx.fillText('OFFSET', 36, 740);
      const bitmap = await createImageBitmap(canvas);
      await this.loadImageBitmap(bitmap, 'sample — procedural studio test');
    } catch {
      this.statusMessage.set('Sample image unavailable in this browser.');
    }
  }

  async capBitmap(bitmap: ImageBitmap, maxDim: number): Promise<ImageBitmap> {
    if (Math.max(bitmap.width, bitmap.height) <= maxDim) return bitmap;
    const scale = maxDim / Math.max(bitmap.width, bitmap.height);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0, w, h);
    return createImageBitmap(canvas);
  }

  // ---- rendering ----
  private scheduleRender() {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      void this.renderPreview();
    }, DEBOUNCE_MS);
  }

  private getWorker(): Worker | null {
    if (this.worker) return this.worker;
    try {
      if (typeof Worker === 'undefined') return null;
      this.worker = new Worker(new URL('../workers/processor.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev: MessageEvent) => {
        const data = ev.data as { id: number; width: number; height: number; data: ArrayBuffer };
        if (data.id !== this.pendingId || !this.pendingResultResolve) return;
        const resolve = this.pendingResultResolve;
        const reject = this.pendingResultReject;
        this.pendingResultResolve = null;
        this.pendingResultReject = null;
        try {
          const img = new ImageData(new Uint8ClampedArray(data.data), data.width, data.height);
          resolve(img);
        } catch (e) {
          reject?.(e);
        }
      };
      this.worker.onerror = () => {
        // fall back to main thread on next render
        try { this.worker?.terminate(); } catch { /* noop */ }
        this.worker = null;
      };
    } catch {
      this.worker = null;
    }
    return this.worker;
  }

  private previewGen = 0;
  private previewRunning = false;
  private previewDirty = false;

  async renderPreview(): Promise<void> {
    if (this.previewRunning) {
      this.previewDirty = true;
      return;
    }
    this.previewRunning = true;
    try {
      do {
        this.previewDirty = false;
        await this.renderPreviewOnce();
      } while (this.previewDirty);
    } finally {
      this.previewRunning = false;
    }
  }

  private async renderPreviewOnce(): Promise<void> {
    const src = this.previewBitmap();
    if (!src) return;
    const gen = ++this.previewGen;
    const mode = this.activeMode();
    const config = this.activeConfig();

    const imageData =
      src === this.cachedPreview && this.cachedPreviewData
        ? this.cachedPreviewData
        : await this.bitmapToImageData(src);
    this.cachedPreview = src;
    this.cachedPreviewData = imageData;
    this.isProcessing.set(true);
    try {
      const result = await this.runEngine(mode, config, imageData);
      if (gen !== this.previewGen) return; // superseded: drop stale frame
      const bitmap = await this.imageDataToBitmap(result);
      if (gen !== this.previewGen) return;
      this.resultBitmap.set(bitmap);
    } catch {
      if (gen === this.previewGen) this.statusMessage.set('Render failed.');
    } finally {
      if (gen === this.previewGen) this.isProcessing.set(false);
    }
  }

  private async runEngine(mode: FilterMode, config: AdjustConfig | HalftoneConfig | RisographConfig | GrainConfig | DitherConfig | XeroxConfig | AsciiConfig | ChromaticConfig | GlassConfig | EngravingConfig | GravureConfig, input: ImageData): Promise<ImageData> {
    const worker = this.getWorker();
    if (!worker) {
      const engine = getEngine(mode);
      return engine(input, config as never);
    }
    // Queue behind the in-flight job instead of blocking the UI thread.
    while (this.engineBusy) {
      await new Promise((r) => setTimeout(r, 4));
    }
    this.engineBusy = true;
    const id = ++this.requestId;
    this.pendingId = id;
    try {
    return await new Promise<ImageData>((resolve, reject) => {
      this.pendingResultResolve = resolve;
      this.pendingResultReject = reject;
      const copy = new Uint8ClampedArray(input.data);
      worker.postMessage(
        { id, mode, config, width: input.width, height: input.height, data: copy.buffer as ArrayBuffer },
        [copy.buffer as ArrayBuffer],
      );
      // Timeout fallback: if worker never answers, run on main thread.
      setTimeout(() => {
        if (this.pendingResultResolve === resolve) {
          this.pendingResultResolve = null;
          this.pendingResultReject = null;
          this.pendingId = 0;
          const engine = getEngine(mode);
          try {
            resolve(engine(input, config as never));
          } catch (e) {
            reject(e);
          }
        }
      }, 30000);
    });
    } finally {
      this.engineBusy = false;
    }
  }

  private async bitmapToImageData(bitmap: ImageBitmap): Promise<ImageData> {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  }

  private async imageDataToBitmap(imageData: ImageData): Promise<ImageBitmap> {
    try {
      return await createImageBitmap(imageData);
    } catch {
      const canvas = document.createElement('canvas');
      canvas.width = imageData.width;
      canvas.height = imageData.height;
      const ctx = canvas.getContext('2d')!;
      ctx.putImageData(imageData, 0, 0);
      return createImageBitmap(canvas);
    }
  }

  // ---- export / clipboard (full resolution) ----
  async exportImage(format: 'png' | 'jpg'): Promise<void> {
    const src = this.originalBitmap();
    if (!src) {
      this.statusMessage.set('Upload an image first.');
      toast.error('No image to download', { description: 'Upload or paste an image first.', duration: 2800 });
      return;
    }
    if (this.isProcessing()) {
      this.statusMessage.set('Wait for the current filter to finish.');
      toast.error('Busy', { description: 'Wait for the filter, then download.', duration: 2800 });
      return;
    }
    this.statusMessage.set(`Rendering full-res ${format.toUpperCase()}…`);
    this.isProcessing.set(true);
    try {
      const mode = this.activeMode();
      const config = this.activeConfig();
      const input = await this.bitmapToImageData(src);
      const result = await this.runEngine(mode, config, input);
      const bitmap = await this.imageDataToBitmap(result);
      const blob = await this.bitmapToBlob(bitmap, format === 'jpg' ? 'image/jpeg' : 'image/png');
      if (!blob) {
        this.statusMessage.set('Export failed: canvas.toBlob returned null.');
        toast.error('Download failed', { description: 'The browser could not create the file.', duration: 2800 });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `offset-${mode}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      this.statusMessage.set(`Saved offset-${mode}.${format} (${bitmap.width}×${bitmap.height})`);
      toast.success(`Downloaded ${format.toUpperCase()}`, { description: `offset-${mode}.${format} · ${bitmap.width}×${bitmap.height}`, duration: 2800 });
    } finally {
      this.isProcessing.set(false);
    }
  }

  async copyImage(): Promise<void> {
    const displayed = this.showOriginal() ? this.previewBitmap() : (this.resultBitmap() ?? this.previewBitmap());
    const src = this.originalBitmap();
    if (!src || !displayed) {
      this.statusMessage.set('Nothing to copy yet.');
      toast.error('Nothing to copy', { duration: 2800 });
      return;
    }
    if (this.isProcessing()) {
      this.statusMessage.set('Wait for the current filter to finish.');
      toast.error('Busy', { description: 'Wait for the filter, then copy.', duration: 2800 });
      return;
    }
    this.isProcessing.set(true);
    try {
      // Render full-res for clipboard fidelity
      const mode = this.activeMode();
      const config = this.activeConfig();
      const input = await this.bitmapToImageData(src);
      const result = await this.runEngine(mode, config, input);
      const bitmap = await this.imageDataToBitmap(result);
      const blob = await this.bitmapToBlob(bitmap, 'image/png');
      if (!blob) throw new Error('toBlob null');
      if (!('ClipboardItem' in window) || !navigator.clipboard?.write) {
        this.statusMessage.set('Clipboard image copy not supported here — use Download PNG.');
        toast.error('Copy not supported', { description: 'Use Download PNG instead.', duration: 2800 });
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      this.statusMessage.set('Copied PNG to clipboard.');
      toast.success('Copied to clipboard', { description: `PNG · ${bitmap.width}×${bitmap.height}`, duration: 2800 });
    } catch {
      this.statusMessage.set('Clipboard copy failed — use Download PNG.');
      toast.error('Copy failed', { description: 'Use Download PNG instead.', duration: 2800 });
    } finally {
      this.isProcessing.set(false);
    }
  }

  private async bitmapToBlob(bitmap: ImageBitmap, mime: string): Promise<Blob | null> {
    try {
      if (typeof OffscreenCanvas !== 'undefined' && typeof (bitmap as unknown as { transferToImageBitmap: () => void }).transferToImageBitmap === 'function') {
        // prefer canvas for broad compat
      }
    } catch { /* noop */ }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0);
    return new Promise((resolve) => canvas.toBlob(resolve, mime, 0.95));
  }

  /** Hook for component to request an immediate render (e.g. after load). */
  requestRender() {
    untracked(() => this.scheduleRender());
  }
}

interface Snapshot {
  original: ImageBitmap | null;
  fileName: string;
  mode: FilterMode;
  halftone: HalftoneConfig;
  risograph: RisographConfig;
  grain: GrainConfig;
  dither: DitherConfig;
  xerox: XeroxConfig;
  ascii: AsciiConfig;
  chromatic: ChromaticConfig;
  adjust: AdjustConfig;
  glass: GlassConfig;
  engraving: EngravingConfig;
  gravure: GravureConfig;
  presetName: string;
}

const PAPERS = ['#f7f4ec', '#fff8e7', '#ffffff', '#e8e6df', '#1a1714'];

function ri(min: number, max: number, step = 1): number {
  return Math.round((min + Math.random() * (max - min)) / step) * step;
}
function rf(min: number, max: number): number {
  return Math.round((min + Math.random() * (max - min)) * 100) / 100;
}
function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
function maybe(p: number): boolean {
  return Math.random() < p;
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
