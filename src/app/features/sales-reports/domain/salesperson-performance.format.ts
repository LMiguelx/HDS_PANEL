import { differenceInCalendarDays, format, parseISO, startOfMonth, subDays } from 'date-fns';
import { formatSoles } from '../../../shared/pipes/money';
import { hhmm, weekdayDateText, weekdayShortDateText } from '../../../shared/utils/date';
import { formatInt, formatPct, percentChange } from '../../../shared/utils/number-format';
import { ReachInsight, ReachRow, ReachTag } from './reach-chart.models';
import {
  SalespersonPerformanceReport,
  SalespersonPerformanceRow,
} from './salesperson-performance.models';

// ---- Periodo (md 106 §6.2) ----

export type PerformancePeriod = 'dia' | '7dias' | 'mes' | 'personalizado';

export const PERFORMANCE_PERIODS: { value: PerformancePeriod; label: string }[] = [
  { value: 'dia', label: 'Día' },
  { value: '7dias', label: '7 días' },
  { value: 'mes', label: 'Este mes' },
  { value: 'personalizado', label: 'Personalizado' },
];

/** El backend no acepta rangos más largos (§4.1). */
export const MAX_RANGE_DAYS = 31;

export function isPerformancePeriod(v: string | undefined | null): v is PerformancePeriod {
  return v === 'dia' || v === '7dias' || v === 'mes' || v === 'personalizado';
}

export interface PeriodFields {
  period: PerformancePeriod;
  /** Día elegido (periodo Día). */
  date: string;
  /** Desde / Hasta (periodo Personalizado). */
  customFrom: string;
  customTo: string;
}

export type PeriodRange = { from: string; to: string; error: null } | { error: string };

const iso = (d: Date) => format(d, 'yyyy-MM-dd');

/**
 * `from` y `to` del periodo (§6.2): Día = la fecha; 7 días = hoy − 6 a hoy;
 * Este mes = el 1 a hoy; Personalizado = Desde y Hasta, como mucho 31 días
 * y nunca después de hoy. Si no es válido, el error a mostrar y no se pide.
 */
export function periodRange(f: PeriodFields, today: string): PeriodRange {
  const t = parseISO(today);
  switch (f.period) {
    case 'dia': {
      const d = f.date && f.date <= today ? f.date : today;
      return { from: d, to: d, error: null };
    }
    case '7dias':
      return { from: iso(subDays(t, 6)), to: today, error: null };
    case 'mes':
      return { from: iso(startOfMonth(t)), to: today, error: null };
    case 'personalizado': {
      if (!f.customFrom || !f.customTo) return { error: 'Elige Desde y Hasta.' };
      if (f.customTo > today) return { error: 'Hasta no puede ser posterior a hoy.' };
      if (f.customFrom > f.customTo) return { error: 'Desde no puede ser posterior a Hasta.' };
      if (rangeDays(f.customFrom, f.customTo) > MAX_RANGE_DAYS) {
        return { error: `El rango no puede pasar de ${MAX_RANGE_DAYS} días.` };
      }
      return { from: f.customFrom, to: f.customTo, error: null };
    }
  }
}

/** Días del rango, contando los dos extremos. */
export function rangeDays(from: string, to: string): number {
  return differenceInCalendarDays(parseISO(to), parseISO(from)) + 1;
}

/** "vs …" según el periodo (§5). */
export function comparisonVs(period: PerformancePeriod): string {
  return {
    dia: 'vs sem. ant.',
    '7dias': 'vs 7 días ant.',
    mes: 'vs mes ant.',
    personalizado: 'vs periodo ant.',
  }[period];
}

const dm = (d: string) => format(parseISO(d), 'dd/MM');
const dmy = (d: string) => format(parseISO(d), 'dd/MM/yyyy');

/**
 * Periodo en texto: "sábado 19/12/2026" o "13/12 – 19/12/2026 · 7 días"
 * (cabecera y panel del vendedor).
 */
export function periodLabel(from: string, to: string, period: PerformancePeriod): string {
  if (from === to) return weekdayDateText(from);
  const label =
    period === '7dias' ? '7 días' : period === 'mes' ? 'este mes' : `${rangeDays(from, to)} días`;
  return `${dm(from)} – ${dmy(to)} · ${label}`;
}

/**
 * Línea meta (§6.1): "sábado 19/12/2026 · comparado con el sábado 12/12 ·
 * sin anulados" o "13/12 – 19/12/2026 · 7 días · comparado con 06/12 –
 * 12/12 · sin anulados". La comparación es la que devuelve el backend.
 */
export function performanceMetaLine(
  r: SalespersonPerformanceReport,
  period: PerformancePeriod,
): string {
  return `${periodLabel(r.from, r.to, period)} · comparado con ${comparisonText(r)} · sin anulados`;
}

