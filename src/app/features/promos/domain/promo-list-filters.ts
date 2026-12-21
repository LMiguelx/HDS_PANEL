import { Params } from '@angular/router';
import { PromoBenefitType, PromoListFilters, PromoListStatus } from '../promo';
import { PromoCounts } from '../promo.types';
import { PromoLandingView } from './promo-saved';

/**
 * Vistas rápidas y filtros del listado de promociones — md 107 §6.2 y §6.3.
 * Todo puro: la página solo junta signals y pinta.
 */

// ---- Vistas rápidas (§6.2) ----

export type PromoView = 'vigentes' | 'vencen' | 'borradores' | 'destacadas' | 'vencidas' | 'todas';

export interface PromoViewDef {
  value: PromoView;
  label: string;
  icon: string;
  count: keyof PromoCounts;
  status: PromoListStatus | null;
  featured: boolean;
}

export const DEFAULT_PROMO_VIEW: PromoView = 'vigentes';

export const PROMO_VIEWS: readonly PromoViewDef[] = [
  {
    value: 'vigentes',
    label: 'Vigentes',
    icon: 'check_circle',
    count: 'current',
    status: 'CURRENT',
    featured: false,
  },
  {
    value: 'vencen',
    label: 'Vencen en 7 días',
    icon: 'schedule',
    count: 'expiringSoon',
    status: 'EXPIRING',
    featured: false,
  },
  {
    value: 'borradores',
    label: 'Borradores',
    icon: 'edit_note',
    count: 'drafts',
    status: 'DRAFT',
    featured: false,
  },
  {
    value: 'destacadas',
    label: 'Destacadas',
    icon: 'star',
    count: 'featured',
    status: 'CURRENT',
    featured: true,
  },
  {
    value: 'vencidas',
    label: 'Vencidas',
    icon: 'history',
    count: 'expired',
    status: 'EXPIRED',
    featured: false,
  },
  { value: 'todas', label: 'Todas', icon: 'apps', count: 'total', status: null, featured: false },
];

export function viewDef(view: PromoView): PromoViewDef {
  return PROMO_VIEWS.find((v) => v.value === view) ?? PROMO_VIEWS[0];
}

/** "Vencen en {expiringDays} días" con el número que manda el backend. */
export function viewLabel(def: PromoViewDef, counts: PromoCounts | null): string {
  return def.value === 'vencen' && counts ? `Vencen en ${counts.expiringDays} días` : def.label;
}

/** Vista del regreso del asistente (md 107 §5). */
export function viewFromLanding(v: PromoLandingView): PromoView {
  return v === 'CURRENT' ? 'vigentes' : v === 'DRAFT' ? 'borradores' : 'todas';
}

/**
 * Vacío de una vista sin filtros — md 107 §8. Vigentes, Vencen y Borradores
 * llevan el texto del md; Destacadas y Vencidas siguen el mismo patrón.
 */
export function emptyViewState(view: PromoView): { title: string; icon: string; action: boolean } {
  switch (view) {
    case 'vigentes':
      return { title: 'No hay promociones vigentes hoy', icon: 'check_circle', action: true };
    case 'vencen':
      return { title: 'Ninguna promoción vence esta semana', icon: 'schedule', action: false };
    case 'borradores':
      return { title: 'No hay borradores', icon: 'edit_note', action: false };
    case 'destacadas':
      return { title: 'No hay promociones destacadas', icon: 'star', action: false };
    case 'vencidas':
      return { title: 'No hay promociones vencidas', icon: 'history', action: false };
    default:
      return { title: 'Todavía no hay promociones', icon: 'sell', action: true };
  }
}

// ---- Filtros (§6.3) ----

export interface PromoFilterState {
  view: PromoView;
  name: string;
  brandId: number | null;
  channelId: number | null;
  salespersonId: number | null;
  segmentId: number | null;
  /** El nombre del segmento viaja en la URL para pintar el chip al volver. */
  segmentName: string;
  benefitType: PromoBenefitType | null;
  repeats: boolean;
}

export const EMPTY_PROMO_FILTERS: PromoFilterState = {
  view: DEFAULT_PROMO_VIEW,
  name: '',
  brandId: null,
  channelId: null,
  salespersonId: null,
  segmentId: null,
  segmentName: '',
  benefitType: null,
  repeats: false,
};

export const BENEFIT_TYPE_OPTIONS: { value: PromoBenefitType; label: string }[] = [
  { value: 'FREE_PRODUCT', label: 'Producto gratis' },
  { value: 'DISCOUNT_PERCENT', label: '% descuento' },
  { value: 'DISCOUNT_AMOUNT', label: 'S/ descuento' },
];

/** Algún filtro activo (la vista no cuenta). */
export function hasActiveFilters(f: PromoFilterState): boolean {
  return !!(
    f.name.trim() ||
    f.brandId !== null ||
    f.channelId !== null ||
    f.salespersonId !== null ||
    f.segmentId !== null ||
    f.benefitType !== null ||
    f.repeats
  );
}

