import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ScrollArea, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from '@ui-sdk/angular/scroll-area';
import { Separator } from '@ui-sdk/angular/separator';
import { EditorStore } from '../../../../core/state/editor.store';
import { PRESETS } from '../../../../core/presets/presets.data';
import { FilterMode } from '../../../../core/models/filter.models';

const MODE_ORDER: Array<{ mode: FilterMode; label: string }> = [
  { mode: 'adjust', label: 'Adjust' },
  { mode: 'grain', label: 'Grain' },
  { mode: 'risograph', label: 'Riso' },
  { mode: 'halftone', label: 'Halftone' },
  { mode: 'xerox', label: 'Xerox' },
  { mode: 'ascii', label: 'ASCII' },
  { mode: 'chromatic', label: 'Chroma' },
  { mode: 'glass', label: 'Glass' },
  { mode: 'engraving', label: 'Engrave' },
  { mode: 'gravure', label: 'Gravure' },
  { mode: 'dither', label: 'Dither' },
];

/** Single-file preset list grouped by filter; lives in the right-side panel. */
@Component({
  selector: 'app-preset-bar',
  standalone: true,
  imports: [CommonModule, ScrollArea, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport, Separator],
  template: `
    <section class="bar" aria-label="Presets">
      <h3>Templates</h3>
      <input
        class="search"
        type="search"
        [value]="query()"
        (input)="query.set($any($event.target).value)"
        placeholder="Search templates…"
        aria-label="Search templates"
      />
      <div uiScrollArea class="scroll">
        <div *uiScrollAreaViewport role="region" aria-label="Filter templates" class="viewport">
          <div *uiScrollAreaContent class="scroll-content">
            @for (g of groups(); track g.mode; let gi = $index) {
              @if (gi > 0) { <div uiSeparator orientation="horizontal" class="sep"></div> }
              <div class="group" [class.active]="store.activeMode() === g.mode">
                <h4>{{ g.label }} <span>{{ g.presets.length }}</span></h4>
                <div class="grid">
                  @for (p of g.presets; track p.id) {
                    <button
                      type="button"
                      class="card" [class.active]="store.activePresetName() === p.name" [class.dim]="!!query() && store.activePresetName() && store.activePresetName() !== p.name"
                      (click)="store.applyPreset(p)"
                      [attr.aria-label]="'Apply preset ' + p.name"
                      [title]="p.description"
                    >
                      @if (store.thumbUrl(p.id); as url) {
                        <img class="thumb" [src]="url" alt="" loading="lazy" />
                      } @else {
                        <span class="thumb thumb-empty" aria-hidden="true"></span>
                      }
                      <span class="name">{{ p.name }}</span>
                      <span class="desc">{{ p.description }}</span>
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </div>
        <div uiScrollAreaScrollbar orientation="vertical" class="scrollbar">
          <div uiScrollAreaThumb class="thumb"></div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .bar { display: flex; flex-direction: column; gap: 12px; min-height: 0; height: 100%; }
    .scroll { position: relative; display: flex; flex: 1; min-height: 0; height: 100%; }
    .viewport { flex: 1; min-height: 0; height: 100%; overflow: hidden; }
    .scroll-content { display: flex; flex-direction: column; gap: 14px; padding-right: 10px; }
    .scrollbar { width: 8px; margin-left: 6px; }
    .thumb { background: #3a3a40; border-radius: 999px; }
    .sep { background: #2a2a2f; height: 1px; }
    h3 { margin: 0; font-size: 13px; letter-spacing: 0.04em; text-transform: uppercase; color: #c9c6d4; }
    .search { width: 100%; box-sizing: border-box; font: inherit; font-size: 13px; color: #ececf1; background: #1e1e22; border: 1px solid #333338; border-radius: 9px; padding: 8px 10px; outline: none; }
    .search:focus { border-color: #f5f5f4; }
    .search::placeholder { color: #9a97a3; }
    .empty { margin: 0; font-size: 12px; color: #9a97a3; padding: 6px 2px; }
    .group { display: flex; flex-direction: column; gap: 8px; }
    h4 { margin: 0; font-size: 12px; letter-spacing: 0.03em; color: #9a97a3; display: flex; justify-content: space-between; align-items: center; }
    h4 span { font-size: 10px; background: #232328; border: 1px solid #333338; border-radius: 999px; padding: 1px 7px; }
    .group.active h4 { color: #f5f5f4; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .card {
      text-align: left; border: 1px solid #333338; border-radius: 10px; background: #1e1e22; color: #ececf1;
      padding: 10px; cursor: pointer; display: flex; flex-direction: column; gap: 3px; min-width: 0; overflow-wrap: anywhere;
    }
    .card:hover { border-color: #f5f5f4; background: #232328; }
    .card.active { border: 2px solid #f5f5f4; background: #2a2a30; }
    .card.dim { opacity: 0.6; }
    .thumb { width: 100%; height: 56px; object-fit: cover; border-radius: 6px; display: block; }
    .thumb-empty { background: repeating-conic-gradient(#2f2f35 0% 25%, #232328 0% 50%) 50% / 12px 12px; }
    .name { font-size: 13px; font-weight: 650; }
    .desc { font-size: 11px; color: #9a97a3; line-height: 1.35; }
  `],
})
export class PresetBarComponent {
  protected readonly store = inject(EditorStore);
  protected readonly query = signal('');
  protected readonly groups = computed(() => {
    const q = this.query().trim().toLowerCase();
    return MODE_ORDER.map(({ mode, label }) => ({
      mode,
      label,
      presets: PRESETS.filter((p) => {
        if (p.mode !== mode) return false;
        if (!q) return true;
        return `${p.name} ${p.description} ${p.id} ${label}`.toLowerCase().includes(q);
      }),
    })).filter((g) => g.presets.length > 0);
  });
}
