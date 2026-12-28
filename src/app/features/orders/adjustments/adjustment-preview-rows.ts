import { OrderSimulationView } from '../../../shared/models/promo-simulation.models';
import { formatSoles } from '../../../shared/pipes/money';
import {
  AdjustmentRule,
  SCOPE_SHORT,
  SoldProduct,
  effectText,
  quantityLabel,
  ruleSlot,
  unitPriceText,
  winningRule,
} from './adjustment-rules';

/** "Antes" de la vista previa: lo que la pantalla ya muestra (md 109 §6.3). */
export interface AdjustmentBaseline {
  netAmount: number;
  lines: ReadonlyMap<number, { unitPrice: number; manualDiscountAmount: number }>;
}

export interface PreviewRow {
  key: number;
  name: string;
  /** La regla que se arma es la que vale en esta línea. */
  applies: boolean;
  note: string;
  before: string;
  after: string;
  stockPending: boolean;
}

/** La última vista previa de Nuevo pedido como "antes". */
export function baselineFromSimulation(sim: OrderSimulationView): AdjustmentBaseline {
  const adjusted = new Map(sim.adjustment?.lines.map((l) => [l.productId, l]));
  return {
    netAmount: sim.netAmount,
    lines: new Map(
      sim.lines.map((l) => [
        l.productId,
        {
          unitPrice: adjusted.get(l.productId)?.unitPrice ?? l.unitPrice,
          manualDiscountAmount: adjusted.get(l.productId)?.manualDiscountAmount ?? 0,
        },
      ]),
    ),
  };
}

/** Filas de la vista previa de una regla de precio o descuento, o la de la bonificación. */
export function previewRows(
  rule: AdjustmentRule,
  rules: readonly AdjustmentRule[],
  sim: OrderSimulationView,
  baseline: AdjustmentBaseline | null,
  products: readonly SoldProduct[],
): PreviewRow[] {
  if (!sim.adjustment) return [];
  if (rule.type === 'BONUS') return bonusRow(rule, sim);

  const type = rule.type;
  const slot = ruleSlot(rule);
  const format = type === 'PRICE' ? unitPriceText : formatSoles;
  const byId = new Map(products.map((p) => [p.productId, p]));
  return sim.adjustment.lines.map((line) => {
    const product = byId.get(line.productId);
    const scope = type === 'PRICE' ? line.priceScope : line.discountScope;
    const winner = winningRule(rules, type, scope, {
      productId: line.productId,
      brandId: product?.brandId ?? null,
    });
    const previous = baseline?.lines.get(line.productId);
    return {
      key: line.productId,
      name:
        product?.name ?? sim.lines.find((l) => l.productId === line.productId)?.productName ?? '—',
      applies: !!winner && ruleSlot(winner) === slot,
      note: winner
        ? `Gana: ${effectText(winner)} (${SCOPE_SHORT[winner.scope!]})`
        : scope
          ? `Gana otro ajuste (${SCOPE_SHORT[scope]})`
          : 'No aplica',
      before: previous
        ? format(type === 'PRICE' ? previous.unitPrice : previous.manualDiscountAmount)
        : '—',
      after: format(type === 'PRICE' ? line.unitPrice : line.manualDiscountAmount),
      stockPending: false,
    };
  });
}

function bonusRow(rule: AdjustmentRule, sim: OrderSimulationView): PreviewRow[] {
  const bonus = sim.adjustment?.bonuses.find((b) => b.productId === rule.productId);
  if (!bonus) return [];
  const parts =
    bonus.promoQuantity > 0
      ? ` (${quantityLabel(bonus.promoQuantity)} promo + ${quantityLabel(bonus.manualQuantity)} manual)`
      : '';
  return [
    {
      key: bonus.productId,
      name: bonus.productName,
      applies: true,
      note: 'Precio 0 · el total no cambia',
      before: '',
      after: `${quantityLabel(bonus.totalQuantity)} en total${parts}`,
      stockPending: bonus.stockPending,
    },
  ];
}
