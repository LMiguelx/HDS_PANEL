import { Component, input } from '@angular/core';
import { UiSkeleton } from '../skeleton/skeleton';

export type UiResultTone = 'ok' | 'warn' | 'danger' | 'neutral';

export interface UiResultTile {
  label: string;
  value: string;
  tone: UiResultTone;
}

/**
 * Fila de tarjetas de resultado de una importación (md 108 §8): etiqueta
 * 11/600 en mayúsculas y valor 20 en el tono que toque. Hace wrap en
 * pantallas angostas. `loading` pinta `count` esqueletos.
 */
@Component({
  selector: 'ui-result-tiles',
  imports: [UiSkeleton],
  template: `
    @if (loading()) {
      @for (i of placeholders(); track i) {
        <div class="ui-result-tiles__tile" role="status" aria-label="Cargando">
          <ui-skeleton width="60%" [height]="10" />
          <ui-skeleton width="45%" [height]="22" />
        </div>
      }
    } @else {
      @for (t of items(); track t.label) {
        <div class="ui-result-tiles__tile" [attr.data-tone]="t.tone">
          <small class="ui-result-tiles__label">{{ t.label }}</small>
          <b class="ui-result-tiles__value">{{ t.value }}</b>
        </div>
      }
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
        gap: var(--sp-2);
      }
      .ui-result-tiles__tile {
        display: flex;
        flex-direction: column;
        gap: var(--sp-1);
        min-width: 0;
        padding: 10px var(--sp-3);
        border-radius: var(--radius-md);
        background: var(--surface-sunk);
      }
      .ui-result-tiles__label {
        font-size: var(--fs-label);
        font-weight: 600;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .ui-result-tiles__value {
        font-size: 20px;
        font-weight: 700;
        line-height: 1.2;
        color: var(--ink);
        font-variant-numeric: var(--tnum);
      }
      [data-tone='ok'] .ui-result-tiles__value {
        color: var(--tone-ok);
      }
      [data-tone='warn'] .ui-result-tiles__value {
        color: var(--tone-warn);
      }
      [data-tone='danger'] .ui-result-tiles__value {
        color: var(--tone-danger);
      }
    `,
  ],
})
export class UiResultTiles {
  readonly items = input<UiResultTile[]>([]);
  readonly loading = input(false);
  readonly count = input(4);

  protected placeholders = () => Array.from({ length: this.count() }, (_, i) => i);
}
