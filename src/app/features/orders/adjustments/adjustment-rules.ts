import {
  AdjustmentCommand,
  AdjustmentRuleType,
  AdjustmentRuleView,
  AdjustmentScope,
  BonusProductOptionView,
  DiscountMode,
  PriceMode,
} from '../../../shared/models/order-adjustment.models';
import { formatSoles } from '../../../shared/pipes/money';

/**
 * Reglas de ajuste de supervisión — md 109, secciones 4 a 6. Único lugar de
 * sus textos, validación, "mismo lugar" y conversión a comando; lo usan la
 * tarjeta, el modal y el detalle. Puro, sin Angular.
 */

/** Una regla con los nombres para mostrarla. `AdjustmentRuleView` (detalle) también lo es. */
export type AdjustmentRule = AdjustmentCommand &
  Pick<AdjustmentRuleView, 'productCode' | 'productName' | 'brandName' | 'customerTypeName'> &
  Partial<Pick<AdjustmentRuleView, 'createdByName' | 'createdAt'>>;

/** Producto vendido del pedido; la marca llega aparte del catálogo y puede faltar. */
export interface SoldProduct {
  productId: number;
  name: string;
  code: string | null;
  brandId: number | null;
  brandName: string | null;
}

/** Lo que se está armando en el modal: el valor tal como se escribe. */
export interface AdjustmentDraft {
  type: AdjustmentRuleType;
  scope: AdjustmentScope;
  productId: number | null; // "Un producto"
  brandId: number | null;
  priceMode: PriceMode;
  customerTypeId: number | null;
  discountMode: DiscountMode;
  bonus: BonusProductOptionView | null;
  value: string;
  reason: string;
}

export const MAX_REASON = 200;

const SCOPE_RANK: Record<AdjustmentScope, number> = { LINE: 3, BRAND: 2, ORDER: 1 };

export const SCOPE_SHORT: Record<AdjustmentScope, string> = {
  LINE: 'línea',
  BRAND: 'marca',
  ORDER: 'pedido',
};

export const RULE_ICON: Record<AdjustmentRuleType, string> = {
  PRICE: 'sell',
  DISCOUNT: 'percent',
  BONUS: 'redeem',
};

const GROUPS: { type: AdjustmentRuleType; label: string }[] = [
  { type: 'PRICE', label: 'Precio' },
  { type: 'DISCOUNT', label: 'Descuento manual' },
  { type: 'BONUS', label: 'Bonificación manual' },
];

// ---- Textos (md 109 §5) ----

const UNIT_PRICE = new Intl.NumberFormat('es-PE', {
  style: 'currency',
  currency: 'PEN',
  maximumFractionDigits: 4,
});
const QUANTITY = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 });
const PERCENT = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });

/** `2` → `2`, `1.5` → `1.5` (hasta 3 decimales). */
export function quantityLabel(value: number): string {
  return QUANTITY.format(value);
}

/** Precio unitario: 2 decimales, hasta 4 si los trae. */
export function unitPriceText(value: number): string {
  return UNIT_PRICE.format(value);
}

/** `3` → `3 %` (espacio duro, para que no se separe). */
export function percentLabel(value: number): string {
  return `${PERCENT.format(value)}\u00a0%`;
}

/** `-5` → `−5 %`, `3` → `+3 %`. */
export function signedPercent(value: number): string {
  return `${value < 0 ? '−' : '+'}${percentLabel(Math.abs(value))}`;
}

/** Qué hace la regla: "Precio de lista Mayorista", "Descuento manual 3 %"… */
export function effectText(rule: AdjustmentRule): string {
  const value = rule.value ?? 0;
  switch (rule.type) {
    case 'PRICE':
      if (rule.priceMode === 'CUSTOMER_TYPE')
        return `Precio de lista ${rule.customerTypeName ?? '—'}`;
      return rule.priceMode === 'MANUAL'
        ? `Precio manual ${unitPriceText(value)}`
        : `${signedPercent(value)} sobre la lista`;
    case 'DISCOUNT':
      return `Descuento manual ${
        rule.discountMode === 'PERCENT' ? percentLabel(value) : formatSoles(value)
      }`;
    case 'BONUS':
      return `${quantityLabel(value)} × ${rule.productName ?? '—'}`;
  }
}

