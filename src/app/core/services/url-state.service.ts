import { Service } from '@angular/core';
import { FilterMode } from '../models/filter.models';
import { toast } from '@ui-sdk/angular/toast';
import type { EditorStore } from '../state/editor.store';

export interface RecipePayload {
  v: number;
  mode: FilterMode;
  config: Record<string, unknown>;
  name?: string;
}

const VALID_MODES: FilterMode[] = [
  'adjust', 'grain', 'risograph', 'dither', 'xerox', 'ascii', 'chromatic', 'glass', 'engraving', 'gravure', 'halftone',
];

/** Shareable recipe links: `?p=<base64url JSON>` for mode + filter config + post-process. */
@Service()
export class UrlStateService {
  private hydrated = false;

  encode(payload: RecipePayload): string {
    const json = JSON.stringify(payload);
    return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  decode(code: string): RecipePayload | null {
    try {
      const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=');
      const json = atob(padded);
      const data = JSON.parse(json) as Partial<RecipePayload>;
      if (!data || typeof data !== 'object') return null;
      if (typeof data.mode !== 'string' || !VALID_MODES.includes(data.mode)) return null;
      if (!data.config || typeof data.config !== 'object') return null;
      return data as RecipePayload;
    } catch {
      return null;
    }
  }

  readFromLocation(): RecipePayload | null {
    try {
      const param = new URLSearchParams(window.location.search).get('p');
      return param ? this.decode(param) : null;
    } catch {
      return null;
    }
  }

  hydrate(store: EditorStore): boolean {
    if (this.hydrated) return false;
    const payload = this.readFromLocation();
    if (!payload) return false;
    this.hydrated = true;
    try {
      store.applyRecipe(payload);
      return true;
    } catch {
      return false;
    }
  }

  /** Current recipe of the store (mode + its config + post-processing). */
  recipeOf(store: EditorStore): RecipePayload {
    const mode = store.activeMode();
    const config = store.configOf(mode);
    return { v: 1, mode, config: config as unknown as Record<string, unknown>, name: store.activePresetName() || undefined };
  }

  buildUrl(store: EditorStore): string {
    const code = this.encode(this.recipeOf(store));
    return `${window.location.origin}${window.location.pathname}?p=${code}`;
  }

  async copyLink(store: EditorStore): Promise<void> {
    const url = this.buildUrl(store);
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Recipe link copied', { description: `${this.recipeOf(store).mode} · share it anywhere`, duration: 2800 });
    } catch {
      toast.error('Copy failed', { description: 'Copy the URL from the address bar.', duration: 2800 });
    }
  }
}
