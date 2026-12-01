import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TopBarComponent } from './components/top-bar/top-bar.component';
import { CanvasStageComponent } from './components/canvas-stage/canvas-stage.component';
import { ControlPanelComponent } from './components/control-panel/control-panel.component';
import { PresetBarComponent } from './components/preset-bar/preset-bar.component';
import { EditorStore } from '../../core/state/editor.store';
import { UrlStateService } from '../../core/services/url-state.service';

/** Single-file editor shell: mode left, canvas center, templates right. */
@Component({
  selector: 'app-editor',
  standalone: true,
  imports: [CommonModule, TopBarComponent, CanvasStageComponent, ControlPanelComponent, PresetBarComponent],
  template: `
    <div class="app" (dragover)="$event.preventDefault()" (drop)="onDrop($event)">
      <app-top-bar />
      <main class="layout">
        <aside class="panel" aria-label="Mode and filters">
          <app-control-panel />
        </aside>
        <div class="stage-col">
          <app-canvas-stage />
        </div>
        <aside class="panel" aria-label="Templates">
          <app-preset-bar />
        </aside>
      </main>
    </div>
  `,
  styles: [`
    .app { display: flex; flex-direction: column; min-height: 100vh; }
    .layout { flex: 1; display: grid; grid-template-columns: 300px minmax(0, 1fr) 300px; gap: 14px; padding: 14px; min-height: 0; }
    .stage-col { display: flex; flex-direction: column; min-height: 0; }
    .panel {
      border: 1px solid #2a2a2f; border-radius: 14px; background: #141416;
      padding: 16px; overflow-y: auto; max-height: calc(100vh - 90px);
      min-height: 0;
    }
    @media (max-width: 1100px) {
      .layout { grid-template-columns: 1fr; }
      .panel { max-height: 420px; }
      .stage-col { order: -1; }
    }
  `],
})
export class EditorComponent implements OnInit, OnDestroy {
  protected readonly store = inject(EditorStore);
  private readonly urlState = inject(UrlStateService);

  private readonly onPaste = (ev: ClipboardEvent) => {
    const item = Array.from(ev.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'));
    const file = item?.getAsFile();
    if (file) {
      ev.preventDefault();
      void this.store.loadBlob(file, 'pasted image');
    }
  };

  ngOnInit() {
    this.urlState.hydrate(this.store); // shared ?p= recipe wins over saved prefs
    void this.store.ensureSample();
    window.addEventListener('paste', this.onPaste);
  }
  ngOnDestroy() {
    window.removeEventListener('paste', this.onPaste);
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    const file = ev.dataTransfer?.files?.[0];
    if (file) void this.store.loadFile(file);
  }
}
