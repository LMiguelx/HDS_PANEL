import { DashboardHourlySalesView, DashboardPendingView } from './dashboard.models';
import { hourRange, hourlyPhrase, pendingItems, productRanking, rankRatios, sellerRanking } from './dashboard.format';
import { salesChannelOptions } from '../../../shared/utils/sales-channels';
import { formatInt, percentChange, pointsChange } from '../../../shared/utils/number-format';

const zero: DashboardPendingView = {
  creationRequests: { pending: 0, readyToApprove: 0 },
  fieldChangeRequests: { pending: 0, readyToApprove: 0 },
  closureRequests: { pending: 0, readyToApprove: 0 },
  incompleteSchedules: 0,
  orphanCustomers: 0,
  pendingStockBonusOrders: 0,
  negativeStockProducts: 0,
  stockAdvances: { open: 0, expiringToday: 0, pendingQuantity: 0 },
  onRouteToday: [],
};

const item = (p: DashboardPendingView, key: string) => pendingItems(p).find((i) => i.key === key)!;

describe('pendingItems', () => {
  it('devuelve los 8 pendientes en el orden del md', () => {
    expect(pendingItems(zero).map((i) => i.key)).toEqual([
      'incomplete-schedules',
      'orphan-customers',
      'negative-stock',
      'pending-stock-bonus',
      'stock-advances',
      'creation-requests',
      'field-change-requests',
      'closure-requests',
    ]);
  });

  it('adelantos: info sin vencimientos, warn si vence alguno hoy', () => {
    const calm = { ...zero, stockAdvances: { open: 3, expiringToday: 0, pendingQuantity: 120 } };
    expect(item(calm, 'stock-advances')).toMatchObject({ tone: 'info', detail: '120 u. pendientes' });
    const due = { ...zero, stockAdvances: { open: 3, expiringToday: 2, pendingQuantity: 1250 } };
    expect(item(due, 'stock-advances')).toMatchObject({
      tone: 'warn',
      detail: '2 vencen hoy · 1,250 u. pendientes',
    });
  });

  it('solicitudes: listas para aprobar, en singular o plural, o esperando al ERP', () => {
    const one = { ...zero, creationRequests: { pending: 4, readyToApprove: 1 } };
    expect(item(one, 'creation-requests').detail).toBe('1 lista para aprobar');
    const many = { ...zero, closureRequests: { pending: 4, readyToApprove: 3 } };
    expect(item(many, 'closure-requests').detail).toBe('3 listas para aprobar');
    const waiting = { ...zero, fieldChangeRequests: { pending: 2, readyToApprove: 0 } };
    expect(item(waiting, 'field-change-requests').detail).toBe('Esperando registro en el ERP');
  });

  it('negativos van en tono danger hacia la validación de stock', () => {
    expect(item(zero, 'negative-stock')).toMatchObject({
      tone: 'danger',
      route: '/reportes-ventas/validacion-stock',
      queryParams: { tab: 'negativos' },
    });
  });
});

describe('formatInt', () => {
  it('separa miles con coma', () => {
    expect(formatInt(1234567)).toBe('1,234,567');
  });
});

describe('variaciones de KPIs', () => {
  it('porcentaje sobre el anterior, null si el anterior es 0', () => {
    expect(percentChange(501, 463)).toBeCloseTo(8.207, 2);
    expect(percentChange(5, 0)).toBeNull();
  });
  it('puntos entre porcentajes, null sin pedidos antes', () => {
    expect(pointsChange(45.5, 42.3, 463)).toBeCloseTo(3.2, 5);
    expect(pointsChange(45.5, 0, 0)).toBeNull();
  });
});

function view(current: (number | null)[], comparison: number[], currentHour: number | null): DashboardHourlySalesView {
  return {
    date: '2026-12-19',
    comparisonDate: '2026-12-12',
    currentHour,
    hours: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      currentNetAmount: current[hour] ?? (currentHour != null && hour > currentHour ? null : 0),
      currentCumulativeNetAmount: current[hour] === undefined ? (currentHour != null && hour > currentHour ? null : 0) : current[hour],
      comparisonNetAmount: comparison[hour] ?? 0,
      comparisonCumulativeNetAmount: comparison[hour] ?? 0,
    })),
  };
}
const soles = (v: number) => `S/ ${v}`;

