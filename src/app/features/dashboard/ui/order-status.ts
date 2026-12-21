import { Component, computed, input, output } from '@angular/core';
import { formatSoles } from '../../../shared/pipes/money';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStackedBar, UiStackedSegment } from '../../../shared/ui/stacked-bar/stacked-bar';
import { BlockState } from '../../../shared/data-access/block-resource';
import { DashboardSalesView } from '../domain/dashboard.models';
import { ORDER_STATUS_COLOR } from '../domain/dashboard.format';
import { formatInt } from '../../../shared/utils/number-format';
import { DashboardBlock } from './dashboard-block';

/**
 * Pedidos por estado — md 103 §6.4: barra apilada sin anulados, leyenda de
 * todos los estados, avance de facturación del ERP, origen y marca top.
 */
@Component({
  selector: 'app-order-status',
  imports: [DashboardBlock, UiSkeleton, UiStackedBar],
  templateUrl: './order-status.html',
  styleUrl: './order-status.scss',
  host: { style: 'display: block; min-width: 0' },
})
export class OrderStatus {
  readonly state = input.required<BlockState<DashboardSalesView>>();
  readonly retry = output<void>();

  protected readonly formatInt = formatInt;
  protected readonly formatSoles = formatSoles;

  private readonly data = computed(() => this.state().data);

  private readonly cancelled = computed(
    () => this.data()?.byStatus.find((s) => s.statusCode === 'CANCELLED')?.count ?? 0,
  );

  protected readonly subtitle = computed(() => {
    const d = this.data();
    if (!d) return '';
    const n = this.cancelled();
    return `${formatInt(d.current.orders)} pedidos del día${n ? ` · ${formatInt(n)} anulados aparte` : ''}`;
  });

  protected readonly segments = computed<UiStackedSegment[]>(() =>
    (this.data()?.byStatus ?? [])
      .filter((s) => s.statusCode !== 'CANCELLED' && s.count > 0)
      .map((s) => ({ value: s.count, color: this.colorOf(s.statusCode), label: s.statusName })),
  );

  protected readonly legend = computed(() =>
    (this.data()?.byStatus ?? []).map((s) => ({
      ...s,
      color: this.colorOf(s.statusCode),
      amount: s.statusCode === 'CANCELLED' ? 'no suma' : formatSoles(s.netAmount),
    })),
  );

  protected readonly sent = computed(
    () => this.data()?.byStatus.find((s) => s.statusCode === 'SENT_TO_BILLING')?.count ?? 0,
  );
  protected readonly erpSegments = computed<UiStackedSegment[]>(() => [
    { value: this.data()?.erpUploadedCount ?? 0, color: 'var(--tone-ok)', label: 'Facturados por el ERP' },
  ]);

  private colorOf(code: string): string {
    return ORDER_STATUS_COLOR[code] ?? 'var(--tone-neutral)';
  }
}
