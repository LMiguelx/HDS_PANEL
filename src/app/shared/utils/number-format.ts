/** Cifras con el formato del panel (es-PE): miles con coma, `tabular-nums` lo pone el CSS. */

const INT = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
const PCT = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** `1234` → `1,234`. */
export function formatInt(value: number): string {
  return INT.format(value);
}

/** `42.3` → `42.3 %` (1 decimal, espacio duro antes del signo para que no se separe). */
export function formatPct(value: number): string {
  return `${PCT.format(value)}\u00a0%`;
}
