import { formatSoles } from '../../../shared/pipes/money';
import { hhmm, weekdayDateText, weekdayShortDateText } from '../../../shared/utils/date';
import {
  formatInt,
  formatPct,
  percentChange,
  pointsChange,
} from '../../../shared/utils/number-format';
import { BrandDailySalesRow, DailySalesReport } from './daily-summary.models';
import { ReachInsight, ReachRow } from './reach-chart.models';

/**
 * Línea meta de la cabecera (md 105 §6.1):
 * "sábado 19/12/2026 · comparado con el sábado 12/12 hasta las 12:17 · sin anulados".
 */
export function summaryMetaLine(r: DailySalesReport): string {
  const until = r.comparedUntil ? ` hasta las ${hhmm(r.comparedUntil)}` : '';
  return (
    `${weekdayDateText(r.date)} · comparado con el ` +
    `${weekdayShortDateText(r.comparisonDate)}${until} · sin anulados`
  );
}

/** Variación de un KPI; `value: null` = "Sin comparación". Sin delta = sin chip. */
export interface SummaryKpiDelta {
  value: number | null;
  unit: '%' | 'pts';
}

export interface SummaryKpi {
  key: string;
  label: string;
  value: string;
  secondaryValue: string;
  delta: SummaryKpiDelta | null;
  previousText: string;
  extra: string;
}

/** Los 5 KPIs (md 105 §6.2), hoy contra el mismo día de la semana pasada. */
export function summaryKpis(r: DailySalesReport): SummaryKpi[] {
  const cur = r.current;
  const prev = r.comparison;
  const pct = (a: number, b: number): SummaryKpiDelta => ({
    value: percentChange(a, b),
    unit: '%',
  });
  const discountShare = cur.grossAmount ? (cur.discountAmount / cur.grossAmount) * 100 : 0;
  return [
    {
      key: 'orders',
      label: 'Pedidos',
      value: formatInt(cur.orders),
      secondaryValue: '',
      delta: pct(cur.orders, prev.orders),
      previousText: `vs ${formatInt(prev.orders)}`,
      extra: r.cancelledOrders > 0 ? `${formatInt(r.cancelledOrders)} anulados aparte` : '',
    },
    {
      key: 'gross',
      label: 'Venta bruta',
      value: formatSoles(cur.grossAmount),
      secondaryValue: '',
      delta: pct(cur.grossAmount, prev.grossAmount),
      previousText: `vs ${formatSoles(prev.grossAmount)}`,
      extra: '',
    },
    {
      key: 'discount',
      label: 'Descuento',
      value: formatSoles(cur.discountAmount),
      secondaryValue: '',
      delta: null,
      previousText: `${formatPct(discountShare)} de la venta bruta`,
      extra: '',
    },
    {
      key: 'net',
      label: 'Venta neta',
      value: formatSoles(cur.netAmount),
      secondaryValue: '',
      delta: pct(cur.netAmount, prev.netAmount),
      previousText: `vs ${formatSoles(prev.netAmount)}`,
      extra: '',
    },
    {
      key: 'bonus',
      label: 'Pedidos con bonificación',
      value: formatInt(cur.bonusOrders),
      secondaryValue: formatPct(cur.bonusOrdersPercentage),
      delta: {
        value: pointsChange(cur.bonusOrdersPercentage, prev.bonusOrdersPercentage, prev.orders),
        unit: 'pts',
      },
      previousText: `vs ${formatInt(prev.bonusOrders)} · ${formatPct(prev.bonusOrdersPercentage)}`,
      extra: '',
    },
  ];
}

// ---- Venta vs alcance por marca (§6.3) ----

export type ReachOrder = 'net' | 'orders';

/** Filas visibles del gráfico: el resto va junto en "Otras k marcas". */
export const REACH_TOP = 10;
/** "Promoción más activa" solo entre marcas con al menos estos pedidos. */
export const REACH_MIN_ORDERS = 20;

