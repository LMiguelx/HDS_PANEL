import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, input } from '@angular/core';
import { OrderItemView } from '../../../shared/models/order.models';
import { AdjustedOrderLine } from './adjusted-order-lines';

/**
 * Líneas de un pedido ajustado: precio de lista al lado del cobrado y los
 * descuentos de promoción y manual por separado — md 109, sección 8.3. Solo pinta.
 */
@Component({
  selector: 'app-adjusted-order-table',
  imports: [NgTemplateOutlet],
  template: `
    <div class="ui-table-scroll">
      <table class="ui-table-grid ui-table-v2">
        <thead>
          <tr>
            <th>Producto</th>
            <th class="num">Cant.</th>
            <th class="num">Lista</th>
            <th class="num">Precio</th>
            <th class="num">Desc. promo</th>
            <th class="num">Desc. manual</th>
            <th class="num">Neto</th>
          </tr>
        </thead>
        <tbody>
          @for (line of lines(); track line.item.lineNumber) {
            <tr>
              <td class="adj-lines__product">
                {{ line.item.productName }}
                <span class="adj-lines__meta">{{ line.meta }}</span>
                @if (line.item.stockPending && pendingActions(); as actions) {
                  <span class="adj-lines__actions">
                    <ng-container
                      [ngTemplateOutlet]="actions"
                      [ngTemplateOutletContext]="{ $implicit: line.item }"
                    />
                  </span>
                }
              </td>
              <td class="num">{{ line.quantity }}</td>
              <td class="num">{{ line.listPrice }}</td>
              <td class="num" [class.adj-lines__strong]="line.priceAdjusted">
                {{ line.unitPrice }}
              </td>
              <td class="num">{{ line.promoDiscount }}</td>
              <td class="num">
                {{ line.manualDiscount }}
                @if (line.manualLabel) {
                  <span class="adj-lines__meta">{{ line.manualLabel }}</span>
                }
              </td>
              <td class="num adj-lines__strong">{{ line.net }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <p class="adj-lines__note">
      <span class="material-icons" aria-hidden="true">history</span>
      “Lista” es el precio de lista del día del ajuste: no cambia si después sube la lista.
    </p>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .ui-table-grid.ui-table-v2 td.adj-lines__product {
        min-width: 200px;
        white-space: normal;
      }
      .adj-lines__meta {
        display: block;
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .adj-lines__actions {
        display: block;
        margin-top: var(--sp-1);
      }
      .adj-lines__strong {
        font-weight: 600;
      }
      .adj-lines__note {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        margin: var(--sp-3) 0 0;
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .adj-lines__note .material-icons {
        font-size: var(--fs-icon-sm);
      }
    `,
  ],
})
export class AdjustedOrderTable {
  readonly lines = input.required<AdjustedOrderLine[]>();
  /** Qué se puede hacer con una bonificación pendiente de stock; recibe la línea. */
  readonly pendingActions = input<TemplateRef<{ $implicit: OrderItemView }> | null>(null);
}
