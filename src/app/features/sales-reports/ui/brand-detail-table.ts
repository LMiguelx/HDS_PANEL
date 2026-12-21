import { Component, computed, input, model, output } from '@angular/core';
import { formatSoles } from '../../../shared/pipes/money';
import { UiCard } from '../../../shared/ui/card/card';
import { UiDelta } from '../../../shared/ui/delta/delta';
import { formatInt, formatPct, percentChange } from '../../../shared/utils/number-format';
import {
  BRAND_COLUMNS,
  BrandSort,
  BrandSortKey,
  DEFAULT_BRAND_SORT,
  brandTotals,
  brandVariation,
  nextBrandSort,
  sortBrandRows,
  unattributedNote,
} from '../domain/daily-summary.format';
import { DailySalesReport } from '../domain/daily-summary.models';

/**
 * Detalle por marca (md 105 §6.4): todas las marcas, orden por cualquier
 * columna (en el navegador), fila de totales y la nota de cómo se cuentan
 * pedidos y bonificación. Tabla v2 con cabecera fija y scroll propio.
 */
@Component({
  selector: 'app-brand-detail-table',
  imports: [UiCard, UiDelta],
  template: `
    <ui-card variant="block" title="Detalle por marca" [subtitle]="subtitle()">
      <div class="ui-table-scroll bdt-scroll">
        <table class="ui-table-grid ui-table-v2">
          <thead>
            <tr>
              @for (c of columns; track c.key) {
                <th
                  scope="col"
                  [class.num]="c.numeric"
                  [attr.aria-sort]="
                    sort().key === c.key
                      ? sort().dir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : null
                  "
                >
                  <button
                    type="button"
                    class="ui-th-sort"
                    [class.active]="sort().key === c.key"
                    (click)="sortBy(c.key)"
                  >
                    {{ c.label }}
                    @if (sort().key === c.key) {
                      <span class="material-icons" aria-hidden="true">{{
                        sort().dir === 'asc' ? 'arrow_upward' : 'arrow_downward'
                      }}</span>
                    }
                  </button>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (b of rows(); track b.brandId) {
              <tr
                class="bdt-row"
                tabindex="0"
                (click)="brandSelect.emit(b.brandId)"
                (keydown.enter)="brandSelect.emit(b.brandId)"
              >
                <td>
                  <b class="bdt-name">{{ b.brandName }}</b>
                </td>
                <td class="num">{{ int(b.orders) }}</td>
                <td class="num">{{ int(b.units) }}</td>
                <td class="num bdt-muted">{{ soles(b.grossAmount) }}</td>
                <td class="num bdt-muted">
                  {{ b.discountAmount ? soles(b.discountAmount) : '—' }}
                </td>
                <td class="num">
                  <b class="bdt-name">{{ soles(b.netAmount) }}</b>
                </td>
                <td class="num">
                  <span class="bdt-pct">
                    <i><span [style.width.%]="shareRatio(b.share)"></span></i>
                    {{ pct(b.share) }}
                  </span>
                </td>
                <td class="num">{{ soles(b.averageTicket) }}</td>
                <td class="num">
                  @if (b.bonusOrders) {
                    {{ int(b.bonusOrders) }}
                    <span class="bdt-muted">· {{ pct(b.bonusOrdersPercentage) }}</span>
                  } @else {
                    <span class="bdt-muted">—</span>
                  }
                </td>
                <td class="num">{{ b.bonusUnits ? int(b.bonusUnits) : '—' }}</td>
                <td class="num"><ui-delta [value]="variation(b)" /></td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr>
              <td>Total del día</td>
              <td class="num">{{ int(report().current.orders) }}</td>
              <td class="num">{{ int(totals().units) }}</td>
              <td class="num">{{ soles(totals().grossAmount) }}</td>
              <td class="num">{{ soles(totals().discountAmount) }}</td>
              <td class="num">{{ soles(totals().netAmount) }}</td>
              <td class="num">{{ pct(100) }}</td>
              <td class="num">{{ soles(report().current.averageTicket) }}</td>
              <td class="num">
                {{ int(report().current.bonusOrders) }} ·
                {{ pct(report().current.bonusOrdersPercentage) }}
              </td>
              <td class="num">{{ int(totals().bonusUnits) }}</td>
              <td class="num"><ui-delta [value]="totalVariation()" /></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="bdt-note">
        <span class="material-icons" aria-hidden="true">info</span>
        <span
          >Un pedido con varias marcas cuenta en cada una, por eso la suma de "Pedidos" por marca es
          mayor que el total del día. La bonificación se cuenta en la marca de la
          <b>promoción</b> (los productos que había que comprar), no en la del producto regalado.{{
            extraNote()
          }}</span
        >
      </p>
    </ui-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .bdt-scroll {
        max-height: 560px;
        overflow: auto;
      }
      .bdt-row {
        cursor: pointer;
      }
      .bdt-name {
        font-weight: 600;
      }
      .bdt-muted {
        color: var(--ink-muted);
      }
      .bdt-pct {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .bdt-pct i {
        display: inline-block;
        width: 46px;
        height: 6px;
        border-radius: 3px;
        background: var(--faint);
        overflow: hidden;
      }
      .bdt-pct i span {
        display: block;
        height: 100%;
        background: var(--chart-series-1);
      }
      .bdt-note {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-2);
        margin: 14px 0 0;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .bdt-note .material-icons {
        font-size: 18px;
      }
    `,
  ],
})
export class BrandDetailTable {
  readonly report = input.required<DailySalesReport>();
  /** Clic o Enter en una fila: Marcas y productos con esa marca (§6.3). */
  readonly brandSelect = output<number>();

  protected readonly columns = BRAND_COLUMNS;
  /** Orden actual; la página lo usa también para la hoja "Marcas" del Excel. */
  readonly sort = model<BrandSort>(DEFAULT_BRAND_SORT);
  protected readonly int = formatInt;
  protected readonly pct = formatPct;
  protected readonly soles = formatSoles;
  protected readonly variation = brandVariation;

  protected readonly rows = computed(() => sortBrandRows(this.report().brands, this.sort()));
  protected readonly totals = computed(() => brandTotals(this.report().brands));
  private readonly maxShare = computed(() =>
    Math.max(0, ...this.report().brands.map((b) => b.share)),
  );
  protected readonly totalVariation = computed(() =>
    percentChange(this.report().current.netAmount, this.report().comparison.netAmount),
  );
  protected readonly subtitle = computed(
    () =>
      `${formatInt(this.report().brands.length)} marcas · clic en una marca para ver sus productos`,
  );
  protected readonly extraNote = computed(() =>
    unattributedNote(this.report().unattributedBonusUnits),
  );

  protected shareRatio(share: number): number {
    const max = this.maxShare();
    return max > 0 ? Math.min(100, (share / max) * 100) : 0;
  }

  protected sortBy(key: BrandSortKey): void {
    this.sort.update((s) => nextBrandSort(s, key));
  }
}
