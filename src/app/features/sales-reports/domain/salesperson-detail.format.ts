import { formatSoles } from '../../../shared/pipes/money';
import { hhmm, weekdayShortDateText } from '../../../shared/utils/date';
import { formatDecimal, formatInt, formatPct } from '../../../shared/utils/number-format';
import { channelTag } from './salesperson-performance.format';
import {
  ChannelMedian,
  SalespersonAlert,
  SalespersonPerformanceRow,
  SalespersonVisitStats,
} from './salesperson-performance.models';

/**
 * Detalle por vendedor (md 106 §6.5): orden, posición, chips de alerta,
 * medianas, jornada y vista Por día. Todo puro; la tabla solo pinta.
 */

export type DetailGroup = 'seller' | 'day';

// ---- Orden ----

export type DetailSortKey =
  | 'rank'
  | 'salespersonName'
  | 'workedDays'
  | 'orders'
  | 'netAmount'
  | 'averageTicket'
  | 'visits'
  | 'workday'
  | 'ordersPerHour'
  | 'weightKg';

export interface DetailSort {
  key: DetailSortKey;
  dir: 'asc' | 'desc';
}

export interface DetailColumn {
  key: DetailSortKey;
  label: string;
  numeric: boolean;
}

/** Por defecto: # (posición), del primero al último. */
export const DEFAULT_DETAIL_SORT: DetailSort = { key: 'rank', dir: 'asc' };

/**
 * Otro clic en la misma columna invierte. Una nueva: Vendedor A→Z, # del
 * primero al último (como el orden por defecto) y las numéricas de mayor a menor.
 */
export function nextDetailSort(current: DetailSort, key: DetailSortKey): DetailSort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'salespersonName' || key === 'rank' ? 'asc' : 'desc' };
}

/**
 * Columnas según el periodo y la vista: "Días trab." solo con más de un día
 * y Por vendedor; "Jornada prom." con más de un día.
 */
export function detailColumns(multiDay: boolean, group: DetailGroup): DetailColumn[] {
  return [
    { key: 'rank', label: '#', numeric: true },
    { key: 'salespersonName', label: 'Vendedor', numeric: false },
    ...(multiDay && group === 'seller'
      ? [{ key: 'workedDays' as const, label: 'Días trab.', numeric: true }]
      : []),
    { key: 'orders', label: 'Pedidos', numeric: true },
    { key: 'netAmount', label: 'Venta', numeric: true },
    { key: 'averageTicket', label: 'Ticket', numeric: true },
    { key: 'visits', label: 'Visitas', numeric: true },
    { key: 'workday', label: multiDay ? 'Jornada prom.' : 'Jornada', numeric: true },
    { key: 'ordersPerHour', label: 'Ped. / hora', numeric: true },
    { key: 'weightKg', label: 'Peso', numeric: true },
  ];
}

/** Si la columna del orden no está en esta vista ("Días trab."), vuelve a #. */
export function effectiveDetailSort(
  sort: DetailSort,
  multiDay: boolean,
  group: DetailGroup,
): DetailSort {
  return detailColumns(multiDay, group).some((c) => c.key === sort.key)
    ? sort
    : DEFAULT_DETAIL_SORT;
}

/** Minutos de jornada por día trabajado (en un día, los del día); `null` sin datos. */
export function workdayMinutesPerDay(r: SalespersonPerformanceRow): number | null {
  if (r.workdayMinutes === null) return null;
  return Math.round(r.workdayMinutes / Math.max(r.workedDays, 1));
}

function sortValue(r: SalespersonPerformanceRow, key: DetailSortKey): number | null {
  switch (key) {
    case 'rank':
      return r.rank;
    case 'visits':
      return r.visits.planned > 0 ? r.visits.visitedPercentage : null;
    case 'workday':
      return workdayMinutesPerDay(r);
    case 'ordersPerHour':
      return r.ordersPerHour;
    case 'salespersonName':
      return null;
    default:
      return r[key];
  }
}

/** Ordena sin tocar el arreglo original; los "—" siempre al final. */
export function sortDetailRows(
  rows: SalespersonPerformanceRow[],
  sort: DetailSort,
): SalespersonPerformanceRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  if (sort.key === 'salespersonName') {
    return [...rows].sort(
      (a, b) => sign * a.salespersonName.localeCompare(b.salespersonName, 'es'),
    );
  }
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort.key);
    const y = sortValue(b, sort.key);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return sign * (x - y);
  });
}

// ---- Posición (§5) ----

export interface RankChange {
  trend: 'up' | 'down' | 'flat';
  icon: string;
  /** Puestos que subió o bajó; `null` si quedó igual o no hay anterior. */
  places: number | null;
}

/** Cambio contra `previousRank`: subió, bajó, o igual / sin anterior. */
export function rankChange(r: SalespersonPerformanceRow): RankChange {
  if (r.rank === null || r.previousRank === null || r.previousRank === r.rank) {
    return { trend: 'flat', icon: 'remove', places: null };
  }
  const diff = r.previousRank - r.rank;
  return diff > 0
    ? { trend: 'up', icon: 'arrow_drop_up', places: diff }
    : { trend: 'down', icon: 'arrow_drop_down', places: -diff };
}

