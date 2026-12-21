import { describe, expect, it } from 'vitest';
import { PromoSummary } from '../promo.types';
import { groupByBrand, groupPills, reachChip } from './promo-groups';

const row = (id: number, brandName: string | null, extra: Partial<PromoSummary> = {}) =>
  ({
    promoId: id,
    name: 'P' + id,
    brandName,
    statusLabel: 'Vigente',
    startDate: '2026-12-01',
    endDate: '2027-01-31',
    featured: false,
    ...extra,
  }) as PromoSummary;

describe('groupByBrand', () => {
  it('alfabético, con "Varias marcas" y "Sin marca" al final; orden del backend adentro', () => {
    const groups = groupByBrand(
      [
        row(1, null),
        row(2, 'RINTI S.A.C.'),
        row(3, 'Varias marcas'),
        row(4, 'AJINOMOTO'),
        row(5, 'RINTI S.A.C.'),
      ],
      '2026-12-21',
    );
    expect(groups.map((g) => g.key)).toEqual([
      'AJINOMOTO',
      'RINTI S.A.C.',
      'Varias marcas',
      'Sin marca',
    ]);
    expect(groups[1].rows.map((r) => r.promoId)).toEqual([2, 5]);
  });

  it('cuenta las que vencen esta semana y las destacadas', () => {
    const [g] = groupByBrand(
      [
        row(1, 'X', { endDate: '2026-12-24' }),
        row(2, 'X', { featured: true }),
        row(3, 'X', { featured: true, endDate: '2026-12-22' }),
      ],
      '2026-12-21',
    );
    expect(groupPills(g)).toEqual([
      { text: '3 promociones', warn: false },
      { text: '2 vencen esta semana', warn: true },
      { text: '2 destacadas', warn: false },
    ]);
    const [one] = groupByBrand(
      [row(1, 'X', { endDate: '2026-12-24', featured: true })],
      '2026-12-21',
    );
    expect(groupPills(one).map((p) => p.text)).toEqual([
      '1 promoción',
      '1 vence esta semana',
      '1 destacada',
    ]);
  });
});

describe('reachChip', () => {
  it('vendedores primero; si no, el texto de clientes con ícono de segmento', () => {
    expect(
      reachChip({ salespersonCount: 1, customerReachText: 'Todos los clientes' }),
    ).toMatchObject({
      text: '1 vendedor',
      icon: 'badge',
    });
    expect(reachChip({ salespersonCount: 3, customerReachText: '' })?.text).toBe('3 vendedores');
    expect(reachChip({ salespersonCount: 0, customerReachText: 'Segmento RINTI' })?.icon).toBe(
      'groups',
    );
    expect(
      reachChip({ salespersonCount: 0, customerReachText: '2 segmentos + 120 clientes' })?.icon,
    ).toBe('groups');
    expect(reachChip({ salespersonCount: 0, customerReachText: 'Todos los clientes' })?.icon).toBe(
      '',
    );
  });
});