/** Quita todos los filtros, pero no la vista. */
export function clearFilters(f: PromoFilterState): PromoFilterState {
  return { ...EMPTY_PROMO_FILTERS, view: f.view };
}

/** Parámetros de GET /promos: la vista da `status` (y `featured`), cada filtro el suyo. */
export function toListFilters(f: PromoFilterState): PromoListFilters {
  const v = viewDef(f.view);
  return {
    status: v.status ?? undefined,
    featured: v.featured || undefined,
    name: f.name.trim() || undefined,
    brandId: f.brandId ?? undefined,
    channelId: f.channelId ?? undefined,
    salespersonId: f.salespersonId ?? undefined,
    segmentId: f.segmentId ?? undefined,
    benefitType: f.benefitType ?? undefined,
    repeats: f.repeats || undefined,
  };
}

// ---- Chips de filtros activos ----

export type PromoFilterKey =
  'name' | 'brandId' | 'channelId' | 'salespersonId' | 'segmentId' | 'benefitType' | 'repeats';

export interface PromoFilterChip {
  key: PromoFilterKey;
  label: string;
}

/** Textos ya resueltos de lo elegido (los ids no se muestran). */
export interface PromoFilterLabels {
  brand: string;
  channel: string;
  salesperson: string;
}

export function filterChips(f: PromoFilterState, l: PromoFilterLabels): PromoFilterChip[] {
  const chips: PromoFilterChip[] = [];
  if (f.name.trim()) chips.push({ key: 'name', label: `Buscar: ${f.name.trim()}` });
  if (f.brandId !== null) chips.push({ key: 'brandId', label: `Marca: ${l.brand}` });
  if (f.channelId !== null) chips.push({ key: 'channelId', label: `Canal: ${l.channel}` });
  if (f.salespersonId !== null) {
    chips.push({ key: 'salespersonId', label: `Vendedor: ${l.salesperson}` });
  }
  if (f.segmentId !== null) chips.push({ key: 'segmentId', label: `Segmento: ${f.segmentName}` });
  if (f.benefitType !== null) {
    const b = BENEFIT_TYPE_OPTIONS.find((o) => o.value === f.benefitType);
    chips.push({ key: 'benefitType', label: `Premio: ${b?.label ?? f.benefitType}` });
  }
  if (f.repeats) chips.push({ key: 'repeats', label: 'Se repite' });
  return chips;
}

export function removeFilter(f: PromoFilterState, key: PromoFilterKey): PromoFilterState {
  switch (key) {
    case 'name':
      return { ...f, name: '' };
    case 'segmentId':
      return { ...f, segmentId: null, segmentName: '' };
    case 'repeats':
      return { ...f, repeats: false };
    default:
      return { ...f, [key]: null };
  }
}

// ---- URL (query params) ----

const VIEW_VALUES = PROMO_VIEWS.map((v) => v.value) as string[];
const BENEFIT_VALUES = BENEFIT_TYPE_OPTIONS.map((o) => o.value) as string[];

const idOrNull = (v: unknown): number | null => {
  const n = Number(v);
  return v != null && v !== '' && Number.isInteger(n) && n > 0 ? n : null;
};
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** `?vista=borradores&q=rinti&marca=3&canal=1&vendedor=77&segmento=5&segmentoNombre=…&premio=FREE_PRODUCT&repite=1`. */
export function filtersFromParams(p: Params): PromoFilterState {
  const view = text(p['vista']);
  const benefit = text(p['premio']);
  const segmentId = idOrNull(p['segmento']);
  return {
    view: VIEW_VALUES.includes(view) ? (view as PromoView) : DEFAULT_PROMO_VIEW,
    name: text(p['q']),
    brandId: idOrNull(p['marca']),
    channelId: idOrNull(p['canal']),
    salespersonId: idOrNull(p['vendedor']),
    segmentId,
    segmentName: segmentId === null ? '' : text(p['segmentoNombre']),
    benefitType: BENEFIT_VALUES.includes(benefit) ? (benefit as PromoBenefitType) : null,
    repeats: p['repite'] === '1' || p['repite'] === 'true',
  };
}

/** Valores por defecto en `null` (se quitan de la URL con `queryParamsHandling: 'merge'`). */
export function filtersToParams(f: PromoFilterState): Params {
  return {
    vista: f.view === DEFAULT_PROMO_VIEW ? null : f.view,
    q: f.name.trim() || null,
    marca: f.brandId,
    canal: f.channelId,
    vendedor: f.salespersonId,
    segmento: f.segmentId,
    segmentoNombre: f.segmentId === null ? null : f.segmentName || null,
    premio: f.benefitType,
    repite: f.repeats ? 1 : null,
  };
}
