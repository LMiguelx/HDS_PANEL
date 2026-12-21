import { Params } from '@angular/router';
import { formatSoles } from '../../../shared/pipes/money';
import { ExportTable } from '../../../shared/utils/export/export.models';
import { formatDecimal, formatInt, formatPct } from '../../../shared/utils/number-format';
import {
  SalespersonBrandReport,
  SalespersonBrandRow,
  SalespersonPerformanceRow,
} from './salesperson-performance.models';

/**
 * Panel del vendedor (md 106 §6.6): resultado de las visitas, pedidos por
 * origen, venta por marca contra su canal, enlace a Pedidos y Excel de marcas.
 */

// ---- Visitas y origen ----

export interface PanelChip {
  label: string;
  value: string;
  /** Punto de color (serie de la barra de visitas); `null` = sin punto. */
  dot: string | null;
  muted?: boolean;
}

/** "● Con pedido 40", "● No compró 8", "● Cerrado 4", "Sin visitar 8", "Efectividad 78.4 %". */
export function visitChips(r: SalespersonPerformanceRow): PanelChip[] {
  const v = r.visits;
  return [
    { label: 'Con pedido', value: formatInt(v.withOrder), dot: 'var(--chart-series-4)' },
    { label: 'No compró', value: formatInt(v.noPurchase), dot: 'var(--chart-series-3)' },
    { label: 'Cerrado', value: formatInt(v.closed), dot: 'var(--chart-other)' },
    { label: 'Sin visitar', value: formatInt(v.planned - v.visited), dot: null, muted: true },
    { label: 'Efectividad', value: formatPct(v.effectiveness), dot: null },
  ];
}

/** Campo, Televentas y Mostrador: solo los mayores que 0. */
export function originChips(r: SalespersonPerformanceRow): PanelChip[] {
  return [
    { label: 'Campo', n: r.fieldOrders },
    { label: 'Televentas', n: r.telesalesOrders },
    { label: 'Mostrador', n: r.counterOrders },
  ]
    .filter((o) => o.n > 0)
    .map((o) => ({ label: o.label, value: formatInt(o.n), dot: null }));
}

// ---- Venta por marca ----

export interface BrandMixRow {
  brandId: number;
  name: string;
  orders: string;
  net: string;
  /** No la vendió (`orders` = 0): nombre en muted. */
  unsold: boolean;
  /** Ancho de su barra y posición de la marca del equipo, en % de la escala. */
  bar: number;
  marker: number;
  shareText: string;
  title: string;
  diffText: string;
  trend: 'up' | 'down' | 'flat';
}

/** "equipo minorista" (canal en minúscula); sin canal, solo "equipo". */
export function teamChannelText(r: Pick<SalespersonBrandReport, 'salesChannelName'>): string {
  return r.salesChannelName ? `equipo ${r.salesChannelName.toLowerCase()}` : 'equipo';
}

function diffTrend(d: number): BrandMixRow['trend'] {
  return d > 0.5 ? 'up' : d < -0.5 ? 'down' : 'flat';
}

/** "+3.2 pts" / "-1.4 pts" / "0.0 pts". */
export function pointsText(d: number): string {
  return `${d > 0 ? '+' : ''}${formatDecimal(d)} pts`;
}

/**
 * Filas de la tabla de marcas (el backend ya las manda de mayor a menor
 * venta). Escala: la mayor entre su % y el % del equipo de todas las marcas.
 */
export function brandMixRows(r: SalespersonBrandReport): BrandMixRow[] {
  const max = Math.max(0, ...r.brands.flatMap((b) => [b.share, b.teamShare]));
  const scale = (n: number) => (max > 0 ? (n / max) * 100 : 0);
  return r.brands.map((b) => ({
    brandId: b.brandId,
    name: b.brandName,
    orders: formatInt(b.orders),
    net: formatSoles(b.netAmount),
    unsold: b.orders === 0,
    bar: scale(b.share),
    marker: scale(b.teamShare),
    shareText: `${formatPct(b.share)} · ${formatPct(b.teamShare)}`,
    title: `Su venta: ${formatPct(b.share)} · Equipo: ${formatPct(b.teamShare)}`,
    diffText: pointsText(b.shareDifference),
    trend: diffTrend(b.shareDifference),
  }));
}

// ---- Acciones ----

/** Ventas → Pedidos con el vendedor y el rango (mismos nombres que ya lee la lista). */
export function sellerOrdersParams(
  r: Pick<SalespersonPerformanceRow, 'salespersonId' | 'salespersonName'>,
  from: string,
  to: string,
  originCode: string | null,
): Params {
  return {
    salespersonId: r.salespersonId,
    salespersonName: r.salespersonName,
    from,
    to,
    ...(originCode ? { originCode } : {}),
  };
}

const money = (n: number): number => Math.round(n * 100) / 100;
const pct = (n: number | null): number | null => (n === null ? null : Math.round(n * 10) / 10);

/** Excel de la tabla de marcas: `marcas-{código}-{from}_{to}`. */
export function brandsExportTable(
  r: SalespersonBrandReport,
  periodText: string,
): ExportTable<SalespersonBrandRow> {
  const team = teamChannelText(r);
  return {
    title: 'Venta por marca',
    subtitle: `${r.salespersonCode} ${r.salespersonName}`,
    filters: [
      { label: 'Periodo', value: periodText },
      ...(r.salesChannelName ? [{ label: 'Canal', value: r.salesChannelName }] : []),
    ],
    columns: [
      { key: 'brand', header: 'Marca', type: 'text', value: (b) => b.brandName },
      { key: 'orders', header: 'Pedidos', type: 'integer', value: (b) => b.orders },
      { key: 'units', header: 'Unidades', type: 'integer', value: (b) => b.units },
      { key: 'net', header: 'Venta', type: 'money', value: (b) => money(b.netAmount), bold: true },
      { key: 'share', header: '% de su venta', type: 'weight', value: (b) => pct(b.share) },
      { key: 'team', header: `% ${team}`, type: 'weight', value: (b) => pct(b.teamShare) },
      { key: 'diff', header: 'Dif. (pts)', type: 'weight', value: (b) => pct(b.shareDifference) },
      {
        key: 'prev',
        header: 'Venta anterior',
        type: 'money',
        value: (b) => money(b.previousNetAmount),
      },
      { key: 'change', header: 'Variación %', type: 'weight', value: (b) => pct(b.netChange) },
    ],
    rows: r.brands,
    totals: { orders: r.orders, net: money(r.netAmount) },
    totalsLabel: 'Total',
    fileName: `marcas-${r.salespersonCode}-${r.from}_${r.to}`,
    sheetName: 'Marcas',
  };
}
