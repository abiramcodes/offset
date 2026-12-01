import { Component, ElementRef, inject, signal, computed, effect, untracked, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Button } from '@ui-sdk/angular/button';
import { ImageCropper, ImageCropperGrid, ImageCropperHandle, ImageCropperImage, ImageCropperSelection, ImageCropperViewport, type ImageCrop } from '@ui-sdk/angular/image-cropper';
import { cropImage } from '@ui-sdk/angular/image';
import { toast } from '@ui-sdk/angular/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/angular/tooltip';
import { useShortcut } from '@ui-sdk/angular/shortcuts';
import { EditorStore } from '../../../../core/state/editor.store';

/** Single-file canvas stage: big preview, native-size fit, hold-to-compare. */
@Component({
  selector: 'app-canvas-stage',
  standalone: true,
  imports: [CommonModule, Button, ImageCropper, ImageCropperGrid, ImageCropperHandle, ImageCropperImage, ImageCropperSelection, ImageCropperViewport, Tooltip, TooltipContent, TooltipTrigger],
  template: `
    <section class="stage">
      <div class="toolbar">
        <div class="zoom-group">
          <ng-container uiTooltip>
            <button uiButton uiTooltipTrigger type="button" class="mini" (click)="zoomOut()" aria-label="Zoom out">−</button>
            <div *uiTooltipContent>Zoom out</div>
          </ng-container>
          <span class="zoom-val">{{ percent() }}%</span>
          <ng-container uiTooltip>
            <button uiButton uiTooltipTrigger type="button" class="mini" (click)="zoomIn()" aria-label="Zoom in">+</button>
            <div *uiTooltipContent>Zoom in</div>
          </ng-container>
          <ng-container uiTooltip>
            <button uiButton uiTooltipTrigger type="button" class="mini" (click)="fit()" aria-label="Fit to view">Fit</button>
            <div *uiTooltipContent>Fit to view</div>
          </ng-container>
          <ng-container uiTooltip>
            <button uiButton uiTooltipTrigger type="button" class="mini" (click)="oneToOne()" aria-label="Actual pixels">1:1</button>
            <div *uiTooltipContent>Actual pixels</div>
          </ng-container>
        </div>
        <ng-container uiTooltip>
          <button
            uiButton
            uiTooltipTrigger
            type="button"
            class="mini"
            [class.active]="holding()"
            (pointerdown)="onHoldStart($event)"
            (pointerup)="onHoldEnd()"
            (pointerleave)="onHoldEnd()"
            aria-label="Hold to compare original"
          >
            Hold: before
          </button>
          <div *uiTooltipContent>Hold to compare (Space)</div>
        </ng-container>
        <ng-container uiTooltip>
          <button uiButton uiTooltipTrigger type="button" class="mini" (click)="store.undoImage()" [disabled]="!store.canUndo() || store.isProcessing() || cropping()" aria-label="Undo (Ctrl+Z)">Undo</button>
          <div *uiTooltipContent>Undo (Ctrl+Z)</div>
        </ng-container>
        <ng-container uiTooltip>
          <button uiButton uiTooltipTrigger type="button" class="mini" (click)="store.redoImage()" [disabled]="!store.canRedo() || store.isProcessing() || cropping()" aria-label="Redo (Ctrl+Shift+Z)">Redo</button>
          <div *uiTooltipContent>Redo (Ctrl+Shift+Z)</div>
        </ng-container>
        <ng-container uiTooltip>
          <button uiButton uiTooltipTrigger type="button" class="mini" [class.active]="cropping()" (click)="toggleCrop()" [disabled]="!store.originalBitmap()" aria-label="Crop image">Crop</button>
          <div *uiTooltipContent>Crop image</div>
        </ng-container>
        @if (store.dimensions().w) { <span class="dims">{{ store.dimensions().w }}×{{ store.dimensions().h }}</span> }
      </div>

      <div class="cropbar" [hidden]="!cropping()">
          <div class="ratios">
            @for (r of ratios; track r.value) {
              <button type="button" class="mini" [class.active]="aspect() === r.value" (click)="aspect.set(r.value)">{{ r.label }}</button>
            }
          </div>
          <div class="crop-actions">
            <button uiButton type="button" class="mini" (click)="cancelCrop()">Cancel</button>
            <button uiButton type="button" class="mini primary" (click)="applyCrop()" [disabled]="!crop()">Apply crop</button>
          </div>
        </div>
        @if (cropSrc()) {
          <div uiImageCropper [(crop)]="crop" [src]="cropSrc()!" [aspectRatio]="aspectRatio()" aria-label="Crop image" class="cropper">
            <div *uiImageCropperViewport class="crop-viewport">
              <img uiImageCropperImage alt="Original to crop" />
              <div uiImageCropperSelection class="crop-selection">
                <div uiImageCropperGrid class="crop-grid"></div>
              </div>
              @for (position of handles; track position) {
                <div uiImageCropperHandle [position]="position" class="crop-handle"></div>
              }
            </div>
          </div>
        } @else {
          <p class="hint" [hidden]="!cropping()">Preparing crop…</p>
        }
      <div #viewport class="viewport" [hidden]="cropping()" (wheel)="onWheel($event)" (pointerdown)="onPointerDown($event)" (pointermove)="onPointerMove($event)" (pointerup)="onPointerUp()">
        @if (!store.resultBitmap() && !store.previewBitmap()) {
          <div class="empty">
            <strong>No image yet</strong>
            <span>Upload or paste (Ctrl+V) — sample loads automatically.</span>
          </div>
        } @else {
          <div class="wipe-wrap" [hidden]="!showingOriginal()" (pointerdown)="onWipeDown($event)" (pointermove)="onWipeMove($event)" (pointerup)="onWipeUp()" (pointercancel)="onWipeUp()" aria-label="Before after wipe">
            <canvas #wipeProc class="canvas wipe-base" aria-label="Processed canvas"></canvas>
            <canvas #wipeOrig class="canvas wipe-top" [style.clip-path]="'inset(0 ' + (100 - splitPosition()) + '% 0 0)'" aria-label="Original canvas"></canvas>
            <div class="wipe-line" [style.left.%]="splitPosition()"><span class="wipe-knob">◂▸</span></div>
            <span class="tag">BEFORE</span>
            <span class="tag right">AFTER</span>
          </div>
          <canvas #canvas class="canvas" [hidden]="showingOriginal()" aria-label="Preview canvas"></canvas>
          @if (!showingOriginal()) { <span class="tag">AFTER</span> }
          @if (store.isProcessing()) {
            <div class="loader-overlay" aria-label="Applying filter" role="status">
              <span class="loader-pill">Applying filter…</span>
            </div>
          }
        }
      </div>
    </section>
  `,
  styles: [`
    .stage { display: flex; flex-direction: column; gap: 10px; height: 100%; min-height: 0; flex: 1; }
    .toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .zoom-group { display: flex; gap: 6px; align-items: center; }
    .mini { font: inherit; font-size: 12px; padding: 6px 10px; border-radius: 8px; border: 1px solid #333338; background: #1e1e22; color: #ececf1; cursor: pointer; }
    .mini.active { background: #f5f5f4; color: #111114; border-color: #f5f5f4; }
    .zoom-val { font-size: 12px; min-width: 46px; text-align: center; color: #c9c6d4; }
    .loader-overlay { position: absolute; inset: 0; display: flex; justify-content: flex-end; align-items: flex-start; padding: 12px; pointer-events: none; z-index: 2; }
    .loader-pill { background: rgba(20,20,22,0.88); border: 1px solid #3a3a40; border-radius: 999px; padding: 8px 16px; font-size: 13px; color: #ececf1; }
    .dims { margin-left: auto; font-size: 12px; color: #9a97a3; }
    .viewport {
      position: relative; flex: 1; min-height: 300px; height: 100%;
      border: 1px solid #2a2a2f; border-radius: 14px; overflow: auto;
      background: #121214;
      background-image: radial-gradient(circle, #242428 1px, transparent 1px);
      background-size: 22px 22px;
      display: grid; place-items: center; padding: 24px; cursor: grab;
    }
    .viewport:active { cursor: grabbing; }
    .canvas { display: block; box-shadow: 0 12px 48px rgba(0,0,0,0.55); background: repeating-conic-gradient(#cfcfcf 0% 25%, #f4f4f4 0% 50%) 50% / 16px 16px; }
    .empty { text-align: center; display: flex; flex-direction: column; gap: 4px; }
    .empty strong { font-size: 15px; }
    .empty span { font-size: 13px; color: #9a97a3; }
    .tag { position: absolute; top: 12px; left: 12px; font-size: 11px; letter-spacing: 0.08em; background: rgba(14,14,16,0.85); border: 1px solid #3a3a40; color: #ececf1; padding: 3px 9px; border-radius: 999px; }
    .cropbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: space-between; }
    .ratios { display: flex; gap: 6px; flex-wrap: wrap; }
    .crop-actions { display: flex; gap: 6px; }
    .mini.primary { background: #f5f5f4; color: #111114; border-color: #f5f5f4; font-weight: 650; }
    .cropper { display: block; flex: 1; min-height: 0; width: 100%; max-width: none; border: 1px solid #2a2a2f; border-radius: 14px; overflow: hidden; background: #121214; }
    .crop-viewport { position: relative; overflow: hidden; width: 100%; height: 100%; min-height: 300px; background: #0a0a0c; }
    .crop-selection { position: absolute; border: 2px solid #f5f5f4; box-shadow: 0 0 0 9999px rgba(0,0,0,0.55); cursor: move; }
    .crop-grid { position: absolute; inset: 0; display: none; background: repeating-linear-gradient(to right, transparent 0, transparent calc(33.33% - 1px), rgba(255,255,255,0.35) calc(33.33% - 1px), rgba(255,255,255,0.35) 33.33%, transparent 33.33%, transparent 66.66%, rgba(255,255,255,0.35) 66.66%, rgba(255,255,255,0.35) calc(66.66% + 1px), transparent calc(66.66% + 1px)), repeating-linear-gradient(to bottom, transparent 0, transparent calc(33.33% - 1px), rgba(255,255,255,0.35) calc(33.33% - 1px), rgba(255,255,255,0.35) 33.33%, transparent 33.33%, transparent 66.66%, rgba(255,255,255,0.35) 66.66%, rgba(255,255,255,0.35) calc(66.66% + 1px), transparent calc(66.66% + 1px)); }
    [data-dragging="true"] .crop-grid { display: block; }
    .crop-handle:active { cursor: grabbing; background: #c9c6d4; }
    .crop-handle { width: 24px; height: 24px; border-radius: 50%; background: #f5f5f4; border: 2px solid #111114; translate: -50% -50%; cursor: grab; }
    .hint { margin: 0; font-size: 12px; color: #6b6459; }
    .wipe-wrap { position: relative; line-height: 0; cursor: ew-resize; touch-action: none; }
    .wipe-base { display: block; }
    .wipe-top { position: absolute; inset: 0; }
    .wipe-line { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: #f5f5f4; }
    .wipe-knob { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); background: #f5f5f4; color: #111114; border-radius: 999px; padding: 2px 8px; font-size: 11px; line-height: 1.4; }
    .tag.right { position: absolute; left: auto; right: 12px; }
    [hidden] { display: none !important; }
  `],
})
export class CanvasStageComponent {
  protected readonly store = inject(EditorStore);
  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  readonly viewportRef = viewChild<ElementRef<HTMLDivElement>>('viewport');
  readonly wipeOrigRef = viewChild<ElementRef<HTMLCanvasElement>>('wipeOrig');
  readonly wipeProcRef = viewChild<ElementRef<HTMLCanvasElement>>('wipeProc');
  protected readonly splitPosition = signal(50);
  private wiping = false;

