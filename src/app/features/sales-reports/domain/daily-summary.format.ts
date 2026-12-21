import { formatSoles } from '../../../shared/pipes/money';
import { hhmm, weekdayDateText, weekdayShortDateText } from '../../../shared/utils/date';
import {
  formatInt,
  formatPct,
  percentChange,
  pointsChange,
} from '../../../shared/utils/number-format';
import { DailySalesReport } from './daily-summary.models';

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
