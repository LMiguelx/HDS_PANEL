import { Component, input } from '@angular/core';
import { formatSoles } from '../../../shared/pipes/money';
import { discountAmount, signedAmount } from './adjusted-cart-rows';

export interface AdjustedTotalsView {
  listTotalAmount: number;
  priceAdjustmentAmount: number;
  adjustedTotalAmount: number;
  promoDiscountAmount: number;
  manualDiscountAmount: number;
  netAmount: number;
}

/** Totales de un pedido ajustado — md 109, secciones 7.3 y 8.3. Solo pinta. */
@Component({
  selector: 'app-adjusted-totals',
  template: `
    @let t = totals();
    <div class="adj-totals__row">
      <span>Subtotal a precio de lista</span><span>{{ formatSoles(t.listTotalAmount) }}</span>
    </div>
    @if (t.priceAdjustmentAmount !== 0) {
      <div class="adj-totals__row adj-totals__row--price">
        <span>Ajuste de precios</span><span>{{ signedAmount(t.priceAdjustmentAmount) }}</span>
      </div>
    }
    <div class="adj-totals__row">
      <span>Subtotal</span><span>{{ formatSoles(t.adjustedTotalAmount) }}</span>
    </div>
    <div class="adj-totals__row" [class.adj-totals__row--discount]="t.promoDiscountAmount > 0">
      <span>Descuento de promociones</span><span>{{ discountAmount(t.promoDiscountAmount) }}</span>
    </div>
    @if (t.manualDiscountAmount > 0) {
      <div class="adj-totals__row adj-totals__row--discount">
        <span>Descuento manual</span><span>{{ discountAmount(t.manualDiscountAmount) }}</span>
      </div>
    }
    <div class="adj-totals__total">
      <span>Total</span><span>{{ formatSoles(t.netAmount) }}</span>
    </div>
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 6px;
        margin-bottom: var(--sp-3);
        padding-top: var(--sp-3);
        border-top: var(--border-hair);
        font-variant-numeric: var(--tnum);
      }
      .adj-totals__row,
      .adj-totals__total {
        display: flex;
        justify-content: space-between;
        gap: var(--sp-3);
      }
      .adj-totals__row {
        font-size: var(--fs-meta);
      }
      .adj-totals__row span:first-child {
        color: var(--ink-muted);
      }
      .adj-totals__row--price span:last-child {
        color: var(--highlight);
      }
      .adj-totals__row--discount span:last-child {
        color: var(--tone-danger);
      }
      .adj-totals__total {
        margin-top: var(--sp-half);
        padding-top: var(--sp-2);
        border-top: var(--border-hair);
        font-size: 20px;
        font-weight: 700;
      }
    `,
  ],
})
export class AdjustedTotals {
  readonly totals = input.required<AdjustedTotalsView>();

  protected readonly formatSoles = formatSoles;
  protected readonly signedAmount = signedAmount;
  protected readonly discountAmount = discountAmount;
}
