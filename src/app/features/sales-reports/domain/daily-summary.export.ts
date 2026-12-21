import { dateText, hhmm } from '../../../shared/utils/date';
import { ExportColumn, ExportTable } from '../../../shared/utils/export/export.models';
import { percentChange } from '../../../shared/utils/number-format';
import { BrandSort, brandTotals, brandVariation, sortBrandRows } from './daily-summary.format';
import { BrandDailySalesRow, DailySalesReport, DailySalesTotals } from './daily-summary.models';

/** Exportar del Resumen del día (md 105 §6.5): un Excel con hojas "Resumen" y "Marcas". */

/** Montos a 2 decimales y porcentajes a 1, como número (no texto). */
const money = (n: number): number => Math.round(n * 100) / 100;
const pct = (n: number | null): number | null => (n === null ? null : Math.round(n * 10) / 10);

/** `resumen-del-dia-2026-12-19` (la extensión la pone el exportador). */
export function summaryFileName(date: string): string {
  return `resumen-del-dia-${date}`;
}

interface SummaryRow {
  period: string;
  date: string;
  until: string;
  totals: DailySalesTotals;
  cancelled: number | null;
  unattributed: number | null;
}

const SUMMARY_COLUMNS: ExportColumn<SummaryRow>[] = [
  { key: 'period', header: 'Periodo', type: 'text', value: (r) => r.period },
  { key: 'date', header: 'Fecha', type: 'text', value: (r) => r.date },
  { key: 'until', header: 'Hasta', type: 'text', value: (r) => r.until },
  { key: 'orders', header: 'Pedidos', type: 'integer', value: (r) => r.totals.orders },
  { key: 'gross', header: 'Venta bruta', type: 'money', value: (r) => money(r.totals.grossAmount) },
  {
    key: 'discount',
    header: 'Descuento',
    type: 'money',
    value: (r) => money(r.totals.discountAmount),
  },
  {
    key: 'net',
    header: 'Venta neta',
    type: 'money',
    value: (r) => money(r.totals.netAmount),
    bold: true,
  },
  {
    key: 'bonusOrders',
    header: 'Pedidos con bonificación',
    type: 'integer',
    value: (r) => r.totals.bonusOrders,
  },
  {
    key: 'bonusPct',
    header: '% con bonificación',
    type: 'weight',
    value: (r) => pct(r.totals.bonusOrdersPercentage),
  },
  { key: 'cancelled', header: 'Anulados', type: 'integer', value: (r) => r.cancelled },
  {
    key: 'unattributed',
    header: 'Unid. bonif. sin promoción',
    type: 'integer',
    value: (r) => r.unattributed,
  },
];

/** Hoja "Resumen": el día y su comparación, con los 5 KPIs, anulados y unidades sin promoción. */
export function summarySheet(r: DailySalesReport): ExportTable<SummaryRow> {
  const until = r.comparedUntil ? `hasta las ${hhmm(r.comparedUntil)}` : '(día completo)';
  return {
    title: 'Resumen del día',
    sheetName: 'Resumen',
    filters: [
      { label: 'Fecha', value: dateText(r.date) },
      { label: 'Comparado con', value: `${dateText(r.comparisonDate)} ${until}`.trim() },
      { label: 'Montos', value: 'sin anulados' },
    ],
    columns: SUMMARY_COLUMNS,
    rows: [
      {
        period: 'Día',
        date: dateText(r.date),
        until: r.comparedUntil ? hhmm(r.comparedUntil) : '',
        totals: r.current,
        cancelled: r.cancelledOrders,
        unattributed: r.unattributedBonusUnits,
      },
      {
        period: 'Semana anterior',
        date: dateText(r.comparisonDate),
        until: r.comparedUntil ? hhmm(r.comparedUntil) : '',
        totals: r.comparison,
        cancelled: null,
        unattributed: null,
      },
    ],
    fileName: summaryFileName(r.date),
  };
}

const BRAND_COLUMNS_EXPORT: ExportColumn<BrandDailySalesRow>[] = [
  { key: 'brand', header: 'Marca', type: 'text', value: (b) => b.brandName },
  { key: 'orders', header: 'Pedidos', type: 'integer', value: (b) => b.orders },
  { key: 'units', header: 'Unid. vendidas', type: 'quantity', value: (b) => b.units },
  { key: 'gross', header: 'Bruto', type: 'money', value: (b) => money(b.grossAmount) },
  { key: 'discount', header: 'Descuento', type: 'money', value: (b) => money(b.discountAmount) },
  { key: 'net', header: 'Neto', type: 'money', value: (b) => money(b.netAmount), bold: true },
  { key: 'share', header: '% venta', type: 'weight', value: (b) => pct(b.share) },
  { key: 'ticket', header: 'Ticket', type: 'money', value: (b) => money(b.averageTicket) },
  { key: 'bonusOrders', header: 'Pedidos c/ bonif.', type: 'integer', value: (b) => b.bonusOrders },
  {
    key: 'bonusPct',
    header: '% pedidos c/ bonif.',
    type: 'weight',
    value: (b) => pct(b.bonusOrdersPercentage),
  },
  { key: 'bonusUnits', header: 'Unid. bonif.', type: 'quantity', value: (b) => b.bonusUnits },
  {
    key: 'variation',
    header: 'vs sem. ant. (%)',
    type: 'weight',
    value: (b) => pct(brandVariation(b)),
  },
];

/** Hoja "Marcas": las columnas del detalle (§6.4) en el orden actual de la tabla, con totales. */
export function brandsSheet(r: DailySalesReport, sort: BrandSort): ExportTable<BrandDailySalesRow> {
  const t = brandTotals(r.brands);
  return {
    title: 'Detalle por marca',
    sheetName: 'Marcas',
    filters: [{ label: 'Fecha', value: dateText(r.date) }],
    columns: BRAND_COLUMNS_EXPORT,
    rows: sortBrandRows(r.brands, sort),
    totalsLabel: 'Total del día',
    totals: {
      orders: r.current.orders,
      units: t.units,
      gross: money(t.grossAmount),
      discount: money(t.discountAmount),
      net: money(t.netAmount),
      share: 100,
      ticket: money(r.current.averageTicket),
      bonusOrders: r.current.bonusOrders,
      bonusPct: r.current.bonusOrdersPercentage,
      bonusUnits: t.bonusUnits,
      variation: pct(percentChange(r.current.netAmount, r.comparison.netAmount)),
    },
    fileName: summaryFileName(r.date),
  };
}
