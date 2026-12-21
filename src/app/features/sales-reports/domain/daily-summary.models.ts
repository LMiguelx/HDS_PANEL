/**
 * Resumen del día de Reportes de ventas — md 105 §4.2.
 * GET /api/orders/reports/daily-summary?date=yyyy-MM-dd
 */

export interface DailySalesTotals {
  /** Sin anulados. */
  orders: number;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  /** netAmount / orders. */
  averageTicket: number;
  /** Pedidos con al menos una bonificación (cualquier promo). */
  bonusOrders: number;
  /** 1 decimal. */
  bonusOrdersPercentage: number;
  bonusLines: number;
  bonusUnits: number;
}

export interface BrandDailySalesRow {
  /** No se muestra; sirve para navegar. */
  brandId: number;
  brandName: string;
  /** Pedidos con al menos una línea de VENTA de la marca. */
  orders: number;
  /** Unidades vendidas (sin bonificación). */
  units: number;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  /** % de la venta neta del día, 1 decimal. */
  share: number;
  averageTicket: number;
  /** Pedidos que ganaron una promoción DE ESTA MARCA. */
  bonusOrders: number;
  /** bonusOrders / orders, 1 decimal. */
  bonusOrdersPercentage: number;
  /** Unidades regaladas por promociones de esta marca. */
  bonusUnits: number;
  /** Neto de la marca en el período comparado (0 si no vendió). */
  previousNetAmount: number;
}

export interface DailySalesReport {
  date: string;
  /** Mismo día de la semana anterior. */
  comparisonDate: string;
  /** "HH:mm:ss" si `date` es hoy; null = día completo. */
  comparedUntil: string | null;
  current: DailySalesTotals;
  comparison: DailySalesTotals;
  /** Anulados del día, aparte de los totales. */
  cancelledOrders: number;
  /** Bonificación sin promoción o sin marca de condición. */
  unattributedBonusUnits: number;
  /** De mayor a menor neto; incluye marcas solo con bonificación. */
  brands: BrandDailySalesRow[];
}
