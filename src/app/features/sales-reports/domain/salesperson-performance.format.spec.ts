import {
  SalespersonPerformanceReport,
  SalespersonPerformanceRow,
} from './salesperson-performance.models';
import {
  comparisonVs,
  filtersFromParams,
  filtersToParams,
  performanceKpis,
  performanceMetaLine,
  periodRange,
  rangeChipText,
  sellerInsights,
  topSellerRows,
} from './salesperson-performance.format';

const TODAY = '2026-12-19';
const f = (o: Partial<Parameters<typeof periodRange>[0]>) => ({
  period: 'dia' as const,
  date: '',
  customFrom: '',
  customTo: '',
  ...o,
});

describe('periodRange', () => {
  it('Día: la fecha elegida (hoy por defecto, nunca futura)', () => {
    expect(periodRange(f({ date: '2026-12-10' }), TODAY)).toEqual({
      from: '2026-12-10',
      to: '2026-12-10',
      error: null,
    });
    expect(periodRange(f({}), TODAY)).toEqual({ from: TODAY, to: TODAY, error: null });
    expect(periodRange(f({ date: '2026-12-25' }), TODAY)).toEqual({
      from: TODAY,
      to: TODAY,
      error: null,
    });
  });
  it('7 días y Este mes', () => {
    expect(periodRange(f({ period: '7dias' }), TODAY)).toEqual({
      from: '2026-12-13',
      to: TODAY,
      error: null,
    });
    expect(periodRange(f({ period: 'mes' }), TODAY)).toEqual({
      from: '2026-12-01',
      to: TODAY,
      error: null,
    });
  });
  it('Personalizado valida orden y máximo de 31 días', () => {
    const c = (customFrom: string, customTo: string) =>
      periodRange(f({ period: 'personalizado', customFrom, customTo }), TODAY);
    expect(c('2026-11-19', '2026-12-19')).toEqual({
      from: '2026-11-19',
      to: '2026-12-19',
      error: null,
    });
    expect(c('2026-11-18', '2026-12-19').error).toBe('El rango no puede pasar de 31 días.');
    expect(c('2026-12-10', '2026-12-01').error).toBe('Desde no puede ser posterior a Hasta.');
  });
  it('texto de comparación por periodo', () => {
    expect(comparisonVs('dia')).toBe('vs sem. ant.');
    expect(comparisonVs('mes')).toBe('vs mes ant.');
  });
});

const visits = {
  planned: 0,
  visited: 0,
  withOrder: 0,
  noPurchase: 0,
  closed: 0,
  visitedPercentage: 0,
  effectiveness: 0,
};
const report = (o: Partial<SalespersonPerformanceReport> = {}): SalespersonPerformanceReport => ({
  from: TODAY,
  to: TODAY,
  comparisonFrom: '2026-12-12',
  comparisonTo: '2026-12-12',
  comparedUntil: null,
  originCode: null,
  salesChannelId: null,
  salespersonId: null,
  salespersonName: null,
  groupBy: 'SALESPERSON',
  totals: {
    salespeople: 24,
    orders: 501,
    previousOrders: 463,
    ordersChange: 8.2,
    netAmount: 1000,
    previousNetAmount: 800,
    netChange: 25,
    averageTicket: 200,
    previousAverageTicket: 160,
    visits: {
      ...visits,
      planned: 900,
      visited: 612,
      withOrder: 480,
      noPurchase: 100,
      closed: 32,
      visitedPercentage: 68,
    },
    weightKg: 0,
    alertedSalespeople: 3,
    belowMedian: 2,
    salesDrop: 1,
  },
  medians: [],
  rows: [],
  ...o,
});

describe('meta y KPIs', () => {
  it('día con hora de corte', () => {
    expect(performanceMetaLine(report({ comparedUntil: '11:05:00' }), 'dia')).toBe(
      'sábado 19/12/2026 · comparado con el sábado 12/12 hasta las 11:05 · sin anulados',
    );
  });
  it('rango de 7 días y personalizado', () => {
    const r = report({
      from: '2026-12-13',
      comparisonFrom: '2026-12-06',
      comparisonTo: '2026-12-12',
    });
    expect(performanceMetaLine(r, '7dias')).toBe(
      '13/12 – 19/12/2026 · 7 días · comparado con 06/12 – 12/12 · sin anulados',
    );
    expect(performanceMetaLine(r, 'personalizado')).toContain('· 7 días ·');
    expect(rangeChipText('2026-12-13', TODAY)).toBe('13/12 – 19/12/2026');
  });
  it('5 KPIs con comparación, visitas y alertas', () => {
    const k = performanceKpis(report());
    expect(k.map((x) => x.key)).toEqual(['net', 'orders', 'ticket', 'visits', 'alerts']);
    expect(k[1].extra).toBe('24 vendedores');
    expect(k[2].delta?.value).toBeCloseTo(25, 5);
    expect(k[3].value).toBe('612');
    expect(k[3].secondaryValue).toBe('/ 900 · 68.0\u00a0%');
    expect(k[4].tone).toBe('warn');
    expect(k[4].previousText).toBe('2 bajo la mediana · 1 con caída');
  });
});

