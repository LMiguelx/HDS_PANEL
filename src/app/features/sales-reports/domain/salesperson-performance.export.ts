import { hhmm } from '../../../shared/utils/date';
import { ExportColumn, ExportTable } from '../../../shared/utils/export/export.models';
import { formatDecimal, percentChange } from '../../../shared/utils/number-format';
import {
  DetailGroup,
  DetailSort,
  alertChips,
  dayGroups,
  effectiveDetailSort,
  sortDetailRows,
  workdayMinutesPerDay,
} from './salesperson-detail.format';
import { channelTag } from './salesperson-performance.format';
import {
  SalespersonPerformanceReport,
  SalespersonPerformanceRow,
} from './salesperson-performance.models';

/**
 * Exportar de la Liquidación de vendedores (md 106 §6.7): un Excel con hojas
 * "Resumen" y "Vendedores". Montos y porcentajes como números.
 */

const money = (n: number | null): number | null => (n === null ? null : Math.round(n * 100) / 100);
const pct = (n: number | null): number | null => (n === null ? null : Math.round(n * 10) / 10);

/** `liquidacion-vendedores-2026-12-15_2026-12-21` (la extensión la pone el exportador). */
export function performanceFileName(r: Pick<SalespersonPerformanceReport, 'from' | 'to'>): string {
  return `liquidacion-vendedores-${r.from}_${r.to}`;
}

/** Textos de la pantalla para el encabezado del Excel. */
export interface PerformanceExportContext {
  /** "13/12 – 19/12/2026 · 7 días". */
  periodText: string;
  /** "06/12 – 12/12" o "el sábado 12/12" (+ " hasta las HH:mm"). */
  comparisonText: string;
  vs: string;
  channel: string;
  origin: string;
  salesperson: string;
}

// ---- Hoja Resumen ----

interface SummaryRow {
  period: string;
  salespeople: number | null;
  orders: number;
  net: number;
  ticket: number;
  planned: number | null;
  visited: number | null;
  visitedPct: number | null;
  alerted: number | null;
  belowMedian: number | null;
  salesDrop: number | null;
}

const SUMMARY_COLUMNS: ExportColumn<SummaryRow>[] = [
  { key: 'period', header: 'Periodo', type: 'text', value: (r) => r.period },
  { key: 'salespeople', header: 'Vendedores', type: 'integer', value: (r) => r.salespeople },
  { key: 'orders', header: 'Pedidos', type: 'integer', value: (r) => r.orders },
  { key: 'net', header: 'Venta neta', type: 'money', value: (r) => r.net, bold: true },
  { key: 'ticket', header: 'Ticket promedio', type: 'money', value: (r) => r.ticket },
  { key: 'planned', header: 'Programados', type: 'integer', value: (r) => r.planned },
  { key: 'visited', header: 'Visitados', type: 'integer', value: (r) => r.visited },
  { key: 'visitedPct', header: '% visitado', type: 'weight', value: (r) => r.visitedPct },
  { key: 'alerted', header: 'En alerta', type: 'integer', value: (r) => r.alerted },
  { key: 'belowMedian', header: 'Bajo la mediana', type: 'integer', value: (r) => r.belowMedian },
  { key: 'salesDrop', header: 'Con caída', type: 'integer', value: (r) => r.salesDrop },
];

/**
 * Hoja "Resumen": rango, comparación, filtros, los KPIs del periodo y del
 * anterior (con su variación) y las medianas por canal.
 */
