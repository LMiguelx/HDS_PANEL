import { Component, computed, input, output } from '@angular/core';
import { formatSoles } from '../../../shared/pipes/money';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiMetric, UiMetricDelta } from '../../../shared/ui/metric/metric';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../../../shared/data-access/block-resource';
import { DashboardSalesView } from '../domain/dashboard.models';
import { percentChange, pointsChange } from '../domain/dashboard.format';
import { formatInt, formatPct } from '../../../shared/utils/number-format';

interface KpiVM {
  key: string;
  label: string;
  value: string;
  secondaryValue?: string;
  delta: UiMetricDelta;
  previousText: string;
  extra?: string;
}

/**
 * Fila de 4 KPIs — md 103 §6.2: hoy contra el mismo día de la semana
 * pasada (hasta la misma hora si la fecha es hoy).
 */
@Component({
  selector: 'app-kpi-row',
  imports: [UiCard, UiEmpty, UiMetric, UiSkeleton],
  template: `
    @if (state().status === 'error' && !state().data) {
      <ui-card variant="block">
        <ui-empty
          variant="error"
          title="No se pudo cargar"
          body="Intenta de nuevo en unos segundos."
          actionLabel="Reintentar"
          (action)="retry.emit()"
        />
      </ui-card>
    } @else if (kpis(); as list) {
      <div class="kpis">
        @for (k of list; track k.key) {
          <ui-metric
            [label]="k.label"
            [value]="k.value"
            [secondaryValue]="k.secondaryValue ?? ''"
            [delta]="k.delta"
            [previousText]="k.previousText"
            [extra]="k.extra ?? ''"
          />
        }
      </div>
    } @else {
      <div class="kpis" role="status" aria-label="Cargando">
        @for (i of four; track i) {
          <ui-card variant="block">
            <div class="kpi-sk">
              <ui-skeleton [height]="12" width="90px" />
              <ui-skeleton [height]="30" width="60%" />
              <ui-skeleton [height]="14" width="70%" />
            </div>
          </ui-card>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .kpis {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: var(--sp-4);
      }
      .kpi-sk {
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
      }
    `,
  ],
})
export class KpiRow {
  readonly state = input.required<BlockState<DashboardSalesView>>();
  readonly retry = output<void>();
  protected readonly four = [1, 2, 3, 4];

  protected readonly kpis = computed<KpiVM[] | null>(() => {
    const d = this.state().data;
    if (!d) return null;
    const cur = d.current;
    const prev = d.comparison.figures;
    const pct = (a: number, b: number): UiMetricDelta => ({ value: percentChange(a, b), unit: '%' });
    return [
      {
        key: 'orders',
        label: 'Pedidos',
        value: formatInt(cur.orders),
        delta: pct(cur.orders, prev.orders),
        previousText: `vs ${formatInt(prev.orders)}`,
      },
      {
        key: 'net',
        label: 'Venta neta',
        value: formatSoles(cur.netAmount),
        delta: pct(cur.netAmount, prev.netAmount),
        previousText: `vs ${formatSoles(prev.netAmount)}`,
      },
      {
        key: 'ticket',
        label: 'Ticket promedio',
        value: formatSoles(cur.averageTicket),
        delta: pct(cur.averageTicket, prev.averageTicket),
        previousText: `vs ${formatSoles(prev.averageTicket)}`,
      },
      {
        key: 'bonus',
        label: 'Pedidos con bonificación',
        value: formatInt(cur.bonusOrders),
        secondaryValue: formatPct(cur.bonusOrdersPercentage),
        delta: {
          value: pointsChange(cur.bonusOrdersPercentage, prev.bonusOrdersPercentage, prev.orders),
          unit: 'pts',
        },
        previousText: `vs ${formatInt(prev.bonusOrders)} · ${formatPct(prev.bonusOrdersPercentage)}`,
        extra: `${formatInt(cur.bonusLines)} líneas bonificadas · ${formatInt(cur.bonusUnits)} u.`,
      },
    ];
  });
}
