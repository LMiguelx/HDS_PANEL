/**
 * Liquidación de vendedores v2 (rendimiento) — md 106 §4.2.
 * GET /api/orders/reports/salesperson-performance[/{salespersonId}/brands]
 */

export type SettlementGroupBy = 'SALESPERSON' | 'DAY';
export type SalespersonAlert = 'BELOW_MEDIAN' | 'SALES_DROP';

export interface SalespersonVisitStats {
  planned: number; // clientes programados en su ruta
  visited: number; // withOrder + noPurchase + closed
  withOrder: number;
  noPurchase: number;
  closed: number;
  visitedPercentage: number; // visited / planned, 1 decimal
  effectiveness: number; // withOrder / visited, 1 decimal
}

export interface SalespersonPerformanceRow {
  date: string | null; // solo en groupBy=DAY
  salespersonId: number; // NO mostrar; sirve para el panel
  salespersonCode: string;
  salespersonName: string;
  salesChannelId: number | null;
  salesChannelCode: string | null; // RETAIL | WHOLESALE | TRAVEL | NONE
  salesChannelName: string | null;
  rank: number | null; // null en filas por día
  previousRank: number | null; // null si no vendió en el periodo anterior
  workedDays: number;
  orders: number;
  previousOrders: number | null; // null en filas por día
  ordersChange: number | null; // %; null = sin comparación
  netAmount: number;
  previousNetAmount: number | null;
  netChange: number | null; // %
  averageTicket: number;
  visits: SalespersonVisitStats;
  workdayStart: string | null; // "HH:mm:ss"; en el periodo, promedio de los días
  workdayEnd: string | null;
  workdayMinutes: number | null; // suma de minutos de jornada
  ordersPerHour: number | null;
  weightKg: number;
  fieldOrders: number;
  telesalesOrders: number;
  counterOrders: number;
  alerts: SalespersonAlert[]; // vacío en filas por día
}

export interface ChannelMedian {
  salesChannelId: number | null;
  salesChannelCode: string | null;
  salesChannelName: string | null;
  salespeople: number;
  medianOrders: number;
  belowMedianThreshold: number; // 70 % de la mediana
  alertsApply: boolean; // false si el canal tiene menos de 3 vendedores
}

export interface SalespersonPerformanceTotals {
  salespeople: number;
  orders: number;
  previousOrders: number;
  ordersChange: number | null;
  netAmount: number;
  previousNetAmount: number;
  netChange: number | null;
  averageTicket: number;
  previousAverageTicket: number;
  visits: SalespersonVisitStats;
  weightKg: number;
  alertedSalespeople: number;
  belowMedian: number;
  salesDrop: number;
}

export interface SalespersonPerformanceReport {
  from: string;
  to: string;
  comparisonFrom: string;
  comparisonTo: string;
  comparedUntil: string | null; // "HH:mm:ss" si el rango termina hoy
  originCode: string | null;
  salesChannelId: number | null;
  salespersonId: number | null;
  salespersonName: string | null;
  groupBy: SettlementGroupBy;
  totals: SalespersonPerformanceTotals;
  medians: ChannelMedian[];
  rows: SalespersonPerformanceRow[]; // por vendedor: por posición; por día: día más reciente primero
}

export interface SalespersonBrandRow {
  brandId: number;
  brandName: string;
  orders: number; // 0 = no la vendió (aparece porque pesa ≥ 1 % en su canal)
  units: number;
  netAmount: number;
  share: number; // % de su venta
  teamShare: number; // % de la venta de su canal
  shareDifference: number; // puntos (share - teamShare)
  previousNetAmount: number;
  netChange: number | null;
}

export interface SalespersonBrandReport {
  salespersonId: number;
  salespersonCode: string;
  salespersonName: string;
  salesChannelId: number | null;
  salesChannelName: string | null;
  from: string;
  to: string;
  comparisonFrom: string;
  comparisonTo: string;
  comparedUntil: string | null;
  originCode: string | null;
  orders: number;
  netAmount: number;
  teamNetAmount: number;
  brands: SalespersonBrandRow[]; // de mayor a menor venta
}
