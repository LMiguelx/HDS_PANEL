import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, model, output } from '@angular/core';
import { formatSoles } from '../../../shared/pipes/money';
import { UiCard } from '../../../shared/ui/card/card';
import { UiDelta } from '../../../shared/ui/delta/delta';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiTag } from '../../../shared/ui/tag/tag';
import { UiToggle } from '../../../shared/ui/toggle/toggle';
import { formatDecimal, formatInt } from '../../../shared/utils/number-format';
import {
  DEFAULT_DETAIL_SORT,
  DetailGroup,
  DetailSort,
  DetailSortKey,
  alertChips,
  dayGroups,
  detailColumns,
  detailSubtitle,
  distinctSellers,
  medianItems,
  nextDetailSort,
  rankChange,
  sortDetailRows,
  visitsText,
  visitsTitle,
  workdayCell,
} from '../domain/salesperson-detail.format';
import { channelTag } from '../domain/salesperson-performance.format';
import {
  SalespersonPerformanceReport,
  SalespersonPerformanceRow,
} from '../domain/salesperson-performance.models';
import { VisitBar } from './visit-bar';

const GROUP_OPTIONS: UiSegmentedOption<DetailGroup>[] = [
  { value: 'seller', label: 'Por vendedor' },
  { value: 'day', label: 'Por día' },
];

const SKELETON_ROWS = [1, 2, 3, 4, 5, 6];

/**
 * Detalle por vendedor (md 106 §6.5): tabla v2 con orden por cualquier
 * columna, chips de alerta, "Solo alertas" (en el navegador), medianas y
 * vista Por día (filas del pedido `groupBy=DAY` que hace la página).
 * El orden, la vista y el filtro de alertas los guarda la página (`model`),
 * que los usa también para el Excel (Fase 5).
 */
