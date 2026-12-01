import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  Slider, SliderControl, SliderTrack, SliderIndicator, SliderThumb, SliderValue,
} from '@ui-sdk/angular/slider';
import { Switch, SwitchThumb } from '@ui-sdk/angular/switch';
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/angular/segmented-control';
import { Field, FieldLabel } from '@ui-sdk/angular/field';
import { Button } from '@ui-sdk/angular/button';
import { EditorStore } from '../../../../core/state/editor.store';
import { FilterMode, RISO_INKS } from '../../../../core/models/filter.models';

/** Single-file control panel: UI SDK sliders, swatches, toggles bound to Signals. */
@Component({
  selector: 'app-control-panel',
  standalone: true,
  imports: [
    CommonModule, Field, FieldLabel, Button,
    Slider, SliderControl, SliderTrack, SliderIndicator, SliderThumb, SliderValue,
    Switch, SwitchThumb,
    SegmentedControl, SegmentedControlIndicator, SegmentedControlItem,
  ],
  template: `
    <section class="panel">
      <div class="field palette" (dragover)="$event.preventDefault()" (drop)="onPaletteDrop($event)">
        <div class="pal-head">
          <label>Steal colors from a reference</label>
          @if (store.extractedPalette().length) { <span class="pill">{{ store.extractedPalette().length }} colors</span> }
        </div>
        <button uiButton type="button" class="pal-btn" (click)="palInput.click()">Choose reference…</button>
        <input #palInput type="file" accept="image/*" class="sr-only" (change)="onPaletteFile($any($event.target))" />
        @if (store.extractedPalette().length) {
          <div class="pal-strip">
            @if (store.paletteThumb()) { <img class="pal-thumb" [src]="store.paletteThumb()!" alt="Reference" /> }
            <div class="pal-swatches">
              @for (c of store.extractedPalette(); track c) {
                <span class="swatch" [style.background]="c" [title]="c" [attr.aria-label]="'Palette ' + c"></span>
              }
            </div>
          </div>
          <span class="hint pal-applied">Live in Riso inks + Gravure stops.</span>
        } @else {
          <span class="hint">Drop a poster or album cover here — Riso inks + Gravure stops populate automatically.</span>
        }
      </div>
      <div class="field">
        <label>Mode</label>
        <div class="modes">
          @for (m of modes; track m.value) {
            <button
              type="button"
              class="mode"
              [class.on]="store.activeMode() === m.value"
              (click)="store.setMode(m.value)"
              [attr.aria-pressed]="store.activeMode() === m.value"
              [attr.aria-label]="m.label + ' filter'"
            >
              {{ m.label }}
            </button>
          }
        </div>
      </div>

      @if (store.activeMode() === 'adjust') {
        <div class="group">
          <div class="field">
            <label>Brightness <output>{{ store.adjustConfig().brightness }}</output></label>
            <div uiSlider [value]="store.adjustConfig().brightness" [min]="-100" [max]="100" [step]="1" (valueChange)="onNum($event, (v) => store.updateAdjust({ brightness: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Brightness"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Contrast <output>{{ store.adjustConfig().contrast }}</output></label>
            <div uiSlider [value]="store.adjustConfig().contrast" [min]="-100" [max]="100" [step]="1" (valueChange)="onNum($event, (v) => store.updateAdjust({ contrast: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Contrast"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Saturation <output>{{ store.adjustConfig().saturation }}</output></label>
            <div uiSlider [value]="store.adjustConfig().saturation" [min]="-100" [max]="100" [step]="1" (valueChange)="onNum($event, (v) => store.updateAdjust({ saturation: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Saturation"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'halftone') {
        <div class="group">
          <div uiField>
            <label uiFieldLabel>Color mode</label>
            <div uiSegmentedControl [value]="store.halftoneConfig().mode" (valueChange)="store.updateHalftone({ mode: $any($event) })" aria-label="Halftone color mode">
              <span uiSegmentedControlIndicator></span>
              <button uiSegmentedControlItem value="grayscale">Grayscale</button>
              <button uiSegmentedControlItem value="cmyk">CMYK</button>
              <button uiSegmentedControlItem value="duotone">Duotone</button>
            </div>
          </div>

          <div uiField>
            <label uiFieldLabel>Dot shape</label>
            <div uiSegmentedControl [value]="store.halftoneConfig().shape" (valueChange)="store.updateHalftone({ shape: $any($event) })" aria-label="Dot shape">
              <span uiSegmentedControlIndicator></span>
              <button uiSegmentedControlItem value="circle">Circle</button>
              <button uiSegmentedControlItem value="square">Square</button>
              <button uiSegmentedControlItem value="line">Line</button>
            </div>
          </div>

          <div class="field">
            <label>Dot size <output>{{ store.halftoneConfig().dotSize }}</output></label>
            <div uiSlider [value]="store.halftoneConfig().dotSize" [min]="1" [max]="12" [step]="0.5" (valueChange)="onNum($event, (v) => store.updateHalftone({ dotSize: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Dot size"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Spacing <output>{{ store.halftoneConfig().spacing }}</output></label>
            <div uiSlider [value]="store.halftoneConfig().spacing" [min]="2" [max]="24" [step]="0.5" (valueChange)="onNum($event, (v) => store.updateHalftone({ spacing: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Spacing"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Angle <output>{{ store.halftoneConfig().angle }}°</output></label>
            <div uiSlider [value]="store.halftoneConfig().angle" [min]="0" [max]="180" [step]="1" (valueChange)="onNum($event, (v) => store.updateHalftone({ angle: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Angle"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Contrast <output>{{ store.halftoneConfig().contrast }}</output></label>
            <div uiSlider [value]="store.halftoneConfig().contrast" [min]="0.5" [max]="2.5" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateHalftone({ contrast: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Contrast"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div uiField>
            <div class="switch-row">
              <label uiFieldLabel>Inverted</label>
              <button uiSwitch [checked]="store.halftoneConfig().inverted" (checkedChange)="store.updateHalftone({ inverted: $any($event) })" aria-label="Inverted">
                <span uiSwitchThumb></span>
              </button>
            </div>
          </div>

          @if (store.halftoneConfig().mode === 'duotone') {
            <div class="field">
              <label>Ink color</label>
              <label class="picker">
                <span class="chip" [style.background]="store.halftoneConfig().inkColor"></span>
                <span class="picker-meta">
                  <span class="hex">{{ store.halftoneConfig().inkColor }}</span>
                  <span class="hint">Tap to pick</span>
                </span>
                <input type="color" class="picker-input" [value]="store.halftoneConfig().inkColor" (input)="store.updateHalftone({ inkColor: $any($event.target).value })" aria-label="Duotone ink color" />
              </label>
              <div class="quick">
                @for (ink of inks; track ink.hex) {
                  <button type="button" class="dot" [class.on]="store.halftoneConfig().inkColor.toLowerCase() === ink.hex.toLowerCase()" [style.background]="ink.hex" (click)="store.updateHalftone({ inkColor: ink.hex })" [attr.aria-label]="ink.name" [title]="ink.name + ' ' + ink.hex"></button>
                }
              </div>
            </div>
            <div class="field">
              <label>Midtone</label>
              <label class="picker">
                <span class="chip" [style.background]="store.halftoneConfig().midtoneColor"></span>
                <span class="picker-meta">
                  <span class="hex">{{ store.halftoneConfig().midtoneColor ?? 'None' }}</span>
                  <span class="hint">Tap to pick</span>
                </span>
                <input type="color" class="picker-input" [value]="store.halftoneConfig().midtoneColor ?? '#6e6c68'" (input)="store.updateHalftone({ midtoneColor: $any($event.target).value })" aria-label="Duotone midtone" />
              </label>
              <div class="quick">
                <button type="button" class="dot none-dot" [class.on]="!store.halftoneConfig().midtoneColor" (click)="store.updateHalftone({ midtoneColor: null })" aria-label="No midtone" title="No midtone (two-stop)"></button>
                @for (ink of inks; track ink.hex) {
                  <button type="button" class="dot" [class.on]="store.halftoneConfig().midtoneColor?.toLowerCase() === ink.hex.toLowerCase()" [style.background]="ink.hex" (click)="store.updateHalftone({ midtoneColor: ink.hex })" [attr.aria-label]="ink.name" [title]="ink.name + ' ' + ink.hex"></button>
                }
              </div>
            </div>
            <div class="field">
              <label>Detail blend <output>{{ store.halftoneConfig().detailBlend }}</output></label>
              <div uiSlider [value]="store.halftoneConfig().detailBlend" [min]="0" [max]="0.5" [step]="0.01" (valueChange)="onNum($event, (v) => store.updateHalftone({ detailBlend: v }))">
                <div uiSliderControl>
                  <div uiSliderTrack>
                    <div uiSliderIndicator></div>
                    <div uiSliderThumb aria-label="Detail blend"></div>
                  </div>
                </div>
                <output uiSliderValue></output>
              </div>
            </div>
          }

          <div class="field">
            <label>Paper color</label>
            <label class="picker">
              <span class="chip" [style.background]="store.halftoneConfig().paperColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.halftoneConfig().paperColor ?? 'None' }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.halftoneConfig().paperColor ?? '#f7f4ec'" (input)="store.updateHalftone({ paperColor: $any($event.target).value })" aria-label="Halftone paper color" />
            </label>
            <div class="quick">
              <button type="button" class="dot none-dot" [class.on]="!store.halftoneConfig().paperColor" (click)="store.updateHalftone({ paperColor: null })" aria-label="No paper" title="No paper (transparent)"></button>
              @for (c of papers; track c) {
                <button type="button" class="dot" [class.on]="store.halftoneConfig().paperColor === c" [style.background]="c" (click)="store.updateHalftone({ paperColor: c })" [attr.aria-label]="'Paper ' + c" [title]="c"></button>
              }
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'risograph') {
        <div class="group">
          <div class="field">
            <label>Paper color</label>
            <label class="picker">
              <span class="chip" [style.background]="store.risographConfig().paperColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.risographConfig().paperColor ?? 'None' }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input
                type="color"
                class="picker-input"
                [value]="store.risographConfig().paperColor ?? '#f7f4ec'"
                (input)="store.updateRisograph({ paperColor: $any($event.target).value })"
                aria-label="Paper color"
              />
            </label>
            <div class="quick">
              <button type="button" class="dot none-dot" [class.on]="!store.risographConfig().paperColor" (click)="store.updateRisograph({ paperColor: null })" aria-label="No paper" title="No paper (transparent)"></button>
              @for (c of papers; track c) {
                <button
                  type="button"
                  class="dot"
                  [class.on]="store.risographConfig().paperColor === c"
                  [style.background]="c"
                  (click)="store.updateRisograph({ paperColor: c })"
                  [attr.aria-label]="'Paper ' + c"
                  [title]="c"
                ></button>
              }
            </div>
          </div>

          <div class="field">
            <label>Ink plates</label>
            <div class="plates">
              @for (slot of [0, 1, 2]; track slot) {
                <div class="plate" [class.off]="!isEnabled(slot)">
                  <div class="plate-head">
                    <span class="plate-name">Plate {{ slot + 1 }}</span>
                    <button
                      type="button"
                      class="plate-toggle"
                      [class.on]="isEnabled(slot)"
                      (click)="togglePlate(slot)"
                      [attr.aria-pressed]="isEnabled(slot)"
                      [attr.aria-label]="'Toggle plate ' + (slot + 1)"
                    >
                      {{ isEnabled(slot) ? 'On' : 'Off' }}
                    </button>
                  </div>
                  <label class="picker" [class.disabled]="!isEnabled(slot)">
                    <span class="chip" [style.background]="plateColor(slot)"></span>
                    <span class="picker-meta">
                      <span class="hex">{{ plateColor(slot) }}</span>
                      <span class="hint">Tap to pick</span>
                    </span>
                    <input
                      type="color"
                      class="picker-input"
                      [value]="plateColor(slot)"
                      (input)="setPlate(slot, $any($event.target).value)"
                      [attr.aria-label]="'Plate ' + (slot + 1) + ' color'"
                    />
                  </label>
                  <div class="quick">
                    @for (ink of inks; track ink.hex) {
                      <button
                        type="button"
                        class="dot"
                        [class.on]="plateColor(slot).toLowerCase() === ink.hex.toLowerCase()"
                        [style.background]="ink.hex"
                        (click)="setPlate(slot, ink.hex)"
                        [attr.aria-label]="ink.name + ' ' + ink.hex"
                        [title]="ink.name + ' ' + ink.hex"
                      ></button>
                    }
                  </div>
                </div>
              }
            </div>
          </div>

          <div class="field">
            <label>Grain <output>{{ store.risographConfig().grainIntensity }}</output></label>
            <div uiSlider [value]="store.risographConfig().grainIntensity" [min]="0" [max]="0.6" [step]="0.01" (valueChange)="onNum($event, (v) => store.updateRisograph({ grainIntensity: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Grain intensity"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Misregistration X <output>{{ store.risographConfig().misregistrationX }}px</output></label>
            <div uiSlider [value]="store.risographConfig().misregistrationX" [min]="-4" [max]="4" [step]="0.5" (valueChange)="onNum($event, (v) => store.updateRisograph({ misregistrationX: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Misregistration X"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Misregistration Y <output>{{ store.risographConfig().misregistrationY }}px</output></label>
            <div uiSlider [value]="store.risographConfig().misregistrationY" [min]="-4" [max]="4" [step]="0.5" (valueChange)="onNum($event, (v) => store.updateRisograph({ misregistrationY: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Misregistration Y"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Ink opacity <output>{{ store.risographConfig().inkOpacity }}</output></label>
            <div uiSlider [value]="store.risographConfig().inkOpacity" [min]="0.4" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateRisograph({ inkOpacity: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Ink opacity"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Halftone scale <output>{{ store.risographConfig().halftoneScale }}</output></label>
            <div uiSlider [value]="store.risographConfig().halftoneScale" [min]="1" [max]="5" [step]="0.1" (valueChange)="onNum($event, (v) => store.updateRisograph({ halftoneScale: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Halftone scale"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'grain') {
        <div class="group">
          <div class="field">
            <label>Amount <output>{{ store.grainConfig().amount }}</output></label>
            <div uiSlider [value]="store.grainConfig().amount" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateGrain({ amount: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Grain amount"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Grain size <output>{{ store.grainConfig().scale }}px</output></label>
            <div uiSlider [value]="store.grainConfig().scale" [min]="0.5" [max]="1.5" [step]="0.1" (valueChange)="onNum($event, (v) => store.updateGrain({ scale: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Grain size"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div uiField>
            <div class="switch-row">
              <label uiFieldLabel>Monochrome (film)</label>
              <button uiSwitch [checked]="store.grainConfig().monochrome" (checkedChange)="store.updateGrain({ monochrome: $any($event) })" aria-label="Monochrome grain">
                <span uiSwitchThumb></span>
              </button>
            </div>
          </div>

          <div class="field">
            <label>Contrast <output>{{ store.grainConfig().contrast }}</output></label>
            <div uiSlider [value]="store.grainConfig().contrast" [min]="0.5" [max]="2.5" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateGrain({ contrast: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Grain contrast"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Tint</label>
            <label class="picker">
              <span class="chip" [style.background]="store.grainConfig().tint"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.grainConfig().tint }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.grainConfig().tint" (input)="store.updateGrain({ tint: $any($event.target).value })" aria-label="Grain tint" />
            </label>
            <div class="quick">
              @for (c of papers; track c) {
                <button type="button" class="dot" [class.on]="store.grainConfig().tint === c" [style.background]="c" (click)="store.updateGrain({ tint: c })" [attr.aria-label]="'Tint ' + c" [title]="c"></button>
              }
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'dither') {
        <div class="group">
          <div uiField>
            <label uiFieldLabel>Algorithm</label>
            <div uiSegmentedControl [value]="store.ditherConfig().algorithm" (valueChange)="store.updateDither({ algorithm: $any($event) })" aria-label="Dither algorithm">
              <span uiSegmentedControlIndicator></span>
              <button uiSegmentedControlItem value="bayer">Bayer</button>
              <button uiSegmentedControlItem value="floyd-steinberg">Floyd</button>
              <button uiSegmentedControlItem value="atkinson">Atkinson</button>
            </div>
          </div>

          <div class="field">
            <label>Threshold <output>{{ store.ditherConfig().threshold }}</output></label>
            <div uiSlider [value]="store.ditherConfig().threshold" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateDither({ threshold: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Dither threshold"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Pixel scale <output>{{ store.ditherConfig().pixelScale }}px</output></label>
            <div uiSlider [value]="store.ditherConfig().pixelScale" [min]="1" [max]="10" [step]="1" (valueChange)="onNum($event, (v) => store.updateDither({ pixelScale: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Pixel scale"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Foreground</label>
            <label class="picker">
              <span class="chip" [style.background]="store.ditherConfig().foregroundColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.ditherConfig().foregroundColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.ditherConfig().foregroundColor" (input)="store.updateDither({ foregroundColor: $any($event.target).value })" aria-label="Dither foreground" />
            </label>
            <div class="quick">
              @for (ink of inks; track ink.hex) {
                <button type="button" class="dot" [class.on]="store.ditherConfig().foregroundColor.toLowerCase() === ink.hex.toLowerCase()" [style.background]="ink.hex" (click)="store.updateDither({ foregroundColor: ink.hex })" [attr.aria-label]="ink.name" [title]="ink.name + ' ' + ink.hex"></button>
              }
            </div>
          </div>

          <div class="field">
            <label>Background</label>
            <label class="picker">
              <span class="chip" [style.background]="store.ditherConfig().backgroundColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.ditherConfig().backgroundColor ?? 'None' }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.ditherConfig().backgroundColor ?? '#ffffff'" (input)="store.updateDither({ backgroundColor: $any($event.target).value })" aria-label="Dither background" />
            </label>
            <div class="quick">
              <button type="button" class="dot none-dot" [class.on]="!store.ditherConfig().backgroundColor" (click)="store.updateDither({ backgroundColor: null })" aria-label="No paper" title="No paper (transparent)"></button>
              @for (c of papers; track c) {
                <button type="button" class="dot" [class.on]="store.ditherConfig().backgroundColor === c" [style.background]="c" (click)="store.updateDither({ backgroundColor: c })" [attr.aria-label]="'Paper ' + c" [title]="c"></button>
              }
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'xerox') {
        <div class="group">
          <div class="field">
            <label>Toner density <output>{{ store.xeroxConfig().tonerDensity }}</output></label>
            <div uiSlider [value]="store.xeroxConfig().tonerDensity" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateXerox({ tonerDensity: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Toner density"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Contrast <output>{{ store.xeroxConfig().contrast }}</output></label>
            <div uiSlider [value]="store.xeroxConfig().contrast" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateXerox({ contrast: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Xerox contrast"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Bleed <output>{{ store.xeroxConfig().bleed }}px</output></label>
            <div uiSlider [value]="store.xeroxConfig().bleed" [min]="0" [max]="3" [step]="1" (valueChange)="onNum($event, (v) => store.updateXerox({ bleed: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Bleed"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Grit <output>{{ store.xeroxConfig().gritIntensity }}</output></label>
            <div uiSlider [value]="store.xeroxConfig().gritIntensity" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateXerox({ gritIntensity: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Grit intensity"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Paper color</label>
            <label class="picker">
              <span class="chip" [style.background]="store.xeroxConfig().paperColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.xeroxConfig().paperColor ?? 'None' }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.xeroxConfig().paperColor ?? '#efede6'" (input)="store.updateXerox({ paperColor: $any($event.target).value })" aria-label="Xerox paper color" />
            </label>
            <div class="quick">
              <button type="button" class="dot none-dot" [class.on]="!store.xeroxConfig().paperColor" (click)="store.updateXerox({ paperColor: null })" aria-label="No paper" title="No paper (transparent)"></button>
              @for (c of papers; track c) {
                <button type="button" class="dot" [class.on]="store.xeroxConfig().paperColor === c" [style.background]="c" (click)="store.updateXerox({ paperColor: c })" [attr.aria-label]="'Paper ' + c" [title]="c"></button>
              }
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'ascii') {
        <div class="group">
          <div class="field">
            <label>Charset</label>
            <div class="modes modes-2">
              <button type="button" class="mode" [class.on]="store.asciiConfig().charset === 'standard'" (click)="store.updateAscii({ charset: 'standard' })" aria-pressed="store.asciiConfig().charset === 'standard'">Standard</button>
              <button type="button" class="mode" [class.on]="store.asciiConfig().charset === 'blocks'" (click)="store.updateAscii({ charset: 'blocks' })" aria-pressed="store.asciiConfig().charset === 'blocks'">Blocks</button>
              <button type="button" class="mode" [class.on]="store.asciiConfig().charset === 'minimal'" (click)="store.updateAscii({ charset: 'minimal' })" aria-pressed="store.asciiConfig().charset === 'minimal'">Minimal</button>
              <button type="button" class="mode" [class.on]="store.asciiConfig().charset === 'binary'" (click)="store.updateAscii({ charset: 'binary' })" aria-pressed="store.asciiConfig().charset === 'binary'">Binary</button>
            </div>
          </div>
          <div uiField>
            <label uiFieldLabel>Color mode</label>
            <div uiSegmentedControl [value]="store.asciiConfig().colorMode" (valueChange)="store.updateAscii({ colorMode: $any($event) })" aria-label="ASCII color mode">
              <span uiSegmentedControlIndicator></span>
              <button uiSegmentedControlItem value="original">Original</button>
              <button uiSegmentedControlItem value="mono">Mono</button>
              <button uiSegmentedControlItem value="duotone">Duotone</button>
            </div>
          </div>
          <div class="field">
            <label>Cell size <output>{{ store.asciiConfig().cellSize }}px</output></label>
            <div uiSlider [value]="store.asciiConfig().cellSize" [min]="4" [max]="16" [step]="1" (valueChange)="onNum($event, (v) => store.updateAscii({ cellSize: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Cell size"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Contrast <output>{{ store.asciiConfig().contrast }}</output></label>
            <div uiSlider [value]="store.asciiConfig().contrast" [min]="0.5" [max]="2.5" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateAscii({ contrast: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="ASCII contrast"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          @if (store.asciiConfig().colorMode === 'duotone') {
            <div class="field">
              <label>Detail blend <output>{{ store.asciiConfig().detailBlend }}</output></label>
              <div uiSlider [value]="store.asciiConfig().detailBlend" [min]="0" [max]="0.5" [step]="0.01" (valueChange)="onNum($event, (v) => store.updateAscii({ detailBlend: v }))">
                <div uiSliderControl>
                  <div uiSliderTrack>
                    <div uiSliderIndicator></div>
                    <div uiSliderThumb aria-label="Detail blend"></div>
                  </div>
                </div>
                <output uiSliderValue></output>
              </div>
            </div>
            <div class="field">
              <label>Midtone</label>
              <label class="picker">
                <span class="chip" [style.background]="store.asciiConfig().midtoneColor"></span>
                <span class="picker-meta">
                  <span class="hex">{{ store.asciiConfig().midtoneColor ?? 'None' }}</span>
                  <span class="hint">Tap to pick</span>
                </span>
                <input type="color" class="picker-input" [value]="store.asciiConfig().midtoneColor ?? '#6e6c68'" (input)="store.updateAscii({ midtoneColor: $any($event.target).value })" aria-label="ASCII midtone" />
              </label>
              <div class="quick">
                <button type="button" class="dot none-dot" [class.on]="!store.asciiConfig().midtoneColor" (click)="store.updateAscii({ midtoneColor: null })" aria-label="No midtone" title="No midtone (two-stop)"></button>
                @for (ink of inks; track ink.hex) {
                  <button type="button" class="dot" [class.on]="store.asciiConfig().midtoneColor?.toLowerCase() === ink.hex.toLowerCase()" [style.background]="ink.hex" (click)="store.updateAscii({ midtoneColor: ink.hex })" [attr.aria-label]="ink.name" [title]="ink.name + ' ' + ink.hex"></button>
                }
              </div>
            </div>
          }
          <div uiField>
            <div class="switch-row">
              <label uiFieldLabel>Inverted</label>
              <button uiSwitch [checked]="store.asciiConfig().inverted" (checkedChange)="store.updateAscii({ inverted: $any($event) })" aria-label="ASCII inverted">
                <span uiSwitchThumb></span>
              </button>
            </div>
          </div>
          <div class="field">
            <label>Foreground</label>
            <label class="picker">
              <span class="chip" [style.background]="store.asciiConfig().foregroundColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.asciiConfig().foregroundColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.asciiConfig().foregroundColor" (input)="store.updateAscii({ foregroundColor: $any($event.target).value })" aria-label="ASCII foreground" />
            </label>
            <div class="quick">
              @for (ink of inks; track ink.hex) {
                <button type="button" class="dot" [class.on]="store.asciiConfig().foregroundColor.toLowerCase() === ink.hex.toLowerCase()" [style.background]="ink.hex" (click)="store.updateAscii({ foregroundColor: ink.hex })" [attr.aria-label]="ink.name" [title]="ink.name + ' ' + ink.hex"></button>
              }
            </div>
          </div>
          <div class="field">
            <label>Background</label>
            <label class="picker">
              <span class="chip" [style.background]="store.asciiConfig().backgroundColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.asciiConfig().backgroundColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.asciiConfig().backgroundColor" (input)="store.updateAscii({ backgroundColor: $any($event.target).value })" aria-label="ASCII background" />
            </label>
            <div class="quick">
              @for (c of papers; track c) {
                <button type="button" class="dot" [class.on]="store.asciiConfig().backgroundColor === c" [style.background]="c" (click)="store.updateAscii({ backgroundColor: c })" [attr.aria-label]="'Background ' + c" [title]="c"></button>
              }
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'chromatic') {
        <div class="group">
          <div uiField>
            <label uiFieldLabel>Mode</label>
            <div uiSegmentedControl [value]="store.chromaticConfig().mode" (valueChange)="store.updateChromatic({ mode: $any($event) })" aria-label="Chromatic mode">
              <span uiSegmentedControlIndicator></span>
              <button uiSegmentedControlItem value="rgb">RGB</button>
              <button uiSegmentedControlItem value="red-cyan">Red-Cyan</button>
            </div>
          </div>
          <div class="field">
            <label>Offset X <output>{{ store.chromaticConfig().offsetX }}px</output></label>
            <div uiSlider [value]="store.chromaticConfig().offsetX" [min]="-32" [max]="32" [step]="1" (valueChange)="onNum($event, (v) => store.updateChromatic({ offsetX: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Offset X"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Offset Y <output>{{ store.chromaticConfig().offsetY }}px</output></label>
            <div uiSlider [value]="store.chromaticConfig().offsetY" [min]="-16" [max]="16" [step]="1" (valueChange)="onNum($event, (v) => store.updateChromatic({ offsetY: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Offset Y"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Radial falloff <output>{{ store.chromaticConfig().radialFalloff }}</output></label>
            <div uiSlider [value]="store.chromaticConfig().radialFalloff" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateChromatic({ radialFalloff: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Radial falloff"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Scanlines <output>{{ store.chromaticConfig().scanlineOpacity }}</output></label>
            <div uiSlider [value]="store.chromaticConfig().scanlineOpacity" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateChromatic({ scanlineOpacity: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Scanline opacity"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Vignette <output>{{ store.chromaticConfig().vignette }}</output></label>
            <div uiSlider [value]="store.chromaticConfig().vignette" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateChromatic({ vignette: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Vignette"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'engraving') {
        <div class="group">
          <div class="field">
            <label>Line spacing <output>{{ store.engravingConfig().lineSpacing }}px</output></label>
            <div uiSlider [value]="store.engravingConfig().lineSpacing" [min]="2" [max]="8" [step]="0.5" (valueChange)="onNum($event, (v) => store.updateEngraving({ lineSpacing: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Line spacing"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Max thickness <output>{{ store.engravingConfig().maxThickness }}</output></label>
            <div uiSlider [value]="store.engravingConfig().maxThickness" [min]="0.5" [max]="6" [step]="0.1" (valueChange)="onNum($event, (v) => store.updateEngraving({ maxThickness: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Max thickness"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Wave amplitude <output>{{ store.engravingConfig().waveAmplitude }}</output></label>
            <div uiSlider [value]="store.engravingConfig().waveAmplitude" [min]="0" [max]="3" [step]="0.1" (valueChange)="onNum($event, (v) => store.updateEngraving({ waveAmplitude: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Wave amplitude"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Wave frequency <output>{{ store.engravingConfig().waveFrequency }}</output></label>
            <div uiSlider [value]="store.engravingConfig().waveFrequency" [min]="0" [max]="0.1" [step]="0.005" (valueChange)="onNum($event, (v) => store.updateEngraving({ waveFrequency: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Wave frequency"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Contrast <output>{{ store.engravingConfig().contrast }}</output></label>
            <div uiSlider [value]="store.engravingConfig().contrast" [min]="0.5" [max]="2.5" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateEngraving({ contrast: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Engraving contrast"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Ink color</label>
            <label class="picker">
              <span class="chip" [style.background]="store.engravingConfig().inkColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.engravingConfig().inkColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.engravingConfig().inkColor" (input)="store.updateEngraving({ inkColor: $any($event.target).value })" aria-label="Engraving ink" />
            </label>
            <div class="quick">
              @for (ink of inks; track ink.hex) {
                <button type="button" class="dot" [class.on]="store.engravingConfig().inkColor.toLowerCase() === ink.hex.toLowerCase()" [style.background]="ink.hex" (click)="store.updateEngraving({ inkColor: ink.hex })" [attr.aria-label]="ink.name" [title]="ink.name + ' ' + ink.hex"></button>
              }
            </div>
          </div>
          <div class="field">
            <label>Paper color</label>
            <label class="picker">
              <span class="chip" [style.background]="store.engravingConfig().paperColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.engravingConfig().paperColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.engravingConfig().paperColor" (input)="store.updateEngraving({ paperColor: $any($event.target).value })" aria-label="Engraving paper" />
            </label>
            <div class="quick">
              @for (c of papers; track c) {
                <button type="button" class="dot" [class.on]="store.engravingConfig().paperColor === c" [style.background]="c" (click)="store.updateEngraving({ paperColor: c })" [attr.aria-label]="'Paper ' + c" [title]="c"></button>
              }
            </div>
          </div>
        </div>
      } @else if (store.activeMode() === 'gravure') {
        <div class="group">
          <div class="field">
            <label>Shadow</label>
            <label class="picker">
              <span class="chip" [style.background]="store.gravureConfig().shadowColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.gravureConfig().shadowColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.gravureConfig().shadowColor" (input)="store.updateGravure({ shadowColor: $any($event.target).value })" aria-label="Gravure shadow" />
            </label>
          </div>
          <div class="field">
            <label>Midtone</label>
            <label class="picker">
              <span class="chip" [style.background]="store.gravureConfig().midtoneColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.gravureConfig().midtoneColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.gravureConfig().midtoneColor" (input)="store.updateGravure({ midtoneColor: $any($event.target).value })" aria-label="Gravure midtone" />
            </label>
          </div>
          <div class="field">
            <label>Highlight</label>
            <label class="picker">
              <span class="chip" [style.background]="store.gravureConfig().highlightColor"></span>
              <span class="picker-meta">
                <span class="hex">{{ store.gravureConfig().highlightColor }}</span>
                <span class="hint">Tap to pick</span>
              </span>
              <input type="color" class="picker-input" [value]="store.gravureConfig().highlightColor" (input)="store.updateGravure({ highlightColor: $any($event.target).value })" aria-label="Gravure highlight" />
            </label>
          </div>
          <div class="field">
            <label>Contrast <output>{{ store.gravureConfig().contrast }}</output></label>
            <div uiSlider [value]="store.gravureConfig().contrast" [min]="0.5" [max]="2.5" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateGravure({ contrast: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Gravure contrast"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
          <div class="field">
            <label>Grain <output>{{ store.gravureConfig().grainIntensity }}</output></label>
            <div uiSlider [value]="store.gravureConfig().grainIntensity" [min]="0" [max]="0.6" [step]="0.01" (valueChange)="onNum($event, (v) => store.updateGravure({ grainIntensity: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Gravure grain"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
        </div>
      } @else {
        <div class="group">
          <div class="field">
            <label>Intensity <output>{{ store.glassConfig().intensity }}</output></label>
            <div uiSlider [value]="store.glassConfig().intensity" [min]="0" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateGlass({ intensity: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Glass intensity"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Angle <output>{{ store.glassConfig().angle }}°</output></label>
            <div uiSlider [value]="store.glassConfig().angle" [min]="0" [max]="180" [step]="1" (valueChange)="onNum($event, (v) => store.updateGlass({ angle: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Glass angle"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>

          <div class="field">
            <label>Softness <output>{{ store.glassConfig().softness }}</output></label>
            <div uiSlider [value]="store.glassConfig().softness" [min]="0.15" [max]="1" [step]="0.05" (valueChange)="onNum($event, (v) => store.updateGlass({ softness: v }))">
              <div uiSliderControl>
                <div uiSliderTrack>
                  <div uiSliderIndicator></div>
                  <div uiSliderThumb aria-label="Glass softness"></div>
                </div>
              </div>
              <output uiSliderValue></output>
            </div>
          </div>
        </div>
      }

      <div class="footer">
        <button uiButton type="button" class="reset" (click)="reset()">Reset defaults</button>
      </div>
    </section>
  `,
  styles: [`
    .panel { display: flex; flex-direction: column; gap: 16px; }
    .modes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .modes-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .mode { font: inherit; font-size: 12px; font-weight: 600; padding: 7px 4px; border-radius: 8px; border: 1px solid #333338; background: #1e1e22; color: #9a97a3; cursor: pointer; }
    .mode.on { background: #f5f5f4; color: #111114; border-color: #f5f5f4; }
    .group { display: flex; flex-direction: column; gap: 14px; border-top: 1px solid #2a2a2f; padding-top: 14px; }
    .field { display: flex; flex-direction: column; gap: 6px; }
    .field label, .field label output, [uiFieldLabel] { font-size: 13px; font-weight: 550; color: #d6d3e0; }
    .field label { display: flex; justify-content: space-between; gap: 8px; }
    [uiSlider] { --ui-slider-thumb: 16px; }
    [uiSliderControl] { min-height: 24px; }
    [uiSliderTrack] { height: 4px; border-radius: 999px; background: #333338; }
    [uiSliderIndicator] { background: #f5f5f4; border-radius: 999px; }
    [uiSliderThumb] { width: 14px; height: 14px; border-radius: 50%; background: #141416; border: 2px solid #f5f5f4; }
    .switch-row { display: flex; justify-content: space-between; align-items: center; }
    .swatches { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; }
    .swatch { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #3a3a40; cursor: pointer; padding: 0; }
    .swatch.on { border-color: #f5f5f4; box-shadow: 0 0 0 2px #141416 inset; }
    input[type=color] { width: 30px; height: 30px; padding: 0; border: 1px solid #3a3a40; border-radius: 8px; background: #1e1e22; cursor: pointer; }
    .plates { display: flex; flex-direction: column; gap: 10px; }
    .plate { border: 1px solid #333338; border-radius: 12px; background: #1a1a1e; padding: 10px; display: flex; flex-direction: column; gap: 10px; }
    .plate.off { opacity: 0.55; }
    .plate-head { display: flex; justify-content: space-between; align-items: center; }
    .plate-name { font-size: 12px; font-weight: 650; letter-spacing: 0.03em; color: #d6d3e0; }
    .plate-toggle { font: inherit; font-size: 11px; font-weight: 650; padding: 4px 10px; border-radius: 999px; border: 1px solid #3a3a40; background: #232328; color: #9a97a3; cursor: pointer; }
    .plate-toggle.on { background: #f5f5f4; color: #111114; border-color: #f5f5f4; }
    .picker { position: relative; display: flex; align-items: center; gap: 10px; background: #111113; border: 1px solid #333338; border-radius: 10px; padding: 8px; cursor: pointer; }
    .picker.disabled { cursor: default; }
    .picker-input { position: absolute; inset: 0; opacity: 0; cursor: pointer; margin: 0; }
    .chip { flex: 0 0 36px; width: 36px; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.25); background: repeating-conic-gradient(#3a3a40 0% 25%, #232328 0% 50%) 50% / 10px 10px; }
    .dot.none-dot { background: linear-gradient(45deg, transparent 44%, #e05555 44%, #e05555 56%, transparent 56%), repeating-conic-gradient(#3a3a40 0% 25%, #232328 0% 50%) 50% / 8px 8px; }
    .picker-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
    .hex { font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .hint { font-size: 11px; color: #9a97a3; }
    .quick { display: flex; gap: 7px; flex-wrap: wrap; }
    .dot { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #3a3a40; cursor: pointer; padding: 0; }
    .dot.on { border-color: #f5f5f4; box-shadow: 0 0 0 2px #141416 inset; }
    .footer { border-top: 1px solid #2a2a2f; padding-top: 12px; }
    .reset { font: inherit; font-size: 12px; padding: 6px 10px; border-radius: 8px; border: 1px solid #333338; background: #1e1e22; color: #ececf1; cursor: pointer; }
    code { font-size: 11px; background: #232328; padding: 1px 5px; border-radius: 5px; }
  `],
})
export class ControlPanelComponent {
  protected readonly store = inject(EditorStore);
  protected readonly inks = RISO_INKS;
  protected readonly papers = ['#f7f4ec', '#fff8e7', '#ffffff', '#e8e6df', '#1a1714'];
  protected readonly modes: Array<{ value: FilterMode; label: string }> = [
    { value: 'adjust', label: 'Adjust' },
    { value: 'grain', label: 'Grain' },
    { value: 'risograph', label: 'Riso' },
    { value: 'halftone', label: 'Halftone' },
    { value: 'xerox', label: 'Xerox' },
    { value: 'ascii', label: 'ASCII' },
    { value: 'chromatic', label: 'Chroma' },
    { value: 'glass', label: 'Glass' },
    { value: 'engraving', label: 'Engrave' },
    { value: 'gravure', label: 'Gravure' },
    { value: 'dither', label: 'Dither' },
  ];

