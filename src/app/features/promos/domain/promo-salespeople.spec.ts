import { describe, expect, it } from 'vitest';
import { SalespersonTarget } from '../promo.types';
import {
  filterSalespeople,
  otherChannels,
  otherChannelsText,
  reconcileSelection,
  removedNotice,
  salespeopleSummary,
  salespersonShort,
} from './promo-salespeople';

const v = (userId: number, code: string, name: string, ch = 'Minorista'): SalespersonTarget => ({
  userId,
  code,
  name,
  salesChannelId: 1,
  salesChannelName: ch,
  active: true,
});
const A = v(1, '301', 'DAVILA MENDOZA EDWARD');
const B = v(2, '303', 'PACO ÑAHUI');
const C = v(3, '316', 'CERVANTES MAQUITO ROSA', 'Mayorista');

describe('promo-salespeople', () => {
  it('nombre corto y buscador sin tildes ni mayúsculas', () => {
    expect(salespersonShort(A)).toBe('301 DAVILA');
    expect(filterSalespeople([A, B], 'ñahui').map((x) => x.userId)).toEqual([2]);
    expect(filterSalespeople([A, B], 'nahui').map((x) => x.userId)).toEqual([2]);
    expect(filterSalespeople([A, B], '301').map((x) => x.userId)).toEqual([1]);
    expect(filterSalespeople([A, B], ' ')).toHaveLength(2);
  });

  it('desmarca los que ya no se pueden elegir y avisa con sus nombres', () => {
    const known = new Map([A, B, C].map((x) => [x.userId, x]));
    const r = reconcileSelection([1, 3, 9], [A, B], known);
    expect(r.kept).toEqual([1]);
    expect(r.removed).toEqual(['316 CERVANTES', 'Vendedor 9']);
    expect(removedNotice(r.removed)).toBe(
      '316 CERVANTES, Vendedor 9 ya no se pueden elegir (inactivos o de otro canal) y se quitaron.',
    );
    expect(removedNotice([])).toBe('');
  });

  it('vendedores de otros canales', () => {
    const o = otherChannels([A, B, C], [A, B]);
    expect(o).toEqual({ count: 1, channels: ['Mayorista'] });
    expect(otherChannelsText(o)).toBe(
      '1 vendedor de otros canales (Mayorista) no se pueden elegir',
    );
    expect(otherChannelsText({ count: 0, channels: [] })).toBe('');
  });

  it('resumen del paso 5', () => {
    expect(salespeopleSummary([]).text).toBe('Vendedores: todos los del canal');
    expect(salespeopleSummary([A, B]).text).toBe('Vendedores: 301 DAVILA, 303 PACO');
    const many = Array.from({ length: 7 }, (_, i) => v(i, String(300 + i), 'X' + i));
    const s = salespeopleSummary(many);
    expect(s.text).toBe('Vendedores: 300 X0, 301 X1, 302 X2, 303 X3, 304 X4 … y 2 más');
    expect(s.full.split(', ')).toHaveLength(7);
  });
});
