/**
 * Cierre de "Nuevo cliente": el formulario lleva a la ficha y le deja el
 * aviso de creación en el estado de navegación (`history.state`), nunca en
 * la URL. La ficha lo muestra una sola vez.
 */

/** Lo que el formulario deja en `history.state` al ir a la ficha. */
export interface CustomerCreatedState {
  customerId: number;
  /** Quién pidió la solicitud que se aprobó junto con la creación; `null` = ninguna. */
  approvedRequestBy: string | null;
}

/** Clave dentro de `history.state`. */
export const CUSTOMER_CREATED_STATE_KEY = 'customerCreated';

/** Lee y valida el estado que dejó el formulario; cualquier otra cosa = `null`. */
export function readCustomerCreatedState(state: unknown): CustomerCreatedState | null {
  if (!state || typeof state !== 'object') return null;
  const v = (state as Record<string, unknown>)[CUSTOMER_CREATED_STATE_KEY];
  if (!v || typeof v !== 'object') return null;
  const { customerId, approvedRequestBy } = v as Record<string, unknown>;
  if (typeof customerId !== 'number') return null;
  return {
    customerId,
    approvedRequestBy: typeof approvedRequestBy === 'string' ? approvedRequestBy : null,
  };
}
