/**
 * Empresa por defecto del login y "Recordar usuario" (md 102 §3.3).
 * Nunca se guarda la contraseña: solo el usuario y, si se cambió, el RUC.
 */
export const HISPANICA_RUC = '20498441662';

const REMEMBER_KEY = 'hds.login.remember';

export interface RememberedLogin {
  username: string;
  /** RUC usado, solo si no era el de Hispánica. */
  ruc: string | null;
}

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem' | 'removeItem'>;

/** Lo recordado del último inicio de sesión, o `null` si no hay nada válido. */
export function readRememberedLogin(storage: ReadStorage = localStorage): RememberedLogin | null {
  try {
    const raw = storage.getItem(REMEMBER_KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const { username, ruc } = data as Record<string, unknown>;
    if (typeof username !== 'string' || !username.trim()) return null;
    return { username, ruc: typeof ruc === 'string' && /^\d{11}$/.test(ruc) ? ruc : null };
  } catch {
    return null;
  }
}

/** Guarda el usuario (y el RUC si no es el de Hispánica). */
export function saveRememberedLogin(
  username: string,
  ruc: string,
  storage: WriteStorage = localStorage,
): void {
  const value: RememberedLogin = { username, ruc: ruc === HISPANICA_RUC ? null : ruc };
  try {
    storage.setItem(REMEMBER_KEY, JSON.stringify(value));
  } catch {
    /* localStorage no disponible: no se recuerda, el login funciona igual. */
  }
}

/** Borra lo recordado (se desmarcó "Recordar usuario"). */
export function clearRememberedLogin(storage: WriteStorage = localStorage): void {
  try {
    storage.removeItem(REMEMBER_KEY);
  } catch {
    /* localStorage no disponible: no había nada que borrar. */
  }
}