/** A qué aplica: "Todo el pedido", "Marca X", el producto o "Bonificación". */
export function scopeText(rule: AdjustmentRule): string {
  switch (rule.scope) {
    case 'ORDER':
      return 'Todo el pedido';
    case 'BRAND':
      return `Marca ${rule.brandName ?? '—'}`;
    case 'LINE':
      return rule.productName ?? '—';
    default:
      return 'Bonificación';
  }
}

/** Alcance con su motivo, para la segunda línea de una regla. */
export function scopeWithReason(rule: AdjustmentRule): string {
  return rule.reason ? `${scopeText(rule)} · ${rule.reason}` : scopeText(rule);
}

export interface AdjustmentRuleGroup {
  type: AdjustmentRuleType;
  label: string;
  rules: AdjustmentRule[];
}

/** Precio, Descuento y Bonificación; dentro de cada grupo, de más a menos específico. */
export function groupRules(rules: readonly AdjustmentRule[]): AdjustmentRuleGroup[] {
  const rank = (r: AdjustmentRule) => (r.scope ? SCOPE_RANK[r.scope] : 0);
  return GROUPS.map((g) => ({
    ...g,
    rules: rules.filter((r) => r.type === g.type).sort((a, b) => rank(b) - rank(a)),
  })).filter((g) => g.rules.length > 0);
}

// ---- Mismo lugar (md 109 §6.4) ----

/** Tipo + objetivo: dos reglas con el mismo lugar no pueden convivir. */
export function ruleSlot(rule: AdjustmentCommand): string {
  if (rule.type === 'BONUS') return `BONUS:${rule.productId}`;
  if (rule.scope === 'LINE') return `${rule.type}:LINE:${rule.productId}`;
  if (rule.scope === 'BRAND') return `${rule.type}:BRAND:${rule.brandId}`;
  return `${rule.type}:ORDER`;
}

/** La lista como queda al guardar: reemplaza la del mismo lugar y la que se editaba. */
export function applyRule(
  rules: readonly AdjustmentRule[],
  next: AdjustmentRule,
  editing: AdjustmentRule | null,
): AdjustmentRule[] {
  const taken = new Set([ruleSlot(next), ...(editing ? [ruleSlot(editing)] : [])]);
  return [...rules.filter((r) => !taken.has(ruleSlot(r))), next];
}

/** La regla que se pierde al guardar (sin contar la que se está editando). */
export function replacedRule(
  rules: readonly AdjustmentRule[],
  next: AdjustmentRule,
  editing: AdjustmentRule | null,
): AdjustmentRule | null {
  const slot = ruleSlot(next);
  if (editing && ruleSlot(editing) === slot) return null;
  return rules.find((r) => ruleSlot(r) === slot) ?? null;
}

/** Sin las reglas de "Un producto" de ese producto (md 109 §7.4). */
export function withoutLineRules(
  rules: readonly AdjustmentRule[],
  productId: number,
): AdjustmentRule[] {
  return rules.filter((r) => r.scope !== 'LINE' || r.productId !== productId);
}

/** Sin las reglas de "Un producto" cuyo producto ya no está en el pedido. */
export function rulesForProducts(
  rules: readonly AdjustmentRule[],
  productIds: readonly number[],
): AdjustmentRule[] {
  return rules.filter(
    (r) => r.scope !== 'LINE' || (r.productId != null && productIds.includes(r.productId)),
  );
}

/**
 * La regla que ganó en una línea, según el alcance que devolvió el backend.
 * Si no se conoce la marca del producto, solo se puede afirmar cuál fue
 * cuando hay una única regla de marca de ese tipo.
 */
