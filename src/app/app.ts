import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { EditorComponent } from './features/editor/editor.component';
import { Toast, ToastDescription, ToastRegion, ToastTitle } from '@ui-sdk/angular/toast';
import { Preferences } from '@ui-sdk/angular/preferences';
import { EditorStore } from './core/state/editor.store';

/** Single-file root component: inline template + styles, no .html/.css split. */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, EditorComponent, Toast, ToastRegion, ToastTitle, ToastDescription, Preferences],
  template: `
    <div uiPreferences [preferences]="[store.rememberPref]">
    <router-outlet />
    <app-editor />
    <section uiToastRegion #region="uiToastRegion" class="toasts" aria-label="Notifications">
      @for (item of region.state().toasts; track item.toast.id) {
        <article [uiToast]="item.toast" class="toast">
          <div uiToastTitle></div>
          <div uiToastDescription></div>
        </article>
      }
    </section>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .toasts {
      position: fixed; right: 16px; bottom: 16px; z-index: 1000;
      display: flex; flex-direction: column; gap: 8px; max-width: min(360px, calc(100vw - 32px));
    }
    .toast {
      background: #1e1e22; color: #ececf1; border: 1px solid #3a3a40; border-radius: 12px;
      padding: 10px 14px; box-shadow: 0 10px 32px rgba(0,0,0,0.5); font-size: 13px;
      display: flex; flex-direction: column; gap: 2px;
    }
    .toast [uiToastDescription] { color: #9a97a3; font-size: 12px; }
    .toast[data-type="success"] { border-color: #2f6b4f; }
    .toast[data-type="error"] { border-color: #8a3b3b; }
  `],
})
export class App {
  protected readonly store = inject(EditorStore);
}
