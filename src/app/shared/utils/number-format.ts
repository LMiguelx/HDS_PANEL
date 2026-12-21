/** Cifras con el formato del panel (es-PE): miles con coma, `tabular-nums` lo pone el CSS. */

const INT = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 0 });
const PCT = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** `1234` → `1,234`. */
export function formatInt(value: number): string {
  return INT.format(value);
}

/** `20.5` → `20.5`, `12` → `12.0` (1 decimal: medianas, pedidos por hora, kg). */
export function formatDecimal(value: number): string {
  return PCT.format(value);
}

/** `42.3` → `42.3 %` (1 decimal, espacio duro antes del signo para que no se separe). */
export function formatPct(value: number): string {
  return `${PCT.format(value)}\u00a0%`;
}

// ---- Variación contra el período anterior (md 103 §5, md 105 §5) ----

/** Variación en % sobre el anterior; `null` si el anterior es 0 (nunca "∞ %"). */
export function percentChange(current: number, previous: number): number | null {
  return previous === 0 ? null : ((current - previous) / previous) * 100;
}

/** Diferencia en puntos entre dos porcentajes; `null` si no hubo pedidos antes. */
export function pointsChange(
  currentPct: number,
  previousPct: number,
  previousOrders: number,
): number | null {
  return previousOrders === 0 ? null : currentPct - previousPct;
}
