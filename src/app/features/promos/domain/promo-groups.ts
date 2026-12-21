import { PromoSummary } from '../promo.types';
import { isNearEnd } from './promo-validity';

/**
 * Grupos por marca del listado — md 107 §6.4. El agrupado se hace en el
 * panel sobre todas las filas de la vista (hasta 500).
 */
export interface PromoBrandGroup {
  /** Texto de la marca; también es la clave del grupo. */
  key: string;
  rows: PromoSummary[];
  /** Vigentes que vencen en 7 días o menos. */
  expiringSoon: number;
  featured: number;
}

export const MULTI_BRAND = 'Varias marcas';
export const NO_BRAND = 'Sin marca';

export function brandGroupKey(p: Pick<PromoSummary, 'brandName'>): string {
  return p.brandName?.trim() || NO_BRAND;
}

/** Alfabético, con "Varias marcas" y luego "Sin marca" al final. */
function rank(key: string): number {
  return key === MULTI_BRAND ? 1 : key === NO_BRAND ? 2 : 0;
}

/** Dentro de cada grupo se respeta el orden que trae el backend. */
export function groupByBrand(rows: PromoSummary[], today: string): PromoBrandGroup[] {
  const byKey = new Map<string, PromoSummary[]>();
  for (const p of rows) {
    const key = brandGroupKey(p);
    const list = byKey.get(key);
    if (list) list.push(p);
    else byKey.set(key, [p]);
  }
  return [...byKey.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'es', { sensitivity: 'base' }))
    .map(([key, list]) => ({
      key,
      rows: list,
      expiringSoon: list.filter((p) => isNearEnd(p, today)).length,
      featured: list.filter((p) => p.featured).length,
    }));
}

/** Pills de la fila de grupo: "3 promociones", "1 vence esta semana", "2 destacadas". */
export function groupPills(g: PromoBrandGroup): { text: string; warn: boolean }[] {
  const n = g.rows.length;
  const pills = [{ text: `${n} ${n === 1 ? 'promoción' : 'promociones'}`, warn: false }];
  if (g.expiringSoon > 0) {
    const k = g.expiringSoon;
    pills.push({ text: `${k} ${k === 1 ? 'vence' : 'vencen'} esta semana`, warn: true });
  }
  if (g.featured > 0) {
    const d = g.featured;
    pills.push({ text: `${d} ${d === 1 ? 'destacada' : 'destacadas'}`, warn: false });
  }
  return pills;
}

/** Chip de alcance de la fila (md 107 §6.5). */
export function reachChip(p: Pick<PromoSummary, 'salespersonCount' | 'customerReachText'>): {
  icon: string;
  text: string;
  kind: 'salespeople' | 'segment' | 'customers';
} | null {
  const n = p.salespersonCount ?? 0;
  if (n > 0)
    return {
      icon: 'badge',
      text: `${n} ${n === 1 ? 'vendedor' : 'vendedores'}`,
      kind: 'salespeople',
    };
  const text = p.customerReachText?.trim();
  if (!text) return null;
  const isSegment = text.startsWith('Segmento') || text.includes('segmentos');
  return { icon: isSegment ? 'groups' : '', text, kind: isSegment ? 'segment' : 'customers' };
}
