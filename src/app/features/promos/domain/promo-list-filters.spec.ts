import { describe, expect, it } from 'vitest';
import {
  EMPTY_PROMO_FILTERS,
  PROMO_VIEWS,
  PromoFilterState,
  clearFilters,
  filterChips,
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  removeFilter,
  toListFilters,
  viewFromLanding,
  viewLabel,
} from './promo-list-filters';

const full: PromoFilterState = {
  view: 'borradores',
  name: ' rinti ',
  brandId: 3,
  channelId: 1,
  salespersonId: 77,
  segmentId: 5,
  segmentName: 'RINTI PRIMERA',
  benefitType: 'FREE_PRODUCT',
  repeats: true,
};

describe('promo-list-filters', () => {
  it('Destacadas pide vigentes destacadas; Todas no manda estado', () => {
    expect(toListFilters({ ...EMPTY_PROMO_FILTERS, view: 'destacadas' })).toMatchObject({
      status: 'CURRENT',
      featured: true,
    });
    const all = toListFilters({ ...EMPTY_PROMO_FILTERS, view: 'todas' });
    expect(all.status).toBeUndefined();
    expect(all.featured).toBeUndefined();
  });

  it('arma los parámetros de GET /promos con cada filtro', () => {
    expect(toListFilters(full)).toEqual({
      status: 'DRAFT',
      featured: undefined,
      name: 'rinti',
      brandId: 3,
      channelId: 1,
      salespersonId: 77,
      segmentId: 5,
      benefitType: 'FREE_PRODUCT',
      repeats: true,
    });
  });

  it('Limpiar filtros conserva la vista', () => {
    expect(hasActiveFilters(full)).toBe(true);
    const cleared = clearFilters(full);
    expect(cleared.view).toBe('borradores');
    expect(hasActiveFilters(cleared)).toBe(false);
  });

  it('chips con textos y quitar uno a uno', () => {
    const chips = filterChips(full, {
      brand: 'Rinti',
      channel: 'Minorista',
      salesperson: '301 DAVILA',
    });
    expect(chips.map((c) => c.label)).toEqual([
      'Buscar: rinti',
      'Marca: Rinti',
      'Canal: Minorista',
      'Vendedor: 301 DAVILA',
      'Segmento: RINTI PRIMERA',
      'Premio: Producto gratis',
      'Se repite',
    ]);
    const noSeg = removeFilter(full, 'segmentId');
    expect(noSeg.segmentId).toBeNull();
    expect(noSeg.segmentName).toBe('');
    expect(removeFilter(full, 'repeats').repeats).toBe(false);
    expect(removeFilter(full, 'brandId').brandId).toBeNull();
  });

  it('ida y vuelta por la URL', () => {
    const params = filtersToParams(full);
    expect(params['repite']).toBe(1);
    const back = filtersFromParams(
      Object.fromEntries(
        Object.entries(params).map(([k, v]) => [k, v === null ? undefined : String(v)]),
      ),
    );
    expect(back).toEqual({ ...full, name: 'rinti' });
  });

  it('valores por defecto se quitan de la URL y lo inválido cae al default', () => {
    expect(Object.values(filtersToParams(EMPTY_PROMO_FILTERS)).every((v) => v === null)).toBe(true);
    expect(filtersFromParams({ vista: 'x', marca: 'abc', premio: 'NADA' })).toEqual(
      EMPTY_PROMO_FILTERS,
    );
  });

  it('etiqueta de "Vencen" usa los días del backend y el regreso del asistente elige la vista', () => {
    const vencen = PROMO_VIEWS.find((v) => v.value === 'vencen')!;
    expect(viewLabel(vencen, null)).toBe('Vencen en 7 días');
    expect(
      viewLabel(vencen, {
        current: 1,
        expiringSoon: 0,
        expiringDays: 10,
        drafts: 0,
        overdueDrafts: 0,
        featured: 0,
        scheduled: 0,
        expired: 0,
        total: 1,
      }),
    ).toBe('Vencen en 10 días');
    expect(viewFromLanding('CURRENT')).toBe('vigentes');
    expect(viewFromLanding('DRAFT')).toBe('borradores');
    expect(viewFromLanding('ALL')).toBe('todas');
  });
});

describe('emptyViewState', () => {
  it('textos del md para vigentes, vencen y borradores', async () => {
    const { emptyViewState } = await import('./promo-list-filters');
    expect(emptyViewState('vigentes')).toMatchObject({
      title: 'No hay promociones vigentes hoy',
      action: true,
    });
    expect(emptyViewState('vencen').title).toBe('Ninguna promoción vence esta semana');
    expect(emptyViewState('borradores')).toMatchObject({
      title: 'No hay borradores',
      action: false,
    });
  });
});
