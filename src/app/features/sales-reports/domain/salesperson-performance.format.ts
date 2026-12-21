import { differenceInCalendarDays, format, parseISO, startOfMonth, subDays } from 'date-fns';
import { formatSoles } from '../../../shared/pipes/money';
import { hhmm, weekdayDateText, weekdayShortDateText } from '../../../shared/utils/date';
import { formatInt, formatPct, percentChange } from '../../../shared/utils/number-format';
import { SalespersonPerformanceReport } from './salesperson-performance.models';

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
 * Línea meta (§6.1): "sábado 19/12/2026 · comparado con el sábado 12/12 ·
 * sin anulados" o "13/12 – 19/12/2026 · 7 días · comparado con 06/12 –
 * 12/12 · sin anulados". La comparación es la que devuelve el backend.
 */
export function performanceMetaLine(
  r: SalespersonPerformanceReport,
  period: PerformancePeriod,
): string {
  const until = r.comparedUntil ? ` hasta las ${hhmm(r.comparedUntil)}` : '';
  if (r.from === r.to) {
    return (
      `${weekdayDateText(r.from)} · comparado con el ` +
      `${weekdayShortDateText(r.comparisonFrom)}${until} · sin anulados`
    );
  }
  const label =
    period === '7dias'
      ? '7 días'
      : period === 'mes'
        ? 'este mes'
        : `${rangeDays(r.from, r.to)} días`;
  return (
    `${dm(r.from)} – ${dmy(r.to)} · ${label} · comparado con ` +
    `${dm(r.comparisonFrom)} – ${dm(r.comparisonTo)}${until} · sin anulados`
  );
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
