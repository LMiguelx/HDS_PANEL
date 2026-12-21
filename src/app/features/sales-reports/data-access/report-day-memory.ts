import { Injectable, signal } from '@angular/core';

/**
 * Última fecha elegida en Resumen del día (md 105 §5): la pestaña la
 * vuelve a poner en la URL (`?fecha=`) al salir a otra pestaña y volver.
 * Vive mientras dura la sesión de la app; `null` = hoy.
 */
@Injectable({ providedIn: 'root' })
export class ReportDayMemory {
  readonly date = signal<string | null>(null);
}
