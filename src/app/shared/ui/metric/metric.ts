import { Component, booleanAttribute, computed, effect, input, signal, untracked } from '@angular/core';

/** Variación contra el período anterior. `value: null` = sin comparación (anterior en 0). */
export interface UiMetricDelta {
  value: number | null;
  unit: '%' | 'pts';
}

/** Por debajo de esto, la variación se muestra como "sin cambio". */
const FLAT = 0.05;

const ONE_DECIMAL = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * KPI (DESIGN.md §11.1, md 103 §6.2): etiqueta, valor 28/700 (con valor
 * secundario opcional), chip de variación y "vs {anterior}". Sin `delta`
 * queda el KPI simple: etiqueta, valor y una línea de texto (md 104 §6.2).
 * Lo proyectado va al final (p. ej. una barra y su leyenda, md 106 §6.3).
 * `tone="warn"` pinta borde, fondo y valor en ese tono; `dense` baja el
 * valor a 26 px sin cortar línea y el secundario a 15 (filas de 5–6 KPIs). Cuando el
 * valor cambia después de mostrarse (un refresco), la tarjeta destella en
 * `--accent-wash` una vez (900 ms).
 */
@Component({
  selector: 'ui-metric',
  host: {
    class: 'ui-metric',
    '[class.flash]': 'flashing()',
    '[class.warn]': "tone() === 'warn'",
    '[class.dense]': 'dense()',
  },
  template: `
    <div class="ui-metric-label">{{ label() }}</div>
    <div class="ui-metric-value">
      {{ value() }}
      @if (secondaryValue()) {
        <small>{{ secondaryValue() }}</small>
      }
    </div>
    <div class="ui-metric-row">
      @if (delta()) {
        <span class="ui-metric-delta" [attr.data-trend]="trend()">
          <span class="material-icons" aria-hidden="true">{{ icon() }}</span>
          {{ deltaText() }}
        </span>
      }
      @if (previousText()) {
        <span>{{ previousText() }}</span>
      }
    </div>
    @if (extra()) {
      <div class="ui-metric-extra">{{ extra() }}</div>
    }
    <ng-content />
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
        padding: 18px var(--sp-5);
        background: var(--surface);
        border: var(--border-hair);
        border-radius: var(--radius-card);
        box-shadow: var(--shadow-card);
      }
      :host(.flash) {
        animation: ui-metric-flash 900ms var(--ease-standard);
      }
      @keyframes ui-metric-flash {
        from {
          background: var(--accent-wash);
        }
      }
      :host(.warn) {
        border-color: color-mix(in srgb, var(--tone-warn) 40%, transparent);
        background: color-mix(in srgb, var(--tone-warn) 7%, var(--surface));
      }
      :host(.warn) .ui-metric-value {
        color: var(--tone-warn);
      }
      :host(.dense) .ui-metric-value {
        font-size: 26px;
        white-space: nowrap;
      }
      :host(.dense) .ui-metric-value small {
        font-size: 15px;
      }
      .ui-metric-label {
        font-size: var(--fs-label);
        font-weight: 600;
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .ui-metric-value {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: var(--sp-2);
        margin: var(--sp-2) 0 6px;
        font-size: var(--fs-metric);
        font-weight: var(--fw-metric);
        line-height: 1.15;
        letter-spacing: -0.01em;
        font-variant-numeric: tabular-nums;
      }
      .ui-metric-value small {
        font-size: 16px;
        font-weight: 600;
        color: var(--ink-muted);
      }
      .ui-metric-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--sp-2);
        font-size: var(--fs-meta);
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }
      .ui-metric-delta {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-half);
        height: 22px;
        padding: 0 var(--sp-2) 0 var(--sp-1);
        border-radius: var(--radius-pill);
        font-size: var(--fs-label);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--tone-neutral);
        background: var(--surface-sunk);
      }
      .ui-metric-delta .material-icons {
        font-size: var(--sp-4);
      }
      .ui-metric-delta[data-trend='up'] {
        color: var(--tone-info);
        background: color-mix(in srgb, var(--tone-info) 12%, var(--surface));
      }
      .ui-metric-delta[data-trend='down'] {
        color: var(--tone-danger);
        background: color-mix(in srgb, var(--tone-danger) 12%, var(--surface));
      }
      .ui-metric-extra {
        margin-top: var(--sp-2);
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      @media (prefers-reduced-motion: reduce) {
        :host(.flash) {
          animation: none;
        }
      }
    `,
  ],
})
export class UiMetric {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly secondaryValue = input('');
  /** `null` = KPI simple, sin chip de variación. */
  readonly delta = input<UiMetricDelta | null>(null);
  /** "vs 463", "vs S/ 112,410.00"; en el KPI simple, su texto de abajo. */
  readonly previousText = input('');
  readonly extra = input('');
  readonly tone = input<'warn' | null>(null);
  readonly dense = input(false, { transform: booleanAttribute });

  protected readonly trend = computed(() => {
    const v = this.delta()?.value;
    if (v == null || Math.abs(v) < FLAT) return 'flat';
    return v > 0 ? 'up' : 'down';
  });
  protected readonly icon = computed(
    () => ({ up: 'arrow_upward', down: 'arrow_downward', flat: 'remove' })[this.trend()],
  );
  protected readonly deltaText = computed(() => {
    const delta = this.delta();
    if (!delta || delta.value == null) return 'Sin comparación';
    const { value, unit } = delta;
    if (unit === 'pts') return `${value > 0 ? '+' : value < 0 ? '−' : ''}${ONE_DECIMAL.format(Math.abs(value))} pts`;
    return `${ONE_DECIMAL.format(Math.abs(value))} %`;
  });

  protected readonly flashing = signal(false);
  private shown: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const v = this.value();
      untracked(() => {
        if (this.shown !== null && this.shown !== v) {
          this.flashing.set(false);
          clearTimeout(this.timer);
          // Un frame sin la clase para que la animación vuelva a correr.
          requestAnimationFrame(() => {
            this.flashing.set(true);
            this.timer = setTimeout(() => this.flashing.set(false), 900);
          });
        }
        this.shown = v;
      });
    });
  }
}