export function winningRule(
  rules: readonly AdjustmentRule[],
  type: 'PRICE' | 'DISCOUNT',
  scope: AdjustmentScope | null,
  product: Pick<SoldProduct, 'productId' | 'brandId'>,
): AdjustmentRule | null {
  if (!scope) return null;
  const candidates = rules.filter((r) => r.type === type && r.scope === scope);
  if (scope === 'ORDER') return candidates[0] ?? null;
  if (scope === 'LINE') return candidates.find((r) => r.productId === product.productId) ?? null;
  if (product.brandId == null) return candidates.length === 1 ? candidates[0] : null;
  return candidates.find((r) => r.brandId === product.brandId) ?? null;
}

/**
 * La regla vigente más específica para un producto (producto > marca > pedido),
 * para el pedido guardado, que no dice cuál ganó — md 109, sección 8.3. `null`
 * si no hay ninguna o si, sin conocer la marca, no se puede afirmar cuál es.
 */
export function applicableRule(
  rules: readonly AdjustmentRule[],
  type: 'PRICE' | 'DISCOUNT',
  product: Pick<SoldProduct, 'productId' | 'brandId'>,
): AdjustmentRule | null {
  const line = winningRule(rules, type, 'LINE', product);
  if (line) return line;
  const brand = winningRule(rules, type, 'BRAND', product);
  const order = winningRule(rules, type, 'ORDER', product);
  const unsure =
    product.brandId == null && !!order && rules.some((r) => r.type === type && r.scope === 'BRAND');
  return unsure ? null : (brand ?? order);
}

// ---- Números y validación (md 109 §6.1 y §6.2) ----

/** Acepta coma decimal y el signo "−" tipográfico. `null` si no es un número. */
export function parseAmount(text: string): number | null {
  const clean = normalizeAmount(text);
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : null;
}

function normalizeAmount(text: string): string {
  return text.trim().replace(/−/g, '-').replace(/,/g, '.');
}

function decimalsOf(text: string): number {
  const fraction = normalizeAmount(text).split('.')[1] ?? '';
  return fraction.replace(/0+$/, '').length;
}

function needsValue(draft: AdjustmentDraft): boolean {
  return draft.type !== 'PRICE' || draft.priceMode !== 'CUSTOMER_TYPE';
}

function maxDecimals(draft: AdjustmentDraft): number {
  if (draft.type === 'BONUS') return 3;
  return draft.type === 'PRICE' && draft.priceMode === 'MANUAL' ? 4 : 2;
}

function rangeProblem(draft: AdjustmentDraft, value: number): string | null {
  if (draft.type === 'PRICE') {
    if (draft.priceMode === 'MANUAL') return value <= 0 ? 'El precio debe ser mayor a 0' : null;
    return value === 0 || value <= -100 ? 'El % debe ser distinto de 0 y mayor a −100' : null;
  }
  if (draft.discountMode === 'PERCENT') {
    return value <= 0 || value > 100 ? 'El % va de 0 a 100' : null;
  }
  return value <= 0 ? 'El monto debe ser mayor a 0' : null;
}

/** El primer problema que impide guardar, o `null` si la regla está completa. */
export function draftProblem(
  draft: AdjustmentDraft,
  soldProductIds: readonly number[],
): string | null {
  if (draft.type === 'BONUS') {
    if (!draft.bonus) return 'Elige el producto';
  } else {
    if (draft.scope === 'LINE' && draft.productId == null) return 'Elige el producto';
    if (draft.scope === 'BRAND' && draft.brandId == null) return 'Elige la marca';
  }
  if (!needsValue(draft)) return draft.customerTypeId == null ? 'Elige la lista' : null;

  const value = parseAmount(draft.value);
  if (value == null) return 'Escribe el valor';
  if (draft.type === 'BONUS') {
    if (value <= 0) return 'La cantidad debe ser mayor a 0';
    if (soldProductIds.includes(draft.bonus!.productId)) {
      return 'Ese producto se vende en el pedido: no puede bonificarse también';
    }
  } else {
    const range = rangeProblem(draft, value);
    if (range) return range;
  }
  return decimalsOf(draft.value) > maxDecimals(draft) ? 'Demasiados decimales' : null;
}

