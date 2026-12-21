import type { components } from '../../shared/models/api';

/**
 * Alias de los tipos generados en shared/models/api.ts (sección Promociones).
 * No se declaran formas a mano: esto solo nombra lo que ya está en `api.ts`
 * para no repetir `components['schemas']['X']` en cada archivo.
 */
export type PromoPageResponse = Omit<
  components['schemas']['PageResponsePromoSummary'],
  'content'
> & { content: PromoSummary[] };
/**
 * `combineTiers` ("Sumar tramos") — doc 57, sección 4.1. `api.ts` todavía
 * no lo trae, así que se extiende a mano, igual que `CreatePromoCommand`.
 */
export type UpdatePromoCommand = Omit<
  components['schemas']['UpdatePromoCommand'],
  'conditions' | 'salesChannelId'
> & {
  combineTiers: boolean; // NUEVO — doc 57
  conditions?: ConditionCommand[];
  conditionGroups?: ConditionGroupCommand[]; // NUEVO — doc 90. null o [] = sin subgrupos
  salesChannelIds: number[]; // NUEVO — doc 98
  salesChannelId: null; // NUEVO — doc 98: forma anterior, siempre null
};

/** Subgrupo de compra — doc 90, sección 2.1: "Doffi 1 kg" + "Doffi 4 kg". */
export interface ConditionGroupCommand {
  groupNumber: number; // obligatorio, ≥ 1, único en la promoción
  name?: string | null; // opcional, máx. 60
  minQuantity: number; // obligatorio, > 0, en unidades
}

/** `text` llega listo del backend — usarlo tal cual (doc 90, sección 2.3). */
export interface ConditionGroupView {
  groupNumber: number;
  name: string | null;
  minQuantity: number;
  lineCount: number;
  text: string; // "Doffi 1 kg: al menos 6 unidades"
}

/**
 * `featured` (destacada en la app del vendedor) — doc 49, secciones 5.1 y
 * 8.1. `api.ts` todavía no lo trae en estos tres, así que se extiende a
 * mano. `UpdatePromoCommand` (edición con el asistente) NO lleva
 * `featured`: destacar no es parte de la regla (doc 49, sección 8.2).
 *
 * `rewardStatus`/`rewardStatusLabel` — doc 51, sección 11.2: solo llegan en
 * `GET /promos/current`; en el listado general (`GET /promos`) llegan en
 * `null` y no se pinta insignia.
 *
 * `salesChannelIds`/`salesChannelNames` — doc 98, parte 1.3: una promoción
 * puede tener varios canales. `[]` = todos los canales. El panel usa
 * siempre estos dos, nunca `salesChannelId`/`salesChannelName` (forma
 * anterior, solo para compatibilidad hacia atrás del backend).
 */
export type PromoSummary = components['schemas']['PromoSummary'] & {
  featured: boolean;
  rewardStatus: 'AVAILABLE' | 'PARTIAL' | 'SOLD_OUT' | null;
  rewardStatusLabel: string | null;
  salesChannelIds: number[];
  salesChannelNames: string[];
  // md 107 §4.2 — listado agrupado por marca y alcance en la fila.
  brandId: number | null; // marca de lo que hay que comprar; null si son varias o ninguna
  brandName: string | null; // "RINTI S.A.C." | "Varias marcas" | null (sin condiciones de marca)
  customerReachText: string; // "Todos los clientes" | "Segmento X" | "3 segmentos" | "120 clientes"…
  salespersonCount: number; // vendedores elegidos; 0 = todos los de sus canales
};

/** GET /promos/counts — md 107 §4.2: contadores de las vistas rápidas (totales del tenant). */
export interface PromoCounts {
  current: number; // vigentes hoy
  expiringSoon: number; // vigentes que vencen en expiringDays días o menos
  expiringDays: number; // 7
  drafts: number; // apagadas
  overdueDrafts: number; // apagadas cuya fecha de inicio ya pasó
  featured: number; // vigentes y destacadas
  scheduled: number; // programadas
  expired: number; // vencidas
  total: number; // todas
}

/** GET /promos/eligible-salespeople y PromoDetail.salespeople — md 107 §4.2. */
export interface SalespersonTarget {
  userId: number;
  code: string; // "301"
  name: string; // "DAVILA MENDOZA EDWARD HERMES"
  salesChannelId: number | null;
  salesChannelName: string | null; // "Minorista"
  active: boolean; // en eligible-salespeople siempre true
}
/**
 * `combineTiers` ("Sumar tramos") — doc 57, sección 4.1. `api.ts` todavía
 * no lo trae, así que se extiende a mano. `conditions` se reescribe para
 * que use el `ConditionCommand` local (con `required`/`minQuantity`) en
 * vez del generado, que aún no los tiene.
 *
 * `salesChannelIds`/`salesChannelId` — doc 98, parte 1.2: `salesChannelIds`
 * siempre se envía (`[]` = todos los canales, sin `0`); `salesChannelId`
 * (forma anterior) siempre se envía en `null`.
 */
export type CreatePromoCommand = Omit<
  components['schemas']['CreatePromoCommand'],
  'conditions' | 'salesChannelId'
> & {
  featured?: boolean;
  combineTiers?: boolean; // NUEVO — doc 57. Si no se envía: false
  conditions?: ConditionCommand[];
  conditionGroups?: ConditionGroupCommand[]; // NUEVO — doc 90. null o [] = sin subgrupos
  salesChannelIds: number[]; // NUEVO — doc 98
  salesChannelId: null; // NUEVO — doc 98: forma anterior, siempre null
};

