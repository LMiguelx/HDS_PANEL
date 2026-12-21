// Contratos de Segmentos de clientes (CustomerSegmentController, /api/segments).
// md 108 §4.2 (reemplaza las secciones 10-12 del doc 28). El api.ts generado
// quedó desactualizado para este controller: se declaran acá las formas
// reales, a mano, como en sales-report.models.ts.

/**
 * POST /api/segments — crear vacío o a mano. El backend genera el código
 * (md 108 §4.1). `code` queda opcional solo mientras los diálogos viejos
 * sigan en uso (se reemplazan en la Fase 3).
 */
export interface CreateSegmentCommand {
  name: string; // obligatorio, máx. 100
  customerIds?: number[];
  code?: string;
}

export interface SegmentView {
  segmentId: number;
  code: string; // "SEG-7KQ2" o el código histórico
  name: string;
  active: boolean; // false = archivado
  memberCount: number; // clientes (activos + dados de baja)
  createdAt: string; // ISO
  inactiveMembers: number; // de ellos, dados de baja
  currentPromoCount: number; // promociones VIGENTES hoy que lo usan
  promoCount: number; // todas las que lo usan (cualquier estado)
  lastLoadAt: string | null; // último cambio de clientes; null = nunca
  lastLoadMethod: 'FILE' | 'MANUAL' | null;
  createdByName: string | null; // null en segmentos anteriores al historial → "—"
  deletable: boolean; // promoCount === 0
}

export interface MemberView {
  customerId: number;
  code: string;
  businessName: string;
  documentNumber: string | null;
  customerActive: boolean; // false = cliente dado de baja
  source: 'MANUAL' | 'RULE_ENGINE';
  addedAt: string; // ISO datetime
}

export type ImportMode = 'ADD' | 'REPLACE';

export interface ImportResult {
  totalRows: number; // filas leídas (sin encabezado)
  invalidRows: number; // no son un código (letras, más de 10 dígitos)
  duplicatesInFile: number; // repetidos (1004 y 0000001004 son el mismo)
  matched: number; // clientes activos encontrados
  inactive: number; // dados de baja (no se agregan)
  notFound: number; // no existen
  alreadyMembers: number; // ya estaban (0 en un segmento nuevo)
  toAdd: number; // se agregan
  toRemove: number; // se quitan (solo REPLACE)
  applied: boolean; // false = solo revisión
  notFoundSample: string[]; // hasta 50, ya con 10 dígitos
  invalidSample: string[]; // hasta 50, tal como vinieron
  paddedCodes: number; // códigos que venían sin ceros y se completaron
  fileName: string | null;
}

/** Nombre anterior, lo usa el diálogo de importación de hoy. */
export type ImportMembersResult = ImportResult;

export interface CreateFromFileResult {
  segment: SegmentView;
  result: ImportResult;
}

export interface AddMembersResult {
  requested: number;
  added: number;
  alreadyMembers: number;
  inactive: number;
  notFound: number;
}

export interface SegmentPromo {
  promoId: number;
  code: string;
  name: string;
  mode: 'INCLUDE' | 'EXCLUDE';
  startDate: string | null;
  endDate: string | null;
  active: boolean;
  status: 'CURRENT' | 'SCHEDULED' | 'DRAFT' | 'EXPIRED';
  statusLabel: string; // "Vigente" | "Programada" | "Borrador" | "Vencida"
}

export interface SegmentHistory {
  historyId: number;
  createdAt: string;
  method: 'CREATED' | 'FILE' | 'MANUAL';
  mode: ImportMode | null; // solo FILE
  fileName: string | null;
  userName: string;
  added: number;
  removed: number;
  notFound: number;
  inactive: number;
  invalid: number;
  duplicates: number;
  padded: number;
}
