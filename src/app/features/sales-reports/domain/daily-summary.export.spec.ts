import { DailySalesReport } from './daily-summary.models';
import { brandsSheet, summaryFileName, summarySheet } from './daily-summary.export';

const T = {
  orders: 0,
  grossAmount: 0,
  discountAmount: 0,
  netAmount: 0,
  averageTicket: 0,
  bonusOrders: 0,
  bonusOrdersPercentage: 0,
  bonusLines: 0,
  bonusUnits: 0,
};
const brand = (brandName: string, netAmount: number, previousNetAmount: number) => ({
  brandId: brandName.length,
  brandName,
  orders: 2,
  units: 3,
  grossAmount: netAmount,
  discountAmount: 0,
  netAmount,
  share: 50,
  averageTicket: netAmount / 2,
  bonusOrders: 0,
  bonusOrdersPercentage: 0,
  bonusUnits: 1,
  previousNetAmount,
});
const r: DailySalesReport = {
  date: '2026-12-19',
  comparisonDate: '2026-12-12',
  comparedUntil: '12:17:45',
  current: { ...T, orders: 3, netAmount: 300, averageTicket: 100 },
  comparison: { ...T, orders: 2, netAmount: 200 },
  cancelledOrders: 4,
  unattributedBonusUnits: 7,
  brands: [brand('A', 100, 0), brand('B', 200, 100)],
};

describe('exportar resumen del día', () => {
  it('nombre del archivo', () => {
    expect(summaryFileName('2026-12-19')).toBe('resumen-del-dia-2026-12-19');
  });
  it('hoja Resumen: día y semana anterior, anulados y unidades sin promoción', () => {
    const s = summarySheet(r);
    expect(s.sheetName).toBe('Resumen');
    expect(s.filters[1].value).toBe('12/12/2026 hasta las 12:17');
    const value = (key: string, i: number) =>
      s.columns.find((c) => c.key === key)!.value(s.rows[i], i);
    expect(value('net', 0)).toBe(300);
    expect(value('net', 1)).toBe(200);
    expect(value('cancelled', 0)).toBe(4);
    expect(value('unattributed', 0)).toBe(7);
    expect(value('cancelled', 1)).toBeNull();
  });
  it('hoja Marcas: orden de la tabla, variación como número y totales', () => {
    const s = brandsSheet(r, { key: 'brandName', dir: 'desc' });
    expect(s.rows.map((b) => b.brandName)).toEqual(['B', 'A']);
    const variation = s.columns.find((c) => c.key === 'variation')!;
    expect(variation.value(s.rows[0], 0)).toBe(100);
    expect(variation.value(s.rows[1], 1)).toBeNull();
    expect(s.totals).toMatchObject({
      orders: 3,
      net: 300,
      share: 100,
      variation: 50,
      bonusUnits: 2,
    });
  });
});
