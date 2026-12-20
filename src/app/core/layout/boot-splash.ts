/**
 * Splash de arranque (md 102 §3.1). Vive en `index.html` (HTML y CSS inline)
 * para verse antes de que Angular cargue; aquí solo se oculta cuando la
 * primera ruta está lista. Nunca antes de BOOT_SPLASH_MIN_MS desde que se
 * abrió la página (para que el logo termine de armarse) y sin esperas
 * artificiales después. Sale con un fundido y se elimina del DOM.
 */
export const BOOT_SPLASH_ID = 'boot-splash';
export const BOOT_SPLASH_MIN_MS = 1200;
export const BOOT_SPLASH_FADE_MS = 320;
/** Evento en `document` cuando el splash empieza a irse. */
export const BOOT_SPLASH_HIDE_EVENT = 'hds:boot-splash-hide';

/** Cuánto falta para cumplir el mínimo, dado lo que ya pasó desde que abrió la página. */
export function bootSplashDelay(elapsedMs: number, minMs = BOOT_SPLASH_MIN_MS): number {
  return Math.max(0, minMs - elapsedMs);
}

/**
 * Oculta el splash respetando el mínimo. `elapsedMs` es el tiempo desde que
 * abrió la página (`performance.now()` por defecto). Si no hay splash o ya se
 * está ocultando, no hace nada.
 */
export function hideBootSplash(
  doc: Document = document,
  elapsedMs: number = performance.now(),
): void {
  const el = doc.getElementById(BOOT_SPLASH_ID);
  if (!el || el.dataset['hiding']) return;
  el.dataset['hiding'] = '1';
  setTimeout(() => {
    el.classList.add('hide');
    doc.dispatchEvent(new Event(BOOT_SPLASH_HIDE_EVENT));
    setTimeout(() => el.remove(), BOOT_SPLASH_FADE_MS);
  }, bootSplashDelay(elapsedMs));
}

/**
 * Llama a `fn` cuando el splash empieza a irse, o en seguida si ya no está
 * (por ejemplo, al volver al login tras cerrar sesión). Devuelve cómo
 * cancelar la espera.
 */
export function whenBootSplashHides(fn: () => void, doc: Document = document): () => void {
  const el = doc.getElementById(BOOT_SPLASH_ID);
  if (!el || el.classList.contains('hide')) {
    fn();
    return () => undefined;
  }
  doc.addEventListener(BOOT_SPLASH_HIDE_EVENT, fn, { once: true });
  return () => doc.removeEventListener(BOOT_SPLASH_HIDE_EVENT, fn);
}
