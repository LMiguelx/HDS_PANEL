import { OrderDetail, OrderItemView } from '../../../shared/models/order.models';
import { formatSoles } from '../../../shared/pipes/money';
import {
  AdjustmentRule,
  SCOPE_SHORT,
  SoldProduct,
  applicableRule,
  effectText,
  percentLabel,
  quantityLabel,
  unitPriceText,
} from './adjustment-rules';
import { AdjustedTotalsView } from './adjusted-totals';

/** Línea de un pedido ajustado, con textos ya resueltos — md 109, sección 8.3. */
export interface AdjustedOrderLine {
  item: OrderItemView;
  /** "Precio: {efecto} ({alcance})", "Bonificación: …" o "Dotación". */
  meta: string;
  quantity: string;
  listPrice: string;
  unitPrice: string;
  priceAdjusted: boolean;
  promoDiscount: string;
  manualDiscount: string;
  /** "3 % · marca"; vacío si no se sabe qué regla lo dio. */
  manualLabel: string;
  net: string;
}

const NONE = '—';

/** HALF_UP a 2 decimales, como el backend (sin el arrastre binario de `1.005 * 100`). */
export function round2(value: number): number {
  const cents = Number(`${Math.abs(value).toFixed(8)}e2`);
  return (Math.sign(value) * Math.round(cents)) / 100;
}

export function adjustedOrderLines(
  order: Pick<OrderDetail, 'adjustment'>,
  items: readonly OrderItemView[],
  products: readonly SoldProduct[],
): AdjustedOrderLine[] {
  const rules = order.adjustment?.rules ?? [];
  const adjusted = new Map(order.adjustment?.lines.map((l) => [l.productId, l]));
  const byId = new Map(products.map((p) => [p.productId, p]));

  return items.map((item) => {
    const line = adjusted.get(item.productId);
    if (item.bonus) return bonusLine(item, line?.manualBonusQuantity ?? 0);

    const product = {
      productId: item.productId,
      brandId: byId.get(item.productId)?.brandId ?? null,
    };
    const list = line?.listUnitPrice ?? item.unitPrice;
    const manual = line?.manualDiscountAmount ?? 0;
    const promo = round2(item.discountAmount - manual);
    const priceAdjusted = list !== item.unitPrice;
    return {
      item,
      meta: priceAdjusted ? priceMeta(applicableRule(rules, 'PRICE', product)) : 'Precio de lista',
      quantity: quantityLabel(item.quantity),
      listPrice: unitPriceText(list),
      unitPrice: unitPriceText(item.unitPrice),
      priceAdjusted,
      promoDiscount: promo > 0 ? formatSoles(promo) : NONE,
      manualDiscount: manual > 0 ? formatSoles(manual) : NONE,
      manualLabel: manual > 0 ? manualLabel(applicableRule(rules, 'DISCOUNT', product)) : '',
      net: formatSoles(item.netSubtotal),
    };
  });
}

function bonusLine(item: OrderItemView, manual: number): AdjustedOrderLine {
  const pending = item.stockPending ? ' · pendiente de stock' : '';
  return {
    item,
    meta: (item.allocationId != null ? 'Dotación' : bonusMeta(item.quantity, manual)) + pending,
    quantity: quantityLabel(item.quantity),
    listPrice: NONE,
    unitPrice: 'Gratis',
    priceAdjusted: false,
    promoDiscount: NONE,
    manualDiscount: NONE,
    manualLabel: '',
    net: formatSoles(0),
  };
}

function bonusMeta(quantity: number, manual: number): string {
  const promo = quantity - manual;
  const parts = [
    promo > 0 ? `${quantityLabel(promo)} por promoción` : '',
    manual > 0 ? `${quantityLabel(manual)} manual` : '',
  ].filter(Boolean);
  return `Bonificación: ${parts.join(' + ')}`;
}

function priceMeta(rule: AdjustmentRule | null): string {
  return rule?.scope
    ? `Precio: ${effectText(rule)} (${SCOPE_SHORT[rule.scope]})`
    : 'Precio ajustado';
}

function manualLabel(rule: AdjustmentRule | null): string {
  if (!rule?.scope) return '';
  const scope = SCOPE_SHORT[rule.scope];
  return rule.discountMode === 'PERCENT' && rule.value != null
    ? `${percentLabel(rule.value)} · ${scope}`
    : scope;
}

/** Totales del Resumen: el precio de lista es el del día del ajuste. */
export function adjustedOrderTotals(
  order: Pick<OrderDetail, 'adjustment' | 'items' | 'totalAmount' | 'discountAmount' | 'netAmount'>,
): AdjustedTotalsView {
  const adjusted = new Map(order.adjustment?.lines.map((l) => [l.productId, l]));
  const sold = order.items.filter((i) => !i.bonus);
  const listTotalAmount = round2(
    sold.reduce((sum, i) => {
      const list = adjusted.get(i.productId)?.listUnitPrice ?? i.unitPrice;
      return sum + round2(list * i.quantity);
    }, 0),
  );
  const manualDiscountAmount = round2(
    sold.reduce((sum, i) => sum + (adjusted.get(i.productId)?.manualDiscountAmount ?? 0), 0),
  );
  return {
    listTotalAmount,
    priceAdjustmentAmount: round2(order.totalAmount - listTotalAmount),
    adjustedTotalAmount: order.totalAmount,
    promoDiscountAmount: round2(order.discountAmount - manualDiscountAmount),
    manualDiscountAmount,
    netAmount: order.netAmount,
  };
}