export function performanceSummarySheet(
  r: SalespersonPerformanceReport,
  ctx: PerformanceExportContext,
): ExportTable<SummaryRow> {
  const t = r.totals;
  const v = t.visits;
  const medians = r.medians
    .filter((m) => m.salespeople > 0)
    .map((m) => ({
      label: `Mediana ${channelTag(m.salesChannelCode)?.label ?? m.salesChannelName ?? 'sin canal'}`,
      value: `${formatDecimal(m.medianOrders)} pedidos${m.alertsApply ? '' : ' (sin alertas)'}`,
    }));
  return {
    title: 'Liquidación de vendedores',
    sheetName: 'Resumen',
    filters: [
      { label: 'Periodo', value: ctx.periodText },
      { label: 'Comparado con', value: ctx.comparisonText },
      { label: 'Canal', value: ctx.channel },
      { label: 'Origen', value: ctx.origin },
      { label: 'Vendedor', value: ctx.salesperson },
      { label: 'Montos', value: 'sin anulados' },
      ...medians,
    ],
    columns: SUMMARY_COLUMNS,
    rows: [
      {
        period: 'Periodo',
        salespeople: t.salespeople,
        orders: t.orders,
        net: money(t.netAmount) ?? 0,
        ticket: money(t.averageTicket) ?? 0,
        planned: v.planned,
        visited: v.visited,
        visitedPct: pct(v.visitedPercentage),
        alerted: t.alertedSalespeople,
        belowMedian: t.belowMedian,
        salesDrop: t.salesDrop,
      },
      {
        period: 'Periodo anterior',
        salespeople: null,
        orders: t.previousOrders,
        net: money(t.previousNetAmount) ?? 0,
        ticket: money(t.previousAverageTicket) ?? 0,
        planned: null,
        visited: null,
        visitedPct: null,
        alerted: null,
        belowMedian: null,
        salesDrop: null,
      },
    ],
    totalsLabel: `Variación % ${ctx.vs}`,
    totals: {
      orders: pct(t.ordersChange),
      net: pct(t.netChange),
      ticket: pct(percentChange(t.averageTicket, t.previousAverageTicket)),
    },
    fileName: performanceFileName(r),
  };
}

// ---- Hoja Vendedores ----

/** Filas en el orden de la tabla: Por vendedor (con "Solo alertas") o Por día agrupadas. */
export function detailExportRows(
  r: SalespersonPerformanceReport,
  dayRows: SalespersonPerformanceRow[] | null,
  view: DetailGroup,
  sort: DetailSort,
  onlyAlerts: boolean,
  multiDay: boolean,
): SalespersonPerformanceRow[] {
  const active = effectiveDetailSort(sort, multiDay, view);
  if (view === 'day' && dayRows) return dayGroups(dayRows, active).flatMap((g) => g.rows);
  const rows = onlyAlerts ? r.rows.filter((x) => x.alerts.length > 0) : r.rows;
  return sortDetailRows(rows, active);
}

type SellerColumn = ExportColumn<SalespersonPerformanceRow>;
const DATE_COLUMN: SellerColumn = {
  key: 'date',
  header: 'Fecha',
  type: 'date',
  value: (x) => x.date,
};
const RANK_COLUMNS: SellerColumn[] = [
  { key: 'rank', header: '#', type: 'integer', value: (x) => x.rank },
  { key: 'prevRank', header: '# anterior', type: 'integer', value: (x) => x.previousRank },
];
const DAYS_COLUMN: SellerColumn = {
  key: 'days',
  header: 'Días trab.',
  type: 'integer',
  value: (x) => x.workedDays,
};

