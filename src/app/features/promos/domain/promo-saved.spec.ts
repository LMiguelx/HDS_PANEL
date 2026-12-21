import {
  PROMO_SAVED_STATE_KEY,
  landingView,
  readPromoSavedState,
  savedToastText,
} from './promo-saved';

describe('Cierre del asistente (md 107 §5)', () => {
  it('vista de regreso', () => {
    expect(landingView(true, '2026-12-01', '2026-12-21')).toBe('CURRENT');
    expect(landingView(true, '2026-12-21', '2026-12-21')).toBe('CURRENT');
    expect(landingView(true, null, '2026-12-21')).toBe('CURRENT');
    expect(landingView(true, '2026-12-30', '2026-12-21')).toBe('ALL');
    expect(landingView(false, '2026-12-01', '2026-12-21')).toBe('DRAFT');
  });

  it('textos del toast (§10)', () => {
    expect(savedToastText('create', true, 'Rinti')).toBe('Promoción «Rinti» creada y activada.');
    expect(savedToastText('create', false, 'Rinti')).toBe(
      'Promoción «Rinti» guardada apagada. Puedes activarla desde Borradores.',
    );
    expect(savedToastText('edit', true, 'Rinti')).toBe('Cambios guardados. «Rinti» está activa.');
    expect(savedToastText('edit', false, 'Rinti')).toBe(
      'Cambios guardados en «Rinti». Sigue apagada.',
    );
  });

  it('lee el estado de navegación solo si es válido', () => {
    expect(readPromoSavedState({ [PROMO_SAVED_STATE_KEY]: { promoId: 5, view: 'DRAFT' } })).toEqual(
      { promoId: 5, view: 'DRAFT' },
    );
    expect(readPromoSavedState({ navigationId: 3 })).toBeNull();
    expect(
      readPromoSavedState({ [PROMO_SAVED_STATE_KEY]: { promoId: '5', view: 'DRAFT' } }),
    ).toBeNull();
    expect(readPromoSavedState(null)).toBeNull();
  });
});
