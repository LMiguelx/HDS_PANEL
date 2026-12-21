import { formatSoles } from '../../../shared/pipes/money';
import {
  DEFAULT_DETAIL_SORT,
  alertChips,
  dayGroups,
  detailColumns,
  durationText,
  medianItems,
  nextDetailSort,
  rankChange,
  sortDetailRows,
  visitsTitle,
  workdayCell,
} from './salesperson-detail.format';
import { ChannelMedian, SalespersonPerformanceRow } from './salesperson-performance.models';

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

describe('Detalle por vendedor: orden', () => {
  it('por defecto # ascendente; otro clic invierte; Vendedor A→Z y numéricas de mayor a menor', () => {
    expect(DEFAULT_DETAIL_SORT).toEqual({ key: 'rank', dir: 'asc' });
    expect(nextDetailSort(DEFAULT_DETAIL_SORT, 'rank')).toEqual({ key: 'rank', dir: 'desc' });
    expect(nextDetailSort(DEFAULT_DETAIL_SORT, 'salespersonName').dir).toBe('asc');
    expect(nextDetailSort(DEFAULT_DETAIL_SORT, 'orders').dir).toBe('desc');
  });

  it('ordena por visitas (% visitado) con los sin programados al final', () => {
    const rows = [
      row('A', { visits: { ...visits, planned: 10, visitedPercentage: 50 } }),
      row('B'),
      row('C', { visits: { ...visits, planned: 10, visitedPercentage: 90 } }),
    ];
    const names = (dir: 'asc' | 'desc') =>
      sortDetailRows(rows, { key: 'visits', dir }).map((r) => r.salespersonName);
    expect(names('desc')).toEqual(['C', 'A', 'B']);
    expect(names('asc')).toEqual(['A', 'C', 'B']);
  });

  it('ordena por jornada promedio por día trabajado', () => {
    const rows = [
      row('A', { workdayMinutes: 900, workedDays: 2 }),
      row('B', { workdayMinutes: 500, workedDays: 1 }),
    ];
    expect(
      sortDetailRows(rows, { key: 'workday', dir: 'desc' }).map((r) => r.salespersonName),
    ).toEqual(['B', 'A']);
  });

  it('columnas: Días trab. solo multi-día Por vendedor; Jornada prom. en multi-día', () => {
    const keys = (m: boolean, g: 'seller' | 'day') => detailColumns(m, g).map((c) => c.label);
    expect(keys(false, 'seller')).not.toContain('Días trab.');
    expect(keys(false, 'seller')).toContain('Jornada');
    expect(keys(true, 'seller')).toContain('Días trab.');
    expect(keys(true, 'seller')).toContain('Jornada prom.');
    expect(keys(true, 'day')).not.toContain('Días trab.');
  });
});

describe('Detalle por vendedor: celdas', () => {
  it('posición: subió, bajó, igual o sin anterior', () => {
    expect(rankChange(row('A', { rank: 2, previousRank: 5 }))).toEqual({
      trend: 'up',
      icon: 'arrow_drop_up',
      places: 3,
    });
    expect(rankChange(row('A', { rank: 4, previousRank: 2 })).places).toBe(2);
    expect(rankChange(row('A', { rank: 4, previousRank: 2 })).trend).toBe('down');
    expect(rankChange(row('A', { rank: 4, previousRank: 4 })).places).toBeNull();
    expect(rankChange(row('A', { rank: 4, previousRank: null })).trend).toBe('flat');
  });

  it('chips de alerta con su title', () => {
    const chips = alertChips(
      row('A', { orders: 9, netChange: -28.4, alerts: ['BELOW_MEDIAN', 'SALES_DROP'] }),
      [median({})],
      'vs sem. ant.',
    );
    expect(chips.map((c) => c.label)).toEqual(['Bajo la mediana', 'Cayó 28.4\u00a0%']);
    expect(chips[0].title).toBe('9 pedidos · mediana minorista 20.5');
    expect(chips[1].title).toBe('Venta vs sem. ant.');
  });

  it('medianas: canales presentes y "(sin alertas)"', () => {
    const items = medianItems([
      median({}),
      median({
        salesChannelId: 3,
        salesChannelCode: 'TRAVEL',
        medianOrders: 12,
        alertsApply: false,
      }),
      median({ salesChannelId: 2, salesChannelCode: 'WHOLESALE', salespeople: 0 }),
    ]);
    expect(items).toEqual([
      { label: 'Minorista', value: '20.5', noAlerts: false },
      { label: 'Zona de viaje', value: '12.0', noAlerts: true },
    ]);
  });

  it('jornada: rango, duración y promedio por día trabajado', () => {
    expect(durationText(485)).toBe('8 h 05');
    expect(workdayCell(row('A'))).toBeNull();
    expect(
      workdayCell(
        row('A', {
          workdayStart: '07:42:10',
          workdayEnd: '16:10:00',
          workdayMinutes: 1000,
          workedDays: 2,
        }),
      ),
    ).toEqual({ range: '07:42 – 16:10', duration: '8 h 20' });
  });

  it('title de visitas', () => {
    expect(
      visitsTitle({ ...visits, planned: 60, visited: 52, withOrder: 40, noPurchase: 8, closed: 4 }),
    ).toBe('Con pedido 40 · No compró 8 · Cerrado 4 · Sin visitar 8');
  });
});

describe('Detalle por vendedor: vista Por día', () => {
  it('agrupa por fecha, más reciente primero, con cabecera de totales', () => {
    const groups = dayGroups(
      [
        row('A', { date: '2026-12-18', orders: 5, netAmount: 50 }),
        row('B', { date: '2026-12-19', orders: 3, netAmount: 30, rank: null }),
        row('C', { date: '2026-12-19', orders: 7, netAmount: 70, rank: null }),
      ],
      { key: 'orders', dir: 'desc' },
    );
    expect(groups.map((g) => g.date)).toEqual(['2026-12-19', '2026-12-18']);
    expect(groups[0].title).toBe(`sábado 19/12 · 10 pedidos · ${formatSoles(100)}`);
    expect(groups[0].rows.map((r) => r.salespersonName)).toEqual(['C', 'B']);
  });
});
