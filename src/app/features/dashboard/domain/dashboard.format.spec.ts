import { DashboardPendingView } from './dashboard.models';
import { formatInt, pendingItems } from './dashboard.format';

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
