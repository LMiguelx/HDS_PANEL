import { Params } from '@angular/router';
import { format, parseISO } from 'date-fns';
import { formatInt } from '../../../shared/utils/number-format';
import { matchesSearch } from '../../../shared/utils/search-text';
import { SegmentView } from '../segment.models';

/**
 * Listado de segmentos — md 108 §5. Filtros en el panel, sin volver a pedir;
 * se guardan en la URL para no perderlos al volver del detalle.
 */

export type SegmentStateFilter = 'active' | 'archived' | 'all';
export type SegmentUseFilter = 'all' | 'current' | 'unused' | 'empty';

export interface SegmentFilters {
  q: string;
  state: SegmentStateFilter;
  use: SegmentUseFilter;
}

export const DEFAULT_SEGMENT_FILTERS: SegmentFilters = { q: '', state: 'active', use: 'all' };

export const STATE_OPTIONS: { value: SegmentStateFilter; label: string }[] = [
  { value: 'active', label: 'Activos' },
  { value: 'archived', label: 'Archivados' },
  { value: 'all', label: 'Todos' },
];

export const USE_OPTIONS: { value: SegmentUseFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'current', label: 'En promociones vigentes' },
  { value: 'unused', label: 'Sin usar' },
  { value: 'empty', label: 'Vacíos' },
];

export function filterSegments(list: SegmentView[], f: SegmentFilters): SegmentView[] {
  return list.filter((s) => {
    if (f.state === 'active' && !s.active) return false;
    if (f.state === 'archived' && s.active) return false;
    if (f.use === 'current' && !(s.currentPromoCount > 0)) return false;
    if (f.use === 'unused' && s.promoCount !== 0) return false;
    if (f.use === 'empty' && s.memberCount !== 0) return false;
    return matchesSearch(`${s.name} ${s.code}`, f.q);
  });
}

export function hasSegmentFilters(f: SegmentFilters): boolean {
  return !!f.q.trim() || f.state !== DEFAULT_SEGMENT_FILTERS.state || f.use !== 'all';
}

/** Aviso de vacíos (§5.2): activos, sin clientes y que se pueden eliminar. */
export function emptyDeletableCount(list: SegmentView[]): number {
  return list.filter((s) => s.active && s.memberCount === 0 && s.deletable).length;
}

/** "{a} activos · {r} archivados · listas de clientes para dirigir promociones". */
export function segmentsMetaText(list: SegmentView[]): string {
  const active = list.filter((s) => s.active).length;
  return `${active} activos · ${list.length - active} archivados · listas de clientes para dirigir promociones`;
}

// ---- Celdas (§5.3) ----

export function usageCell(s: SegmentView): { chip: string | null; meta: string } {
  if (s.currentPromoCount > 0) {
    const n = s.currentPromoCount;
    return { chip: `${n} ${n === 1 ? 'vigente' : 'vigentes'}`, meta: '' };
  }
  if (s.promoCount > 0) {
    const n = s.promoCount;
    return { chip: null, meta: `${n} no ${n === 1 ? 'vigente' : 'vigentes'}` };
  }
  return { chip: null, meta: 'Sin promociones' };
}

export function lastLoadText(s: Pick<SegmentView, 'lastLoadAt' | 'lastLoadMethod'>): string {
  if (!s.lastLoadAt) return '—';
  const date = format(parseISO(s.lastLoadAt), 'dd/MM/yyyy');
  if (s.lastLoadMethod === 'FILE') return `${date} · archivo`;
  if (s.lastLoadMethod === 'MANUAL') return `${date} · a mano`;
  return date;
}

export function inactiveMembersText(n: number): string {
  return n > 0 ? `${formatInt(n)} dados de baja` : '';
}

// ---- URL ----

const STATES = STATE_OPTIONS.map((o) => o.value) as string[];
const USES = USE_OPTIONS.map((o) => o.value) as string[];

/** `?q=rinti&estado=archived&uso=empty`. */
export function segmentFiltersFromParams(p: Params): SegmentFilters {
  const state = typeof p['estado'] === 'string' ? p['estado'] : '';
  const use = typeof p['uso'] === 'string' ? p['uso'] : '';
  return {
    q: typeof p['q'] === 'string' ? p['q'] : '',
    state: STATES.includes(state) ? (state as SegmentStateFilter) : DEFAULT_SEGMENT_FILTERS.state,
    use: USES.includes(use) ? (use as SegmentUseFilter) : DEFAULT_SEGMENT_FILTERS.use,
  };
}

/** Valores por defecto en `null` (se quitan de la URL). */
export function segmentFiltersToParams(f: SegmentFilters): Params {
  return {
    q: f.q.trim() || null,
    estado: f.state === DEFAULT_SEGMENT_FILTERS.state ? null : f.state,
    uso: f.use === DEFAULT_SEGMENT_FILTERS.use ? null : f.use,
  };
}