/** "el sábado 12/12" o "06/12 – 12/12", más " hasta las HH:mm" si el rango termina hoy. */
export function comparisonText(r: SalespersonPerformanceReport): string {
  const until = r.comparedUntil ? ` hasta las ${hhmm(r.comparedUntil)}` : '';
  const comparison =
    r.from === r.to
      ? `el ${weekdayShortDateText(r.comparisonFrom)}`
      : `${dm(r.comparisonFrom)} – ${dm(r.comparisonTo)}`;
  return comparison + until;
}

/** "13/12 – 19/12/2026", para el chip de 7 días y Este mes. */
export function rangeChipText(from: string, to: string): string {
  return `${dm(from)} – ${dmy(to)}`;
}

// ---- KPIs (§6.3) ----

export interface PerformanceKpi {
  key: 'net' | 'orders' | 'ticket' | 'visits' | 'alerts';
  label: string;
  value: string;
  secondaryValue: string;
  delta: { value: number | null; unit: '%' | 'pts' } | null;
  previousText: string;
  extra: string;
  tone: 'warn' | null;
}

export function performanceKpis(r: SalespersonPerformanceReport): PerformanceKpi[] {
  const t = r.totals;
  const v = t.visits;
  return [
    {
      key: 'net',
      label: 'Venta del equipo',
      value: formatSoles(t.netAmount),
      secondaryValue: '',
      delta: { value: t.netChange, unit: '%' },
      previousText: `vs ${formatSoles(t.previousNetAmount)}`,
      extra: '',
      tone: null,
    },
    {
      key: 'orders',
      label: 'Pedidos',
      value: formatInt(t.orders),
      secondaryValue: '',
      delta: { value: t.ordersChange, unit: '%' },
      previousText: `vs ${formatInt(t.previousOrders)}`,
      extra: `${formatInt(t.salespeople)} vendedores`,
      tone: null,
    },
    {
      key: 'ticket',
      label: 'Ticket promedio',
      value: formatSoles(t.averageTicket),
      secondaryValue: '',
      delta: { value: percentChange(t.averageTicket, t.previousAverageTicket), unit: '%' },
      previousText: `vs ${formatSoles(t.previousAverageTicket)}`,
      extra: '',
      tone: null,
    },
    {
      key: 'visits',
      label: 'Visitas',
      value: formatInt(v.visited),
      secondaryValue: `/ ${formatInt(v.planned)} · ${formatPct(v.visitedPercentage)}`,
      delta: null,
      previousText: 'clientes programados visitados',
      extra: '',
      tone: null,
    },
    {
      key: 'alerts',
      label: 'Vendedores en alerta',
      value: formatInt(t.alertedSalespeople),
      secondaryValue: `de ${formatInt(t.salespeople)}`,
      delta: null,
      previousText:
        `${formatInt(t.belowMedian)} bajo la mediana · ` + `${formatInt(t.salesDrop)} con caída`,
      extra: '',
      tone: t.alertedSalespeople > 0 ? 'warn' : null,
    },
  ];
}

// ---- Filtros en la URL (§6.2) ----

export interface PerformanceFilters extends PeriodFields {
  /** `null` = Todos. */
  channelId: number | null;
  /** `''` = Todos; FIELD | TELESALES | COUNTER. */
  origin: string;
  salespersonId: number | null;
}

export const PERFORMANCE_ORIGINS: { value: string; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'FIELD', label: 'Campo' },
  { value: 'TELESALES', label: 'Televentas' },
  { value: 'COUNTER', label: 'Mostrador' },
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoOrEmpty = (v: unknown) => (typeof v === 'string' && ISO_DATE.test(v) ? v : '');
const idOrNull = (v: unknown) => {
  const n = Number(v);
  return v != null && v !== '' && Number.isInteger(n) && n > 0 ? n : null;
};

/** `?periodo=dia&fecha=…&desde=…&hasta=…&canal=…&origen=…&vendedor=…` → filtros (Día y hoy por defecto). */
export function filtersFromParams(p: Record<string, unknown>, today: string): PerformanceFilters {
  const origin = typeof p['origen'] === 'string' ? p['origen'] : '';
  return {
    period: isPerformancePeriod(p['periodo'] as string)
      ? (p['periodo'] as PerformancePeriod)
      : 'dia',
    date: isoOrEmpty(p['fecha']) || today,
    customFrom: isoOrEmpty(p['desde']),
    customTo: isoOrEmpty(p['hasta']),
    channelId: idOrNull(p['canal']),
    origin: PERFORMANCE_ORIGINS.some((o) => o.value === origin) ? origin : '',
    salespersonId: idOrNull(p['vendedor']),
  };
}

/** Filtros → query params; lo que está en su valor por defecto no se escribe (`null`). */
export function filtersToParams(
  f: PerformanceFilters,
  today: string,
): Record<string, string | number | null> {
  return {
    periodo: f.period === 'dia' ? null : f.period,
    fecha: f.period === 'dia' && f.date !== today ? f.date : null,
    desde: f.period === 'personalizado' ? f.customFrom || null : null,
    hasta: f.period === 'personalizado' ? f.customTo || null : null,
    canal: f.channelId,
    origen: f.origin || null,
    vendedor: f.salespersonId,
  };
}

