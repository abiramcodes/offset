import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ControlPanelComponent } from './control-panel.component';
import { EditorStore } from '../../../../core/state/editor.store';

describe('ControlPanel paper picking', () => {
  let fixture: ComponentFixture<ControlPanelComponent>;
  let store: EditorStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ControlPanelComponent],
      providers: [EditorStore],
    }).compileComponents();
    fixture = TestBed.createComponent(ControlPanelComponent);
    store = TestBed.inject(EditorStore);
    fixture.detectChanges();
  });

  it('xerox: null -> white updates paper', () => {
    store.setMode('xerox');
    store.updateXerox({ paperColor: null });
    fixture.detectChanges();
    expect(store.xeroxConfig().paperColor).toBeNull();
    const btn = fixture.nativeElement.querySelector('button[aria-label="Paper #ffffff"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    btn.click();
    expect(store.xeroxConfig().paperColor).toBe('#ffffff');
  });

  it('halftone: null -> white updates paper', () => {
    store.setMode('halftone');
    fixture.detectChanges();
    expect(store.halftoneConfig().paperColor).toBeNull();
    const btn = fixture.nativeElement.querySelector('button[aria-label="Paper #ffffff"]') as HTMLButtonElement;
    expect(btn).not.toBeNull();
    btn.click();
    expect(store.halftoneConfig().paperColor).toBe('#ffffff');
  });
});
