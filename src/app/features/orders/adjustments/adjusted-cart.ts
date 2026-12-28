import { Component, input, output } from '@angular/core';
import { UiButton } from '../../../shared/ui/button/button';
import { UiTag } from '../../../shared/ui/tag/tag';
import { CartBonusRow, CartRow } from './adjusted-cart-rows';

/**
 * Carrito con precios y ajustes de la vista previa — md 109, secciones 3.1 y
 * 7.3. Editable en Productos, solo lectura en Revisar. Solo pinta.
 */
@Component({
  selector: 'app-adjusted-cart',
  imports: [UiButton, UiTag],
  template: `
    <div class="adj-cart" [class.adj-cart--readonly]="!editable()">
      <div class="adj-cart__row adj-cart__row--head" aria-hidden="true">
        <span>Producto</span>
        <span class="adj-cart__num">Cantidad</span>
        <span class="adj-cart__num">Precio unit.</span>
        <span class="adj-cart__num">Neto</span>
        @if (editable()) {
          <span></span>
        }
      </div>
      @for (row of rows(); track row.productId) {
        <div class="adj-cart__row" data-kind="sale">
          <div class="adj-cart__product">
            <b>{{ row.name }}</b>
            <span class="adj-cart__meta">{{ row.meta }}</span>
            @if (row.priceChip) {
              <span class="adj-cart__tags">
                <ui-tag color="var(--highlight)" icon="sell">{{ row.priceChip }}</ui-tag>
              </span>
            }
          </div>
          <div class="adj-cart__num">
            @if (editable()) {
              <input
                class="adj-cart__qty"
                type="number"
                min="1"
                step="1"
                [attr.aria-label]="'Cantidad de ' + row.name"
                [value]="row.quantity"
                (change)="quantityChange.emit({ productId: row.productId, event: $event })"
              />
            } @else {
              {{ row.quantity }}
            }
          </div>
          <div class="adj-cart__num">
            @if (row.listPrice) {
              <s class="adj-cart__meta" title="Precio de lista">{{ row.listPrice }}</s>
            }
            <b>{{ row.unitPrice }}</b>
          </div>
          <div class="adj-cart__num">
            <b>{{ row.net }}</b>
            @if (row.promoDiscount) {
              <span class="adj-cart__discount">
                Promo <b>{{ row.promoDiscount }}</b>
              </span>
            }
            @if (row.manualDiscount) {
              <span class="adj-cart__discount">
                Manual {{ row.manualLabel }} <b>{{ row.manualDiscount }}</b>
              </span>
            }
          </div>
          @if (editable()) {
            <div class="adj-cart__actions">
              <button
                uiButton
                variant="icon"
                size="sm"
                title="Ajustar esta línea"
                [attr.aria-label]="'Ajustar esta línea: ' + row.name"
                [disabled]="!canAdjust()"
                (click)="adjust.emit(row.productId)"
              >
                <span class="material-icons" aria-hidden="true">tune</span>
              </button>
              <button
                uiButton
                variant="icon"
                size="sm"
                title="Quitar"
                [attr.aria-label]="'Quitar ' + row.name"
                (click)="remove.emit(row.productId)"
              >
                <span class="material-icons" aria-hidden="true">close</span>
              </button>
            </div>
          }
        </div>
      }
      @for (row of bonuses(); track row.productId) {
        <div class="adj-cart__row adj-cart__row--bonus" data-kind="bonus">
          <div class="adj-cart__product">
            <b>{{ row.name }}</b>
            <span class="adj-cart__meta">
              {{ row.code ? row.code + ' · Bonificación' : 'Bonificación' }}
            </span>
            <span class="adj-cart__tags">
              @if (row.promo) {
                <ui-tag color="var(--tone-ok)" icon="redeem">{{ row.promo }} por promoción</ui-tag>
              }
              @if (row.manual) {
                <ui-tag color="var(--highlight)" icon="redeem">{{ row.manual }} manual</ui-tag>
              }
              @if (row.stockPending) {
                <ui-tag color="var(--tone-warn)" [mix]="14" icon="warning">
                  Sin stock: queda pendiente
                </ui-tag>
              }
            </span>
            @if (row.stockNote) {
              <span class="adj-cart__meta">{{ row.stockNote }}</span>
            }
          </div>
          <div class="adj-cart__num">{{ row.quantity }}</div>
          <div class="adj-cart__num"><b>S/ 0.00</b></div>
          <div class="adj-cart__num">Gratis</div>
          @if (editable()) {
            <div></div>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        container: adj-cart / inline-size;
      }
      .adj-cart {
        border: var(--border-hair);
        border-radius: var(--radius-md);
        overflow: hidden;
      }
      .adj-cart__row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 84px 96px 172px 76px;
        gap: var(--sp-3);
        align-items: center;
        padding: var(--sp-3) var(--sp-4);
        border-top: var(--border-hair);
        font-size: var(--fs-meta);
      }
      .adj-cart--readonly .adj-cart__row {
        grid-template-columns: minmax(0, 1fr) 84px 96px 172px;
      }
      .adj-cart__row--head {
        padding-block: var(--sp-2);
        border-top: 0;
        background: var(--surface-sunk);
        font-size: var(--fs-label);
        font-weight: 600;
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .adj-cart__row--bonus {
        background: color-mix(in srgb, var(--tone-ok) 4%, var(--surface));
      }
      .adj-cart__product {
        display: grid;
        gap: var(--sp-half);
        min-width: 0;
      }
      .adj-cart__meta {
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .adj-cart__tags {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-1);
        margin-top: var(--sp-half);
      }
      .adj-cart__num {
        text-align: right;
        font-variant-numeric: var(--tnum);
      }
      s.adj-cart__meta {
        display: block;
      }
      .adj-cart__discount {
        display: block;
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .adj-cart__discount b {
        font-weight: 600;
        color: var(--tone-danger);
      }
      .adj-cart__qty {
        width: 100%;
        height: var(--control-h);
        padding: 0 var(--sp-2);
        border: 1px solid var(--divider);
        border-radius: var(--radius-control);
        background: var(--surface);
        color: var(--ink);
        font: inherit;
        font-variant-numeric: var(--tnum);
      }
      .adj-cart__qty:focus-visible {
        outline: none;
        border-color: var(--accent);
        box-shadow: var(--halo-focus);
      }
      .adj-cart__actions {
        display: flex;
        justify-content: flex-end;
        gap: var(--sp-1);
      }
      .adj-cart__actions .material-icons {
        font-size: var(--fs-icon-sm);
      }
      /* Angosto: el producto arriba y sus cifras debajo. */
      @container adj-cart (max-width: 600px) {
        .adj-cart__row {
          grid-template-columns: 84px minmax(0, 1fr) minmax(0, 1.4fr) 76px;
        }
        .adj-cart--readonly .adj-cart__row {
          grid-template-columns: 84px minmax(0, 1fr) minmax(0, 1.4fr);
        }
        .adj-cart__product {
          grid-column: 1 / -1;
        }
        .adj-cart__row--head {
          display: none;
        }
      }
    `,
  ],
})
export class AdjustedCart {
  readonly rows = input.required<CartRow[]>();
  readonly bonuses = input<CartBonusRow[]>([]);
  readonly editable = input(false);
  /** Falso mientras el pedido no se pueda calcular. */
  readonly canAdjust = input(true);

  readonly quantityChange = output<{ productId: number; event: Event }>();
  readonly adjust = output<number>();
  readonly remove = output<number>();
}
