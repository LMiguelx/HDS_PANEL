import { Component, booleanAttribute, input } from '@angular/core';
import { UiSkeleton } from '../skeleton/skeleton';

export interface UiMiniStat {
  label: string;
  value: string;
}

/**
 * Fila de cifras chicas sobre fondo hundido (md 108 §3.2, prototipo
 * `.mini`): etiqueta 12/600 y valor 20 con números tabulares. Más liviana
 * que `ui-metric`, para la cabecera de un detalle. `loading` pinta
 * esqueletos con la misma forma; `count` dice cuántos.
 */
@Component({
  selector: 'ui-mini-stats',
  imports: [UiSkeleton],
  host: { class: 'ui-mini-stats' },
  template: `
    @if (loading()) {
      @for (i of placeholders(); track i) {
        <div class="ui-mini-stats__item" role="status" aria-label="Cargando">
          <ui-skeleton width="50%" [height]="12" />
          <ui-skeleton width="40%" [height]="22" />
        </div>
      }
    } @else {
      @for (s of items(); track s.label) {
        <div class="ui-mini-stats__item">
          <small class="ui-mini-stats__label">{{ s.label }}</small>
          <b class="ui-mini-stats__value">{{ s.value }}</b>
        </div>
      }
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: var(--sp-3);
      }
      .ui-mini-stats__item {
        display: flex;
        flex-direction: column;
        gap: var(--sp-1);
        min-width: 0;
        padding: var(--sp-3) 14px;
        border-radius: var(--radius-md);
        background: var(--surface-sunk);
      }
      .ui-mini-stats__label {
        font-size: var(--fs-label);
        font-weight: 600;
        color: var(--ink-muted);
      }
      .ui-mini-stats__value {
        font-size: 20px;
        font-weight: 700;
        line-height: 1.2;
        color: var(--ink);
        font-variant-numeric: var(--tnum);
      }
    `,
  ],
})
export class UiMiniStats {
  readonly items = input<UiMiniStat[]>([]);
  readonly loading = input(false, { transform: booleanAttribute });
  readonly count = input(4);

  protected placeholders = () => Array.from({ length: this.count() }, (_, i) => i);
}
