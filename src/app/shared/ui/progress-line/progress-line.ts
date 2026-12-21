import { Component, computed, input } from '@angular/core';

export type UiProgressLineTone = 'accent' | 'warning';

/**
 * Barra fina de avance (md 107 §9): 4 px de alto, fondo `--faint` y relleno
 * `--accent` o `--tone-warn`. `value` va de 0 a 100.
 * Uso: <ui-progress-line [value]="40" tone="warning" />
 */
@Component({
  selector: 'ui-progress-line',
  host: {
    class: 'ui-progress-line',
    role: 'presentation',
    '[class.ui-progress-line--warning]': "tone() === 'warning'",
  },
  template: `<span class="ui-progress-line__fill" [style.width.%]="width()"></span>`,
  styles: [
    `
      :host {
        display: block;
        height: 4px;
        border-radius: 2px;
        background: var(--faint);
        overflow: hidden;
      }
      .ui-progress-line__fill {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: var(--accent);
        transition: width var(--dur-slow) var(--ease-standard);
      }
      :host(.ui-progress-line--warning) .ui-progress-line__fill {
        background: var(--tone-warn);
      }
    `,
  ],
})
export class UiProgressLine {
  readonly value = input(0);
  readonly tone = input<UiProgressLineTone>('accent');

  protected width = computed(() => Math.min(100, Math.max(0, this.value())));
}