describe('filtros en la URL', () => {
  it('lee con valores por defecto y descarta lo inválido', () => {
    expect(filtersFromParams({}, TODAY)).toEqual({
      period: 'dia',
      date: TODAY,
      customFrom: '',
      customTo: '',
      channelId: null,
      origin: '',
      salespersonId: null,
    });
    const f = filtersFromParams(
      {
        periodo: 'personalizado',
        desde: '2026-12-01',
        hasta: 'x',
        canal: '2',
        origen: 'FIELD',
        vendedor: 'abc',
      },
      TODAY,
    );
    expect(f).toMatchObject({
      period: 'personalizado',
      customFrom: '2026-12-01',
      customTo: '',
      channelId: 2,
      origin: 'FIELD',
      salespersonId: null,
    });
  });
  it('escribe solo lo que no está por defecto', () => {
    const base = filtersFromParams({}, TODAY);
    expect(filtersToParams(base, TODAY)).toEqual({
      periodo: null,
      fecha: null,
      desde: null,
      hasta: null,
      canal: null,
      origen: null,
      vendedor: null,
    });
    expect(
      filtersToParams({ ...base, period: 'mes', channelId: 3, salespersonId: 9 }, TODAY),
    ).toMatchObject({
      periodo: 'mes',
      fecha: null,
      canal: 3,
      vendedor: 9,
    });
  });
});

const row = (name: string, o: Partial<SalespersonPerformanceRow>): SalespersonPerformanceRow => ({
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

describe('Top 10 vendedores', () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    row(String.fromCharCode(65 + i), {
      netAmount: 1000 - i * 10,
      orders: 5 + i,
      salesChannelCode: i % 2 ? 'WHOLESALE' : 'NONE',
    }),
  );
  const r = report({ rows: many });
  it('Top 10 + Otros con la suma; chip solo con canal Todos', () => {
    const rows = topSellerRows(r, 'net', true);
    expect(rows).toHaveLength(11);
    expect(rows[10]).toMatchObject({
      id: null,
      name: 'Otros 2 vendedores',
      value: 900 + 890,
      secondary: null,
      secondaryText: `${15 + 16} pedidos`,
    });
    expect(rows[0].tag).toBeNull();
    expect(rows[1].tag?.label).toBe('Mayorista');
    expect(topSellerRows(r, 'net', false)[1].tag).toBeNull();
    expect(topSellerRows(r, 'orders', true)[0].name).toBe('L');
  });
  it('tarjetas de lectura; la caída solo si alguien cayó', () => {
    const rows = [
      row('Ana', {
        netAmount: 500,
        orders: 5,
        averageTicket: 100,
        visits: { ...visits, planned: 10, visited: 9, visitedPercentage: 90, effectiveness: 50 },
      }),
      row('Beto', {
        netAmount: 300,
        orders: 9,
        netChange: -25,
        visits: { ...visits, planned: 10, visited: 9, visitedPercentage: 90, effectiveness: 80 },
      }),
      row('Ciro', { netChange: -5, orders: 1, netAmount: 10 }),
    ];
    const ins = sellerInsights(report({ rows }), 'vs sem. ant.');
    expect(ins.map((i) => `${i.icon}:${i.name}`)).toEqual([
      'payments:Ana',
      'receipt_long:Beto',
      'task_alt:Beto',
      'trending_down:Beto',
    ]);
    expect(ins[3]).toMatchObject({
      warn: true,
      text: 'Mayor caída: 25.0\u00a0% de venta vs sem. ant.',
    });
    expect(
      sellerInsights(report({ rows: [row('X', { netChange: 3 })] }), 'vs').map((i) => i.icon),
    ).not.toContain('trending_down');
  });
});