/** Todas las columnas de §6.5 más canal, código, origen, visitas desglosadas, efectividad y alertas. */
export function performanceSellersSheet(
  r: SalespersonPerformanceReport,
  rows: SalespersonPerformanceRow[],
  view: DetailGroup,
  multiDay: boolean,
  ctx: PerformanceExportContext,
): ExportTable<SalespersonPerformanceRow> {
  const byDay = view === 'day';
  const vs = ctx.vs;
  const columns: SellerColumn[] = [
    ...(byDay ? [DATE_COLUMN] : RANK_COLUMNS),
    { key: 'code', header: 'Código', type: 'code', value: (x) => x.salespersonCode },
    { key: 'name', header: 'Vendedor', type: 'text', value: (x) => x.salespersonName },
    { key: 'channel', header: 'Canal', type: 'text', value: (x) => x.salesChannelName ?? '' },
    ...(multiDay && !byDay ? [DAYS_COLUMN] : []),
    { key: 'orders', header: 'Pedidos', type: 'integer', value: (x) => x.orders },
    {
      key: 'ordersChange',
      header: `Pedidos ${vs} (%)`,
      type: 'weight',
      value: (x) => pct(x.ordersChange),
    },
    {
      key: 'net',
      header: 'Venta neta',
      type: 'money',
      value: (x) => money(x.netAmount),
      bold: true,
    },
    { key: 'netChange', header: `Venta ${vs} (%)`, type: 'weight', value: (x) => pct(x.netChange) },
    { key: 'ticket', header: 'Ticket', type: 'money', value: (x) => money(x.averageTicket) },
    { key: 'field', header: 'Pedidos campo', type: 'integer', value: (x) => x.fieldOrders },
    { key: 'tele', header: 'Pedidos televentas', type: 'integer', value: (x) => x.telesalesOrders },
    { key: 'counter', header: 'Pedidos mostrador', type: 'integer', value: (x) => x.counterOrders },
    { key: 'planned', header: 'Programados', type: 'integer', value: (x) => x.visits.planned },
    { key: 'visited', header: 'Visitados', type: 'integer', value: (x) => x.visits.visited },
    { key: 'withOrder', header: 'Con pedido', type: 'integer', value: (x) => x.visits.withOrder },
    { key: 'noPurchase', header: 'No compró', type: 'integer', value: (x) => x.visits.noPurchase },
    { key: 'closed', header: 'Cerrado', type: 'integer', value: (x) => x.visits.closed },
    {
      key: 'visitedPct',
      header: '% visitado',
      type: 'weight',
      value: (x) => (x.visits.planned > 0 ? pct(x.visits.visitedPercentage) : null),
    },
    {
      key: 'effectiveness',
      header: 'Efectividad (%)',
      type: 'weight',
      value: (x) => (x.visits.visited > 0 ? pct(x.visits.effectiveness) : null),
    },
    {
      key: 'start',
      header: multiDay ? 'Inicio prom.' : 'Inicio',
      type: 'text',
      value: (x) => (x.workdayStart ? hhmm(x.workdayStart) : ''),
    },
    {
      key: 'end',
      header: multiDay ? 'Fin prom.' : 'Fin',
      type: 'text',
      value: (x) => (x.workdayEnd ? hhmm(x.workdayEnd) : ''),
    },
    {
      key: 'workday',
      header: multiDay ? 'Jornada prom. (min)' : 'Jornada (min)',
      type: 'integer',
      value: (x) => workdayMinutesPerDay(x),
    },
    { key: 'oph', header: 'Ped. / hora', type: 'weight', value: (x) => pct(x.ordersPerHour) },
    { key: 'kg', header: 'Peso (kg)', type: 'weight', value: (x) => pct(x.weightKg) },
    {
      key: 'alerts',
      header: 'Alertas',
      type: 'text',
      value: (x) =>
        alertChips(x, r.medians, vs)
          .map((a) => a.label)
          .join(' · '),
    },
  ];
  const t = r.totals;
  return {
    title: 'Liquidación de vendedores',
    subtitle: byDay ? 'Por día' : 'Por vendedor',
    sheetName: 'Vendedores',
    filters: [
      { label: 'Periodo', value: ctx.periodText },
      { label: 'Canal', value: ctx.channel },
      { label: 'Origen', value: ctx.origin },
      { label: 'Vendedor', value: ctx.salesperson },
    ],
    columns,
    rows,
    totalsLabel: `Equipo · ${t.salespeople} vendedores`,
    totals: {
      orders: t.orders,
      ordersChange: pct(t.ordersChange),
      net: money(t.netAmount),
      netChange: pct(t.netChange),
      ticket: money(t.averageTicket),
      planned: t.visits.planned,
      visited: t.visits.visited,
      withOrder: t.visits.withOrder,
      noPurchase: t.visits.noPurchase,
      closed: t.visits.closed,
      visitedPct: pct(t.visits.visitedPercentage),
      effectiveness: pct(t.visits.effectiveness),
      kg: pct(t.weightKg),
    },
    fileName: performanceFileName(r),
  };
}
