import { formatSoles } from '../../../shared/pipes/money';
import { BrandDailySalesRow, DailySalesReport, DailySalesTotals } from './daily-summary.models';
import {
  BrandSort,
  DEFAULT_BRAND_SORT,
  brandTotals,
  nextBrandSort,
  sortBrandRows,
  unattributedNote,
  maxBrandOrders,
  reachInsights,
  reachRows,
  summaryKpis,
  summaryMetaLine,
} from './daily-summary.format';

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

const brand = (name: string, o: Partial<BrandDailySalesRow>): BrandDailySalesRow => ({
  brandId: name.length,
  brandName: name,
  orders: 0,
  units: 0,
  grossAmount: 0,
  discountAmount: 0,
  netAmount: 0,
  share: 0,
  averageTicket: 0,
  bonusOrders: 0,
  bonusOrdersPercentage: 0,
  bonusUnits: 0,
  previousNetAmount: 0,
  ...o,
});

describe('venta vs alcance', () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    brand(`M${String(i).padStart(2, '0')}`, {
      brandId: i + 1,
      netAmount: 1000 - i * 50,
      orders: 10 + i * 3,
      share: 5,
    }),
  );
  const r = report({
    brands: many,
    current: { ...report().current, netAmount: 10000, orders: 100 },
  });

  it('Top 10 + "Otras k marcas" con la suma del neto y de pedidos', () => {
    const rows = reachRows(r, 'net');
    expect(rows).toHaveLength(11);
    expect(rows[0].name).toBe('M00');
    const other = rows[10];
    expect(other.id).toBeNull();
    expect(other.name).toBe('Otras 2 marcas');
    expect(other.value).toBe(1000 - 10 * 50 + 1000 - 11 * 50);
    expect(other.secondary).toBeNull();
    expect(other.secondaryText).toBe(`${10 + 30 + 10 + 33} pedidos en total`);
    expect(other.shareText).toBe('9.5\u00a0%');
  });
  it('por pedidos cambia el orden; sin "Otras" con 10 o menos', () => {
    expect(reachRows(r, 'orders')[0].name).toBe('M11');
    expect(reachRows(report({ brands: many.slice(0, 3) }), 'net')).toHaveLength(3);
  });
  it('la escala de pedidos usa todas las marcas', () => {
    expect(maxBrandOrders(r)).toBe(43);
  });
  it('tarjetas de lectura; la de promoción solo con 20 pedidos o más', () => {
    const brands = [
      brand('A', {
        netAmount: 5000,
        orders: 30,
        averageTicket: 166.67,
        bonusOrders: 3,
        bonusOrdersPercentage: 10,
      }),
      brand('B', { netAmount: 900, orders: 60, bonusOrders: 30, bonusOrdersPercentage: 50 }),
      brand('C', { netAmount: 100, orders: 5, bonusOrders: 5, bonusOrdersPercentage: 100 }),
    ];
    const ins = reachInsights(report({ brands, current: { ...report().current, orders: 120 } }));
    expect(ins.map((i) => i.name)).toEqual(['A', 'B', 'B']);
    expect(ins[0].text).toBe(
      `Más venta: ${formatSoles(5000)} en 30 pedidos (ticket ${formatSoles(166.67)})`,
    );
    expect(ins[1].text).toBe('Mayor alcance: en 60 pedidos, 50.0\u00a0% de los del día');
    expect(ins[2].text).toBe(
      'Promoción más activa: 50.0\u00a0% de sus pedidos ganaron bonificación',
    );
    expect(reachInsights(report({ brands: [brands[2]] })).map((i) => i.icon)).toEqual([
      'payments',
      'groups',
    ]);
  });
});

describe('detalle por marca', () => {
  const rows = [
    brand('Beta', {
      netAmount: 100,
      previousNetAmount: 50,
      orders: 5,
      units: 10,
      grossAmount: 110,
      discountAmount: 10,
      bonusUnits: 2,
    }),
    brand('alfa', { netAmount: 300, previousNetAmount: 0, orders: 2, units: 4, grossAmount: 300 }),
    brand('Ñandú', {
      netAmount: 200,
      previousNetAmount: 400,
      orders: 9,
      units: 1,
      grossAmount: 200,
      bonusUnits: 3,
    }),
  ];
  const names = (s: BrandSort) => sortBrandRows(rows, s).map((b) => b.brandName);

  it('ordena por neto por defecto y por marca A→Z', () => {
    expect(names(DEFAULT_BRAND_SORT)).toEqual(['alfa', 'Ñandú', 'Beta']);
    expect(names({ key: 'brandName', dir: 'asc' })).toEqual(['alfa', 'Beta', 'Ñandú']);
  });
  it('variación: sin comparación al final en los dos sentidos', () => {
    expect(names({ key: 'variation', dir: 'desc' })).toEqual(['Beta', 'Ñandú', 'alfa']);
    expect(names({ key: 'variation', dir: 'asc' })).toEqual(['Ñandú', 'Beta', 'alfa']);
  });
  it('el clic alterna; una columna nueva empieza según su tipo', () => {
    expect(nextBrandSort(DEFAULT_BRAND_SORT, 'netAmount')).toEqual({
      key: 'netAmount',
      dir: 'asc',
    });
    expect(nextBrandSort(DEFAULT_BRAND_SORT, 'brandName')).toEqual({
      key: 'brandName',
      dir: 'asc',
    });
    expect(nextBrandSort(DEFAULT_BRAND_SORT, 'orders')).toEqual({ key: 'orders', dir: 'desc' });
  });
  it('totales suman las filas', () => {
    expect(brandTotals(rows)).toEqual({
      units: 15,
      grossAmount: 610,
      discountAmount: 10,
      netAmount: 600,
      bonusUnits: 5,
    });
  });
  it('nota de bonificación sin promoción', () => {
    expect(unattributedNote(0)).toBe('');
    expect(unattributedNote(12)).toBe(
      ' 12 u. bonificadas no tienen promoción asignada y no se reparten a ninguna marca.',
    );
  });
});
