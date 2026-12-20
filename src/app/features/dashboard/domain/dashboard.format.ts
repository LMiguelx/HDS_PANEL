import { DashboardPendingView, RequestCounts } from './dashboard.models';

/**
 * Formato y armado de datos del Inicio (md 103). Funciones puras, sin
 * Angular, para probarlas solas.
 */

const INT = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
const QTY = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });

/** `1234` → `1,234`. */
export function formatInt(value: number): string {
  return INT.format(value);
}

/** Cantidades que pueden traer decimales (unidades): `12.5` → `12.5`. */
export function formatQty(value: number): string {
  return QTY.format(value);
}

// ---- Centro de gestión (§6.1) ----

export type PendingKey =
  | 'incomplete-schedules'
  | 'orphan-customers'
  | 'negative-stock'
  | 'pending-stock-bonus'
  | 'stock-advances'
  | 'creation-requests'
  | 'field-change-requests'
  | 'closure-requests';

export type PendingTone = 'warn' | 'danger' | 'info';

export interface PendingItem {
  key: PendingKey;
  value: number;
  tone: PendingTone;
  icon: string;
  title: string;
  detail: string;
  /** Pantalla que ya existe en el panel, con su filtro. */
  route: string;
  queryParams?: Record<string, string>;
}

function requestDetail(r: RequestCounts): string {
  if (r.readyToApprove === 0) return 'Esperando registro en el ERP';
  const n = r.readyToApprove;
  return `${formatInt(n)} ${n === 1 ? 'lista' : 'listas'} para aprobar`;
}

/**
 * Los 8 pendientes en el orden del md, con o sin valor. Quien los muestra
 * separa los > 0 (tarjetas) de los que están en 0 ("Al día").
 */
export function pendingItems(p: DashboardPendingView): PendingItem[] {
  const adv = p.stockAdvances;
  const pendingUnits = `${formatQty(adv.pendingQuantity)} u. pendientes`;
  return [
    {
      key: 'incomplete-schedules',
      value: p.incompleteSchedules,
      tone: 'warn',
      icon: 'event_busy',
      title: 'Horario incompleto',
      detail: 'Asignaciones sin días o semanas',
      route: '/asignaciones',
      queryParams: { schedule: 'INCOMPLETE' },
    },
    {
      key: 'orphan-customers',
      value: p.orphanCustomers,
      tone: 'warn',
      icon: 'person_off',
      title: 'Clientes sin vendedor',
      detail: 'Clientes activos sin asignación',
      route: '/asignaciones',
      queryParams: { schedule: 'NO_SELLER' },
    },
    {
      key: 'negative-stock',
      value: p.negativeStockProducts,
      tone: 'danger',
      icon: 'trending_down',
      title: 'Negativos hoy',
      detail: 'Productos vendidos sin stock en el ERP',
      route: '/reportes-ventas/validacion-stock',
      queryParams: { tab: 'negativos' },
    },
    {
      key: 'pending-stock-bonus',
      value: p.pendingStockBonusOrders,
      tone: 'warn',
      icon: 'redeem',
      title: 'Bonificaciones sin stock',
      detail: 'Pedidos abiertos con premio sin stock',
      route: '/pedidos/bonificaciones-sin-stock',
    },
    {
      key: 'stock-advances',
      value: adv.open,
      tone: adv.expiringToday > 0 ? 'warn' : 'info',
      icon: 'inventory',
      title: 'Adelantos activos',
      detail:
        adv.expiringToday > 0
          ? `${formatInt(adv.expiringToday)} vencen hoy · ${pendingUnits}`
          : pendingUnits,
      // La pantalla de adelantos ya abre en "Abiertos" por defecto.
      route: '/inventario/adelantos',
    },
    {
      key: 'creation-requests',
      value: p.creationRequests.pending,
      tone: 'info',
      icon: 'person_add',
      title: 'Creación de clientes',
      detail: requestDetail(p.creationRequests),
      route: '/aprobaciones',
      queryParams: { tab: 'creation' },
    },
    {
      key: 'field-change-requests',
      value: p.fieldChangeRequests.pending,
      tone: 'info',
      icon: 'edit_note',
      title: 'Edición de clientes',
      detail: requestDetail(p.fieldChangeRequests),
      route: '/aprobaciones',
      queryParams: { tab: 'field-change' },
    },
    {
      key: 'closure-requests',
      value: p.closureRequests.pending,
      tone: 'info',
      icon: 'store',
      title: 'Cierre de clientes',
      detail: requestDetail(p.closureRequests),
      route: '/aprobaciones',
      queryParams: { tab: 'closure' },
    },
  ];
}
