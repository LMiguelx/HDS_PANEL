import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/auth/auth';
import { autoRefresh } from '../../../shared/data-access/auto-refresh';
import { blockResource } from '../../../shared/data-access/block-resource';
import { todayIso } from '../../../shared/utils/date';
import { DeliveryAdminService } from '../delivery-admin';
import { summarizeDay } from '../domain/delivery-day';

/** Cada cuánto se refresca el Inicio de reparto con la fecha de hoy (md 104 §5). */
export const DELIVERY_DAY_REFRESH_MS = 2 * 60_000;

/**
 * Estado del Inicio de reparto (md 104 §4–§5): todas las planillas del día
 * en un solo bloque; KPIs y totales se calculan en el navegador. Los datos
 * se piden con `delivery.manage` (el mismo permiso de Planillas): sin él
 * no se llama al endpoint. Se provee en la página: vive y muere con ella.
 */
@Injectable()
export class DeliveryHomeStore {
  private api = inject(DeliveryAdminService);

  readonly canSeeBatches = inject(AuthService).has('delivery.manage');

  readonly date = signal(todayIso());
  readonly isToday = computed(() => this.date() === todayIso());

  readonly batches = blockResource(
    () => (this.canSeeBatches ? this.date() : null),
    (date) => this.api.batchesByDate(date),
  );

  readonly summary = computed(() => {
    const data = this.batches.state().data;
    return data ? summarizeDay(data) : null;
  });

  /** Hora del último dato bueno, para "Actualizado HH:mm". */
  readonly updatedAt = computed(() => this.batches.state().loadedAt);
  readonly refreshing = computed(() => this.batches.state().status === 'loading');
  /** Falló un refresco pero quedan los datos anteriores (md 104 §7). */
  readonly refreshFailed = computed(() => {
    const s = this.batches.state();
    return s.status === 'error' && s.data !== null;
  });

  private readonly autoRefresh = autoRefresh(
    DELIVERY_DAY_REFRESH_MS,
    () => this.canSeeBatches && this.isToday(),
    () => this.batches.reload(),
  );

  /** No acepta fechas futuras ni vacías; la fecha nueva vuelve a pedir. */
  setDate(date: string): void {
    if (!date || date > todayIso() || date === this.date()) return;
    this.date.set(date);
    this.autoRefresh.markRefreshed();
  }

  /** "Actualizar" (y tras asignar un equipo): pide de nuevo siempre. */
  refresh(): void {
    this.batches.reload();
    this.autoRefresh.markRefreshed();
  }
}