  protected readonly zoom = signal(1);
  protected readonly percent = computed(() => Math.round(this.zoom() * 100));
  protected readonly holding = signal(false);
  protected readonly showingOriginal = computed(() => this.store.showOriginal() || this.holding());
  protected readonly cropping = signal(false);
  protected readonly cropSrc = signal<string | undefined>(undefined);
  protected readonly crop = signal<ImageCrop | undefined>(undefined);
  protected readonly aspect = signal<string>('free');
  protected readonly ratios = [
    { value: 'free', label: 'Free', ratio: undefined as number | undefined },
    { value: 'square', label: '1:1', ratio: 1 },
    { value: 'landscape', label: '4:3', ratio: 4 / 3 },
    { value: 'wide', label: '16:9', ratio: 16 / 9 },
  ];
  protected readonly handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
  protected readonly aspectRatio = computed(() => this.ratios.find((r) => r.value === this.aspect())?.ratio);
  private cropUrl: string | null = null;
  private cropToken = 0;
  private cropSource: ImageBitmap | null = null;

  private panning = false;
  private startX = 0;
  private startY = 0;
  private atFit = true;
  private lastNativeKey = '';
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    useShortcut('mod+z', () => { if (!this.cropping() && this.store.canUndo()) void this.store.undoImage(); });
    useShortcut('mod+shift+z', () => { if (!this.cropping() && this.store.canRedo()) void this.store.redoImage(); });
    useShortcut('mod+y', () => { if (!this.cropping() && this.store.canRedo()) void this.store.redoImage(); });
    effect(() => {
      // Redraw on image / visibility / zoom changes. New images auto-fit.
      this.store.resultBitmap();
      this.store.previewBitmap();
      this.store.showOriginal();
      this.holding();
      this.zoom();
      this.drawWithAutoFit();
    });
    effect(() => {
      const bmp = this.store.originalBitmap();
      if (this.cropping() && this.cropSource && bmp !== this.cropSource) this.cancelCrop();
    });
  }

  ngAfterViewInit() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const vp = this.viewportRef()?.nativeElement;
    if (vp && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.atFit && this.currentBitmap()) this.fit();
        else this.draw();
      });
      this.resizeObserver.observe(vp);
    }
  }
  ngOnDestroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.resizeObserver?.disconnect();
    this.cropToken++;
    this.revokeCropUrl();
  }

  private readonly onKeyDown = (ev: KeyboardEvent) => {
    const tag = (ev.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (ev.code === 'Space') {
      ev.preventDefault(); // stop page scroll + focused-button activation
      this.holding.set(true);
    }
  };
  private readonly onKeyUp = (ev: KeyboardEvent) => {
    if (ev.code === 'Space') this.holding.set(false);
  };

  onHoldStart(ev: PointerEvent) {
    ev.preventDefault();
    this.holding.set(true);
  }
  onHoldEnd() { this.holding.set(false); }

  zoomIn() { this.atFit = false; this.setZoom(this.zoom() * 1.25); }
  zoomOut() { this.atFit = false; this.setZoom(this.zoom() / 1.25); }
  fit() { this.atFit = true; this.setZoom(this.computeFit()); this.draw(); }
  oneToOne() { this.atFit = false; this.setZoom(1); }

  private setZoom(z: number) {
    const clamped = Math.max(0.05, Math.min(8, z));
    this.zoom.set(clamped);
  }

  private currentBitmap(): ImageBitmap | null {
    const showOrig = this.store.showOriginal() || this.holding();
    return showOrig ? this.store.previewBitmap() : (this.store.resultBitmap() ?? this.store.previewBitmap());
  }

  /** Fit = shrink to viewport, but never upscale: small images stay at native size. */
  private computeFit(): number {
    const bmp = this.currentBitmap();
    const vp = this.viewportRef()?.nativeElement;
    if (!bmp || !vp) return 1;
    const pad = 48;
    const availW = Math.max(80, vp.clientWidth - pad);
    const availH = Math.max(80, vp.clientHeight - pad);
    const fit = Math.min(availW / bmp.width, availH / bmp.height);
    return Math.min(1, fit) || 1;
  }

  async toggleCrop() {
    if (this.cropping()) { this.cancelCrop(); return; }
    const src = this.store.originalBitmap();
    if (!src) { toast.error('No image to crop', { duration: 2800 }); return; }
    const token = ++this.cropToken;
    this.cropSource = src;
    this.crop.set(undefined);
    this.aspect.set('free');
    this.cropping.set(true);
    try {
      const url = await bitmapToUrl(src);
      // Cancelled (or superseded) while preparing: drop the late URL.
      if (token !== this.cropToken || !this.cropping()) { try { URL.revokeObjectURL(url); } catch { /* noop */ } return; }
      this.revokeCropUrl();
      this.cropUrl = url;
      this.cropSrc.set(url);
    } catch {
      if (token === this.cropToken) this.cropping.set(false);
      toast.error('Could not prepare cropper', { duration: 2800 });
    }
  }
  cancelCrop() {
    this.cropToken++;
    this.cropSource = null;
    this.cropping.set(false);
    this.crop.set(undefined);
    this.cropSrc.set(undefined);
    this.revokeCropUrl();
    // Canvas persists across modes now; redraw defensively for the reveal.
    queueMicrotask(() => this.draw());
  }
  async applyCrop() {
    const c = this.crop();
    const src = this.store.originalBitmap();
    if (!c || !src) { toast.error('Nothing to apply', { duration: 2800 }); return; }
    try {
      const file = await cropImage(src, c, { type: 'image/png' });
      const bmp = await createImageBitmap(file);
      await this.store.loadImageBitmap(bmp, 'cropped image');
      this.cancelCrop();
    } catch {
      toast.error('Crop failed', { duration: 2800 });
    }
  }
  private revokeCropUrl() {
    if (this.cropUrl) { try { URL.revokeObjectURL(this.cropUrl); } catch { /* noop */ } this.cropUrl = null; }
  }

  private drawWipe() {
    const orig = this.wipeOrigRef()?.nativeElement;
    const proc = this.wipeProcRef()?.nativeElement;
    if (!orig || !proc) return;
    const before = this.store.previewBitmap();
    const after = this.store.resultBitmap() ?? this.store.previewBitmap();
    if (!before || !after) return;
    const z = this.zoom();
    paintCanvas(proc, after, z);
    paintCanvas(orig, before, z);
  }

  onWipeDown(ev: PointerEvent) {
    ev.preventDefault();
    this.wiping = true;
    (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId);
    this.updateSplit(ev);
  }
  onWipeMove(ev: PointerEvent) {
    if (!this.wiping) return;
    this.updateSplit(ev);
  }
  onWipeUp() {
    this.wiping = false;
  }
  private updateSplit(ev: PointerEvent) {
    const wrap = (ev.target as HTMLElement).closest('.wipe-wrap') as HTMLElement | null;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((ev.clientX - rect.left) / rect.width) * 100;
    this.splitPosition.set(Math.max(0, Math.min(100, pct)));
  }

  private drawWithAutoFit() {
    const bmp = this.currentBitmap();
    if (!bmp) { this.draw(); return; }
    const key = `${bmp.width}x${bmp.height}`;
    if (key !== this.lastNativeKey) {
      this.lastNativeKey = key;
      // New image: jump to fit without triggering effect loop.
      untracked(() => {
        this.atFit = true;
        this.setZoom(this.computeFit());
      });
    } else if (this.atFit) {
      untracked(() => this.setZoom(this.computeFit()));
    }
    this.draw();
  }

  onWheel(ev: WheelEvent) {
    if (ev.ctrlKey || ev.metaKey) {
      ev.preventDefault();
      this.atFit = false;
      this.setZoom(this.zoom() * (ev.deltaY < 0 ? 1.12 : 0.89));
    }
  }
  onPointerDown(ev: PointerEvent) {
    this.panning = true;
    this.startX = ev.clientX;
    this.startY = ev.clientY;
  }
  onPointerMove(ev: PointerEvent) {
    if (!this.panning) return;
    const vp = (ev.target as HTMLElement).closest('.viewport') as HTMLElement | null;
    if (vp) {
      vp.scrollLeft -= ev.clientX - this.startX;
      vp.scrollTop -= ev.clientY - this.startY;
      this.startX = ev.clientX;
      this.startY = ev.clientY;
    }
  }
  onPointerUp() { this.panning = false; }

  private draw() {
    if (this.showingOriginal()) { this.drawWipe(); return; }
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    const showOrig = false;

    const bitmap = showOrig ? this.store.previewBitmap() : (this.store.resultBitmap() ?? this.store.previewBitmap());
    if (!bitmap) {
      canvas.width = 0; canvas.height = 0;
      return;
    }
    const z = this.zoom();
    // Only resize when dimensions change: resetting dimensions clears + reallocs.
    if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
    }
    canvas.style.width = `${Math.round(bitmap.width * z)}px`;
    canvas.style.height = `${Math.round(bitmap.height * z)}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = z >= 1;
    ctx.drawImage(bitmap, 0, 0);
  }
}

async function bitmapToUrl(bitmap: ImageBitmap): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('toBlob null');
  return URL.createObjectURL(blob);
}

function paintCanvas(canvas: HTMLCanvasElement, bitmap: ImageBitmap, zoom: number) {
  if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
  }
  canvas.style.width = `${Math.round(bitmap.width * zoom)}px`;
  canvas.style.height = `${Math.round(bitmap.height * zoom)}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = zoom >= 1;
  ctx.drawImage(bitmap, 0, 0);
}