@Component({
  selector: 'app-seller-detail-table',
  imports: [NgTemplateOutlet, UiCard, UiDelta, UiSegmented, UiSkeleton, UiTag, UiToggle, VisitBar],
  template: `
    <ui-card variant="block" title="Detalle por vendedor" [subtitle]="subtitle()">
      <div cardActions class="sdt-actions">
        @if (multiDay()) {
          <ui-segmented ariaLabel="Ver el detalle" [options]="groupOptions" [(value)]="group" />
        }
        <ui-toggle
          compact
          tone="warn"
          [label]="'Solo alertas (' + int(report().totals.alertedSalespeople) + ')'"
          [disabled]="view() === 'day'"
          [checked]="onlyAlerts() && view() === 'seller'"
          (checkedChange)="onlyAlerts.set($event)"
        />
      </div>

      @if (medians().length) {
        <p class="sdt-medians">
          <span class="material-icons" aria-hidden="true">insights</span>
          <span>Mediana de pedidos por vendedor:</span>
          @for (m of medians(); track m.label; let last = $last) {
            <span
              >{{ m.label }} <b>{{ m.value }}</b
              >{{ m.noAlerts ? ' (sin alertas)' : '' }}</span
            >
            @if (!last) {
              <span aria-hidden="true">·</span>
            }
          }
        </p>
      }

      <div class="ui-table-scroll sdt-scroll">
        <table class="ui-table-grid ui-table-v2">
          <thead>
            <tr>
              @for (c of columns(); track c.key) {
                <th
                  scope="col"
                  [class.num]="c.numeric"
                  [attr.aria-sort]="
                    activeSort().key === c.key
                      ? activeSort().dir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : null
                  "
                >
                  <button
                    type="button"
                    class="ui-th-sort"
                    [class.active]="activeSort().key === c.key"
                    (click)="sortBy(c.key)"
                  >
                    {{ c.label }}
                    @if (activeSort().key === c.key) {
                      <span class="material-icons" aria-hidden="true">{{
                        activeSort().dir === 'asc' ? 'arrow_upward' : 'arrow_downward'
                      }}</span>
                    }
                  </button>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @if (view() === 'day') {
              @if (dayFailed()) {
                <tr class="sdt-static">
                  <td [attr.colspan]="columns().length" class="sdt-day-error">
                    No se pudo cargar la vista por día.
                    <button type="button" class="sdt-link" (click)="dayRetry.emit()">
                      Reintentar
                    </button>
                  </td>
                </tr>
              } @else if (dayRows(); as rows) {
                @for (g of groups(); track g.date) {
                  <tr class="sdt-day sdt-static">
                    <td [attr.colspan]="columns().length">{{ g.title }}</td>
                  </tr>
                  @for (r of g.rows; track r.salespersonId) {
                    <tr
                      class="sdt-row"
                      tabindex="0"
                      (click)="sellerSelect.emit(r.salespersonId)"
                      (keydown.enter)="sellerSelect.emit(r.salespersonId)"
                    >
                      <ng-container *ngTemplateOutlet="cells; context: { $implicit: r }" />
                    </tr>
                  }
                }
              } @else {
                @for (i of skeletonRows; track i) {
                  <tr class="sdt-static" aria-hidden="true">
                    @for (c of columns(); track c.key) {
                      <td><ui-skeleton [height]="14" [width]="c.numeric ? '48px' : '140px'" /></td>
                    }
                  </tr>
                }
              }
            } @else {
              @for (r of rows(); track r.salespersonId) {
                <tr
                  class="sdt-row"
                  [class.sdt-alert]="r.alerts.length > 0"
                  tabindex="0"
                  (click)="sellerSelect.emit(r.salespersonId)"
                  (keydown.enter)="sellerSelect.emit(r.salespersonId)"
                >
                  <ng-container *ngTemplateOutlet="cells; context: { $implicit: r }" />
                </tr>
              }
            }
          </tbody>
          <tfoot>
            <tr>
              <td></td>
              <td>Equipo · {{ int(totals().salespeople) }} vendedores</td>
              @if (showDays()) {
                <td></td>
              }
              <td class="num">
                <div class="sdt-stack">
                  {{ int(totals().orders) }}
                  <ui-delta [value]="totals().ordersChange" />
                </div>
              </td>
              <td class="num">
                <div class="sdt-stack">
                  {{ soles(totals().netAmount) }}
                  <ui-delta [value]="totals().netChange" />
                </div>
              </td>
              <td class="num">{{ soles(totals().averageTicket) }}</td>
              <td class="num">
                @if (totals().visits.planned > 0) {
                  {{ visits(totals().visits).visited }}{{ visits(totals().visits).rest }}
                } @else {
                  —
                }
              </td>
              <td></td>
              <td></td>
              <td class="num">{{ kg(totals().weightKg) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p class="sdt-note">
        <span class="material-icons" aria-hidden="true">info</span>
        <span
          ><b>Alertas:</b> "Bajo la mediana" = menos del 70 % de los pedidos de la mediana de su
          canal (canales con 3 o más vendedores). "Cayó" = su venta bajó 20 % o más
          {{ vsSentence() }} <b>Visitas:</b> clientes programados en su ruta que visitó (con pedido,
          no compró o cerrado). Pedidos de campo, televentas y mostrador se suman; el detalle por
          origen está en el vendedor.</span
        >
      </p>
    </ui-card>

    <ng-template #cells let-r>
      <td class="num">
        @if (r.rank !== null) {
          @let rc = rank(r);
          <span class="sdt-rank">
            {{ r.rank }}
            <small [attr.data-trend]="rc.trend">
              <span class="material-icons" aria-hidden="true">{{ rc.icon }}</span>
              {{ rc.places ?? '' }}
            </small>
          </span>
        }
      </td>
      <td>
        <div class="sdt-who">
          <div class="sdt-name">
            <span>{{ r.salespersonName }}</span>
            @if (showChannel()) {
              @if (tag(r.salesChannelCode); as t) {
                <ui-tag [color]="t.color" [mix]="t.mix">{{ t.label }}</ui-tag>
              }
            }
          </div>
          @if (r.alerts.length) {
            <div class="sdt-tags">
              @for (a of alerts(r); track a.alert) {
                <ui-tag color="var(--tone-warn)" [mix]="14" [icon]="a.icon" [title]="a.title">{{
                  a.label
                }}</ui-tag>
              }
            </div>
          }
        </div>
      </td>
      @if (showDays()) {
        <td class="num">{{ int(r.workedDays) }}</td>
      }
      <td class="num">
        <div class="sdt-stack">
          <b class="sdt-strong">{{ int(r.orders) }}</b>
          <ui-delta [value]="r.ordersChange" />
        </div>
      </td>
      <td class="num">
        <div class="sdt-stack">
          <b>{{ soles(r.netAmount) }}</b>
          <ui-delta [value]="r.netChange" />
        </div>
      </td>
      <td class="num">{{ soles(r.averageTicket) }}</td>
      <td class="num">
        @if (r.visits.planned > 0) {
          @let v = visits(r.visits);
          <span class="sdt-visits" [title]="visitsTitle(r.visits)">
            <app-visit-bar
              size="sm"
              [planned]="r.visits.planned"
              [withOrder]="r.visits.withOrder"
              [noPurchase]="r.visits.noPurchase"
              [closed]="r.visits.closed"
            />
            <span
              ><b class="sdt-strong">{{ v.visited }}</b
              >{{ v.rest }}</span
            >
          </span>
        } @else {
          —
        }
      </td>
      <td class="num">
        @if (workday(r); as w) {
          <div class="sdt-stack">
            <span>{{ w.range }}</span>
            @if (w.duration) {
              <span class="sdt-sub">{{ w.duration }}</span>
            }
          </div>
        } @else {
          —
        }
      </td>
      <td class="num">{{ r.ordersPerHour === null ? '—' : dec(r.ordersPerHour) }}</td>
      <td class="num sdt-muted">{{ kg(r.weightKg) }}</td>
    </ng-template>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .sdt-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--sp-4);
      }
      .sdt-medians {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--sp-2);
        margin: calc(-1 * var(--sp-1)) 0 var(--sp-3);
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .sdt-medians .material-icons {
        font-size: 18px;
      }
      .sdt-medians b {
        color: var(--ink);
        font-variant-numeric: tabular-nums;
      }
      .sdt-scroll {
        max-height: 620px;
        overflow: auto;
      }
      .sdt-row {
        cursor: pointer;
      }
      .sdt-alert td:first-child {
        box-shadow: inset 3px 0 0 var(--tone-warn);
      }
      .sdt-day td,
      .sdt-day:hover td {
        font-size: var(--fs-meta);
        font-weight: 700;
        background: var(--surface-sunk);
      }
      tbody .sdt-static:hover,
      tbody .sdt-static:hover td:first-child {
        background: var(--surface);
      }
      tbody .sdt-day:hover td:first-child {
        background: var(--surface-sunk);
      }
      .sdt-day-error {
        color: var(--ink-muted);
      }
      .sdt-link {
        padding: 0;
        border: 0;
        background: none;
        font: inherit;
        font-weight: 600;
        color: var(--accent-ink);
        cursor: pointer;
      }
      .sdt-rank {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        font-weight: 700;
      }
      .sdt-rank small {
        display: inline-flex;
        align-items: center;
        font-size: 11px;
        font-weight: 700;
        color: var(--ink-muted);
      }
      .sdt-rank small .material-icons {
        font-size: 14px;
      }
      .sdt-rank small[data-trend='up'] {
        color: var(--tone-info);
      }
      .sdt-rank small[data-trend='down'] {
        color: var(--tone-danger);
      }
      .sdt-who {
        display: flex;
        flex-direction: column;
        gap: var(--sp-1);
        min-width: 0;
      }
      .sdt-name {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        font-weight: 600;
      }
      .sdt-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .sdt-stack {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 2px;
      }
      .sdt-strong {
        font-weight: 600;
      }
      .sdt-sub {
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .sdt-muted {
        color: var(--ink-muted);
      }
      .sdt-visits {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-2);
      }
      .sdt-note {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-2);
        margin: 14px 0 0;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .sdt-note .material-icons {
        font-size: 18px;
      }
    `,
  ],
})
export class SellerDetailTable {
  /** Reporte por vendedor: filas, totales y medianas. */
  readonly report = input.required<SalespersonPerformanceReport>();
  /** Filas del pedido `groupBy=DAY`; `null` mientras carga (solo en Por día). */
  readonly dayRows = input<SalespersonPerformanceRow[] | null>(null);
  readonly dayFailed = input(false);
  /** Periodo de más de un día: segmentado, "Días trab." y "Jornada prom.". */
  readonly multiDay = input(false);
  readonly vs = input.required<string>();
  /** Chip de canal solo con el filtro Canal en Todos (§5). */
  readonly showChannel = input(true);

