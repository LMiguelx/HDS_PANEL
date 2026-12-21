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
