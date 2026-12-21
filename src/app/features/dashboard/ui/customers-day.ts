import { Component, computed, input, output } from '@angular/core';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStackedBar, UiStackedSegment } from '../../../shared/ui/stacked-bar/stacked-bar';
import { BlockState } from '../../../shared/data-access/block-resource';
import { DashboardCustomersView } from '../domain/dashboard.models';
import { share } from '../domain/dashboard.format';
import { SalesChannelOption } from '../../../shared/utils/sales-channels';
import { formatInt, formatPct } from '../../../shared/utils/number-format';
import { DashboardBlock } from './dashboard-block';

/**
 * Clientes del día — md 103 §6.5: programados en la ruta, cuántos se
 * visitaron y cómo terminaron, filtrable por canal del vendedor (pide solo
 * `/customers`).
 */
@Component({
  selector: 'app-customers-day',
  imports: [DashboardBlock, UiSegmented, UiSkeleton, UiStackedBar],
  templateUrl: './customers-day.html',
  styleUrl: './customers-day.scss',
  host: { style: 'display: block; min-width: 0' },
})
export class CustomersDay {
  readonly state = input.required<BlockState<DashboardCustomersView>>();
  readonly channels = input<SalesChannelOption[]>([]);
  readonly channelId = input<number | null>(null);
  readonly channelChange = output<number | null>();
  readonly retry = output<void>();

  protected readonly formatInt = formatInt;
  protected readonly formatPct = formatPct;

  protected readonly channelOptions = computed<UiSegmentedOption<number | null>[]>(() => [
    { value: null, label: 'Todos' },
    ...this.channels().map((c) => ({ value: c.id, label: c.name })),
  ]);

  private readonly parts = computed(() => {
    const d = this.state().data;
    if (!d) return [];
    const rest = Math.max(0, d.scheduled - d.ordered - d.noOrder - d.closed);
    return [
      { key: 'ordered', label: 'Con pedido', value: d.ordered, color: 'var(--tone-ok)' },
      { key: 'no-order', label: 'Sin compra', value: d.noOrder, color: 'var(--tone-warn)' },
      { key: 'closed', label: 'Cerrados', value: d.closed, color: 'var(--tone-neutral)' },
      { key: 'pending', label: 'Pendientes', value: rest, color: 'var(--faint)' },
    ].map((p) => ({ ...p, pct: share(p.value, d.scheduled) }));
  });

  /** En la barra no va "Pendientes": es la pista vacía. */
  protected readonly segments = computed<UiStackedSegment[]>(() =>
    this.parts().filter((p) => p.key !== 'pending'),
  );
  protected readonly legend = this.parts;
}
