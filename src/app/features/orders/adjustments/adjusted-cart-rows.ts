import { AdjustedLineView } from '../../../shared/models/order-adjustment.models';
import { OrderSimulationView } from '../../../shared/models/promo-simulation.models';
import { formatSoles } from '../../../shared/pipes/money';
import {
  AdjustmentRule,
  SCOPE_SHORT,
  SoldProduct,
  percentLabel,
  quantityLabel,
  signedPercent,
  unitPriceText,
  winningRule,
} from './adjustment-rules';

/** Línea vendida del carrito con los precios de la vista previa — md 109, sección 7.3. */
export interface CartRow {
  productId: number;
  name: string;
  meta: string;
  quantity: number;
  /** Precio de lista tachado; vacío si no se ajustó. */
  listPrice: string;
  unitPrice: string;
  /** "Lista Mayorista · pedido"; vacío si vale el precio de lista. */
  priceChip: string;
  net: string;
  promoDiscount: string;
  manualDiscount: string;
  /** "3 % · marca", o solo el alcance si el descuento es en soles. */
  manualLabel: string;
}

export interface CartBonusRow {
  productId: number;
  name: string;
  code: string;
  quantity: string;
  promo: string;
  manual: string;
  stockPending: boolean;
  stockNote: string;
}

const AMOUNT = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `-6.55` → `−6.55`, `3` → `+3.00`: importes que suben o bajan el total. */
export function signedAmount(value: number): string {
  return `${value < 0 ? '−' : '+'}${AMOUNT.format(Math.abs(value))}`;
}

/** Un descuento siempre resta: `3` → `−3.00`; en cero, sin signo. */
export function discountAmount(value: number): string {
  return value > 0 ? signedAmount(-value) : AMOUNT.format(0);
}

export interface CartSource {
  products: readonly SoldProduct[];
  quantities: ReadonlyMap<number, number>;
  sim: OrderSimulationView | null;
  /** Las reglas con las que se calculó `sim`. */
  rules: readonly AdjustmentRule[];
}

export function cartRows({ products, quantities, sim, rules }: CartSource): CartRow[] {
  const simulated = new Map(sim?.lines.map((l) => [l.productId, l]));
  const adjusted = new Map(sim?.adjustment?.lines.map((l) => [l.productId, l]));
  return products.map((product) => {
    const line = simulated.get(product.productId);
    const adjustment = adjusted.get(product.productId);
    const promo = adjustment?.promoDiscountAmount ?? line?.discountAmount ?? 0;
    const manual = adjustment?.manualDiscountAmount ?? 0;
    return {
      productId: product.productId,
      name: product.name,
      meta: [product.code ?? line?.productCode, product.brandName].filter(Boolean).join(' · '),
      quantity: quantities.get(product.productId) ?? 0,
      listPrice: adjustment?.priceScope ? unitPriceText(adjustment.listUnitPrice) : '',
      unitPrice: line ? unitPriceText(adjustment?.unitPrice ?? line.unitPrice) : '—',
      priceChip: adjustment ? priceChip(adjustment, product, rules) : '',
      net: formatSoles(line?.netSubtotal),
      promoDiscount: promo > 0 ? discountAmount(promo) : '',
      manualDiscount: manual > 0 ? discountAmount(manual) : '',
      manualLabel: adjustment ? manualLabel(adjustment, product, rules) : '',
    };
  });
}

function priceChip(
  line: AdjustedLineView,
  product: SoldProduct,
  rules: readonly AdjustmentRule[],
): string {
  if (!line.priceScope) return '';
  const rule = winningRule(rules, 'PRICE', line.priceScope, product);
  const scope = SCOPE_SHORT[line.priceScope];
  switch (line.priceMode) {
    case 'CUSTOMER_TYPE':
      return `Lista ${rule?.customerTypeName ?? 'de otro cliente'} · ${scope}`;
    case 'PERCENT':
      return rule?.value == null ? scope : `${signedPercent(rule.value)} · ${scope}`;
    default:
      return `Manual · ${scope}`;
  }
}

function manualLabel(
  line: AdjustedLineView,
  product: SoldProduct,
  rules: readonly AdjustmentRule[],
): string {
  if (!line.discountScope) return '';
  const scope = SCOPE_SHORT[line.discountScope];
  const value = winningRule(rules, 'DISCOUNT', line.discountScope, product)?.value;
  return line.discountMode === 'PERCENT' && value != null
    ? `${percentLabel(value)} · ${scope}`
    : scope;
}

/**
 * Bonificaciones, una por producto: las de promociones y, encima, las que
 * tienen parte manual (el backend ya trae las dos cantidades).
 */
export function cartBonusRows(sim: OrderSimulationView | null): CartBonusRow[] {
  if (!sim) return [];
  const rows = new Map<number, CartBonusRow>();

  const promoQuantity = new Map<number, number>();
  for (const benefit of sim.appliedPromos.flatMap((p) => p.granted)) {
    if (benefit.benefitType !== 'FREE_PRODUCT' || benefit.productId == null) continue;
    const quantity = (promoQuantity.get(benefit.productId) ?? 0) + (benefit.quantity ?? 0);
    promoQuantity.set(benefit.productId, quantity);
    rows.set(benefit.productId, {
      productId: benefit.productId,
      name: benefit.productName ?? benefit.displayText,
      code: benefit.productCode ?? '',
      quantity: quantityLabel(quantity),
      promo: quantityLabel(quantity),
      manual: '',
      stockPending: false,
      stockNote: '',
    });
  }
  for (const bonus of sim.adjustment?.bonuses ?? []) {
    rows.set(bonus.productId, {
      productId: bonus.productId,
      name: bonus.productName,
      code: bonus.productCode,
      quantity: quantityLabel(bonus.totalQuantity),
      promo: bonus.promoQuantity > 0 ? quantityLabel(bonus.promoQuantity) : '',
      manual: bonus.manualQuantity > 0 ? quantityLabel(bonus.manualQuantity) : '',
      stockPending: bonus.stockPending,
      stockNote: bonus.stockNote ?? '',
    });
  }
  return [...rows.values()];
}
