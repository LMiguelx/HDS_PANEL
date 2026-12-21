import { DailySalesReport, DailySalesTotals } from './daily-summary.models';
import { summaryKpis, summaryMetaLine } from './daily-summary.format';

const totals = (o: Partial<DailySalesTotals>): DailySalesTotals => ({
  orders: 0,
  grossAmount: 0,
  discountAmount: 0,
  netAmount: 0,
  averageTicket: 0,
  bonusOrders: 0,
  bonusOrdersPercentage: 0,
  bonusLines: 0,
  bonusUnits: 0,
  ...o,
});

const report = (o: Partial<DailySalesReport> = {}): DailySalesReport => ({
  date: '2026-12-19',
  comparisonDate: '2026-12-12',
  comparedUntil: null,
  current: totals({
    orders: 501,
    grossAmount: 108931.78,
    discountAmount: 10.64,
    netAmount: 108921.14,
    bonusOrders: 228,
    bonusOrdersPercentage: 45.5,
  }),
  comparison: totals({
    orders: 463,
    grossAmount: 112420.64,
    netAmount: 112410,
    bonusOrders: 196,
    bonusOrdersPercentage: 42.3,
  }),
  cancelledOrders: 4,
  unattributedBonusUnits: 0,
  brands: [],
  ...o,
});

describe('summaryMetaLine', () => {
  it('día pasado: comparación de día completo', () => {
    expect(summaryMetaLine(report())).toBe(
      'sábado 19/12/2026 · comparado con el sábado 12/12 · sin anulados',
    );
  });
  it('hoy: hasta la misma hora', () => {
    expect(summaryMetaLine(report({ comparedUntil: '12:17:45' }))).toBe(
      'sábado 19/12/2026 · comparado con el sábado 12/12 hasta las 12:17 · sin anulados',
    );
  });
});

describe('summaryKpis', () => {
  it('arma los 5 KPIs con variación y anulados aparte', () => {
    const k = summaryKpis(report());
    expect(k.map((x) => x.label)).toEqual([
      'Pedidos',
      'Venta bruta',
      'Descuento',
      'Venta neta',
      'Pedidos con bonificación',
    ]);
    expect(k[0].value).toBe('501');
    expect(k[0].previousText).toBe('vs 463');
    expect(k[0].extra).toBe('4 anulados aparte');
    expect(k[0].delta?.value).toBeCloseTo(8.207, 2);
    expect(k[2].delta).toBeNull();
    expect(k[2].previousText).toBe('0.0\u00a0% de la venta bruta');
    expect(k[4].secondaryValue).toBe('45.5\u00a0%');
    expect(k[4].delta).toEqual({ value: expect.closeTo(3.2, 5), unit: 'pts' });
    expect(k[4].previousText).toBe('vs 196 · 42.3\u00a0%');
  });
  it('sin anulados no hay segunda línea; anterior en 0 = sin comparación', () => {
    const k = summaryKpis(report({ cancelledOrders: 0, comparison: totals({}) }));
    expect(k[0].extra).toBe('');
    expect(k[0].delta?.value).toBeNull();
    expect(k[4].delta?.value).toBeNull();
  });
});
