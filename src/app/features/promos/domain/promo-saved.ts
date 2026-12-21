/**
 * Cierre del asistente — md 107 §5: toast de éxito y regreso al listado en
 * la vista donde quedó la promoción, con su fila resaltada. El id viaja por
 * el estado de navegación (`history.state`), nunca por la URL.
 */

/** Vista del listado a la que se vuelve. */
export type PromoLandingView = 'CURRENT' | 'ALL' | 'DRAFT';

/** Lo que el asistente deja en `history.state` al volver al listado. */
export interface PromoSavedState {
  promoId: number;
  view: PromoLandingView;
}

/** Clave dentro de `history.state`. */
export const PROMO_SAVED_STATE_KEY = 'promoSaved';

export type PromoSaveKind = 'create' | 'edit';

/**
 * Vigentes si se activó y ya empezó; Todas si se activó pero empieza
 * después; Borradores si quedó apagada. `startDate` vacío = empieza hoy.
 */
export function landingView(
  active: boolean,
  startDate: string | null | undefined,
  today: string,
): PromoLandingView {
  if (!active) return 'DRAFT';
  return !startDate || startDate <= today ? 'CURRENT' : 'ALL';
}

/**
 * Textos de §10. Duplicar usa los de crear. Editar: el texto sigue el
 * estado real en que quedó la promoción (`active`).
 */
export function savedToastText(kind: PromoSaveKind, active: boolean, name: string): string {
  if (kind === 'create') {
    return active
      ? `Promoción «${name}» creada y activada.`
      : `Promoción «${name}» guardada apagada. Puedes activarla desde Borradores.`;
  }
  return active
    ? `Cambios guardados. «${name}» está activa.`
    : `Cambios guardados en «${name}». Sigue apagada.`;
}

/** Lee y valida el estado que dejó el asistente; cualquier otra cosa = `null`. */
export function readPromoSavedState(state: unknown): PromoSavedState | null {
  if (!state || typeof state !== 'object') return null;
  const v = (state as Record<string, unknown>)[PROMO_SAVED_STATE_KEY];
  if (!v || typeof v !== 'object') return null;
  const { promoId, view } = v as Record<string, unknown>;
  if (typeof promoId !== 'number' || !['CURRENT', 'ALL', 'DRAFT'].includes(view as string)) {
    return null;
  }
  return { promoId, view: view as PromoLandingView };
}
