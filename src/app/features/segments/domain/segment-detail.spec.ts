import { describe, expect, it } from 'vitest';
import { SegmentHistory, SegmentView } from '../segment.models';
import {
  historyFileTip,
  historyMethodText,
  historyNumbers,
  memberSourceText,
  promoRangeText,
  promoStatusTone,
  segmentDetailMeta,
  segmentStats,
} from './segment-detail';

const seg = (o: Partial<SegmentView> = {}): SegmentView => ({
  segmentId: 1,
  code: 'SEG-1',
  name: 'Rinti',
  active: true,
  memberCount: 5267,
  createdAt: '2026-12-01T10:00:00',
  inactiveMembers: 12,
  currentPromoCount: 2,
  promoCount: 3,
  lastLoadAt: null,
  lastLoadMethod: null,
  createdByName: 'Ana Torres',
  deletable: false,
  ...o,
});

const hist = (o: Partial<SegmentHistory> = {}): SegmentHistory => ({
  historyId: 1,
  createdAt: '2026-12-12T17:40:00',
  method: 'FILE',
  mode: 'ADD',
  fileName: 'rinti_dic.csv',
  userName: 'Supervisor',
  added: 5266,
  removed: 0,
  notFound: 38,
  inactive: 1,
  invalid: 2,
  duplicates: 3,
  padded: 5356,
  ...o,
});

describe('segment-detail', () => {
  it('meta con y sin creador', () => {
    expect(segmentDetailMeta(seg())).toBe('Creado el 01/12/2026 por Ana Torres · Activo');
    expect(segmentDetailMeta(seg({ createdByName: null, active: false }))).toBe(
      'Creado el 01/12/2026 · Archivado',
    );
  });

  it('métricas', () => {
    expect(segmentStats(seg()).map((s) => s.value)).toEqual(['5,267', '5,255', '12', '2']);
  });

  it('cómo entró', () => {
    expect(memberSourceText('MANUAL')).toBe('Archivo o a mano');
    expect(memberSourceText('RULE_ENGINE')).toBe('Regla');
  });

  it('vigencia y tono de la promoción', () => {
    expect(promoRangeText({ startDate: '2026-12-12', endDate: '2026-12-31' })).toBe(
      '12/12/26 – 31/12/26',
    );
    expect(promoRangeText({ startDate: '2026-12-12', endDate: null })).toBe('Sin fecha de fin');
    expect(promoStatusTone('CURRENT')).toBe('ok');
    expect(promoStatusTone('EXPIRED')).toBe('muted');
  });

  it('historial: cómo y números', () => {
    expect(historyMethodText(hist())).toBe('Archivo · rinti_dic.csv · Agregar');
    expect(historyMethodText(hist({ fileName: null, mode: 'REPLACE' }))).toBe(
      'Archivo · Reemplazar',
    );
    expect(historyMethodText(hist({ method: 'MANUAL' }))).toBe('A mano');
    expect(historyNumbers(hist({ method: 'CREATED' }))).toEqual({
      added: '—',
      removed: '—',
      notFound: '—',
    });
    expect(historyNumbers(hist({ method: 'MANUAL', added: 1 })).notFound).toBe('—');
    expect(historyNumbers(hist()).added).toBe('5,266');
    expect(historyFileTip(hist())).toBe(
      '1 dados de baja · 3 repetidos · 2 inválidos · 5,356 sin ceros reconocidos',
    );
    expect(historyFileTip(hist({ method: 'MANUAL' }))).toBe('');
  });
});
