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

// ---- Detalle por marca (§6.4) ----

export type BrandSortKey =
  | 'brandName'
  | 'orders'
  | 'units'
  | 'grossAmount'
  | 'discountAmount'
  | 'netAmount'
  | 'share'
  | 'averageTicket'
  | 'bonusOrders'
  | 'bonusUnits'
  | 'variation';

export interface BrandSort {
  key: BrandSortKey;
  dir: 'asc' | 'desc';
}

export interface BrandColumn {
  key: BrandSortKey;
  label: string;
  numeric: boolean;
}

export const BRAND_COLUMNS: readonly BrandColumn[] = [
  { key: 'brandName', label: 'Marca', numeric: false },
  { key: 'orders', label: 'Pedidos', numeric: true },
  { key: 'units', label: 'Unid. vendidas', numeric: true },
  { key: 'grossAmount', label: 'Bruto', numeric: true },
  { key: 'discountAmount', label: 'Descuento', numeric: true },
  { key: 'netAmount', label: 'Neto', numeric: true },
  { key: 'share', label: '% venta', numeric: true },
  { key: 'averageTicket', label: 'Ticket', numeric: true },
  { key: 'bonusOrders', label: 'Pedidos c/ bonif.', numeric: true },
  { key: 'bonusUnits', label: 'Unid. bonif.', numeric: true },
  { key: 'variation', label: 'vs sem. ant.', numeric: true },
];

/** Por defecto: Neto de mayor a menor. */
export const DEFAULT_BRAND_SORT: BrandSort = { key: 'netAmount', dir: 'desc' };

/** Otro clic en la misma columna invierte; una nueva: Marca A→Z, las numéricas de mayor a menor. */
export function nextBrandSort(current: BrandSort, key: BrandSortKey): BrandSort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'brandName' ? 'asc' : 'desc' };
}

/** Variación del neto contra la semana pasada; `null` si la marca no vendió entonces. */
export function brandVariation(b: BrandDailySalesRow): number | null {
  return percentChange(b.netAmount, b.previousNetAmount);
}

/** Ordena sin tocar el arreglo original; "sin comparación" siempre al final. */
export function sortBrandRows(brands: BrandDailySalesRow[], sort: BrandSort): BrandDailySalesRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  if (sort.key === 'brandName') {
    return [...brands].sort((a, b) => sign * a.brandName.localeCompare(b.brandName, 'es'));
  }
  const value = (b: BrandDailySalesRow): number | null =>
    sort.key === 'variation'
      ? brandVariation(b)
      : b[sort.key as Exclude<BrandSortKey, 'brandName' | 'variation'>];
  return [...brands].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return sign * (x - y);
  });
}

export interface BrandTotals {
  units: number;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  bonusUnits: number;
}

/** Sumas de las filas (Pedidos NO: el total del día es `current.orders`). */
export function brandTotals(brands: BrandDailySalesRow[]): BrandTotals {
  return brands.reduce<BrandTotals>(
    (t, b) => ({
      units: t.units + b.units,
      grossAmount: t.grossAmount + b.grossAmount,
      discountAmount: t.discountAmount + b.discountAmount,
      netAmount: t.netAmount + b.netAmount,
      bonusUnits: t.bonusUnits + b.bonusUnits,
    }),
    { units: 0, grossAmount: 0, discountAmount: 0, netAmount: 0, bonusUnits: 0 },
  );
}

/** Añadido de la nota cuando hay bonificación sin promoción asignada. */
export function unattributedNote(units: number): string {
  return units > 0
    ? ` ${formatInt(units)} u. bonificadas no tienen promoción asignada y no se reparten a ninguna marca.`
    : '';
}