  onPaletteDrop(ev: DragEvent) {
    ev.preventDefault();
    const file = ev.dataTransfer?.files?.[0];
    if (file) void this.store.stealPalette(file);
  }
  async onPaletteFile(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (file) await this.store.stealPalette(file);
    input.value = '';
  }
  onNum(v: number | number[], apply: (n: number) => void) {
    const n = Array.isArray(v) ? v[0] : v;
    apply(n);
  }
  // Remembers each plate's last color so Off → On restores it.
  private readonly plateMemory = signal<string[]>(['#FF48B0', '#3D5588', '#FFB511']);

  isEnabled(slot: number): boolean {
    return slot < this.store.risographConfig().inkColors.length;
  }
  plateColor(slot: number): string {
    const live = this.store.risographConfig().inkColors[slot];
    return live ?? this.plateMemory()[slot] ?? '#1B1B1B';
  }
  setPlate(slot: number, hex: string) {
    const norm = hex.toUpperCase();
    this.plateMemory.update((m) => {
      const next = [...m];
      next[slot] = norm;
      return next;
    });
    if (!this.isEnabled(slot)) return;
    const cur = [...this.store.risographConfig().inkColors];
    cur[slot] = norm;
    this.store.updateRisograph({ inkColors: cur.slice(0, 3) });
  }
  togglePlate(slot: number) {
    const cur = [...this.store.risographConfig().inkColors];
    if (this.isEnabled(slot)) {
      if (cur.length <= 1) return;
      cur.splice(slot, 1);
      this.store.updateRisograph({ inkColors: cur });
    } else {
      if (cur.length >= 3) return;
      const at = Math.min(slot, cur.length);
      cur.splice(at, 0, this.plateMemory()[slot] ?? '#1B1B1B');
      this.store.updateRisograph({ inkColors: cur });
    }
  }
  reset() {
    const mode = this.store.activeMode();
    if (mode === 'halftone') {
      this.store.updateHalftone({ mode: 'grayscale', dotSize: 3, spacing: 6, angle: 45, shape: 'circle', contrast: 1.1, inverted: false, paperColor: null, inkColor: '#1a1a1a', midtoneColor: null, detailBlend: 0.2 });
    } else if (mode === 'risograph') {
      this.store.updateRisograph({ inkColors: ['#FF48B0', '#3D5588'], paperColor: null, grainIntensity: 0.12, misregistrationX: 2, misregistrationY: 1, inkOpacity: 0.9, halftoneScale: 1.4 });
    } else if (mode === 'grain') {
      this.store.updateGrain({ amount: 0.35, scale: 1, monochrome: true, contrast: 1, tint: '#ffffff' });
    } else if (mode === 'dither') {
      this.store.updateDither({ algorithm: 'bayer', threshold: 0.5, pixelScale: 3, foregroundColor: '#000000', backgroundColor: null });
    } else if (mode === 'xerox') {
      this.store.updateXerox({ tonerDensity: 0.9, contrast: 0.7, bleed: 1, gritIntensity: 0.3, paperColor: null });
    } else if (mode === 'ascii') {
      this.store.updateAscii({ cellSize: 8, charset: 'standard', colorMode: 'original', foregroundColor: '#ffffff', backgroundColor: '#0b0e14', contrast: 1.25, inverted: false, detailBlend: 0.2, midtoneColor: null });
    } else if (mode === 'chromatic') {
      this.store.updateChromatic({ offsetX: 6, offsetY: 1, radialFalloff: 0.85, scanlineOpacity: 0, vignette: 0.35, mode: 'rgb' });
    } else {
      this.store.updateGlass({ intensity: 0.5, angle: 135, softness: 0.6 });
    }
  }
}
