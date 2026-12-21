import { SalespersonTarget } from '../promo.types';
import { matchesSearch } from '../../../shared/utils/search-text';

/**
 * Vendedores de una promoción — md 107 §7. Lista vacía = todos los
 * vendedores de los canales de la promoción (también los que entren después).
 */

export type SalespersonMode = 'all' | 'some';

/** "301 DAVILA": código y primera palabra del nombre (chips y resúmenes). */
export function salespersonShort(v: Pick<SalespersonTarget, 'code' | 'name'>): string {
  const first = (v.name ?? '').trim().split(/\s+/)[0] ?? '';
  return `${v.code} ${first}`.trim();
}

/** Buscador local del paso 4: código o nombre, sin tildes ni mayúsculas. */
export function filterSalespeople(list: SalespersonTarget[], q: string): SalespersonTarget[] {
  const query = q.trim();
  return query ? list.filter((v) => matchesSearch(`${v.code} ${v.name}`, query)) : list;
}

/**
 * Deja solo los elegidos que siguen en la lista de elegibles. Devuelve los
 * nombres cortos de los que se quitaron, con `known` para los que ya no
 * aparecen en ninguna lista.
 */
export function reconcileSelection(
  selected: number[],
  eligible: SalespersonTarget[],
  known: ReadonlyMap<number, SalespersonTarget>,
): { kept: number[]; removed: string[] } {
  const ok = new Set(eligible.map((v) => v.userId));
  const kept = selected.filter((id) => ok.has(id));
  const removed = selected
    .filter((id) => !ok.has(id))
    .map((id) => {
      const v = known.get(id);
      return v ? salespersonShort(v) : `Vendedor ${id}`;
    });
  return { kept, removed };
}

/** "{nombres} ya no se pueden elegir (inactivos o de otro canal) y se quitaron." */
export function removedNotice(names: string[]): string {
  return names.length
    ? `${names.join(', ')} ya no se pueden elegir (inactivos o de otro canal) y se quitaron.`
    : '';
}

/** Vendedores de otros canales: cantidad y nombres de esos canales. */
export function otherChannels(
  all: SalespersonTarget[],
  eligible: SalespersonTarget[],
): { count: number; channels: string[] } {
  const ok = new Set(eligible.map((v) => v.userId));
  const others = all.filter((v) => !ok.has(v.userId));
  const channels = [
    ...new Set(others.map((v) => v.salesChannelName).filter((n): n is string => !!n)),
  ];
  return { count: others.length, channels };
}

/** "{m} vendedores de otros canales ({nombres}) no se pueden elegir". */
export function otherChannelsText(o: { count: number; channels: string[] }): string {
  if (!o.count) return '';
  const names = o.channels.length ? ` (${o.channels.join(', ')})` : '';
  const noun = o.count === 1 ? 'vendedor' : 'vendedores';
  return `${o.count} ${noun} de otros canales${names} no se pueden elegir`;
}

/** Paso 5 (§7.3): "todos los del canal" o la lista corta; más de 5 → "… y {n} más". */
export function salespeopleSummary(list: Pick<SalespersonTarget, 'code' | 'name'>[]): {
  text: string;
  full: string;
} {
  if (!list.length) return { text: 'Vendedores: todos los del canal', full: '' };
  const names = list.map(salespersonShort);
  if (names.length <= 5) return { text: `Vendedores: ${names.join(', ')}`, full: '' };
  return {
    text: `Vendedores: ${names.slice(0, 5).join(', ')} … y ${names.length - 5} más`,
    full: names.join(', '),
  };
}
