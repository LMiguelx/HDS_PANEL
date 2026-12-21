import { Component, computed, input, output } from '@angular/core';
import { formatSoles } from '../../../shared/pipes/money';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { TrendPoint, UiTrendChart } from '../../../shared/ui/trend-chart/trend-chart';
import { timeText, weekdayShortDateText } from '../../../shared/utils/date';
import { BlockState } from '../../../shared/data-access/block-resource';
import { DashboardHourlySalesView } from '../domain/dashboard.models';
import { hourRange, hourlyPhrase } from '../domain/dashboard.format';
import { DashboardBlock } from './dashboard-block';

/**
 * Ventas del día por hora — md 103 §6.3: venta neta acumulada de hoy contra
 * el mismo día de la semana pasada, con la marca "Ahora" y una frase que lo
 * resume.
 */
@Component({
  selector: 'app-hourly-sales',
  imports: [DashboardBlock, UiSkeleton, UiTrendChart],
  template: `
    <app-dashboard-block
      title="Ventas del día por hora"
      subtitle="Venta neta acumulada"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <ui-skeleton blockSkeleton [height]="220" />
      @if (comparisonLabel(); as cmp) {
        <div blockActions class="hs-legend">
          <span><i class="hs-today"></i>Hoy</span>
          <span><i class="hs-cmp"></i>{{ cmp }}</span>
        </div>
      }
      <ui-trend-chart
        [points]="points()"
        [nowIndex]="nowIndex()"
        currentName="Hoy"
        [comparisonName]="comparisonLabel()"
        [valueFormatter]="money"
      />
      @if (phrase(); as p) {
        <p class="hs-phrase">
          <span class="material-icons" aria-hidden="true" [attr.data-tone]="p.tone">{{ p.icon }}</span>
          <span>{{ p.before }}<b>{{ p.strong }}</b>{{ p.after }}</span>
        </p>
      }
    </app-dashboard-block>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .hs-legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-4);
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .hs-legend span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .hs-legend i {
        width: 14px;
        height: 3px;
        border-radius: 2px;
      }
      .hs-today {
        background: var(--chart-series-1);
      }
      .hs-cmp {
        background: repeating-linear-gradient(90deg, var(--chart-other) 0 4px, transparent 4px 7px);
      }
      .hs-phrase {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        margin: var(--sp-3) 0 0;
        padding: 10px var(--sp-3);
        border-radius: var(--radius-control);
        background: var(--surface-sunk);
        font-size: var(--fs-meta);
      }
      .hs-phrase .material-icons {
        font-size: var(--fs-icon-sm);
        color: var(--ink-muted);
      }
      .hs-phrase [data-tone='info'] {
        color: var(--tone-info);
      }
      .hs-phrase [data-tone='danger'] {
        color: var(--tone-danger);
      }
    `,
  ],
})
export class HourlySales {
  readonly state = input.required<BlockState<DashboardHourlySalesView>>();
  readonly retry = output<void>();
  protected readonly money = formatSoles;

  private readonly range = computed(() => hourRange(this.state().data?.hours ?? []));
  protected readonly points = computed<TrendPoint[]>(() =>
    this.range().map((h) => ({
      label: `${h.hour}:00`,
      current: h.currentCumulativeNetAmount,
      comparison: h.comparisonCumulativeNetAmount,
    })),
  );
  protected readonly nowIndex = computed(() => {
    const hour = this.state().data?.currentHour;
    if (hour == null) return null;
    const i = this.range().findIndex((h) => h.hour === hour);
    return i < 0 ? null : i;
  });
  protected readonly comparisonLabel = computed(() => {
    const d = this.state().data;
    return d ? weekdayShortDateText(d.comparisonDate) : '';
  });
  protected readonly phrase = computed(() => {
    const s = this.state();
    if (!s.data) return null;
    const time = s.loadedAt ? timeText(s.loadedAt) : '';
    return hourlyPhrase(s.data, time, this.comparisonLabel(), formatSoles);
  });
}
