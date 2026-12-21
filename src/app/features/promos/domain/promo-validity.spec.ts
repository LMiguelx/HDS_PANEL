import { describe, expect, it } from 'vitest';
import { isNearEnd, promoValidity } from './promo-validity';

const today = '2026-12-21';
const vig = (startDate: string | null, endDate: string | null) => ({
  statusLabel: 'Vigente',
  active: true,
  startDate,
  endDate,
});

describe('promoValidity', () => {
  it('vigente: días que faltan y avance con mínimo 6 %', () => {
    const v = promoValidity(vig('2026-12-01', '2027-01-31'), today);
    expect(v.text).toBe('Vence en 41 días');
    expect(v.near).toBe(false);
    expect(v.bar).toBe(33);
    expect(promoValidity(vig('2026-12-21', '2027-06-30'), today).bar).toBe(6);
  });

  it('vigente con 7 días o menos va en warning; 1 día y hoy', () => {
    expect(promoValidity(vig('2026-12-01', '2026-12-28'), today)).toMatchObject({
      text: 'Vence en 7 días',
      near: true,
    });
    expect(promoValidity(vig('2026-12-01', '2026-12-22'), today).text).toBe('Vence en 1 día');
    expect(promoValidity(vig('2026-12-01', '2026-12-21'), today).text).toBe('Vence hoy');
  });

  it('sin fecha de fin, sin barra', () => {
    expect(promoValidity(vig('2026-12-01', null), today)).toMatchObject({
      text: 'Sin fecha de fin',
      bar: null,
    });
  });

  it('programada o borrador con inicio futuro: barra vacía', () => {
    const v = promoValidity(
      { statusLabel: 'Borrador', active: false, startDate: '2026-12-24', endDate: '2026-12-31' },
      today,
    );
    expect(v).toMatchObject({ text: 'Empieza en 3 días', bar: 0, near: false });
  });

  it('vencida: fecha completa y sin barra', () => {
    const v = promoValidity(
      { statusLabel: 'Vencida', active: true, startDate: '2026-11-01', endDate: '2026-11-30' },
      today,
    );
    expect(v).toMatchObject({ text: 'Venció el 30/11/2026', bar: null });
    expect(v.range).toBe('01/11/26 – 30/11/26');
  });

  it('isNearEnd solo para vigentes', () => {
    expect(isNearEnd(vig('2026-12-01', '2026-12-25'), today)).toBe(true);
    expect(isNearEnd({ ...vig('2026-12-01', '2026-12-25'), statusLabel: 'Borrador' }, today)).toBe(
      false,
    );
  });
});
