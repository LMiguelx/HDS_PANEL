import { BatchSummary, ItemStatusCounts } from '../../../shared/models/delivery.models';

/**
 * Cálculos del Inicio de reparto (md 104 §4.3), en el navegador, sobre
 * todas las planillas del día. Funciones puras, sin Angular.
 */

/** Devolución alta: más del 5 % del total de la planilla. */
export const HIGH_RETURN_RATIO = 0.05;

/** Número de planilla con el formato que ya usa el panel: "F001-1246". */
export function batchLabel(b: Pick<BatchSummary, 'series' | 'number'>): string {
  return `${b.series}-${b.number}`;
}

export function hasTeam(b: BatchSummary): boolean {
  return b.deliveryTeamId !== null;
}

/** Comprobantes atendidos: todo lo que ya no está pendiente. */
export function attendedItems(b: BatchSummary): number {
  return b.totalItems - b.statusCounts.pending;
}

/** Avance de 0 a 1; 0 si la planilla no tiene comprobantes. */
export function batchProgress(b: BatchSummary): number {
  return b.totalItems > 0 ? attendedItems(b) / b.totalItems : 0;
}

/** Parte devuelta del total, de 0 a 1; 0 si el total es 0. */
export function returnRatio(b: BatchSummary): number {
  return b.totalAmount > 0 ? b.returnedAmount / b.totalAmount : 0;
}

export function isHighReturn(b: BatchSummary): boolean {
  return returnRatio(b) > HIGH_RETURN_RATIO;
}

export interface DeliveryDaySummary {
  batches: number;
  /** Sin equipo asignado (solo puede pasar en abiertas). */
  withoutTeam: number;
  /** Abiertas con equipo: listas, sin salir. */
  waiting: number;
  inRoute: number;
  settled: number;
  totalItems: number;
  totalAmount: number;
  returnedAmount: number;
  /** Devuelto sobre el total del día, de 0 a 1. */
  returnedRatio: number;
  items: ItemStatusCounts;
}

/** Totales del día (KPIs, anillo de comprobantes). */
export function summarizeDay(batches: BatchSummary[]): DeliveryDaySummary {
  const items: ItemStatusCounts = { pending: 0, delivered: 0, partial: 0, rejected: 0 };
  let totalItems = 0;
  let totalAmount = 0;
  let returnedAmount = 0;
  for (const b of batches) {
    totalItems += b.totalItems;
    totalAmount += b.totalAmount;
    returnedAmount += b.returnedAmount;
    items.pending += b.statusCounts.pending;
    items.delivered += b.statusCounts.delivered;
    items.partial += b.statusCounts.partial;
    items.rejected += b.statusCounts.rejected;
  }
  const count = (fn: (b: BatchSummary) => boolean) => batches.filter(fn).length;
  return {
    batches: batches.length,
    withoutTeam: count((b) => !hasTeam(b)),
    waiting: count((b) => b.statusCode === 'OPEN' && hasTeam(b)),
    inRoute: count((b) => b.statusCode === 'IN_ROUTE'),
    settled: count((b) => b.statusCode === 'SETTLED'),
    totalItems,
    totalAmount,
    returnedAmount,
    returnedRatio: totalAmount > 0 ? returnedAmount / totalAmount : 0,
    items,
  };
}

/** "3 planillas cargadas por el ERP" (en singular con una). */
export function loadedBatchesText(n: number): string {
  return n === 1 ? '1 planilla cargada por el ERP' : `${n} planillas cargadas por el ERP`;
}

// ---- Carriles (§6.3) ----

/** Tono del chip de estado de una planilla (DESIGN.md §5.3). */
export const BATCH_STATUS_TONE: Record<string, 'info' | 'progress' | 'ok'> = {
  OPEN: 'info',
  IN_ROUTE: 'progress',
  SETTLED: 'ok',
};

const LANE_ORDER: Record<string, number> = { IN_ROUTE: 0, OPEN: 1, SETTLED: 2 };

