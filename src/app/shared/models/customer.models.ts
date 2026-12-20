// Contratos de Clientes. Se agrega customerTypeId (lo pide /prices/resolve).
// Confirma/regenera con openapi-typescript contra el Swagger real.

import { UbigeoView } from './customer-request.models';

/**
 * Cartera del vendedor logueado (GET /customers/portfolio, GET
 * /customers/portfolio/coverage) — doc 42, sección 6.1. `visitStatusCode`
 * es el de HOY (`PENDING` si no hubo visita); `hasOrderInCycle`, si ya
 * compró en las 4 semanas del ciclo en curso.
 */
export interface CustomerSummary {
  customerId: number;
  code: string;
  businessName: string;
  documentNumber: string;
  address: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  routeSequence: number | null;
  visitStatusCode: string | null;
  visitStatusName: string | null;
  rating: number | null;
  hasOrderInCycle: boolean;
}

/** Ver 13-panel-admin-clientes-solicitudes-cobertura-mapa.md — mismo GET /api/customers/{id} que usa el detalle de cartera y el clic en un punto del mapa de Asignaciones. */
export interface PurchaseMetrics {
  lastPurchaseDate: string | null; // yyyy-MM-dd
  ordersLast30d: number;
  ordersLast90d: number;
  ordersLast365d: number;
  amountLast30d: number;
  amountLast90d: number;
  amountLast365d: number;
  avgDaysBetweenOrders: number | null;
}

/**
 * El vendedor del cliente hoy y cuándo lo visita — doc 33, sección 5.3.
 * `assignmentId` lo usan "Editar horario"/"Completar horario". `weekdays`/
 * `weeksOfCycle` pueden venir vacíos (horario incompleto, sección 3.4).
 */
export interface CustomerSalesAssignment {
  assignmentId: number;
  salespersonId: number;
  salespersonCode: string;
  salespersonName: string;
  effectiveFrom: string; // yyyy-MM-dd
  weekdays: number[]; // 1-7, ordenados
  weeksOfCycle: number[]; // 1-4, ordenados
}

export interface CustomerDetail {
  customerId: number;
  code: string;
  businessName: string;
  /** NUEVO (doc 70) — preselecciona el select del modal "Editar datos". */
  documentTypeId: number | null;
  documentTypeName: string | null;
  documentNumber: string;
  customerTypeId: number | null;
  customerTypeName: string | null;
  address: string | null;
  businessActivity: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  creditUsed: number;
  rating: number | null; // 1-5, null = sin calificar
  isActive: boolean;
  hasOrderInCycle: boolean; // ya compró en la semana del ciclo en curso
  /** null si el cliente nunca compró. */
  metrics: PurchaseMetrics | null;
  /** NUEVO (doc 33) — null si el cliente no tiene vendedor asignado. */
  salesAssignment: CustomerSalesAssignment | null;
  /** NUEVO (doc 39) — null en clientes anteriores al cambio. */
  ubigeo: UbigeoView | null;
}

export interface CustomerInvoiceSummary {
  invoiceId: string;
  issueDate: string;
  totalAmount: number;
  matchStatus: string;
}

/**
 * Fila del buscador admin (GET /api/admin/customers, doc 97 parte 2.2) —
 * distinto de CustomerSummary (cartera del vendedor logueado): mismo nombre
 * en el backend, DTO distinto, así que se renombra acá para no chocar con el
 * tipo ya usado por CustomerService.portfolio()/.search().
 */
export interface AdminCustomerRow {
  customerId: number;
  code: string;
  businessName: string;
  documentNumber: string;
  address: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  routeSequence: number | null;
  /** Estado de visita de HOY (`PENDING` si aún no se visitó hoy). */
  visitStatusCode: string | null;
  visitStatusName: string | null;
  rating: number | null;
  /** Al menos un pedido no anulado en el mes comercial en curso (doc 97, parte 1). */
  hasOrderInCycle: boolean;
  isActive: boolean;
  /** Los tres en null = sin vendedor vigente. */
  salespersonId: number | null;
  salespersonCode: string | null;
  salespersonName: string | null;
  /** Último pedido no anulado, en vivo; null = nunca tuvo pedidos. Hora de Lima, sin zona. */
  lastOrderAt: string | null;
}

export type AdminCustomerStatusFilter = 'ACTIVE' | 'INACTIVE' | 'ALL';
export type AdminCustomerOrderThisMonthFilter = 'WITH' | 'WITHOUT';

/**
 * GET /admin/customers/order-period (doc 97, parte 1.2) — el mes comercial en
 * curso: semanas de lunes a domingo, cada una cuenta para el mes de su
 * jueves. El panel nunca lo calcula, siempre lo toma de acá.
 */
export interface OrderPeriodView {
  year: number;
  month: number;
  /** Texto para mostrar tal cual, p. ej. "Diciembre 2026" — no armarlo en el panel. */
  label: string;
  from: string; // yyyy-MM-dd, inclusive
  to: string; // yyyy-MM-dd, inclusive
  weeks: 4 | 5;
}

/** El orden es siempre por razón social — no se envía `sort`. */
export interface AdminCustomerFilters {
  q?: string;
  status?: AdminCustomerStatusFilter;
  orderThisMonth?: AdminCustomerOrderThisMonthFilter;
  salespersonId?: number;
  withoutSalesperson?: boolean;
  page?: number;
  size?: number;
}

export interface RateCustomerCommand {
  rating: number; // obligatorio, 1-5
}

/** GET /admin/customers/edit-options (doc 70, sección 1.1) — catálogos del modal "Editar datos". */
export interface EditCustomerDocumentTypeOption {
  documentTypeId: number;
  code: string;
  name: string;
  validationPattern: string | null;
}

export interface EditCustomerCustomerTypeOption {
  customerTypeId: number;
  code: string;
  name: string;
}

export interface CustomerEditOptions {
  documentTypes: EditCustomerDocumentTypeOption[];
  customerTypes: EditCustomerCustomerTypeOption[];
}

/**
 * PATCH /admin/customers/{id} (doc 70, sección 1.1; doc 83, sección 1.1)
 * — solo se envían los campos que cambiaron. `latitude`/`longitude` van
 * SIEMPRE juntas si la ubicación cambió, aunque solo se haya movido una.
 */
export interface EditCustomerCommand {
  businessName?: string;
  documentTypeId?: number;
  documentNumber?: string;
  customerTypeId?: number;
  phone?: string;
  latitude?: number;
  longitude?: number;
  ubigeoCode?: string;
  /** NUEVO — doc 95, parte 1.2. Máx. 200; el backend la guarda en MAYÚSCULAS. */
  address?: string;
}

/** POST /admin/customers (doc 74, sección 2.2) — asignación inicial, opcional. */
export interface InitialSalesAssignment {
  userId: number;
  weekdays: number[]; // 1-7, al menos uno
  weeksOfCycle: number[] | null; // null o vacío = las 4 semanas
}

/** POST /admin/customers (doc 74, sección 2.2) — cliente completo, igual que en el ERP. */
export interface CreateCustomerCommand {
  customerCode: string;
  routeSequence: number;
  businessName: string;
  documentTypeId: number;
  documentNumber: string;
  customerTypeId: number;
  address: string;
  businessActivity: string | null;
  phone: string;
  latitude: number;
  longitude: number;
  ubigeoCode: string;
  salesAssignment: InitialSalesAssignment | null;
}

/** Respuesta 201 de POST /admin/customers (doc 74, sección 2.2). */
export interface CreateCustomerResult {
  customer: CustomerDetail;
  approvedRequestId: number | null;
  approvedRequestRequestedByName: string | null;
}