// ---- Canal (§5) ----

/** Chip de canal por `salesChannelCode`; `NONE` o null = sin chip. */
export function channelTag(code: string | null): ReachTag | null {
  switch (code) {
    case 'RETAIL':
      return { label: 'Minorista', color: 'var(--chart-series-1)', mix: 12 };
    case 'WHOLESALE':
      return { label: 'Mayorista', color: 'var(--chart-series-2)', mix: 12 };
    case 'TRAVEL':
      return { label: 'Zona de viaje', color: 'var(--chart-series-5)', mix: 14 };
    default:
      return null;
  }
}

// ---- Top 10 vendedores (§6.4) ----

export type SellerOrder = 'net' | 'orders';
export const SELLER_TOP = 10;

function sortSellers(
  rows: SalespersonPerformanceRow[],
  by: SellerOrder,
): SalespersonPerformanceRow[] {
  const key = (r: SalespersonPerformanceRow) => (by === 'net' ? r.netAmount : r.orders);
  return [...rows].sort((a, b) => key(b) - key(a));
}

/**
 * Top 10 según el orden elegido + "Otros {k} vendedores" con la suma de
 * venta y de pedidos. El chip de canal solo va si el filtro Canal es Todos.
 */
export function topSellerRows(
  r: SalespersonPerformanceReport,
  by: SellerOrder,
  showChannel: boolean,
): ReachRow[] {
  const team = r.totals.netAmount;
  const share = (n: number) => formatPct(team ? (n / team) * 100 : 0);
  const sorted = sortSellers(r.rows, by);
  const rows: ReachRow[] = sorted.slice(0, SELLER_TOP).map((s) => ({
    id: s.salespersonId,
    name: s.salespersonName,
    value: s.netAmount,
    valueText: formatSoles(s.netAmount),
    shareText: share(s.netAmount),
    secondary: s.orders,
    secondaryText: formatInt(s.orders),
    delta: s.netChange,
    tag: showChannel ? channelTag(s.salesChannelCode) : null,
    flag: s.alerts.length > 0,
  }));
  const rest = sorted.slice(SELLER_TOP);
  if (rest.length) {
    const net = rest.reduce((a, s) => a + s.netAmount, 0);
    const orders = rest.reduce((a, s) => a + s.orders, 0);
    rows.push({
      id: null,
      name: `Otros ${rest.length} vendedores`,
      value: net,
      valueText: formatSoles(net),
      shareText: share(net),
      secondary: null,
      secondaryText: `${formatInt(orders)} pedidos`,
      delta: null,
    });
  }
  return rows;
}

/** Mayor `orders` de todos los vendedores: escala de la barra de pedidos. */
export function maxSellerOrders(r: SalespersonPerformanceReport): number {
  return Math.max(0, ...r.rows.map((s) => s.orders));
}

function best<T>(items: T[], better: (a: T, b: T) => boolean): T | null {
  return items.reduce<T | null>((acc, x) => (acc === null || better(x, acc) ? x : acc), null);
}

/**
 * Tarjetas de lectura (§6.4): más venta, más pedidos, más visitas (con
 * programados; empate por efectividad) y mayor caída (solo si alguien cayó).
 */
export function sellerInsights(r: SalespersonPerformanceReport, vs: string): ReachInsight[] {
  const out: ReachInsight[] = [];
  const net = best(r.rows, (a, b) => a.netAmount > b.netAmount);
  if (net) {
    out.push({
      icon: 'payments',
      name: net.salespersonName,
      text: `Más venta: ${formatSoles(net.netAmount)} en ${formatInt(net.orders)} pedidos`,
    });
  }
  const orders = best(r.rows, (a, b) => a.orders > b.orders);
  if (orders) {
    out.push({
      icon: 'receipt_long',
      name: orders.salespersonName,
      text: `Más pedidos: ${formatInt(orders.orders)} · ticket ${formatSoles(orders.averageTicket)}`,
    });
  }
  const visits = best(
    r.rows.filter((s) => s.visits.planned > 0),
    (a, b) =>
      a.visits.visitedPercentage > b.visits.visitedPercentage ||
      (a.visits.visitedPercentage === b.visits.visitedPercentage &&
        a.visits.effectiveness > b.visits.effectiveness),
  );
  if (visits) {
    const v = visits.visits;
    out.push({
      icon: 'task_alt',
      name: visits.salespersonName,
      text:
        `Más visitas: ${formatInt(v.visited)} de ${formatInt(v.planned)} programados ` +
        `(${formatPct(v.visitedPercentage)})`,
    });
  }
  const drop = best(
    r.rows.filter((s) => s.netChange !== null && s.netChange < 0),
    (a, b) => (a.netChange ?? 0) < (b.netChange ?? 0),
  );
  if (drop && drop.netChange !== null) {
    out.push({
      icon: 'trending_down',
      warn: true,
      name: drop.salespersonName,
      text: `Mayor caída: ${formatPct(-drop.netChange)} de venta ${vs}`,
    });
  }
  return out;
}
