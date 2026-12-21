/**
 * Filas del gráfico de barras por filas (md 105 §6.3 "Venta vs alcance",
 * md 106 §6.4 "Top 10 vendedores"). Genéricas: el reporte arma las filas y
 * el gráfico solo las dibuja. La última columna es la bonificación
 * (marcas) o la variación (vendedores), según `end` del gráfico.
 */
export interface ReachRow {
  /** Clave para navegar; `null` = fila agregada ("Otras k marcas"), sin clic. */
  id: number | null;
  name: string;
  /** Medida principal (barra gruesa), relativa a la mayor de las filas visibles. */
  value: number;
  valueText: string;
  /** "{share} %" junto al valor. */
  shareText: string;
  /** Medida secundaria (barra delgada); `null` = solo `secondaryText`, sin barra. */
  secondary: number | null;
  secondaryText: string;
  /** Alcance de la promoción; `null` = "Sin bonificación"; fila agregada: vacío. */
  bonus?: { count: string; percent: number; percentText: string } | null;
  /** Variación en % (`ui-delta`); `null` = "—". */
  delta?: number | null;
  /** Chip junto al nombre (p. ej. el canal del vendedor). */
  tag?: ReachTag | null;
  /** Ícono `warning` en tono de aviso junto al nombre (p. ej. vendedor en alerta). */
  flag?: boolean;
}

/** Chip de color: texto en `color` sobre su `mix` % (md 106 §5). */
export interface ReachTag {
  label: string;
  color: string;
  mix: number;
}

export interface ReachInsight {
  icon: string;
  name: string;
  text: string;
  /** Ícono en `--tone-warn` (p. ej. "Mayor caída"). */
  warn?: boolean;
}
