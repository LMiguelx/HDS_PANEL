import { Signal, computed, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, startWith, switchMap, tap } from 'rxjs';

export type BlockStatus = 'idle' | 'loading' | 'error' | 'ready';

/** Estado de un bloque de datos: cada uno carga y falla por su cuenta (md 103 §5, md 104). */
export interface BlockState<T> {
  status: BlockStatus;
  /** Último dato bueno; se conserva mientras se vuelve a pedir. */
  data: T | null;
  /** Cuándo llegó `data`. */
  loadedAt: Date | null;
  /** Error de la última petición (p. ej. `HttpErrorResponse`); `null` si salió bien. */
  error?: unknown;
}

export interface BlockResource<T> {
  readonly state: Signal<BlockState<T>>;
  /** Vuelve a pedir con los mismos parámetros (Actualizar, Reintentar). */
  reload(): void;
}

const IDLE: BlockState<never> = { status: 'idle', data: null, loadedAt: null };

/**
 * Un bloque con su propia petición (ARCHITECTURE_PANEL.md §8.1): los
 * parámetros salen de un solo `computed`; la petición nueva cancela la
 * anterior; `null` en los parámetros = no pedir (bloque inactivo).
 * Debe crearse en un contexto de inyección.
 */
export function blockResource<P, T>(
  params: () => P | null,
  fetch: (p: P) => Observable<T>,
): BlockResource<T> {
  const tick = signal(0);
  const request = computed(() => {
    const p = params();
    return p === null ? null : { p, t: tick() };
  });
  let last: BlockState<T> = IDLE;

  const state$ = toObservable(request).pipe(
    switchMap((r): Observable<BlockState<T>> => {
      if (r === null) return of(last);
      return fetch(r.p).pipe(
        map((data): BlockState<T> => ({ status: 'ready', data, loadedAt: new Date() })),
        catchError((error: unknown) => of<BlockState<T>>({ ...last, status: 'error', error })),
        startWith<BlockState<T>>({ ...last, status: 'loading', error: null }),
      );
    }),
    tap((s) => (last = s)),
  );

  return {
    state: toSignal(state$, { initialValue: IDLE as BlockState<T> }),
    reload: () => tick.update((t) => t + 1),
  };
}
