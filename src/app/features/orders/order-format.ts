export interface StatusOption {
  code: string;
  name: string;
}

/** order_status */
export const ORDER_STATUS_OPTIONS: StatusOption[] = [
  { code: 'OPEN', name: 'Abierto' },
  { code: 'SENT_TO_BILLING', name: 'Enviado a facturación' },
  { code: 'COUNTER_DELIVERED', name: 'Entregado en mostrador' },
  { code: 'CANCELLED', name: 'Anulado' },
];

/** order_origin — doc 30, sección 3.2; TELESALES — doc 42, sección 3.1. */
export const ORDER_ORIGIN_OPTIONS: StatusOption[] = [
  { code: 'FIELD', name: 'Campo' },
  { code: 'COUNTER', name: 'Mostrador' },
  { code: 'TELESALES', name: 'Televentas' },
];

/** delivery_status — mismo catálogo que ya usa el módulo de Reparto para
 * delivery_item_status (mismos tokens de color, misma etiqueta). */
export const DELIVERY_STATUS_OPTIONS: StatusOption[] = [
  { code: 'IN_ROUTE', name: 'En ruta' },
  { code: 'DELIVERED', name: 'Entregado' },
  { code: 'PARTIAL', name: 'Entrega parcial' },
  { code: 'REJECTED', name: 'Rechazado' },
];

/** Reutiliza los mismos tokens --st-* ya definidos para planilla/ítem de
 * reparto, para que todo el panel asocie el mismo color a cada estado. */
export const ORDER_STATUS_COLOR_VAR: Record<string, string> = {
  OPEN: '--st-open',
  SENT_TO_BILLING: '--st-sent-to-billing',
  COUNTER_DELIVERED: '--st-counter-delivered',
  CANCELLED: '--st-cancelled',
};

export const DELIVERY_STATUS_COLOR_VAR: Record<string, string> = {
  IN_ROUTE: '--st-in-route',
  DELIVERED: '--st-delivered',
  PARTIAL: '--st-partial',
  REJECTED: '--st-rejected',
};

function nameFor(options: StatusOption[], code: string | null | undefined): string {
  return options.find((o) => o.code === code)?.name ?? code ?? '—';
}

export function orderStatusName(code: string | null | undefined): string {
  return nameFor(ORDER_STATUS_OPTIONS, code);
}

export function originName(code: string | null | undefined): string {
  return code ? nameFor(ORDER_ORIGIN_OPTIONS, code) : '';
}

export function deliveryStatusName(code: string | null | undefined): string {
  return code ? nameFor(DELIVERY_STATUS_OPTIONS, code) : 'Sin reparto';
}

/** Columna "Reparto" del listado — doc 30, sección 3.4: un COUNTER_DELIVERED
 * nunca tiene deliveryStatusCode, pero no es "sin reparto": ya se entregó. */
export function deliveryColumnText(
  statusCode: string | null | undefined,
  deliveryStatusCode: string | null | undefined,
): string {
  if (deliveryStatusCode) return deliveryStatusName(deliveryStatusCode);
  return statusCode === 'COUNTER_DELIVERED' ? 'Entregado en mostrador' : '—';
}

/** "dirección · distrito" bajo el cliente del listado — doc 83, sección 2.2. */
export function customerLocationText(
  o: { customerAddress: string | null; customerDistrict: string | null } | null | undefined,
): string {
  const address = o?.customerAddress?.trim() || '';
  const district = o?.customerDistrict?.trim() || '';
  if (address && district) return `${address} · ${district}`;
  return address || district || 'Sin dirección';
}

/**
 * Tipo de línea del pedido — doc 36, sección 3.1. No llega como campo: se
 * deduce de `bonus`/`allocationId`.
 */
export type OrderLineType = 'SALE' | 'PROMO' | 'ALLOCATION';

export function orderLineType(item: {
  bonus: boolean;
  allocationId: number | null;
}): OrderLineType {
  if (!item.bonus) return 'SALE';
  return item.allocationId != null ? 'ALLOCATION' : 'PROMO';
}

export function orderLineTypeName(type: OrderLineType): string {
  return type === 'SALE' ? 'Venta' : type === 'PROMO' ? 'Promoción' : 'Dotación';
}

/** Violeta: reutiliza --st-counter-delivered, el único tono violeta ya definido en la paleta. */
export const ORDER_LINE_TYPE_COLOR_VAR: Record<OrderLineType, string | null> = {
  SALE: null,
  PROMO: '--st-open',
  ALLOCATION: '--st-counter-delivered',
};

/**
 * 409 de `expectedUpdatedAt`: otra persona cambió el pedido (md 109 §4.3). El
 * backend no manda un código propio, solo su `detail`.
 */
export function isOrderChangedError(err: {
  status?: number;
  error?: { detail?: string } | null;
}): boolean {
  return err.status === 409 && /cambió mientras/i.test(err.error?.detail ?? '');
}
