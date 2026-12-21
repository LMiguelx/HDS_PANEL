import { describe, expect, it } from 'vitest';
import { SegmentView } from '../segment.models';
import {
  DEFAULT_SEGMENT_FILTERS,
  emptyDeletableCount,
  filterSegments,
  hasSegmentFilters,
  lastLoadText,
  segmentFiltersFromParams,
  segmentFiltersToParams,
  segmentsMetaText,
  usageCell,
} from './segment-list';

const seg = (id: number, o: Partial<SegmentView> = {}): SegmentView => ({
  segmentId: id,
  code: 'SEG-' + id,
  name: 'Segmento ' + id,
  active: true,
  memberCount: 10,
  createdAt: '2026-12-01T10:00:00',
  inactiveMembers: 0,
  currentPromoCount: 0,
  promoCount: 0,
  lastLoadAt: null,
  lastLoadMethod: null,
  createdByName: null,
  deletable: true,
  ...o,
});

const LIST = [
  seg(1, { name: 'RINTI PRIMERA COMPRA', currentPromoCount: 2, promoCount: 3, deletable: false }),
  seg(2, { memberCount: 0 }),
  seg(3, { active: false, promoCount: 1, deletable: false }),
  seg(4, { memberCount: 0, promoCount: 1, deletable: false }),
];

describe('segment-list', () => {
  it('estado y uso', () => {
    const ids = (f: Partial<typeof DEFAULT_SEGMENT_FILTERS>) =>
      filterSegments(LIST, { ...DEFAULT_SEGMENT_FILTERS, ...f }).map((s) => s.segmentId);
    expect(ids({})).toEqual([1, 2, 4]);
    expect(ids({ state: 'archived' })).toEqual([3]);
    expect(ids({ state: 'all', use: 'current' })).toEqual([1]);
    expect(ids({ state: 'all', use: 'unused' })).toEqual([2]);
    expect(ids({ use: 'empty' })).toEqual([2, 4]);
  });

  it('buscador por nombre o código, sin tildes ni mayúsculas', () => {
    const f = { ...DEFAULT_SEGMENT_FILTERS, q: 'primerá' };
    expect(filterSegments(LIST, f).map((s) => s.segmentId)).toEqual([1]);
    expect(filterSegments(LIST, { ...f, q: 'seg-4' }).map((s) => s.segmentId)).toEqual([4]);
    expect(hasSegmentFilters(DEFAULT_SEGMENT_FILTERS)).toBe(false);
    expect(hasSegmentFilters(f)).toBe(true);
  });

  it('aviso de vacíos solo con activos vacíos y eliminables', () => {
    expect(emptyDeletableCount(LIST)).toBe(1);
  });

  it('textos de cabecera y celdas', () => {
    expect(segmentsMetaText(LIST)).toBe(
      '3 activos · 1 archivados · listas de clientes para dirigir promociones',
    );
    expect(usageCell(LIST[0])).toEqual({ chip: '2 vigentes', meta: '' });
    expect(usageCell(seg(9, { currentPromoCount: 1, promoCount: 1 })).chip).toBe('1 vigente');
    expect(usageCell(LIST[2])).toEqual({ chip: null, meta: '1 no vigente' });
    expect(usageCell(LIST[1])).toEqual({ chip: null, meta: 'Sin promociones' });
    expect(lastLoadText({ lastLoadAt: null, lastLoadMethod: null })).toBe('—');
    expect(lastLoadText({ lastLoadAt: '2026-12-20T09:15:00', lastLoadMethod: 'FILE' })).toBe(
      '20/12/2026 · archivo',
    );
    expect(lastLoadText({ lastLoadAt: '2026-12-20T09:15:00', lastLoadMethod: 'MANUAL' })).toBe(
      '20/12/2026 · a mano',
    );
  });

  it('ida y vuelta por la URL', () => {
    const f = { q: 'rinti', state: 'archived' as const, use: 'empty' as const };
    expect(segmentFiltersFromParams(segmentFiltersToParams(f))).toEqual(f);
    expect(segmentFiltersToParams(DEFAULT_SEGMENT_FILTERS)).toEqual({
      q: null,
      estado: null,
      uso: null,
    });
    expect(segmentFiltersFromParams({ estado: 'x', uso: 'y' })).toEqual(DEFAULT_SEGMENT_FILTERS);
  });
});
