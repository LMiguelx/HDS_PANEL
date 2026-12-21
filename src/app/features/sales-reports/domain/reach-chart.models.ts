/**
 * Filas del gráfico "Venta vs alcance" (md 105 §6.3, §8). Genéricas para
 * reutilizarlo en otros reportes por grupo (marca, línea, vendedor…): el
 * reporte arma las filas y el gráfico solo las dibuja.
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
  bonus: { count: string; percent: number; percentText: string } | null;
}

export interface ReachInsight {
  icon: string;
  name: string;
  text: string;
}
