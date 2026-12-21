import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

/**
 * Fechas del panel (ARCHITECTURE_PANEL.md §8.5). Siempre fecha LOCAL:
 * nunca `toISOString()` para "hoy" (en Lima, después de las 19:00 daría el
 * día siguiente).
 */

/** Hoy en `yyyy-MM-dd`, hora local. */
export function todayIso(now: Date = new Date()): string {
  return format(now, 'yyyy-MM-dd');
}

/** `2026-12-19` → `19/12/2026`. */
export function dateText(iso: string): string {
  return format(parseISO(iso), 'dd/MM/yyyy');
}

/** `2026-12-19` → `sábado 19/12/2026` (md 103 §5). */
export function weekdayDateText(iso: string): string {
  return format(parseISO(iso), 'EEEE dd/MM/yyyy', { locale: es });
}

/** `2026-12-12` → `sábado 12/12`, para comparaciones cortas. */
export function weekdayShortDateText(iso: string): string {
  return format(parseISO(iso), 'EEEE dd/MM', { locale: es });
}

/** Hora local `HH:mm`. */
export function timeText(date: Date): string {
  return format(date, 'HH:mm');
}

/** `"12:17:45"` → `"12:17"`. */
export function hhmm(time: string): string {
  return time.slice(0, 5);
}
