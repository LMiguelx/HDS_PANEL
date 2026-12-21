import { Component, computed, input } from '@angular/core';

/** Por debajo de esto, la variación se muestra como "sin cambio" (igual que `ui-metric`). */
const FLAT = 0.05;

const ONE_DECIMAL = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * Variación en línea para tablas (md 105 §5, §6.4): flecha y "8.2 %" en
 * 12/700; sube en `--tone-info`, baja en `--tone-danger`, |v| < 0.05 en
 * neutro con `remove`. `null` (sin anterior) = "—".
 */
@Component({
  selector: 'ui-delta',
  host: { '[attr.data-trend]': 'trend()' },
  template: `
    @if (value() === null) {
      —
    } @else {
      <span class="material-icons" aria-hidden="true">{{ icon() }}</span>
      <span [attr.aria-label]="ariaText()">{{ text() }}</span>
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        gap: 1px;
        font-size: var(--fs-label);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--ink-muted);
        white-space: nowrap;
      }
      :host([data-trend='up']) {
        color: var(--tone-info);
      }
      :host([data-trend='down']) {
        color: var(--tone-danger);
      }
      .material-icons {
        font-size: 15px;
      }
    `,
  ],
})
export class UiDelta {
  /** Variación en %; `null` = sin comparación. */
  readonly value = input<number | null>(null);

  protected readonly trend = computed(() => {
    const v = this.value();
    if (v === null) return 'none';
    if (Math.abs(v) < FLAT) return 'flat';
    return v > 0 ? 'up' : 'down';
  });
  protected readonly icon = computed(
    () => ({ up: 'arrow_upward', down: 'arrow_downward', flat: 'remove', none: '' })[this.trend()],
  );
  protected readonly text = computed(
    () => `${ONE_DECIMAL.format(Math.abs(this.value() ?? 0))}\u00a0%`,
  );
  protected readonly ariaText = computed(() => {
    const t = this.trend();
    return `${t === 'up' ? 'Sube' : t === 'down' ? 'Baja' : 'Sin cambio'} ${this.text()}`;
  });
}
