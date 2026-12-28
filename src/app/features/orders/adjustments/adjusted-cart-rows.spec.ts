import { describe, expect, it } from 'vitest';
import { OrderSimulationView } from '../../../shared/models/promo-simulation.models';
import { cartBonusRows, cartRows, discountAmount, signedAmount } from './adjusted-cart-rows';
import { emptyDraft, ruleFromDraft } from './adjustment-rules';

const PRODUCT = { productId: 1, name: 'A', code: '01', brandId: 10, brandName: 'X' };
const NAMES = { products: [PRODUCT], brandName: 'X', customerTypeName: 'Mayorista' };
const LINE = {
  productId: 1,
  productCode: '01',
  productName: 'A',
  quantity: 5,
  unitPrice: 40.55,
  subtotal: 202.75,
  discountAmount: 2.03,
  netSubtotal: 200.72,
};
const simulation = (o: object) =>
  ({ lines: [LINE], appliedPromos: [], adjustment: null, ...o }) as unknown as OrderSimulationView;
const rows = (sim: OrderSimulationView | null, rules = [listRule, brandRule]) =>
  cartRows({ products: [PRODUCT], quantities: new Map([[1, 5]]), sim, rules });
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

const listRule = ruleFromDraft(emptyDraft({ customerTypeId: 2 }), NAMES);
const brandRule = ruleFromDraft(
  emptyDraft({ type: 'DISCOUNT', scope: 'BRAND', brandId: 10, value: '3' }),
  NAMES,
);

describe('cartRows', () => {
  it('sin cálculo muestra la línea con guiones', () => {
    expect(rows(null)[0]).toMatchObject({ quantity: 5, meta: '01 · X', unitPrice: '—', net: '—' });
  });

  it('sin ajustes muestra el precio de lista y el descuento de promociones', () => {
    const [row] = rows(simulation({}));
    expect(plain(row.unitPrice)).toBe('S/ 40.55');
    expect(row).toMatchObject({ listPrice: '', priceChip: '', manualDiscount: '' });
    expect(row.promoDiscount).toBe('−2.03');
  });

  it('con ajustes muestra lista, precio, chip y descuento manual', () => {
    const line = {
      productId: 1,
      listUnitPrice: 40.55,
      unitPrice: 38.9,
      priceScope: 'ORDER',
      priceMode: 'CUSTOMER_TYPE',
      promoDiscountAmount: 1.95,
      manualDiscountAmount: 5.84,
      discountScope: 'BRAND',
      discountMode: 'PERCENT',
    };
    const [row] = rows(simulation({ adjustment: { lines: [line], bonuses: [] } }));
    expect([row.listPrice, row.unitPrice].map(plain)).toEqual(['S/ 40.55', 'S/ 38.90']);
    expect(row.priceChip).toBe('Lista Mayorista · pedido');
    expect(plain(row.manualLabel)).toBe('3 % · marca');
    expect([row.promoDiscount, row.manualDiscount]).toEqual(['−1.95', '−5.84']);
  });
});

describe('cartBonusRows', () => {
  const granted = (productId: number, quantity: number) => ({
    granted: [
      { benefitType: 'FREE_PRODUCT', productId, productName: `P${productId}`, quantity },
      { benefitType: 'DISCOUNT_PERCENT', productId: null },
    ],
  });

  it('suma lo de varias promociones y prefiere la fila con parte manual', () => {
    const manual = {
      productId: 9,
      productCode: '09',
      productName: 'P9',
      promoQuantity: 1,
      manualQuantity: 2,
      totalQuantity: 3,
      stockPending: true,
      stockNote: null,
    };
    const result = cartBonusRows(
      simulation({
        appliedPromos: [granted(8, 1), granted(8, 2), granted(9, 1)],
        adjustment: { lines: [], bonuses: [manual, { ...manual, productId: 7, promoQuantity: 0 }] },
      }),
    );
    expect(result.map((r) => [r.productId, r.quantity, r.promo, r.manual])).toEqual([
      [8, '3', '3', ''],
      [9, '3', '1', '2'],
      [7, '3', '', '2'],
    ]);
  });
});

describe('importes con signo', () => {
  it('usa el signo menos tipográfico', () => {
    expect([signedAmount(-6.55), signedAmount(3)]).toEqual(['−6.55', '+3.00']);
    expect([discountAmount(3), discountAmount(0)]).toEqual(['−3.00', '0.00']);
  });
});
