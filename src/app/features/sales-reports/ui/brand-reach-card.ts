import { Component, computed, input, output, signal } from '@angular/core';
import { UiCard } from '../../../shared/ui/card/card';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import {
  REACH_TOP,
  ReachOrder,
  maxBrandOrders,
  reachInsights,
  reachRows,
} from '../domain/daily-summary.format';
import { DailySalesReport } from '../domain/daily-summary.models';
import { ReachChart } from './reach-chart';
import { ReachInsights } from './reach-insights';

const ORDER_OPTIONS: UiSegmentedOption<ReachOrder>[] = [
  { value: 'net', label: 'Por venta' },
  { value: 'orders', label: 'Por pedidos' },
];

const HEADERS = ['Marca', 'Venta neta · % del día', 'Pedidos', 'Con bonificación'] as const;

/**
 * Venta vs alcance por marca (md 105 §6.3): Top 10 + "Otras", orden por
 * venta o por pedidos (en el navegador, sin pedir nada) y tres tarjetas
 * de lectura.
 */
@Component({
  selector: 'app-brand-reach-card',
  imports: [UiCard, UiSegmented, ReachChart, ReachInsights],
  template: `
    <ui-card variant="block" title="Venta vs alcance por marca" [subtitle]="subtitle()">
      <ui-segmented
        cardActions
        ariaLabel="Ordenar el gráfico"
        [options]="orderOptions"
        [(value)]="order"
      />
      <app-reach-chart
        [rows]="rows()"
        [headers]="headers"
        [secondaryMax]="secondaryMax()"
        (select)="brandSelect.emit($event)"
      />
      <app-reach-insights [items]="insights()" />
    </ui-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
    `,
  ],
})
export class BrandReachCard {
  readonly report = input.required<DailySalesReport>();
  /** Clic en una marca (no en "Otras"). */
  readonly brandSelect = output<number>();

  protected readonly orderOptions = ORDER_OPTIONS;
  protected readonly headers = HEADERS;
  protected readonly order = signal<ReachOrder>('net');

  protected readonly rows = computed(() => reachRows(this.report(), this.order()));
  protected readonly secondaryMax = computed(() => maxBrandOrders(this.report()));
  protected readonly insights = computed(() => reachInsights(this.report()));
  protected readonly subtitle = computed(() => {
    const n = this.report().brands.length;
    return (
      `Top ${Math.min(REACH_TOP, n)} de ${n} marcas · venta neta, pedidos que la compraron ` +
      'y pedidos que ganaron una promoción de la marca'
    );
  });
}
