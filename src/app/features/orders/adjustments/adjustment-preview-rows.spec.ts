import { describe, expect, it } from 'vitest';
import { AdjustedLineView } from '../../../shared/models/order-adjustment.models';
import { OrderSimulationView } from '../../../shared/models/promo-simulation.models';
import { baselineFromSimulation, previewRows } from './adjustment-preview-rows';
import { emptyDraft, ruleFromDraft } from './adjustment-rules';

const PRODUCTS = [
  { productId: 1, name: 'A', code: '01', brandId: 10, brandName: 'X' },
  { productId: 2, name: 'B', code: '02', brandId: 20, brandName: 'Y' },
];
const NAMES = { products: PRODUCTS, brandName: 'X', customerTypeName: 'Mayorista' };

const line = (productId: number, o: Partial<AdjustedLineView>): AdjustedLineView => ({
  productId,
  listUnitPrice: 40,
  unitPrice: 40,
  priceScope: null,
  priceMode: null,
  promoDiscountAmount: 0,
  manualDiscountAmount: 0,
  discountScope: null,
  discountMode: null,
  ...o,
});

const simulation = (
  lines: AdjustedLineView[],
  bonuses: NonNullable<OrderSimulationView['adjustment']>['bonuses'] = [],
) =>
  ({
    netAmount: 100,
    lines: lines.map((l) => ({ productId: l.productId, unitPrice: 40 })),
    adjustment: { lines, bonuses },
  }) as unknown as OrderSimulationView;

const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('previewRows', () => {
  const order = ruleFromDraft(emptyDraft({ customerTypeId: 2 }), NAMES);
  const lineRule = ruleFromDraft(
    emptyDraft({ scope: 'LINE', productId: 2, priceMode: 'MANUAL', value: '27' }),
    NAMES,
  );
  const before = baselineFromSimulation(simulation([line(1, {}), line(2, { unitPrice: 27 })]));

  it('marca dónde gana la regla y quién gana en las demás', () => {
    const sim = simulation([
      line(1, { unitPrice: 38.9, priceScope: 'ORDER' }),
      line(2, { unitPrice: 27, priceScope: 'LINE' }),
    ]);
    const [a, b] = previewRows(order, [lineRule, order], sim, before, PRODUCTS);
    expect(a.applies).toBe(true);
    expect([plain(a.before), plain(a.after)]).toEqual(['S/ 40.00', 'S/ 38.90']);
    expect(b.applies).toBe(false);
    expect(plain(b.note)).toBe('Gana: Precio manual S/ 27.00 (línea)');
  });

  it('dice "No aplica" si ninguna regla le toca y "—" si no hay antes', () => {
    const sim = simulation([line(1, {}), line(2, { unitPrice: 27, priceScope: 'LINE' })]);
    const [a, b] = previewRows(lineRule, [lineRule], sim, null, PRODUCTS);
    expect(a.note).toBe('No aplica');
    expect([b.applies, b.before]).toEqual([true, '—']);
  });

  it('suma lo de promoción y lo manual en la bonificación', () => {
    const bonus = { productId: 9, code: '09', name: 'MISKY', brandName: 'X', stock: 0 };
    const rule = ruleFromDraft(emptyDraft({ type: 'BONUS', bonus, value: '2' }), NAMES);
    const view = {
      productId: 9,
      productCode: '09',
      productName: 'MISKY',
      promoQuantity: 1,
      manualQuantity: 2,
      totalQuantity: 3,
      stockPending: true,
      stockNote: null,
    };
    const [row] = previewRows(rule, [rule], simulation([], [view]), null, PRODUCTS);
    expect(row.after).toBe('3 en total (1 promo + 2 manual)');
    expect(row.stockPending).toBe(true);
    const [manualOnly] = previewRows(
      rule,
      [rule],
      simulation([], [{ ...view, promoQuantity: 0, totalQuantity: 2 }]),
      null,
      PRODUCTS,
    );
    expect(manualOnly.after).toBe('2 en total');
  });
});