/** Marcas ordenadas por venta neta o por pedidos, de mayor a menor (estable). */
export function sortBrands(brands: BrandDailySalesRow[], by: ReachOrder): BrandDailySalesRow[] {
  const key = (b: BrandDailySalesRow) => (by === 'net' ? b.netAmount : b.orders);
  return [...brands].sort((a, b) => key(b) - key(a));
}

/** Top 10 según el orden elegido + una fila "Otras {k} marcas" si sobran. */
export function reachRows(r: DailySalesReport, by: ReachOrder): ReachRow[] {
  const sorted = sortBrands(r.brands, by);
  const rows: ReachRow[] = sorted.slice(0, REACH_TOP).map((b) => ({
    id: b.brandId,
    name: b.brandName,
    value: b.netAmount,
    valueText: formatSoles(b.netAmount),
    shareText: formatPct(b.share),
    secondary: b.orders,
    secondaryText: formatInt(b.orders),
    bonus:
      b.bonusOrders > 0
        ? {
            count: formatInt(b.bonusOrders),
            percent: b.bonusOrdersPercentage,
            percentText: formatPct(b.bonusOrdersPercentage),
          }
        : null,
  }));
  const rest = sorted.slice(REACH_TOP);
  if (rest.length) {
    const net = rest.reduce((a, b) => a + b.netAmount, 0);
    const orders = rest.reduce((a, b) => a + b.orders, 0);
    const day = r.current.netAmount;
    rows.push({
      id: null,
      name: `Otras ${rest.length} marcas`,
      value: net,
      valueText: formatSoles(net),
      shareText: formatPct(day ? (net / day) * 100 : 0),
      secondary: null,
      secondaryText: `${formatInt(orders)} pedidos en total`,
      bonus: null,
    });
  }
  return rows;
}

/** El mayor `orders` de TODAS las marcas: escala de la barra de pedidos. */
export function maxBrandOrders(r: DailySalesReport): number {
  return Math.max(0, ...r.brands.map((b) => b.orders));
}

function topBy(
  brands: BrandDailySalesRow[],
  key: (b: BrandDailySalesRow) => number,
): BrandDailySalesRow | null {
  return brands.reduce<BrandDailySalesRow | null>(
    (best, b) => (best === null || key(b) > key(best) ? b : best),
    null,
  );
}

/**
 * Tarjetas de lectura (§6.3): más venta, mayor alcance y promoción más
 * activa (entre las de 20 pedidos o más que ganaron alguna bonificación;
 * si ninguna califica, no va).
 */
export function reachInsights(r: DailySalesReport): ReachInsight[] {
  const out: ReachInsight[] = [];
  const net = topBy(r.brands, (b) => b.netAmount);
  if (net) {
    out.push({
      icon: 'payments',
      name: net.brandName,
      text:
        `Más venta: ${formatSoles(net.netAmount)} en ${formatInt(net.orders)} pedidos ` +
        `(ticket ${formatSoles(net.averageTicket)})`,
    });
  }
  const reach = topBy(r.brands, (b) => b.orders);
  if (reach) {
    const pct = r.current.orders ? (reach.orders / r.current.orders) * 100 : 0;
    out.push({
      icon: 'groups',
      name: reach.brandName,
      text: `Mayor alcance: en ${formatInt(reach.orders)} pedidos, ${formatPct(pct)} de los del día`,
    });
  }
  const promo = topBy(
    r.brands.filter((b) => b.orders >= REACH_MIN_ORDERS && b.bonusOrders > 0),
    (b) => b.bonusOrdersPercentage,
  );
  if (promo) {
    out.push({
      icon: 'redeem',
      name: promo.brandName,
      text: `Promoción más activa: ${formatPct(promo.bonusOrdersPercentage)} de sus pedidos ganaron bonificación`,
    });
  }
  return out;
}
