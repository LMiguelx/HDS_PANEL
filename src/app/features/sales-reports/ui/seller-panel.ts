import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission';
import { formatSoles } from '../../../shared/pipes/money';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDelta } from '../../../shared/ui/delta/delta';
import { UiDrawer } from '../../../shared/ui/drawer/drawer';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiTag } from '../../../shared/ui/tag/tag';
import { formatInt, formatPct } from '../../../shared/utils/number-format';
import {
  brandMixRows,
  originChips,
  sellerOrdersParams,
  teamChannelText,
  visitChips,
} from '../domain/salesperson-panel.format';
import { alertChips } from '../domain/salesperson-detail.format';
import { channelTag } from '../domain/salesperson-performance.format';
import {
  ChannelMedian,
  SalespersonBrandReport,
  SalespersonPerformanceRow,
} from '../domain/salesperson-performance.models';
import { VisitBar } from './visit-bar';

const SKELETON_BRANDS = [1, 2, 3, 4, 5, 6];

/**
 * Panel del vendedor (md 106 §6.6). Los KPIs, las visitas y el origen salen
 * de la fila del reporte; la venta por marca, de `/brands` (la página lo
 * pide al abrir y pasa el estado).
 */
@Component({
  selector: 'app-seller-panel',
  imports: [
    HasPermissionDirective,
    RouterLink,
    UiButton,
    UiDelta,
    UiDrawer,
    UiEmpty,
    UiSkeleton,
    UiTag,
    VisitBar,
  ],
  template: `
    <ui-drawer [ariaLabel]="row().salespersonName" (closed)="closed.emit()">
      <div drawerHead>
        <h2 class="sp-name">{{ row().salespersonName }}</h2>
        <div class="sp-meta">
          @if (tag(); as t) {
            <ui-tag [color]="t.color" [mix]="t.mix">{{ t.label }}</ui-tag>
          }
          <span>{{ periodText() }}</span>
          @for (a of alerts(); track a.alert) {
            <ui-tag color="var(--tone-warn)" [mix]="14" [icon]="a.icon" [title]="a.title">{{
              a.label
            }}</ui-tag>
          }
        </div>
      </div>

      <div class="sp-kpis">
        <div>
          <small>Pedidos</small>
          <b>{{ int(row().orders) }}</b>
          <ui-delta [value]="row().ordersChange" />
        </div>
        <div>
          <small>Venta</small>
          <b>{{ soles(row().netAmount) }}</b>
          <ui-delta [value]="row().netChange" />
        </div>
        <div>
          <small>Ticket</small>
          <b>{{ soles(row().averageTicket) }}</b>
        </div>
        <div>
          <small>Visitas</small>
          @if (row().visits.planned > 0) {
            <b>{{ int(row().visits.visited) }} / {{ int(row().visits.planned) }}</b>
            <span class="sp-kpi-sub">{{ pct(row().visits.visitedPercentage) }} de su ruta</span>
          } @else {
            <b>—</b>
          }
        </div>
      </div>

      <section>
        <h3 class="sp-h">Resultado de las visitas</h3>
        @if (row().visits.planned > 0) {
          <app-visit-bar
            class="sp-bar"
            size="lg"
            [planned]="row().visits.planned"
            [withOrder]="row().visits.withOrder"
            [noPurchase]="row().visits.noPurchase"
            [closed]="row().visits.closed"
          />
          <div class="sp-chips">
            @for (c of visits(); track c.label) {
              <span class="sp-chip" [class.muted]="c.muted">
                @if (c.dot) {
                  <i [style.background]="c.dot"></i>
                }
                {{ c.label }} <b>{{ c.value }}</b>
              </span>
            }
          </div>
        } @else {
          <p class="sp-sub">Sin clientes programados en el periodo</p>
        }
      </section>

      @if (origins().length) {
        <section>
          <h3 class="sp-h">Pedidos por origen</h3>
          <div class="sp-chips">
            @for (c of origins(); track c.label) {
              <span class="sp-chip"
                >{{ c.label }} <b>{{ c.value }}</b></span
              >
            }
          </div>
        </section>
      }

      <section>
        <h3 class="sp-h">Venta por marca</h3>
        <p class="sp-sub">
          Peso de cada marca en su venta, comparado con el {{ team() }}. Una diferencia negativa
          grande es una marca que puede empujar.
        </p>
        @if (brandsFailed()) {
          <ui-empty
            variant="error"
            icon="error"
            compact
            title="No se pudieron cargar las marcas"
            body="Intenta de nuevo en unos segundos."
            actionLabel="Reintentar"
            (action)="brandsRetry.emit()"
          />
        } @else {
          <div class="sp-mix sp-mix-head" aria-hidden="true">
            <span>Marca</span>
            <span class="num">Ped.</span>
            <span class="num">Venta</span>
            <span>Su % · equipo</span>
            <span class="num">Dif.</span>
          </div>
          @if (brands(); as b) {
            @for (m of mix(); track m.brandId) {
              <div class="sp-mix">
                <span class="sp-brand" [class.unsold]="m.unsold" [title]="m.name">{{
                  m.name
                }}</span>
                <span class="num">{{ m.orders }}</span>
                <span class="num">{{ m.net }}</span>
                <span class="sp-share" [title]="m.title">
                  <span class="sp-mb">
                    <span [style.width.%]="m.bar"></span>
                    <i [style.left]="'calc(' + m.marker + '% - 1px)'"></i>
                  </span>
                  <small>{{ m.shareText }}</small>
                </span>
                <span class="num sp-pts" [attr.data-trend]="m.trend">{{ m.diffText }}</span>
              </div>
            } @empty {
              <p class="sp-sub sp-none">Sin venta por marca en el periodo.</p>
            }
            <p class="sp-legend">
              <span><i></i>Su % de venta</span>
              <span><i class="t"></i>% del {{ teamOf(b) }}</span>
            </p>
          } @else {
            <div role="status" aria-label="Cargando marcas">
              @for (i of skeletonBrands; track i) {
                <div class="sp-mix">
                  <ui-skeleton [height]="14" width="70%" />
                  <ui-skeleton [height]="14" />
                  <ui-skeleton [height]="14" />
                  <ui-skeleton [height]="10" />
                  <ui-skeleton [height]="14" />
                </div>
              }
            </div>
          }
        }
      </section>

      <div drawerFoot class="sp-foot">
        <button
          *hasPermission="'order.view_all'"
          uiButton
          variant="secondary"
          type="button"
          routerLink="/pedidos"
          [queryParams]="ordersParams()"
        >
          <span class="material-icons" aria-hidden="true">receipt_long</span>
          Ver sus pedidos
        </button>
        <button
          uiButton
          variant="secondary"
          type="button"
          [disabled]="!brands()?.brands?.length"
          [loading]="exporting()"
          (click)="exportBrands.emit()"
        >
          <span class="material-icons" aria-hidden="true">download</span>
          Exportar marcas
        </button>
      </div>
    </ui-drawer>
  `,
  styles: [
    `
      .sp-name {
        margin: 0;
        font-size: 18px;
        font-weight: 700;
        color: var(--ink);
      }
      .sp-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--sp-2);
        margin-top: var(--sp-1);
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .sp-kpis {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
      }
      .sp-kpis > div {
        min-width: 0;
        padding: 10px var(--sp-3);
        border-radius: var(--radius-md);
        background: var(--surface-sunk);
      }
      .sp-kpis small {
        display: block;
        font-size: var(--fs-label);
        font-weight: 600;
        color: var(--ink-muted);
      }
      .sp-kpis b {
        display: block;
        margin: var(--sp-1) 0 2px;
        font-size: 17px;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .sp-kpi-sub {
        font-size: var(--fs-label);
        font-weight: 600;
        color: var(--ink-muted);
      }
      .sp-h {
        margin: 0 0 var(--sp-1);
        font-size: 15px;
        font-weight: 700;
        color: var(--ink);
      }
      .sp-sub {
        margin: 0 0 10px;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .sp-bar {
        margin: var(--sp-2) 0;
      }
      .sp-chips {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
      }
      .sp-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 28px;
        padding: 0 10px;
        border: var(--border-hair);
        border-radius: var(--radius-pill);
        background: var(--surface-sunk);
        font-size: var(--fs-meta);
        font-weight: 500;
        color: var(--ink);
        white-space: nowrap;
      }
      .sp-chip.muted {
        color: var(--ink-muted);
      }
      .sp-chip b {
        font-variant-numeric: tabular-nums;
      }
      .sp-chip i {
        width: 8px;
        height: 8px;
        border-radius: 50%;
      }
      .sp-mix {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 44px 92px 132px 64px;
        gap: 10px;
        align-items: center;
        padding: var(--sp-2) 0;
        border-bottom: var(--border-hair);
        font-size: var(--fs-meta);
        font-variant-numeric: tabular-nums;
      }
      .sp-mix-head {
        padding-top: 0;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--ink-muted);
        border-bottom: 1px solid var(--divider);
      }
      .num {
        text-align: right;
        white-space: nowrap;
      }
      .sp-brand {
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .sp-brand.unsold {
        color: var(--ink-muted);
      }
      .sp-share {
        display: flex;
        flex-direction: column;
        gap: var(--sp-1);
        min-width: 0;
      }
      .sp-share small {
        font-size: var(--fs-label);
        color: var(--ink-muted);
        white-space: nowrap;
      }
      .sp-mb {
        position: relative;
        height: 10px;
        border-radius: 5px;
        background: var(--faint);
      }
      .sp-mb span {
        position: absolute;
        inset: 0 auto 0 0;
        border-radius: 5px;
        background: var(--chart-series-1);
      }
      .sp-mb i {
        position: absolute;
        top: -3px;
        bottom: -3px;
        width: 2px;
        border-radius: 1px;
        background: var(--ink);
      }
      .sp-pts {
        font-size: var(--fs-label);
        font-weight: 700;
        color: var(--ink-muted);
      }
      .sp-pts[data-trend='up'] {
        color: var(--tone-info);
      }
      .sp-pts[data-trend='down'] {
        color: var(--tone-danger);
      }
      .sp-none {
        margin-top: 10px;
      }
      .sp-legend {
        display: flex;
        align-items: center;
        gap: 14px;
        margin: var(--sp-2) 0 0;
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .sp-legend i {
        display: inline-block;
        width: 12px;
        height: 8px;
        margin-right: 5px;
        border-radius: 3px;
        background: var(--chart-series-1);
      }
      .sp-legend i.t {
        width: 2px;
        height: 12px;
        border-radius: 1px;
        background: var(--ink);
        vertical-align: -2px;
      }
      .sp-foot {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        padding: var(--sp-4) var(--sp-6);
        border-top: var(--border-hair);
      }
      @media (max-width: 560px) {
        .sp-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
    `,
  ],
})
export class SellerPanel {
  /** Fila del reporte por vendedor (KPIs, visitas, origen y alertas). */
  readonly row = input.required<SalespersonPerformanceRow>();
  readonly medians = input<ChannelMedian[]>([]);
  readonly vs = input.required<string>();
  /** "sábado 19/12/2026" o "13/12 – 19/12/2026 · 7 días". */
  readonly periodText = input.required<string>();
  readonly from = input.required<string>();
  readonly to = input.required<string>();
  readonly originCode = input<string | null>(null);
  /** `/brands`; `null` mientras carga. */
  readonly brands = input<SalespersonBrandReport | null>(null);
  readonly brandsFailed = input(false);
  readonly exporting = input(false);

  readonly closed = output<void>();
  readonly brandsRetry = output<void>();
  readonly exportBrands = output<void>();

  protected readonly skeletonBrands = SKELETON_BRANDS;
  protected readonly int = formatInt;
  protected readonly pct = formatPct;
  protected readonly soles = formatSoles;
  protected readonly teamOf = teamChannelText;

  protected readonly tag = computed(() => channelTag(this.row().salesChannelCode));
  protected readonly alerts = computed(() => alertChips(this.row(), this.medians(), this.vs()));
  protected readonly visits = computed(() => visitChips(this.row()));
  protected readonly origins = computed(() => originChips(this.row()));
  protected readonly mix = computed(() => {
    const b = this.brands();
    return b ? brandMixRows(b) : [];
  });
  /** Antes de que llegue `/brands`, el canal sale de la fila. */
  protected readonly team = computed(() =>
    teamChannelText(this.brands() ?? { salesChannelName: this.row().salesChannelName }),
  );
  protected readonly ordersParams = computed(() =>
    sellerOrdersParams(this.row(), this.from(), this.to(), this.originCode()),
  );
}
