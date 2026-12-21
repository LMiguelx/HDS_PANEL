import { DOCUMENT, DestroyRef, inject } from '@angular/core';

/** Cada cuánto se revisa si ya toca refrescar. */
const TICK_MS = 15_000;

export interface AutoRefresh {
  /** Se acaba de pedir todo a mano (Actualizar, fecha nueva): el intervalo cuenta desde ahora. */
  markRefreshed(): void;
}

/**
 * Refresco automático de una pantalla de datos (md 103 §7, md 104 §5):
 * cada `everyMs`, solo con la ventana visible y mientras `when()` sea
 * verdadero. Al volver a la ventana refresca si ya pasó el intervalo.
 * Se detiene solo al destruirse quien lo creó. Crear en un contexto de
 * inyección.
 */
export function autoRefresh(everyMs: number, when: () => boolean, run: () => void): AutoRefresh {
  const document = inject(DOCUMENT);
  let last = Date.now();

  const check = () => {
    if (document.visibilityState !== 'visible' || !when()) return;
    if (Date.now() - last < everyMs) return;
    last = Date.now();
    run();
  };

  const timer = setInterval(check, TICK_MS);
  document.addEventListener('visibilitychange', check);
  inject(DestroyRef).onDestroy(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  });

  return { markRefreshed: () => (last = Date.now()) };
}
