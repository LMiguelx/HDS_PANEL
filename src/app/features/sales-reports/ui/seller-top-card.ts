import { Component, computed, input, output, signal } from '@angular/core';
import { UiCard } from '../../../shared/ui/card/card';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import { formatInt } from '../../../shared/utils/number-format';
import {
  SellerOrder,
  maxSellerOrders,
  sellerInsights,
  topSellerRows,
} from '../domain/salesperson-performance.format';
import { SalespersonPerformanceReport } from '../domain/salesperson-performance.models';
import { ReachChart } from './reach-chart';
import { ReachInsights } from './reach-insights';

const ORDER_OPTIONS: UiSegmentedOption<SellerOrder>[] = [
  { value: 'net', label: 'Por venta' },
  { value: 'orders', label: 'Por pedidos' },
];

/**
 * Top 10 vendedores (md 106 §6.4): Top 10 + "Otros", orden por venta o
 * pedidos (en el navegador) y tarjetas de lectura. Usa el mismo gráfico
 * por filas que "Venta vs alcance" del Resumen del día (md 105).
 */
@Component({
  selector: 'app-seller-top-card',
  imports: [UiCard, UiSegmented, ReachChart, ReachInsights],
  template: `
    <ui-card variant="block" title="Top 10 vendedores" [subtitle]="subtitle()">
      <ui-segmented
        cardActions
        ariaLabel="Ordenar el Top 10"
        [options]="orderOptions"
        [(value)]="order"
      />
      <app-reach-chart
        variant="seller"
        end="delta"
        [rows]="rows()"
        [headers]="headers()"
        [secondaryMax]="secondaryMax()"
        (select)="sellerSelect.emit($event)"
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
export class SellerTopCard {
  readonly report = input.required<SalespersonPerformanceReport>();
  /** "vs sem. ant.", "vs 7 días ant."… (§5). */
  readonly vs = input.required<string>();
  /** Chip de canal solo con el filtro Canal en Todos (§5). */
  readonly showChannel = input(true);
  /** Clic en un vendedor (no en "Otros"): abre su panel (§6.6). */
  readonly sellerSelect = output<number>();

  protected readonly orderOptions = ORDER_OPTIONS;
  protected readonly order = signal<SellerOrder>('net');

  protected readonly rows = computed(() =>
    topSellerRows(this.report(), this.order(), this.showChannel()),
  );
  protected readonly secondaryMax = computed(() => maxSellerOrders(this.report()));
  protected readonly insights = computed(() => sellerInsights(this.report(), this.vs()));
  protected readonly headers = computed(() => [
    'Vendedor',
    'Venta neta · % del equipo',
    'Pedidos',
    this.vs(),
  ]);
  protected readonly subtitle = computed(
    () =>
      `De ${formatInt(this.report().rows.length)} vendedores · venta neta, pedidos y variación ${this.vs()}`,
  );
}