  readonly sort = model<DetailSort>(DEFAULT_DETAIL_SORT);
  readonly group = model<DetailGroup>('seller');
  readonly onlyAlerts = model(false);

  readonly sellerSelect = output<number>();
  readonly dayRetry = output<void>();

  protected readonly groupOptions = GROUP_OPTIONS;
  protected readonly skeletonRows = SKELETON_ROWS;
  protected readonly int = formatInt;
  protected readonly dec = formatDecimal;
  protected readonly soles = formatSoles;
  protected readonly rank = rankChange;
  protected readonly tag = channelTag;
  protected readonly workday = workdayCell;
  protected readonly visits = visitsText;
  protected readonly visitsTitle = visitsTitle;
  /** "vs sem. ant." ya termina en punto: no repetirlo al cerrar la frase. */
  protected readonly vsSentence = computed(() =>
    this.vs().endsWith('.') ? this.vs() : this.vs() + '.',
  );
  protected readonly kg = (n: number) => `${formatDecimal(n)} kg`;

  /** Vista efectiva: con un solo día siempre Por vendedor. */
  readonly view = computed<DetailGroup>(() => (this.multiDay() ? this.group() : 'seller'));
  protected readonly showDays = computed(() => this.multiDay() && this.view() === 'seller');
  protected readonly columns = computed(() => detailColumns(this.multiDay(), this.view()));
  protected readonly totals = computed(() => this.report().totals);
  protected readonly medians = computed(() => medianItems(this.report().medians));

  /** Si la columna del orden no está en esta vista ("Días trab."), vuelve a #. */
  protected readonly activeSort = computed(() =>
    this.columns().some((c) => c.key === this.sort().key) ? this.sort() : DEFAULT_DETAIL_SORT,
  );

  protected readonly rows = computed(() => {
    const all = this.report().rows;
    const list = this.onlyAlerts() ? all.filter((r) => r.alerts.length > 0) : all;
    return sortDetailRows(list, this.activeSort());
  });
  protected readonly groups = computed(() => dayGroups(this.dayRows() ?? [], this.activeSort()));

  protected readonly subtitle = computed(() => {
    if (this.view() === 'day') {
      const rows = this.dayRows();
      return detailSubtitle(rows ? distinctSellers(rows) : this.report().rows.length);
    }
    return detailSubtitle(this.rows().length);
  });

  protected alerts(r: SalespersonPerformanceRow) {
    return alertChips(r, this.report().medians, this.vs());
  }

  protected sortBy(key: DetailSortKey): void {
    this.sort.set(nextDetailSort(this.activeSort(), key));
  }
}
