import { Injectable, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, filter, map, of, switchMap, take } from 'rxjs';
import { LookupService } from '../../promos/lookup';
import { todayIso } from '../../../shared/utils/date';
import { TopProductsLimit, TopSalespeopleLimit } from '../domain/dashboard.models';
import { salesChannelOptions } from '../domain/dashboard.format';
import { DashboardApi } from './dashboard.api';
import { blockResource } from './block-resource';

/**
 * Estado del Inicio de supervisión (md 103 §5). Seis bloques que se piden
 * en paralelo y cargan o fallan por separado. La fecha mueve todos menos
 * el Centro de gestión (siempre a hoy); el filtro de un bloque mueve solo
 * su endpoint. Nada se pide hasta `activate()`: así quien no ve la pestaña
 * Supervisión no llama a endpoints de `dashboard.sales`.
 * Se provee en la página: vive y muere con ella.
 */
@Injectable()
export class DashboardStore {
  private api = inject(DashboardApi);
  private lookup = inject(LookupService);
  private readonly active = signal(false);

  readonly date = signal(todayIso());
  readonly isToday = computed(() => this.date() === todayIso());

  // Filtros por bloque (se conservan al cambiar la fecha y al refrescar)
  readonly customersChannelId = signal<number | null>(null);
  readonly sellersLimit = signal<TopSalespeopleLimit>(5);
  readonly sellersChannelId = signal<number | null>(null);
  readonly productsLimit = signal<TopProductsLimit>(5);
  readonly productsBrandId = signal<number | null>(null);

  private whenActive<P>(params: () => P): () => P | null {
    return () => (this.active() ? params() : null);
  }

  readonly pending = blockResource(this.whenActive(() => true), () => this.api.pending());
  readonly sales = blockResource(this.whenActive(this.date), (d) => this.api.sales(d));
  readonly salesByHour = blockResource(this.whenActive(this.date), (d) => this.api.salesByHour(d));
  readonly customers = blockResource(
    this.whenActive(() => ({ date: this.date(), channel: this.customersChannelId() })),
    (p) => this.api.customers(p.date, p.channel),
  );
  readonly topSalespeople = blockResource(
    this.whenActive(() => ({
      date: this.date(),
      limit: this.sellersLimit(),
      channel: this.sellersChannelId(),
    })),
    (p) => this.api.topSalespeople(p.date, p.limit, p.channel),
  );
  readonly topProducts = blockResource(
    this.whenActive(() => ({
      date: this.date(),
      limit: this.productsLimit(),
      brand: this.productsBrandId(),
    })),
    (p) => this.api.topProducts(p.date, p.limit, p.brand),
  );

  /** Canales de venta para los segmentados; se piden una vez, al activar. Si fallan, solo queda "Todos". */
  readonly salesChannels = toSignal(
    toObservable(this.active).pipe(
      filter(Boolean),
      take(1),
      switchMap(() => this.lookup.salesChannels().pipe(catchError(() => of([])))),
      map(salesChannelOptions),
    ),
    { initialValue: [] },
  );

  private readonly blocks = [
    this.pending,
    this.sales,
    this.salesByHour,
    this.customers,
    this.topSalespeople,
    this.topProducts,
  ];

  /** Hora del dato más reciente, para "Actualizado HH:mm". */
  readonly updatedAt = computed(() => {
    const times = this.blocks
      .map((b) => b.state().loadedAt?.getTime() ?? 0)
      .filter((t) => t > 0);
    return times.length ? new Date(Math.max(...times)) : null;
  });

  readonly refreshing = computed(() => this.blocks.some((b) => b.state().status === 'loading'));

  /** Empieza a pedir (la primera vez que se muestra Supervisión). */
  activate(): void {
    this.active.set(true);
  }

  /** No acepta fechas futuras ni vacías. */
  setDate(date: string): void {
    if (!date || date > todayIso()) return;
    this.date.set(date);
  }

  /** "Actualizar": vuelve a pedir los seis bloques. */
  refreshAll(): void {
    for (const block of this.blocks) block.reload();
  }
}
