import { Component, computed, input } from '@angular/core';

/**
 * Barra apilada de visitas (md 106 §5): con pedido (verde), no compró
 * (naranja) y cerrado (gris), proporcional a los programados; el resto
 * vacío = sin visitar. `size`: sm 6 px (tabla, 64 px de ancho), md 8 px
 * (KPI) y lg 10 px (panel), estos dos a todo el ancho.
 */
@Component({
  selector: 'app-visit-bar',
  host: { '[class]': "'vb-' + size()", 'aria-hidden': 'true' },
  template: `
    <span class="ok" [style.width.%]="parts().withOrder"></span>
    <span class="no" [style.width.%]="parts().noPurchase"></span>
    <span class="closed" [style.width.%]="parts().closed"></span>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        overflow: hidden;
        vertical-align: middle;
        background: var(--faint);
      }
      :host(.vb-sm) {
        width: 64px;
        height: 6px;
        border-radius: 3px;
      }
      :host(.vb-md) {
        display: flex;
        width: 100%;
        height: var(--sp-2);
        border-radius: 4px;
      }
      :host(.vb-lg) {
        display: flex;
        width: 100%;
        height: 10px;
        border-radius: 5px;
      }
      span {
        display: block;
        height: 100%;
      }
      .ok {
        background: var(--chart-series-4);
      }
      .no {
        background: var(--chart-series-3);
      }
      .closed {
        background: var(--chart-other);
      }
    `,
  ],
})
export class VisitBar {
  readonly planned = input.required<number>();
  readonly withOrder = input.required<number>();
  readonly noPurchase = input.required<number>();
  readonly closed = input.required<number>();
  readonly size = input<'sm' | 'md' | 'lg'>('sm');

  protected readonly parts = computed(() => {
    const total = this.planned();
    const pct = (n: number) => (total > 0 ? Math.min(100, (n / total) * 100) : 0);
    return {
      withOrder: pct(this.withOrder()),
      noPurchase: pct(this.noPurchase()),
      closed: pct(this.closed()),
    };
  });
}