describe('hourRange', () => {
  it('de 7 a 20 por defecto', () => {
    const r = hourRange(view([], [], null).hours);
    expect([r[0].hour, r.at(-1)!.hour]).toEqual([7, 20]);
  });
  it('se amplía si hubo ventas fuera del rango', () => {
    const cmp: number[] = [];
    cmp[6] = 100;
    cmp[21] = 50;
    const r = hourRange(view([], cmp, null).hours);
    expect([r[0].hour, r.at(-1)!.hour]).toEqual([6, 21]);
  });
});

describe('hourlyPhrase', () => {
  it('hoy, arriba de la semana pasada a la misma hora', () => {
    const cur: (number | null)[] = [];
    cur[12] = 86400;
    const cmp: number[] = [];
    cmp[12] = 79900;
    const p = hourlyPhrase(view(cur, cmp, 12), '12:17', 'sábado 12/12', soles);
    expect(p.icon).toBe('trending_up');
    expect(p.before + p.strong + p.after).toBe(
      'A las 12:17 van S/ 86400, S/ 6500 arriba del sábado 12/12 a la misma hora.',
    );
  });
  it('hoy sin ventas', () => {
    const cmp: number[] = [];
    cmp[7] = 1800;
    const p = hourlyPhrase(view([], cmp, 7), '07:42', 'sábado 12/12', soles);
    expect(p.icon).toBe('schedule');
    expect(p.before + p.strong + p.after).toBe('Aún no hay ventas hoy. El sábado 12/12 a esta hora iban S/ 1800.');
  });
  it('día pasado: cierre contra el total de la comparación', () => {
    const cur: (number | null)[] = [];
    cur[23] = 100000;
    const cmp: number[] = [];
    cmp[23] = 112410;
    const p = hourlyPhrase(view(cur, cmp, null), '18:00', 'sábado 12/12', soles);
    expect(p.icon).toBe('trending_down');
    expect(p.before + p.strong + p.after).toBe('El día cerró en S/ 100000, S/ 12410 abajo del sábado 12/12.');
  });
});

describe('salesChannelOptions', () => {
  it('quita "Ninguno" y el código 0', () => {
    expect(
      salesChannelOptions([
        { id: 1, code: '0', name: 'Sin canal' },
        { id: 2, code: 'N', name: 'Ninguno' },
        { id: 3, code: 'MAY', name: 'Mayorista' },
      ]),
    ).toEqual([{ id: 3, name: 'Mayorista' }]);
  });
});

describe('rankings', () => {
  const soles = (n: number) => `S/ ${n}`;
  const seller = (fullName: string, netAmount: number) => ({
    userId: 1,
    fullName,
    branchName: null,
    salesChannelName: 'Mayorista',
    netAmount,
  });

  it('barras relativas al primero; sin ventas, sin barra', () => {
    expect(rankRatios([200, 100, 50])).toEqual([1, 0.5, 0.25]);
    expect(rankRatios([0, 0])).toEqual([0, 0]);
    expect(rankRatios([])).toEqual([]);
  });

  it('vendedores: % del día, suma del top y chip solo con "Todas"', () => {
    const r = sellerRanking([seller('Ana', 300), seller('Luis', 100)], 1000, true, soles);
    expect(r.rows[0]).toEqual({
      title: 'Ana',
      tag: 'Mayorista',
      value: 'S/ 300',
      subValue: '30.0\u00a0% del día',
      ratio: 1,
    });
    expect(r.sum).toBe(400);
    expect(r.dayShare).toBe(40);
    expect(sellerRanking([seller('Ana', 300)], 1000, false, soles).rows[0].tag).toBeUndefined();
  });

  it('vendedores sin venta del día: 0 % (nunca ∞)', () => {
    expect(sellerRanking([seller('Ana', 0)], 0, true, soles).dayShare).toBe(0);
  });

  it('productos: unidades, monto y chip de marca', () => {
    const rows = productRanking(
      [
        { productId: 1, productCode: 'A', productName: 'SAL 1KG', brandName: 'QUIMPAC', quantity: 1200, netAmount: 1430 },
        { productId: 2, productCode: 'B', productName: 'AJI 500G', brandName: 'AJINOMOTO', quantity: 600, netAmount: 4720 },
      ],
      true,
      soles,
    );
    expect(rows[0]).toEqual({ title: 'SAL 1KG', tag: 'QUIMPAC', value: '1,200 u.', subValue: 'S/ 1430', ratio: 1 });
    expect(rows[1].ratio).toBe(0.5);
  });
});
