import { formatSoles } from '../../../shared/pipes/money';
import {
  brandMixRows,
  brandsExportTable,
  originChips,
  pointsText,
  sellerOrdersParams,
  teamChannelText,
  visitChips,
} from './salesperson-panel.format';
import { periodLabel } from './salesperson-performance.format';
import {
  SalespersonBrandReport,
  SalespersonBrandRow,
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

const brand = (name: string, o: Partial<SalespersonBrandRow>): SalespersonBrandRow => ({
  brandId: name.charCodeAt(0),
  brandName: name,
  orders: 5,
  units: 10,
  netAmount: 500,
  share: 20,
  teamShare: 20,
  shareDifference: 0,
  previousNetAmount: 400,
  netChange: 25,
  ...o,
});

const brandReport = (brands: SalespersonBrandRow[]): SalespersonBrandReport => ({
  salespersonId: 1,
  salespersonCode: '301',
  salespersonName: 'TURPO',
  salesChannelId: 1,
  salesChannelName: 'Minorista',
  from: '2026-12-15',
  to: '2026-12-21',
  comparisonFrom: '2026-12-08',
  comparisonTo: '2026-12-14',
  comparedUntil: null,
  originCode: null,
  orders: 40,
  netAmount: 2500,
  teamNetAmount: 90000,
  brands,
});

describe('Panel del vendedor', () => {
  it('periodo del encabezado', () => {
    expect(periodLabel('2026-12-19', '2026-12-19', 'dia')).toBe('sábado 19/12/2026');
    expect(periodLabel('2026-12-15', '2026-12-21', '7dias')).toBe('15/12 – 21/12/2026 · 7 días');
    expect(periodLabel('2026-12-08', '2026-12-19', 'personalizado')).toBe(
      '08/12 – 19/12/2026 · 12 días',
    );
  });

  it('chips de visitas y de origen (solo los mayores que 0)', () => {
    const r = row('A', {
      visits: {
        ...visits,
        planned: 60,
        visited: 52,
        withOrder: 40,
        noPurchase: 8,
        closed: 4,
        effectiveness: 76.9,
      },
      fieldOrders: 30,
      telesalesOrders: 0,
      counterOrders: 2,
    });
    expect(visitChips(r).map((c) => `${c.label} ${c.value}`)).toEqual([
      'Con pedido 40',
      'No compró 8',
      'Cerrado 4',
      'Sin visitar 8',
      'Efectividad 76.9\u00a0%',
    ]);
    expect(originChips(r).map((c) => c.label)).toEqual(['Campo', 'Mostrador']);
  });

  it('marcas: escala común, diferencia con signo y color, sin venta en muted', () => {
    const rows = brandMixRows(
      brandReport([
        brand('Gloria', { share: 30, teamShare: 40, shareDifference: -10 }),
        brand('Alicorp', { share: 20, teamShare: 19.6, shareDifference: 0.4 }),
        brand('Nestlé', { orders: 0, netAmount: 0, share: 0, teamShare: 5, shareDifference: -5 }),
      ]),
    );
    expect(rows[0].bar).toBe(75);
    expect(rows[0].marker).toBe(100);
    expect(rows[0].diffText).toBe('-10.0 pts');
    expect(rows[0].trend).toBe('down');
    expect(rows[1].trend).toBe('flat');
    expect(rows[2].unsold).toBe(true);
    expect(rows[0].net).toBe(formatSoles(500));
    expect(pointsText(3.24)).toBe('+3.2 pts');
  });

  it('equipo del canal en minúscula', () => {
    expect(teamChannelText({ salesChannelName: 'Zona de viaje' })).toBe('equipo zona de viaje');
    expect(teamChannelText({ salesChannelName: null })).toBe('equipo');
  });

  it('Ver sus pedidos: vendedor, rango y origen', () => {
    const r: Pick<SalespersonPerformanceRow, 'salespersonId' | 'salespersonName'> = {
      salespersonId: 7,
      salespersonName: 'ANA',
    };
    expect(sellerOrdersParams(r, '2026-12-01', '2026-12-21', null)).toEqual({
      salespersonId: 7,
      salespersonName: 'ANA',
      from: '2026-12-01',
      to: '2026-12-21',
    });
    expect(sellerOrdersParams(r, 'a', 'b', 'FIELD')['originCode']).toBe('FIELD');
  });

  it('Excel de marcas: nombre y números', () => {
    const t = brandsExportTable(brandReport([brand('Gloria', { share: 30.04 })]), 'x');
    expect(t.fileName).toBe('marcas-301-2026-12-15_2026-12-21');
    const share = t.columns.find((c) => c.key === 'share')!;
    expect(share.value(t.rows[0], 0)).toBe(30);
    expect(t.columns.find((c) => c.key === 'team')!.header).toBe('% equipo minorista');
  });
});
