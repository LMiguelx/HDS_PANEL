import { Component, computed, input, output } from '@angular/core';
import { UiDelta } from '../../../shared/ui/delta/delta';
import { ReachRow } from '../domain/reach-chart.models';

/**
 * Gráfico de barras por filas (md 105 §6.3 "Venta vs alcance", md 106 §6.4
 * "Top 10 vendedores"): por fila, la medida principal (barra gruesa + valor
 * y %), la secundaria (barra delgada, escala fija `secondaryMax`) y una
 * última columna: bonificación (mini gráfico circular) o variación.
 * Genérico: filas y cabeceras vienen de fuera, para moverlo a `shared/ui`
 * si se repite. Las barras crecen una vez al aparecer (700 ms, escalonadas
 * 40 ms). `variant` ajusta medidas y la vista angosta de cada reporte.
 */
@Component({
  selector: 'app-reach-chart',
  imports: [UiDelta],
  host: { '[class]': "'rc-' + variant()" },
  template: `
    <div class="rc-head" aria-hidden="true">
      @for (h of headers(); track $index) {
        <span>{{ h }}</span>
      }
    </div>
    <div class="rc-rows" role="list">
      @for (r of rows(); track r.name; let i = $index) {
        <div
          class="rc-row"
          role="listitem"
          [class.other]="r.id === null"
          [attr.tabindex]="r.id === null ? null : 0"
          [title]="r.name"
          (click)="pick(r)"
          (keydown.enter)="pick(r)"
        >
          <div class="rc-name">
            <span class="rc-text">{{ r.name }}</span>
            @if (r.tag; as t) {
              <span class="rc-tag" [style.--tag]="t.color" [style.--tag-mix.%]="t.mix">{{
                t.label
              }}</span>
            }
            @if (r.flag) {
              <span class="material-icons rc-flag" title="En alerta" aria-label="En alerta"
                >warning</span
              >
            }
          </div>
          <div class="rc-main">
            <div class="rc-track">
              <span
                [style.width.%]="ratio(r.value, maxValue())"
                [style.animation-delay.ms]="i * 40"
              ></span>
            </div>
            <b
              >{{ r.valueText }}<small>{{ r.shareText }}</small></b
            >
          </div>
          <div class="rc-secondary">
            @if (r.secondary === null) {
              <span class="rc-muted">{{ r.secondaryText }}</span>
            } @else {
              <div class="rc-track thin">
                <span
                  [style.width.%]="ratio(r.secondary, secondaryMax())"
                  [style.animation-delay.ms]="i * 40"
                ></span>
              </div>
              <b>{{ r.secondaryText }}</b>
            }
          </div>
          <div class="rc-end">
            @if (r.id !== null) {
              @if (end() === 'delta') {
                <ui-delta [value]="r.delta ?? null" />
              } @else if (r.bonus; as b) {
                <span class="rc-pie" aria-hidden="true" [style.--pct.%]="b.percent"></span>
                <span
                  ><b>{{ b.count }}</b> · {{ b.percentText }}</span
                >
              } @else {
                <span class="rc-muted">Sin bonificación</span>
              }
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
        --rc-cols: minmax(150px, 220px) minmax(0, 1fr) minmax(150px, 200px) 150px;
        --rc-bar: 14px;
        --rc-value-min: 150px;
      }
      :host(.rc-seller) {
        --rc-cols: minmax(190px, 260px) minmax(0, 1fr) minmax(140px, 190px) 112px;
        --rc-bar: 12px;
        --rc-value-min: 140px;
      }
      .rc-head,
      .rc-row {
        display: grid;
        grid-template-columns: var(--rc-cols);
        gap: var(--sp-4);
        align-items: center;
      }
      .rc-head {
        padding: 0 0 10px;
        margin-bottom: 6px;
        border-bottom: 1px solid var(--hairline);
        font-size: var(--fs-label);
        font-weight: 600;
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .rc-head > :first-child,
      .rc-name {
        padding-left: 6px;
      }
      :host(.rc-seller) .rc-head > :last-child {
        text-align: right;
      }
      .rc-row {
        padding: 7px 0;
        border-radius: var(--radius-sm-control);
        cursor: pointer;
      }
      :host(.rc-seller) .rc-row {
        padding: 6px 0;
      }
      .rc-row:hover {
        background: var(--surface-sunk);
      }
      .rc-row:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .rc-row.other {
        cursor: default;
      }
      .rc-name {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        min-width: 0;
        font-weight: 600;
      }
      .rc-text {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .rc-row.other .rc-name {
        font-weight: 500;
        color: var(--ink-muted);
      }
      .rc-tag {
        flex: none;
        display: inline-flex;
        align-items: center;
        height: 20px;
        padding: 0 7px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.02em;
        white-space: nowrap;
        color: var(--tag);
        background: color-mix(in srgb, var(--tag) var(--tag-mix), var(--surface));
      }
      .rc-flag {
        flex: none;
        font-size: var(--sp-4);
        color: var(--tone-warn);
      }
      .rc-main,
      .rc-secondary,
      .rc-end {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        min-width: 0;
        font-size: var(--fs-meta);
        font-variant-numeric: tabular-nums;
      }
      .rc-main {
        gap: 10px;
      }
      :host(.rc-seller) .rc-end {
        justify-content: flex-end;
        padding-right: 6px;
      }
      .rc-track {
        flex: 1;
        height: var(--rc-bar);
        border-radius: calc(var(--rc-bar) / 2);
        background: var(--faint);
        overflow: hidden;
      }
      .rc-track span {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: var(--chart-series-1);
        transform-origin: left;
        animation: rc-grow 700ms var(--ease-standard) both;
      }
      .rc-row.other .rc-track span {
        background: var(--chart-other);
      }
      .rc-track.thin {
        height: var(--sp-2);
        border-radius: 4px;
      }
      .rc-track.thin span {
        background: var(--chart-series-3);
      }
      .rc-main b {
        min-width: var(--rc-value-min);
        text-align: right;
        white-space: nowrap;
      }
      .rc-main b small {
        margin-left: var(--sp-1);
        font-size: var(--fs-label);
        font-weight: 500;
        color: var(--ink-muted);
      }
      .rc-secondary b {
        min-width: 30px;
        text-align: right;
      }
      .rc-muted {
        color: var(--ink-muted);
      }
      .rc-pie {
        flex: none;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: conic-gradient(var(--chart-series-2) var(--pct), var(--faint) 0);
      }
      @keyframes rc-grow {
        from {
          transform: scaleX(0);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .rc-track span {
          animation: none;
        }
      }
      // Contenido < 1000 px, sin cabecera de columnas. Marcas: cada fila
      // apilada. Vendedores: nombre y variación arriba, barras abajo.
      @container content (max-width: 1000px) {
        .rc-head {
          display: none;
        }
        .rc-row {
          grid-template-columns: minmax(0, 1fr);
          gap: 6px;
          padding: 10px 6px;
        }
        .rc-name {
          padding-left: 0;
        }
        :host(.rc-seller) .rc-row {
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 6px var(--sp-3);
        }
        :host(.rc-seller) .rc-name {
          order: 1;
        }
        :host(.rc-seller) .rc-end {
          order: 2;
          padding-right: 0;
        }
        :host(.rc-seller) .rc-main {
          order: 3;
          grid-column: 1 / -1;
        }
        :host(.rc-seller) .rc-secondary {
          order: 4;
          grid-column: 1 / -1;
        }
      }
    `,
  ],
})
export class ReachChart {
  readonly rows = input.required<ReachRow[]>();
  /** Cabeceras de las 4 columnas. */
  readonly headers = input.required<readonly string[]>();
  /** Escala de la barra secundaria (p. ej. el mayor de TODAS las filas, no solo las visibles). */
  readonly secondaryMax = input.required<number>();
  /** Última columna: bonificación (marcas) o variación (vendedores). */
  readonly end = input<'bonus' | 'delta'>('bonus');
  /** Medidas de cada reporte: `brand` (md 105) o `seller` (md 106). */
  readonly variant = input<'brand' | 'seller'>('brand');
  /** Clic o Enter en una fila con `id`. */
  readonly select = output<number>();

  protected readonly maxValue = computed(() => Math.max(0, ...this.rows().map((r) => r.value)));

  protected ratio(value: number, max: number): number {
    return max > 0 ? Math.max(0, (value / max) * 100) : 0;
  }

  protected pick(r: ReachRow): void {
    if (r.id !== null) this.select.emit(r.id);
  }
}