// ---- Alertas y medianas (§5, §6.5) ----

export interface AlertChip {
  alert: SalespersonAlert;
  label: string;
  icon: string;
  title: string;
}

function channelLabel(m: Pick<ChannelMedian, 'salesChannelCode' | 'salesChannelName'>): string {
  return channelTag(m.salesChannelCode)?.label ?? m.salesChannelName ?? '';
}

/** Chips de alerta de la fila, con su `title` (§5). */
export function alertChips(
  r: SalespersonPerformanceRow,
  medians: ChannelMedian[],
  vs: string,
): AlertChip[] {
  return r.alerts.map((alert): AlertChip => {
    if (alert === 'SALES_DROP') {
      return {
        alert,
        label: `Cayó ${formatPct(-(r.netChange ?? 0))}`,
        icon: 'south_east',
        title: `Venta ${vs}`,
      };
    }
    const m = medians.find((x) => x.salesChannelId === r.salesChannelId);
    const canal = m ? channelLabel(m).toLowerCase() : '';
    const median = m ? formatDecimal(m.medianOrders) : '—';
    return {
      alert,
      label: 'Bajo la mediana',
      icon: 'trending_down',
      title: `${formatInt(r.orders)} pedidos · mediana ${canal ? canal + ' ' : ''}${median}`,
    };
  });
}

export interface MedianItem {
  label: string;
  value: string;
  /** " (sin alertas)" tras el valor: canal con menos de 3 vendedores. */
  noAlerts: boolean;
}

/** "Minorista 20.5 · Mayorista 11.5 …": solo los canales con vendedores. */
export function medianItems(medians: ChannelMedian[]): MedianItem[] {
  return medians
    .filter((m) => m.salespeople > 0 && channelLabel(m))
    .map((m) => ({
      label: channelLabel(m),
      value: formatDecimal(m.medianOrders),
      noAlerts: !m.alertsApply,
    }));
}

// ---- Celdas ----

/** `485` → `8 h 05`. */
export function durationText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const mm = String(minutes % 60).padStart(2, '0');
  return `${h} h ${mm}`;
}

export interface WorkdayCell {
  range: string;
  duration: string | null;
}

/**
 * "07:42 – 16:10" y debajo la duración (en periodo, promedio por día
 * trabajado). `null` = "—".
 */
export function workdayCell(r: SalespersonPerformanceRow): WorkdayCell | null {
  if (r.workdayStart === null || r.workdayEnd === null) return null;
  const minutes = workdayMinutesPerDay(r);
  return {
    range: `${hhmm(r.workdayStart)} – ${hhmm(r.workdayEnd)}`,
    duration: minutes === null ? null : durationText(minutes),
  };
}

/** `title` de la celda Visitas (§6.5). */
export function visitsTitle(v: SalespersonVisitStats): string {
  return (
    `Con pedido ${formatInt(v.withOrder)} · No compró ${formatInt(v.noPurchase)} · ` +
    `Cerrado ${formatInt(v.closed)} · Sin visitar ${formatInt(v.planned - v.visited)}`
  );
}

/** "52/60 · 86.7 %". */
export function visitsText(v: SalespersonVisitStats): { visited: string; rest: string } {
  return {
    visited: formatInt(v.visited),
    rest: `/${formatInt(v.planned)} · ${formatPct(v.visitedPercentage)}`,
  };
}

// ---- Vista Por día ----

export interface DayGroup {
  date: string;
  title: string;
  rows: SalespersonPerformanceRow[];
}

/**
 * Agrupa las filas por fecha (más reciente primero); dentro de cada día,
 * el orden elegido. Cabecera: "sábado 19/12 · 128 pedidos · S/ 12,345.00".
 */
export function dayGroups(rows: SalespersonPerformanceRow[], sort: DetailSort): DayGroup[] {
  const byDate = new Map<string, SalespersonPerformanceRow[]>();
  for (const r of rows) {
    if (!r.date) continue;
    const list = byDate.get(r.date) ?? [];
    list.push(r);
    byDate.set(r.date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => {
      const orders = list.reduce((a, r) => a + r.orders, 0);
      const net = list.reduce((a, r) => a + r.netAmount, 0);
      return {
        date,
        title: `${weekdayShortDateText(date)} · ${formatInt(orders)} pedidos · ${formatSoles(net)}`,
        rows: sortDetailRows(list, sort),
      };
    });
}

/** Vendedores distintos (para el subtítulo en la vista Por día). */
export function distinctSellers(rows: SalespersonPerformanceRow[]): number {
  return new Set(rows.map((r) => r.salespersonId)).size;
}

export function detailSubtitle(sellers: number): string {
  return `${formatInt(sellers)} vendedores · clic en un vendedor para ver sus marcas`;
}
