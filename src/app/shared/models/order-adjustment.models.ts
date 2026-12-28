// Contratos de los ajustes de supervisión (precio, descuento y bonificación
// manual) — md 109, sección 4.2. Los comparten la simulación, el pedido de
// mostrador y el detalle del pedido.

export type AdjustmentRuleType = 'PRICE' | 'DISCOUNT' | 'BONUS';
export type AdjustmentScope = 'LINE' | 'BRAND' | 'ORDER'; // LINE = un producto
export type PriceMode = 'CUSTOMER_TYPE' | 'MANUAL' | 'PERCENT';
export type DiscountMode = 'PERCENT' | 'AMOUNT';

/** Lo que el panel envía. Los campos que no tocan van en `null`: si sobra uno, el backend responde 409. */
export interface AdjustmentCommand {
  type: AdjustmentRuleType;
  scope: AdjustmentScope | null; // null en BONUS
  productId: number | null; // LINE: producto de la línea · BONUS: código de bonificación
  brandId: number | null; // solo BRAND
  priceMode: PriceMode | null; // solo PRICE
  customerTypeId: number | null; // solo PRICE + CUSTOMER_TYPE
  discountMode: DiscountMode | null; // solo DISCOUNT
  value: number | null; // precio S/, %, monto S/ o cantidad, según el caso
  reason: string | null; // máx. 200; vacío → null
}

// ---- Simulación ----

export interface SimulatedAdjustmentView {
  listTotalAmount: number; // "Subtotal a precio de lista"
  priceAdjustmentAmount: number; // negativo si bajó
  adjustedTotalAmount: number; // = totalAmount
  promoDiscountAmount: number;
  manualDiscountAmount: number;
  fullDeliveryOnly: boolean; // al registrarlo será venta cerrada
  lines: AdjustedLineView[]; // una por producto vendido
  bonuses: ManualBonusView[]; // solo bonificaciones con parte manual
}

export interface AdjustedLineView {
  productId: number;
  listUnitPrice: number;
  unitPrice: number; // = lista si no hay ajuste de precio
  priceScope: AdjustmentScope | null; // regla de precio que ganó; null = precio de lista
  priceMode: PriceMode | null;
  promoDiscountAmount: number;
  manualDiscountAmount: number;
  discountScope: AdjustmentScope | null; // regla de descuento que ganó; null = sin manual
  discountMode: DiscountMode | null;
}

export interface ManualBonusView {
  productId: number;
  productCode: string;
  productName: string;
  promoQuantity: number;
  manualQuantity: number;
  totalQuantity: number;
  stockPending: boolean;
  stockNote: string | null; // mostrar tal cual si viene
}

// ---- Detalle del pedido ----

export interface OrderAdjustmentView {
  adjustedById: number; // NO mostrar
  adjustedByName: string;
  adjustedAt: string;
  fullDeliveryOnly: boolean;
  rules: AdjustmentRuleView[]; // vigentes; [] si se quitaron todas
  lines: AdjustmentLineView[]; // la foto por producto del último cálculo
}

export interface AdjustmentRuleView extends AdjustmentCommand {
  ruleId: number; // NO mostrar
  productCode: string | null;
  productName: string | null;
  brandName: string | null;
  customerTypeName: string | null;
  createdById: number | null; // NO mostrar
  createdByName: string | null;
  createdAt: string;
}

export interface AdjustmentLineView {
  productId: number;
  listUnitPrice: number | null; // lista del día del ajuste; null = el precio no se ajustó
  manualDiscountAmount: number;
  manualBonusQuantity: number;
}

// ---- Buscador de códigos de bonificación ----

export interface BonusProductOptionView {
  productId: number; // NO mostrar
  code: string;
  name: string;
  brandName: string;
  stock: number | null; // de la sede del usuario; null = sin sede → no mostrar
}
