import { Component, computed, input, output } from '@angular/core';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiRankList } from '../../../shared/ui/rank-list/rank-list';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { formatSoles } from '../../../shared/pipes/money';
import { BlockState } from '../../../shared/data-access/block-resource';
import { TopSalespeopleLimit, TopSalespersonView } from '../domain/dashboard.models';
import { sellerRanking } from '../domain/dashboard.format';
import { SalesChannelOption } from '../../../shared/utils/sales-channels';
import { formatPct } from '../../../shared/utils/number-format';
import { DashboardBlock } from './dashboard-block';

const LIMITS: UiSegmentedOption<TopSalespeopleLimit>[] = [
  { value: 3, label: 'Top 3' },
  { value: 5, label: 'Top 5' },
  { value: 7, label: 'Top 7' },
];

/**
 * Mejores vendedores — md 103 §6.6: ranking por venta neta del día,
 * filtrable por tamaño del top y por canal (cada filtro pide solo
 * `/top-salespeople`). El "% del día" es sobre la venta neta de `/sales`.
 */
@Component({
  selector: 'app-top-salespeople',
  imports: [DashboardBlock, UiEmpty, UiRankList, UiSegmented, UiSkeleton],
  template: `
    <app-dashboard-block
      title="Mejores vendedores"
      subtitle="Venta neta del día"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <div blockSkeleton class="rk-skeleton">
        @for (i of skeletonRows; track i) {
          <ui-skeleton [height]="32" />
        }
      </div>
      <div blockActions class="rk-actions">
        <ui-segmented
          ariaLabel="Tamaño del ranking"
          [options]="limits"
          [value]="limit()"
          (valueChange)="limitChange.emit($event)"
        />
        <ui-segmented
          ariaLabel="Canal del vendedor"
          [options]="channelOptions()"
          [value]="channelId()"
          (valueChange)="channelChange.emit($event)"
        />
      </div>

      @if (ranking(); as r) {
        @if (r.rows.length) {
          <ui-rank-list [rows]="r.rows" barColor="var(--chart-series-1)" />
          <div class="rk-foot">
            <span>El top {{ r.rows.length }} suma <b>{{ formatSoles(r.sum) }}</b></span>
            <b>{{ formatPct(r.dayShare) }} de la venta del día</b>
          </div>
        } @else {
          <ui-empty
            compact
            icon="leaderboard"
            [title]="emptyTitle()"
            body="El ranking aparece con el primer pedido del día."
          />
        }
      }
    </app-dashboard-block>
  `,
  styleUrl: './ranking.scss',
  host: { style: 'display: block; min-width: 0' },
})
export class TopSalespeople {
  readonly state = input.required<BlockState<TopSalespersonView[]>>();
  /** Venta neta del día (`/sales` → current.netAmount); 0 mientras no llega. */
  readonly dayNetAmount = input(0);
  readonly channels = input<SalesChannelOption[]>([]);
  readonly limit = input<TopSalespeopleLimit>(5);
  readonly channelId = input<number | null>(null);
  readonly limitChange = output<TopSalespeopleLimit>();
  readonly channelChange = output<number | null>();
  readonly retry = output<void>();

  protected readonly limits = LIMITS;
  protected readonly skeletonRows = [1, 2, 3, 4, 5];
  protected readonly formatSoles = formatSoles;
  protected readonly formatPct = formatPct;

  protected readonly channelOptions = computed<UiSegmentedOption<number | null>[]>(() => [
    { value: null, label: 'Todas' },
    ...this.channels().map((c) => ({ value: c.id, label: c.name })),
  ]);

  protected readonly ranking = computed(() => {
    const list = this.state().data;
    if (!list) return null;
    return sellerRanking(list, this.dayNetAmount(), this.channelId() === null, formatSoles);
  });

  protected readonly emptyTitle = computed(() => {
    const id = this.channelId();
    const name = id === null ? null : this.channels().find((c) => c.id === id)?.name;
    return name ? `Sin ventas en ${name} todavía` : 'Sin ventas todavía';
  });
}
