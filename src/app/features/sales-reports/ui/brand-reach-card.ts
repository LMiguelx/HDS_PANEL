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
  imports: [UiCard, UiSegmented, ReachChart],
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
      @if (insights().length) {
        <div class="brc-insights">
          @for (i of insights(); track i.icon) {
            <div class="brc-insight">
              <span class="material-icons" aria-hidden="true">{{ i.icon }}</span>
              <div>
                <b>{{ i.name }}</b>
                {{ i.text }}
              </div>
            </div>
          }
        </div>
      }
    </ui-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .brc-insights {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: var(--sp-3);
        margin-top: var(--sp-4);
      }
      .brc-insight {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: var(--sp-3) 14px;
        border-radius: var(--radius-md);
        background: var(--surface-sunk);
        font-size: var(--fs-meta);
      }
      .brc-insight .material-icons {
        font-size: var(--fs-icon);
        color: var(--accent-ink);
      }
      .brc-insight b {
        display: block;
        font-size: var(--fs-body);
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
