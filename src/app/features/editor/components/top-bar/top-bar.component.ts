import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Button } from '@ui-sdk/angular/button';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@ui-sdk/angular/dialog';
import { Switch, SwitchThumb } from '@ui-sdk/angular/switch';
import { Field, FieldLabel } from '@ui-sdk/angular/field';
import { useShortcutHint } from '@ui-sdk/angular/shortcuts';
import { EditorStore } from '../../../../core/state/editor.store';
import { UrlStateService } from '../../../../core/services/url-state.service';

/** Single-file top bar: upload + export + copy. */
@Component({
  selector: 'app-top-bar',
  standalone: true,
  imports: [CommonModule, Button, Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger, Switch, SwitchThumb, Field, FieldLabel],
  template: `
    <header class="bar">
      <div class="brand">
        <svg class="mark" viewBox="0 0 64 64" aria-hidden="true" role="img">
          <rect width="64" height="64" rx="14" fill="#141416"/>
          <circle cx="14" cy="14" r="2.2" fill="#3D5588"/>
          <circle cx="26" cy="14" r="2.8" fill="#FF48B0"/>
          <circle cx="38" cy="14" r="3.4" fill="#3D5588"/>
          <circle cx="50" cy="14" r="4" fill="#FF48B0"/>
          <circle cx="14" cy="26" r="2.8" fill="#FF48B0"/>
          <circle cx="26" cy="26" r="3.4" fill="#3D5588"/>
          <circle cx="38" cy="26" r="4" fill="#FF48B0"/>
          <circle cx="50" cy="26" r="4.6" fill="#3D5588"/>
          <circle cx="14" cy="38" r="3.4" fill="#3D5588"/>
          <circle cx="26" cy="38" r="4" fill="#FF48B0"/>
          <circle cx="38" cy="38" r="4.6" fill="#3D5588"/>
          <circle cx="50" cy="38" r="5.2" fill="#FF48B0"/>
          <circle cx="14" cy="50" r="4" fill="#FF48B0"/>
          <circle cx="26" cy="50" r="4.6" fill="#3D5588"/>
          <circle cx="38" cy="50" r="5.2" fill="#FF48B0"/>
          <circle cx="50" cy="50" r="5.8" fill="#f7f4ec"/>
        </svg>
        <strong class="title">Offset</strong>
      </div>
      <div class="actions">
        <button uiButton type="button" class="btn primary" (click)="openPicker()">Upload</button>
        <input
          #fileInput
          type="file"
          accept="image/*"
          class="sr-only"
          (change)="onFile($any($event.target))"
        />
        <button uiButton type="button" class="btn" (click)="store.randomize()" title="Random filter for quick exploration" aria-label="Randomize filter">Random</button>
        <button uiButton type="button" class="btn" (click)="urlState.copyLink(store)" title="Copy a shareable link to this exact look" aria-label="Copy recipe link">Link</button>
        <button uiButton type="button" class="btn" (click)="store.exportImage('png')" [disabled]="store.isProcessing() || !store.originalBitmap()">PNG</button>
        <button uiButton type="button" class="btn" (click)="store.exportImage('jpg')" [disabled]="store.isProcessing() || !store.originalBitmap()">JPG</button>
        <button uiButton type="button" class="btn" (click)="store.copyImage()" [disabled]="store.isProcessing() || !store.originalBitmap()" aria-label="Copy image to clipboard">Copy</button>
        <ng-container uiDialog>
          <button uiButton uiDialogTrigger type="button" class="btn" aria-label="Shortcuts and export info">?</button>
          <div *uiDialogBackdrop class="dlg-backdrop"></div>
          <div *uiDialogContent class="dlg-panel" aria-label="Shortcuts and export">
            <h2 uiDialogTitle>Shortcuts &amp; export</h2>
            <p uiDialogDescription>Offset is 100% offline. Filters run in a Web Worker; export is full resolution.</p>
            <ul class="keys">
              <li><kbd>{{ undoHint.text() }}</kbd><span>Undo (image or filter)</span></li>
              <li><kbd>{{ redoHint.text() }}</kbd><span>Redo</span></li>
              <li><kbd>Ctrl+V</kbd><span>Paste image</span></li>
              <li><kbd>Space (hold)</kbd><span>Compare before/after</span></li>
              <li><kbd>Ctrl + scroll</kbd><span>Zoom</span></li>
            </ul>
            <div uiField>
              <div class="switch-row">
                <label uiFieldLabel>Remember filters on this device</label>
                <button uiSwitch [checked]="store.rememberFilters()" (checkedChange)="store.setRememberFilters($any($event))" aria-label="Remember filters">
                  <span uiSwitchThumb></span>
                </button>
              </div>
            </div>
            <p class="note">PNG/JPG export at original resolution. Copy writes PNG to clipboard. Settings save locally in this browser.</p>
            <button uiDialogClose class="btn primary">Close</button>
          </div>
        </ng-container>
      </div>
      <div class="meta">
        @if (store.statusMessage()) { <span class="status">{{ store.statusMessage() }}</span> }
      </div>
    </header>
  `,
  styles: [`
    .bar {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
      padding: 10px 14px; border-bottom: 1px solid #2a2a2f; background: #141416;
    }
    .brand { display: flex; align-items: center; gap: 8px; }
    .mark { width: 30px; height: 30px; display: block; border-radius: 8px; }
    .title { font-size: 18px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
    .actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .sr-only { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; pointer-events: none; }
    .btn { font: inherit; font-size: 13px; padding: 7px 12px; border-radius: 8px; border: 1px solid #333338; background: #1e1e22; color: #ececf1; cursor: pointer; }
    .btn.primary { background: #f5f5f4; color: #111114; border-color: #f5f5f4; font-weight: 650; }
    .btn[disabled] { opacity: 0.45; cursor: not-allowed; }
    .meta { margin-left: auto; display: flex; gap: 8px; align-items: center; min-width: 0; }
    .status { font-size: 12px; color: #9a97a3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 340px; }
    .badge { font-size: 11px; background: #2a2210; border: 1px solid #5c4a18; color: #f0d48a; padding: 2px 7px; border-radius: 999px; }
    .dlg-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.55); z-index: 1100; }
    .dlg-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 1101; width: min(420px, calc(100vw - 40px)); background: #1a1a1e; color: #ececf1; border: 1px solid #3a3a40; border-radius: 14px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
    .dlg-panel h2 { margin: 0; font-size: 16px; }
    .dlg-panel p { margin: 0; font-size: 13px; color: #c9c6d4; line-height: 1.5; }
    .keys { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .keys li { display: flex; gap: 10px; align-items: center; font-size: 13px; }
    .keys kbd { background: #232328; border: 1px solid #3a3a40; border-bottom-width: 2px; border-radius: 6px; padding: 2px 8px; font-size: 12px; min-width: 86px; text-align: center; }
    .switch-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .note { font-size: 12px; color: #9a97a3; }
    .btn.primary { background: #f5f5f4; color: #111114; border-color: #f5f5f4; font-weight: 650; }
  `],
})
export class TopBarComponent {
  readonly store = inject(EditorStore);
  protected readonly urlState = inject(UrlStateService);
  readonly undoHint = useShortcutHint('mod+z');
  readonly redoHint = useShortcutHint('mod+shift+z');
  readonly fileInputEl = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  openPicker() {
    this.fileInputEl()?.nativeElement.click();
  }

  async onFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (file) await this.store.loadFile(file);
    input.value = '';
  }
}
