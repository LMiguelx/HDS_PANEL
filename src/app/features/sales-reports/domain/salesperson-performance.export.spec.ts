import { ExportTable } from '../../../shared/utils/export/export.models';
import {
  detailExportRows,
  performanceFileName,
  performanceSellersSheet,
  performanceSummarySheet,
} from './salesperson-performance.export';
import { comparisonText } from './salesperson-performance.format';
import {
  ChannelMedian,
  SalespersonPerformanceReport,
  SalespersonPerformanceRow,
} from './salesperson-performance.models';

const visits = {
  planned: 0,
  visited: 0,
  withOrder: 0,
  noPurchase: 0,
  closed: 0,
  visitedPercentage: 0,
  effectiveness: 0,
};

const row = (
  name: string,
  o: Partial<SalespersonPerformanceRow> = {},
): SalespersonPerformanceRow => ({
  date: null,
  salespersonId: name.charCodeAt(0),
  salespersonCode: '1',
  salespersonName: name,
  salesChannelId: 1,
  salesChannelCode: 'RETAIL',
  salesChannelName: 'Minorista',
  rank: 1,
  previousRank: 1,
  workedDays: 1,
  orders: 10,
  previousOrders: 10,
  ordersChange: 0,
  netAmount: 100,
  previousNetAmount: 100,
  netChange: 0,
  averageTicket: 10,
  visits: { ...visits },
  workdayStart: null,
  workdayEnd: null,
  workdayMinutes: null,
  ordersPerHour: null,
  weightKg: 0,
  fieldOrders: 10,
  telesalesOrders: 0,
  counterOrders: 0,
  alerts: [],
  ...o,
});

const median = (o: Partial<ChannelMedian>): ChannelMedian => ({
  salesChannelId: 1,
  salesChannelCode: 'RETAIL',
  salesChannelName: 'Minorista',
  salespeople: 5,
  medianOrders: 20.5,
  belowMedianThreshold: 14.35,
  alertsApply: true,
  ...o,
});

const report = (rows: SalespersonPerformanceRow[]): SalespersonPerformanceReport => ({
  from: '2026-12-15',
  to: '2026-12-21',
  comparisonFrom: '2026-12-08',
  comparisonTo: '2026-12-14',
  comparedUntil: '10:30:00',
  originCode: null,
  salesChannelId: null,
  salespersonId: null,
  salespersonName: null,
  groupBy: 'SALESPERSON',
  totals: {
    salespeople: rows.length,
    orders: 30,
    previousOrders: 25,
    ordersChange: 20,
    netAmount: 1234.567,
    previousNetAmount: 1000,
    netChange: 23.4567,
    averageTicket: 41.15,
    previousAverageTicket: 40,
    visits: { ...visits, planned: 10, visited: 8, visitedPercentage: 80 },
    weightKg: 12.34,
    alertedSalespeople: 1,
    belowMedian: 1,
    salesDrop: 0,
  },
  medians: [
    median({}),
    median({ salesChannelId: 3, salesChannelCode: 'TRAVEL', alertsApply: false, medianOrders: 12 }),
  ],
  rows,
});

const ctx = {
  periodText: '15/12 – 21/12/2026 · 7 días',
  comparisonText: '08/12 – 14/12 hasta las 10:30',
  vs: 'vs 7 días ant.',
  channel: 'Todos',
  origin: 'Todos',
  salesperson: 'Todos',
};

const cell = <T>(t: ExportTable<T>, key: string, i = 0) =>
  t.columns.find((c) => c.key === key)!.value(t.rows[i], i);

describe('Exportar liquidación', () => {
  it('nombre del archivo y comparación', () => {
    const r = report([]);
    expect(performanceFileName(r)).toBe('liquidacion-vendedores-2026-12-15_2026-12-21');
    expect(comparisonText(r)).toBe('08/12 – 14/12 hasta las 10:30');
  });

  it('Resumen: periodo y anterior como números, variación y medianas', () => {
    const t = performanceSummarySheet(report([]), ctx);
    expect(t.sheetName).toBe('Resumen');
    expect(cell(t, 'net')).toBe(1234.57);
    expect(cell(t, 'net', 1)).toBe(1000);
    expect(t.totals?.['net']).toBe(23.5);
    expect(t.filters.map((f) => f.label)).toContain('Mediana Zona de viaje');
    expect(t.filters.find((f) => f.label === 'Mediana Zona de viaje')!.value).toBe(
      '12.0 pedidos (sin alertas)',
    );
  });

  it('Vendedores: orden de la tabla, Solo alertas y alertas en texto', () => {
    const rows = [
      row('B', { rank: 2, alerts: ['SALES_DROP'], netChange: -25 }),
      row('A', { rank: 1 }),
    ];
    const r = report(rows);
    const sorted = detailExportRows(r, null, 'seller', { key: 'rank', dir: 'asc' }, false, true);
    expect(sorted.map((x) => x.salespersonName)).toEqual(['A', 'B']);
    const alerted = detailExportRows(r, null, 'seller', { key: 'rank', dir: 'asc' }, true, true);
    expect(alerted.map((x) => x.salespersonName)).toEqual(['B']);
    const t = performanceSellersSheet(r, sorted, 'seller', true, ctx);
    expect(t.columns.map((c) => c.key)).toContain('days');
    expect(t.columns.map((c) => c.key)).not.toContain('date');
    expect(cell(t, 'alerts', 1)).toBe('Cayó 25.0\u00a0%');
    expect(typeof cell(t, 'net')).toBe('number');
  });

  it('Por día: columna Fecha, sin posición y agrupado por fecha', () => {
    const day = [
      row('A', { date: '2026-12-20', rank: null }),
      row('B', { date: '2026-12-21', rank: null }),
    ];
    const r = report([]);
    const rows = detailExportRows(r, day, 'day', { key: 'rank', dir: 'asc' }, true, true);
    expect(rows.map((x) => x.date)).toEqual(['2026-12-21', '2026-12-20']);
    const t = performanceSellersSheet(r, rows, 'day', true, ctx);
    expect(t.columns[0].key).toBe('date');
    expect(t.columns.map((c) => c.key)).not.toContain('rank');
    expect(t.columns.map((c) => c.key)).not.toContain('days');
  });
});