/** Planillas con carril: solo con equipo; en ruta → abiertas → liquidadas, y por número. */
export function laneBatches(batches: BatchSummary[]): BatchSummary[] {
  return batches
    .filter(hasTeam)
    .sort(
      (a, b) =>
        (LANE_ORDER[a.statusCode] ?? 3) - (LANE_ORDER[b.statusCode] ?? 3) || a.number - b.number,
    );
}

/**
 * Dónde va el camión, de 0 (almacén) a 1 (meta): una abierta espera en el
 * almacén, una liquidada está junto a la meta y una en ruta va según su avance.
 */
export function truckPosition(b: BatchSummary): number {
  if (b.statusCode === 'OPEN') return 0;
  if (b.statusCode === 'SETTLED') return 1;
  return batchProgress(b);
}

// ---- Necesitan atención (§6.4) ----

export type AttentionKind = 'no-team' | 'high-return' | 'rejected';

export interface AttentionItem {
  kind: AttentionKind;
  tone: 'warn' | 'danger';
  icon: string;
  title: string;
  detail: string;
  /** Planilla a la que lleva la acción; `null` en el resumen de rechazados. */
  batchId: number | null;
}

/**
 * Lo que conviene resolver ahora, en este orden: cada planilla sin equipo,
 * cada planilla con devolución alta y, si hay, los rechazados del día.
 * `money` formatea montos (S/ …).
 */
export function attentionItems(
  batches: BatchSummary[],
  money: (n: number) => string,
  percent: (n: number) => string,
): AttentionItem[] {
  const byNumber = [...batches].sort((a, b) => a.number - b.number);
  const items: AttentionItem[] = [];
  for (const b of byNumber.filter((x) => !hasTeam(x))) {
    items.push({
      kind: 'no-team',
      tone: 'warn',
      icon: 'group_off',
      title: `${batchLabel(b)} sin equipo`,
      detail: `${b.totalItems} comprobantes · ${money(b.totalAmount)}`,
      batchId: b.batchId,
    });
  }
  for (const b of byNumber.filter(isHighReturn)) {
    items.push({
      kind: 'high-return',
      tone: 'danger',
      icon: 'assignment_return',
      title: `${batchLabel(b)} con ${percent(returnRatio(b) * 100)} devuelto`,
      detail: [money(b.returnedAmount), b.driverName].filter(Boolean).join(' · '),
      batchId: b.batchId,
    });
  }
  const withRejected = batches.filter((b) => b.statusCounts.rejected > 0);
  const rejected = withRejected.reduce((a, b) => a + b.statusCounts.rejected, 0);
  if (rejected > 0) {
    items.push({
      kind: 'rejected',
      tone: 'danger',
      icon: 'block',
      title: `${rejected} comprobantes rechazados`,
      detail: `En ${withRejected.length} planillas`,
      batchId: null,
    });
  }
  return items;
}

// ---- Planillas de hoy (§6.6) ----

export type BatchTableFilter = 'all' | 'no-team' | 'open' | 'in-route' | 'settled';

export const BATCH_TABLE_FILTERS: { value: BatchTableFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'no-team', label: 'Sin equipo' },
  { value: 'open', label: 'Abiertas' },
  { value: 'in-route', label: 'En ruta' },
  { value: 'settled', label: 'Liquidadas' },
];

function passes(b: BatchSummary, filter: BatchTableFilter): boolean {
  switch (filter) {
    case 'no-team':
      return !hasTeam(b);
    case 'open':
      return b.statusCode === 'OPEN' && hasTeam(b);
    case 'in-route':
      return b.statusCode === 'IN_ROUTE';
    case 'settled':
      return b.statusCode === 'SETTLED';
    default:
      return true;
  }
}

const TABLE_ORDER: Record<string, number> = { OPEN: 1, IN_ROUTE: 2, SETTLED: 3 };

/** Filas de la tabla: sin equipo, abiertas, en ruta y liquidadas; dentro, por número. */
export function tableBatches(batches: BatchSummary[], filter: BatchTableFilter): BatchSummary[] {
  const rank = (b: BatchSummary) => (hasTeam(b) ? (TABLE_ORDER[b.statusCode] ?? 4) : 0);
  return batches
    .filter((b) => passes(b, filter))
    .sort((a, b) => rank(a) - rank(b) || a.number - b.number);
}
