import { describe, expect, it } from 'vitest';
import {
  AdjustmentLineView,
  AdjustmentRuleView,
  OrderAdjustmentView,
} from '../../../shared/models/order-adjustment.models';
import { OrderItemView } from '../../../shared/models/order.models';
import { adjustedOrderLines, adjustedOrderTotals, round2 } from './adjusted-order-lines';
import { emptyDraft, ruleFromDraft } from './adjustment-rules';

const PRODUCT = { productId: 1, name: 'A', code: '01', brandId: 10, brandName: 'X' };
const NAMES = { products: [PRODUCT], brandName: 'X', customerTypeName: 'Mayorista' };
const asView = (draft: Parameters<typeof emptyDraft>[0]) =>
  ruleFromDraft(emptyDraft(draft), NAMES) as AdjustmentRuleView;
const listRule = asView({ customerTypeId: 2 });
const brandPrice = asView({ priceMode: 'MANUAL', scope: 'BRAND', brandId: 10, value: '30' });
const brandDiscount = asView({ type: 'DISCOUNT', scope: 'BRAND', brandId: 10, value: '3' });

const SOLD: OrderItemView = {
  lineNumber: 1,
  productId: 1,
  productName: 'A',
  quantity: 5,
  unitPrice: 38.9,
  subtotal: 194.5,
  bonus: false,
  allocationId: null,
  stockPending: false,
  discountAmount: 7.84,
  netSubtotal: 186.66,
};
const BONUS: OrderItemView = {
  ...SOLD,
  lineNumber: 2,
  productId: 9,
  quantity: 3,
  unitPrice: 0,
  subtotal: 0,
  bonus: true,
  stockPending: true,
  discountAmount: 0,
  netSubtotal: 0,
};
const LINES: AdjustmentLineView[] = [
  { productId: 1, listUnitPrice: 40.55, manualDiscountAmount: 5.84, manualBonusQuantity: 0 },
  { productId: 9, listUnitPrice: null, manualDiscountAmount: 0, manualBonusQuantity: 2 },
];
const adjustment = (rules: AdjustmentRuleView[], lines = LINES) =>
  ({ rules, lines }) as unknown as OrderAdjustmentView;
const plain = (text: string) => text.replace(/\u00a0/g, ' ');
const one = (
  item: OrderItemView,
  rules: AdjustmentRuleView[],
  products = [PRODUCT],
  lines = LINES,
) => adjustedOrderLines({ adjustment: adjustment(rules, lines) }, [item], products)[0];

describe('adjustedOrderLines', () => {
  it('línea vendida: lista, precio y los dos descuentos por separado', () => {
    const row = one(SOLD, [listRule, brandDiscount]);
    expect(row.meta).toBe('Precio: Precio de lista Mayorista (pedido)');
    expect(plain(row.listPrice)).toBe('S/ 40.55');
    expect(plain(row.unitPrice)).toBe('S/ 38.90');
    expect(plain(row.promoDiscount)).toBe('S/ 2.00');
    expect(plain(row.manualDiscount)).toBe('S/ 5.84');
    expect(plain(row.manualLabel)).toBe('3 % · marca');
  });

  it('la regla de marca gana a la del pedido', () => {
    expect(plain(one(SOLD, [listRule, brandPrice]).meta)).toBe(
      'Precio: Precio manual S/ 30.00 (marca)',
    );
  });

  it('sin saber la marca no afirma qué regla ganó', () => {
    const unknown = [{ ...PRODUCT, brandId: null }];
    expect(one(SOLD, [listRule, brandPrice], unknown as never).meta).toBe('Precio ajustado');
    expect(plain(one(SOLD, [brandPrice], unknown as never).meta)).toContain('(marca)');
  });

  it('sin precio ajustado dice "Precio de lista"', () => {
    const lines = [{ ...LINES[0], listUnitPrice: null, manualDiscountAmount: 0 }];
    const row = one(SOLD, [], [PRODUCT], lines);
    expect(row).toMatchObject({ meta: 'Precio de lista', priceAdjusted: false });
    expect(row).toMatchObject({ manualDiscount: '—', listPrice: row.unitPrice });
  });

  it('bonificación: separa promoción y manual, sin las partes en 0', () => {
    expect(one(BONUS, []).meta).toBe(
      'Bonificación: 1 por promoción + 2 manual · pendiente de stock',
    );
    expect(one({ ...BONUS, quantity: 2, stockPending: false }, []).meta).toBe(
      'Bonificación: 2 manual',
    );
    expect(one({ ...BONUS, allocationId: 4, stockPending: false }, []).meta).toBe('Dotación');
  });
});

describe('adjustedOrderTotals', () => {
  it('reparte el total entre lista, ajuste, promociones y manual', () => {
    expect(
      adjustedOrderTotals({
        adjustment: adjustment([listRule]),
        items: [SOLD, BONUS],
        totalAmount: 194.5,
        discountAmount: 7.84,
        netAmount: 186.66,
      }),
    ).toEqual({
      listTotalAmount: 202.75,
      priceAdjustmentAmount: -8.25,
      adjustedTotalAmount: 194.5,
      promoDiscountAmount: 2,
      manualDiscountAmount: 5.84,
      netAmount: 186.66,
    });
  });
});

describe('round2', () => {
  it('redondea HALF_UP sin arrastre binario', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(35.855 * 3)).toBe(107.57);
    expect(round2(-8.25)).toBe(-8.25);
    expect(round2(0)).toBe(0);
  });
});
