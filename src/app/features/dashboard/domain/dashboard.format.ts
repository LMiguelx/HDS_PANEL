import {
  DashboardHourlySalesView,
  DashboardPendingView,
  HourlySalesPoint,
  RequestCounts,
  TopProductSalesView,
  TopSalespersonView,
} from './dashboard.models';
import type { UiRankRow } from '../../../shared/ui/rank-list/rank-list';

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

// ---- KPIs (§6.2) ----

/** Variación en % sobre el anterior; `null` si el anterior es 0 (nunca "∞ %"). */
export function percentChange(current: number, previous: number): number | null {
  return previous === 0 ? null : ((current - previous) / previous) * 100;
}

/** Diferencia en puntos entre dos porcentajes; `null` si no hubo pedidos antes. */
export function pointsChange(
  currentPct: number,
  previousPct: number,
  previousOrders: number,
): number | null {
  return previousOrders === 0 ? null : currentPct - previousPct;
}

const PCT = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** `42.3` → `42.3 %`. */
export function formatPct(value: number): string {
  return `${PCT.format(value)}\u00a0%`;
}

/** `"12:17:45"` → `"12:17"`. */
export function hhmm(time: string): string {
  return time.slice(0, 5);
}

// ---- Ventas por hora (§6.3) ----

const DEFAULT_FROM = 7;
const DEFAULT_TO = 20;

/**
 * Horas a dibujar: de 7:00 a 20:00, ampliado si hubo ventas antes o
 * después (hoy o en la comparación).
 */
export function hourRange(hours: HourlySalesPoint[]): HourlySalesPoint[] {
  let from = DEFAULT_FROM;
  let to = DEFAULT_TO;
  for (const h of hours) {
    const sold = (h.currentNetAmount ?? 0) > 0 || h.comparisonNetAmount > 0;
    if (!sold) continue;
    from = Math.min(from, h.hour);
    to = Math.max(to, h.hour);
  }
  return hours.filter((h) => h.hour >= from && h.hour <= to).sort((a, b) => a.hour - b.hour);
}

/** Frase bajo la curva: un texto con una parte en negrita. */
export interface HourlyPhrase {
  icon: 'trending_up' | 'trending_down' | 'schedule';
  tone: 'info' | 'danger' | 'neutral';
  before: string;
  strong: string;
  after: string;
}

/**
 * Compara hoy contra el mismo día de la semana pasada a la misma hora
 * (la última con dato de hoy), o el cierre del día si la fecha ya pasó.
 * `updatedTime` es la hora "Actualizado HH:mm"; `comparisonLabel`,
 * "sábado 12/12".
 */
export function hourlyPhrase(
  view: DashboardHourlySalesView,
  updatedTime: string,
  comparisonLabel: string,
  money: (v: number) => string,
): HourlyPhrase {
  const withData = view.hours.filter((h) => h.currentCumulativeNetAmount != null);
  const last = withData.at(-1);
  const current = last?.currentCumulativeNetAmount ?? 0;

  if (view.currentHour == null) {
    const prevTotal = view.hours.at(-1)?.comparisonCumulativeNetAmount ?? 0;
    const diff = current - prevTotal;
    return {
      icon: diff >= 0 ? 'trending_up' : 'trending_down',
      tone: diff >= 0 ? 'info' : 'danger',
      before: 'El día cerró en ',
      strong: money(current),
      after: `, ${money(Math.abs(diff))} ${diff >= 0 ? 'arriba' : 'abajo'} del ${comparisonLabel}.`,
    };
  }

  if (current <= 0) {
    const at = view.hours.find((h) => h.hour === view.currentHour);
    return {
      icon: 'schedule',
      tone: 'neutral',
      before: `Aún no hay ventas hoy. El ${comparisonLabel} a esta hora iban `,
      strong: money(at?.comparisonCumulativeNetAmount ?? 0),
      after: '.',
    };
  }

  const diff = current - (last?.comparisonCumulativeNetAmount ?? 0);
  return {
    icon: diff >= 0 ? 'trending_up' : 'trending_down',
    tone: diff >= 0 ? 'info' : 'danger',
    before: `A las ${updatedTime} van `,
    strong: money(current),
    after: `, ${money(Math.abs(diff))} ${diff >= 0 ? 'arriba' : 'abajo'} del ${comparisonLabel} a la misma hora.`,
  };
}

// ---- Canales de venta (segmentados) ----

export interface SalesChannelOption {
  id: number;
  name: string;
}

/** Canales del lookup, sin "Ninguno" ni el código 0 (md 103 §6.5). */
export function salesChannelOptions(
  items: { id?: number; code?: string; name?: string }[],
): SalesChannelOption[] {
  return items
    .filter((c) => c.id != null && c.name && c.code !== '0' && c.name.trim().toLowerCase() !== 'ninguno')
    .map((c) => ({ id: c.id!, name: c.name! }));
}

// ---- Pedidos por estado (§6.4) ----

/** Tono de cada estado (DESIGN.md §5.3). */
export const ORDER_STATUS_COLOR: Record<string, string> = {
  OPEN: 'var(--tone-info)',
  SENT_TO_BILLING: 'var(--tone-ok)',
  COUNTER_DELIVERED: 'var(--tone-progress)',
  CANCELLED: 'var(--tone-neutral)',
};

/** Porcentaje de una parte sobre el total; 0 si el total es 0. */
export function share(part: number, total: number): number {
  return total > 0 ? (part / total) * 100 : 0;
}

// ---- Rankings (§6.6, §6.7) ----

/** Ancho de cada barra relativo al mayor (el primero), de 0 a 1. */
export function rankRatios(values: number[]): number[] {
  const max = Math.max(0, ...values);
  return values.map((v) => (max > 0 ? Math.max(0, v) / max : 0));
}

export interface SellerRanking {
  rows: UiRankRow[];
  /** Suma del top mostrado. */
  sum: number;
  /** Ese top sobre la venta neta del día, en %. */
  dayShare: number;
}

/**
 * Mejores vendedores (§6.6): monto y "{%} % del día" sobre la venta neta
 * del día (`/sales`). Con "Todas", el chip del canal; con un canal, sobra.
 */
export function sellerRanking(
  list: TopSalespersonView[],
  dayNetAmount: number,
  withChannelTag: boolean,
  money: (n: number) => string,
): SellerRanking {
  const ratios = rankRatios(list.map((s) => s.netAmount));
  const sum = list.reduce((acc, s) => acc + s.netAmount, 0);
  return {
    rows: list.map((s, i) => ({
      title: s.fullName,
      tag: withChannelTag ? s.salesChannelName : undefined,
      value: money(s.netAmount),
      subValue: `${formatPct(share(s.netAmount, dayNetAmount))} del día`,
      ratio: ratios[i],
    })),
    sum,
    dayShare: share(sum, dayNetAmount),
  };
}

/**
 * Productos en movimiento (§6.7): "{quantity} u." y debajo el monto. Con
 * "Todas las marcas", el chip de la marca.
 */
export function productRanking(
  list: TopProductSalesView[],
  withBrandTag: boolean,
  money: (n: number) => string,
): UiRankRow[] {
  const ratios = rankRatios(list.map((p) => p.quantity));
  return list.map((p, i) => ({
    title: p.productName,
    tag: withBrandTag ? p.brandName : undefined,
    value: `${formatQty(p.quantity)} u.`,
    subValue: money(p.netAmount),
    ratio: ratios[i],
  }));
}
