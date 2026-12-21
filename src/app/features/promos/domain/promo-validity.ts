import { differenceInCalendarDays, parseISO } from 'date-fns';
import { dateText } from '../../../shared/utils/date';
import { vigenciaText } from '../promo-format';

/**
 * Celda Vigencia del listado — md 107 §6.6: fechas, texto de días y barra.
 * `today` en `yyyy-MM-dd` (hora local: el panel corre en America/Lima).
 */
export interface PromoValidity {
  /** "01/12/26 – 31/12/26". */
  range: string;
  text: string;
  /** Vigente con 7 días o menos: texto y barra en warning. */
  near: boolean;
  /** 0–100; `null` = sin barra. */
  bar: number | null;
}

interface ValiditySource {
  statusLabel?: string | null;
  active?: boolean | null;
  startDate?: string | null;
  endDate?: string | null;
}

/** Días que se avisan como "vence esta semana". */
export const NEAR_END_DAYS = 7;
/** Avance mínimo para que la barra de una vigente se vea. */
const MIN_BAR = 6;

const days = (to: string, from: string) => differenceInCalendarDays(parseISO(to), parseISO(from));
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function isVigente(p: ValiditySource): boolean {
  return p.statusLabel === 'Vigente';
}

/** Vigente que vence en `NEAR_END_DAYS` días o menos. */
export function isNearEnd(p: ValiditySource, today: string): boolean {
  if (!isVigente(p) || !p.endDate) return false;
  const d = days(p.endDate, today);
  return d >= 0 && d <= NEAR_END_DAYS;
}

export function promoValidity(p: ValiditySource, today: string): PromoValidity {
  const range = vigenciaText(p.startDate, p.endDate);
  const base = { range, near: false, bar: null };

  if (p.statusLabel === 'Vencida' || (p.endDate && p.endDate < today)) {
    return { ...base, text: p.endDate ? `Venció el ${dateText(p.endDate)}` : 'Vencida' };
  }
  if (p.startDate && p.startDate > today) {
    const d = days(p.startDate, today);
    return { ...base, text: `Empieza en ${d} ${plural(d, 'día', 'días')}`, bar: 0 };
  }
  if (!isVigente(p)) {
    // Borrador o apagada cuya fecha de inicio ya pasó: no se está aplicando.
    return {
      ...base,
      text:
        p.startDate && !p.active ? `Sin publicar · debió iniciar el ${dateText(p.startDate)}` : '',
    };
  }
  if (!p.endDate) return { ...base, text: 'Sin fecha de fin' };

  const left = days(p.endDate, today);
  const text = left === 0 ? 'Vence hoy' : `Vence en ${left} ${plural(left, 'día', 'días')}`;
  const total = p.startDate ? days(p.endDate, p.startDate) : 0;
  const done = p.startDate ? days(today, p.startDate) : 0;
  const pct = total > 0 ? Math.round((done / total) * 100) : 100;
  return {
    range,
    text,
    near: left <= NEAR_END_DAYS,
    bar: Math.min(100, Math.max(MIN_BAR, pct)),
  };
}
