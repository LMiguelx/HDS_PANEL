// Contratos del Inicio de supervisión — md 103 §4.2. Base
// /api/admin/dashboard, permiso `dashboard.sales`. Fechas `yyyy-MM-dd`.

// ---- GET /pending (siempre a hoy) ----
export interface RequestCounts {
  pending: number;
  readyToApprove: number;
}
export interface StockAdvanceCounts {
  open: number; // adelantos con saldo pendiente
  expiringToday: number; // de ellos, vencen hoy (o ya debían)
  pendingQuantity: number; // unidades pendientes sumadas
}
export interface RoleActiveCount {
  roleCode: string;
  roleName: string; // se muestra este
  activeCount: number;
}
export interface DashboardPendingView {
  creationRequests: RequestCounts;
  fieldChangeRequests: RequestCounts; // cuenta GRUPOS de cambios
  closureRequests: RequestCounts;
  incompleteSchedules: number; // asignaciones sin días o semanas
  orphanCustomers: number; // clientes activos sin vendedor
  pendingStockBonusOrders: number; // pedidos abiertos con bonificación sin stock
  negativeStockProducts: number; // productos en negativo hoy
  stockAdvances: StockAdvanceCounts;
  onRouteToday: RoleActiveCount[]; // en jornada HOY, solo roles con al menos uno
}

// ---- GET /sales ----
export interface SalesFigures {
  orders: number; // sin anulados
  grossAmount: number;
  netAmount: number; // venta neta
  averageTicket: number; // netAmount / orders
  bonusOrders: number; // pedidos con al menos una bonificación
  bonusOrdersPercentage: number; // 1 decimal
  bonusLines: number;
  bonusUnits: number;
}
export interface SalesComparison {
  date: string; // mismo día de la semana anterior
  comparedUntil: string | null; // "HH:mm:ss" si la fecha es hoy; null = día completo
  figures: SalesFigures;
}
export type OrderStatusCode = 'OPEN' | 'SENT_TO_BILLING' | 'COUNTER_DELIVERED' | 'CANCELLED';
export interface OrderStatusCount {
  statusCode: OrderStatusCode | string;
  statusName: string;
  count: number;
  netAmount: number;
}
export interface OrderOriginCount {
  originCode: string;
  originName: string;
  count: number;
  netAmount: number;
}
export interface DashboardSalesView {
  date: string;
  current: SalesFigures;
  comparison: SalesComparison;
  byStatus: OrderStatusCount[]; // todos los estados; CANCELLED no suma en current
  byOrigin: OrderOriginCount[]; // sin anulados
  erpUploadedCount: number; // pedidos que el ERP ya facturó
  topBrandName: string | null;
  topBrandNetAmount: number | null;
  pendingStockBonusLines: number;
  pendingStockBonusUnits: number;
}

// ---- GET /sales-by-hour ----
export interface HourlySalesPoint {
  hour: number; // 0..23
  currentNetAmount: number | null; // null = hora futura (hoy)
  currentCumulativeNetAmount: number | null; // acumulado hasta el fin de esa hora
  comparisonNetAmount: number;
  comparisonCumulativeNetAmount: number;
}
export interface DashboardHourlySalesView {
  date: string;
  comparisonDate: string;
  currentHour: number | null; // hora actual si la fecha es hoy; null en otra fecha
  hours: HourlySalesPoint[]; // siempre 24
}

// ---- GET /customers ----
export interface DashboardCustomersView {
  date: string;
  scheduled: number;
  visited: number;
  ordered: number;
  noOrder: number;
  closed: number;
  pending: number;
  visitPercentage: number; // 1 decimal
  orderPercentage: number; // 1 decimal
}

// ---- GET /top-salespeople ----
export interface TopSalespersonView {
  userId: number; // NO mostrar
  fullName: string;
  branchName: string | null;
  salesChannelName: string;
  netAmount: number;
}
export type TopSalespeopleLimit = 3 | 5 | 7;

// ---- GET /top-products ----
export interface TopProductSalesView {
  productId: number; // NO mostrar
  productCode: string;
  productName: string;
  brandName: string;
  quantity: number; // unidades VENDIDAS (sin bonificación)
  netAmount: number;
}
export type TopProductsLimit = 5 | 10;