// ---- Borrador ↔ regla ↔ comando ----

export function emptyDraft(preset: Partial<AdjustmentDraft> = {}): AdjustmentDraft {
  return {
    type: 'PRICE',
    scope: 'ORDER',
    productId: null,
    brandId: null,
    priceMode: 'CUSTOMER_TYPE',
    customerTypeId: null,
    discountMode: 'PERCENT',
    bonus: null,
    value: '',
    reason: '',
    ...preset,
  };
}

export function draftFromRule(rule: AdjustmentRule): AdjustmentDraft {
  const isBonus = rule.type === 'BONUS';
  return emptyDraft({
    type: rule.type,
    scope: rule.scope ?? 'ORDER',
    productId: isBonus ? null : rule.productId,
    brandId: rule.brandId,
    priceMode: rule.priceMode ?? 'CUSTOMER_TYPE',
    customerTypeId: rule.customerTypeId,
    discountMode: rule.discountMode ?? 'PERCENT',
    bonus:
      isBonus && rule.productId != null
        ? {
            productId: rule.productId,
            code: rule.productCode ?? '',
            name: rule.productName ?? '',
            brandName: rule.brandName ?? '',
            stock: null,
          }
        : null,
    value: rule.value == null ? '' : String(rule.value),
    reason: rule.reason ?? '',
  });
}

export interface DraftNames {
  products: readonly SoldProduct[];
  brandName: string | null;
  customerTypeName: string | null;
}

/** La regla de un borrador ya validado: solo lleva los campos de su caso. */
export function ruleFromDraft(draft: AdjustmentDraft, names: DraftNames): AdjustmentRule {
  const rule: AdjustmentRule = {
    type: draft.type,
    scope: null,
    productId: null,
    productCode: null,
    productName: null,
    brandId: null,
    brandName: null,
    priceMode: null,
    customerTypeId: null,
    customerTypeName: null,
    discountMode: null,
    value: needsValue(draft) ? parseAmount(draft.value) : null,
    reason: draft.reason.trim() || null,
  };
  if (draft.type === 'BONUS') {
    rule.productId = draft.bonus?.productId ?? null;
    rule.productCode = draft.bonus?.code || null;
    rule.productName = draft.bonus?.name || null;
    rule.brandName = draft.bonus?.brandName || null;
    return rule;
  }

  rule.scope = draft.scope;
  if (draft.scope === 'LINE') {
    const product = names.products.find((p) => p.productId === draft.productId);
    rule.productId = draft.productId;
    rule.productCode = product?.code ?? null;
    rule.productName = product?.name ?? null;
  } else if (draft.scope === 'BRAND') {
    rule.brandId = draft.brandId;
    rule.brandName = names.brandName;
  }

  if (draft.type === 'DISCOUNT') {
    rule.discountMode = draft.discountMode;
  } else {
    rule.priceMode = draft.priceMode;
    if (draft.priceMode === 'CUSTOMER_TYPE') {
      rule.customerTypeId = draft.customerTypeId;
      rule.customerTypeName = names.customerTypeName;
    }
  }
  return rule;
}

/** Lo que se envía al backend: sin nombres ni datos de auditoría. */
export function toCommand(rule: AdjustmentCommand): AdjustmentCommand {
  return {
    type: rule.type,
    scope: rule.scope,
    productId: rule.productId,
    brandId: rule.brandId,
    priceMode: rule.priceMode,
    customerTypeId: rule.customerTypeId,
    discountMode: rule.discountMode,
    value: rule.value,
    reason: rule.reason,
  };
}