/**
 * `PromoDetail` gana `usage`, `definitionEditable` y `editBlockReason` —
 * doc 44, sección 6.1. `api.ts` (generado) todavía no los trae, así que se
 * extiende a mano en vez de tocar el archivo generado.
 */
export interface PromoUsageView {
  orderCount: number; // pedidos en los que se aplicó (NO anulados)
  grantedUnits: number; // unidades de producto bonificadas
  discountAmount: number; // soles descontados
  lastAppliedAt: string | null; // última aplicación; null = nunca
}

export type PromoDetail = Omit<components['schemas']['PromoDetail'], 'conditions'> & {
  usage: PromoUsageView;
  definitionEditable: boolean; // true cuando usage.orderCount = 0
  editBlockReason: string | null; // por qué no se puede editar todo (null si definitionEditable)
  featured: boolean; // doc 49, sección 6.1 — destacada en la app del vendedor
  combineTiers: boolean; // doc 57, sección 4.2 — la promoción suma tramos
  conditions?: ConditionView[];
  conditionGroups?: ConditionGroupView[]; // doc 90 — [] si no usa subgrupos
  /** doc 98, parte 1.3 — usar siempre estos dos, nunca salesChannelId/salesChannelName. */
  salesChannelIds: number[];
  salesChannelNames: string[];
  /** md 107 §4.2 — vendedores elegidos; vacío = todos los vendedores de sus canales. */
  salespeople: SalespersonTarget[];
};

/** Edición básica — doc 44, sección 7.3: PATCH /promos/{id}/basics, siempre permitido. */
export interface UpdatePromoBasicsCommand {
  name: string; // obligatorio, máx. 150
  endDate: string | null; // null = sin fecha de fin; no anterior a startDate
  priority: number; // obligatorio, 1 a 999
  featured: boolean | null; // doc 49, sección 7.1 — enviar siempre true/false; null = no se cambia
  /**
   * doc 100, parte 1.2 — lista COMPLETA de canales que debe quedar (actuales
   * + nuevos); solo se envía si el usuario agregó algún canal. Nunca se
   * puede quitar uno existente.
   */
  salesChannelIds?: number[];
}

/**
 * `required`/`minQuantity` ("producto obligatorio") — doc 57, sección 4.1.
 * `api.ts` todavía no los trae, así que se extienden a mano.
 */
export type ConditionCommand = components['schemas']['ConditionCommand'] & {
  required?: boolean; // NUEVO. Si no se envía: false
  minQuantity?: number | null; // NUEVO — obligatorio si required = true, > 0; si no, enviar null
  groupNumber?: number | null; // NUEVO — doc 90: subgrupo de la línea; null = sin subgrupos
};

/** `required`/`minQuantity`/`requiredText` — doc 57, sección 4.2. `requiredText` llega listo. */
export type ConditionView = components['schemas']['ConditionView'] & {
  required: boolean; // NUEVO
  minQuantity: number | null; // NUEVO — null si no es obligatoria
  requiredText: string | null; // NUEVO — "Obligatorio: al menos N unidad(es)"; null si no es obligatoria
  groupNumber?: number | null; // NUEVO — doc 90: subgrupo de la línea; null si no usa
  groupName?: string | null; // NUEVO — doc 90: nombre del subgrupo; null si no tiene
};
export type TierCommand = components['schemas']['TierCommand'];
export type TierView = components['schemas']['TierView'];
export type BenefitGroupCommand = components['schemas']['BenefitGroupCommand'];
export type BenefitGroupView = components['schemas']['BenefitGroupView'];
export type BenefitCommand = components['schemas']['BenefitCommand'];
export type BenefitView = components['schemas']['BenefitView'];

/**
 * md 107 §4.2 — `PUT /targets` reemplaza TODO lo que define a quiénes llega:
 * se envían siempre las tres listas. Sin `salespersonIds` se borran los
 * vendedores elegidos. `[]` = todos los vendedores de sus canales.
 */
export type TargetsCommand = components['schemas']['TargetsCommand'] & {
  salespersonIds: number[];
};
export type SegmentTargetCommand = components['schemas']['SegmentTargetCommand'];
export type CustomerTargetCommand = components['schemas']['CustomerTargetCommand'];
export type SegmentTargetView = components['schemas']['SegmentTargetView'];
export type CustomerTargetView = components['schemas']['CustomerTargetView'];
/** md 107 §4.2 — el preview gana cuántos vendedores eligió y si son todos. */
export type TargetReachView = components['schemas']['TargetReachView'] & {
  salespeople?: number;
  allSalespeople?: boolean;
};

// POST /promos/{id}/preview ya no existe (doc 44, sección 11.5): la prueba
// de una promoción se hace con Simular pedido + `promoId` (sección 9).

export type PendingChoiceView = components['schemas']['PendingChoiceView'];
export type ChoiceOptionView = components['schemas']['ChoiceOptionView'];
export type PendingCountView = components['schemas']['PendingCountView'];
export type ResolveChoiceCommand = components['schemas']['ResolveChoiceCommand'];

/**
 * `ApplicationView` gana `customerName`, `benefitTypeName`, `status` y
 * `statusLabel` — doc 47, sección 12.2 ("Promociones del pedido"). `api.ts`
 * todavía no los trae.
 */
export type ApplicationView = components['schemas']['ApplicationView'] & {
  customerName: string;
  benefitTypeName: string;
  status: string; // GRANTED | PENDING_CHOICE | DECLINED | REVERSED
  statusLabel: string;
};

export type LookupItem = components['schemas']['LookupItem'];
