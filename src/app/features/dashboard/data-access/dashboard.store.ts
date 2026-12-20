import { DOCUMENT, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, filter, map, of, switchMap, take } from 'rxjs';
import { LookupService } from '../../promos/lookup';
import { CatalogLookupService } from '../../catalog/catalog-lookup';
import { BrandView } from '../../../shared/models/catalog.models';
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
/** Cada cuánto se refrescan los bloques del día (md 103 §7). */
export const DAY_REFRESH_MS = 2 * 60_000;
/** Cada cuánto se refresca el Centro de gestión. */
export const PENDING_REFRESH_MS = 5 * 60_000;
/** Cada cuánto se revisa si ya toca refrescar. */
const REFRESH_TICK_MS = 15_000;

@Injectable()
export class DashboardStore {
  private api = inject(DashboardApi);
  private lookup = inject(LookupService);
  private catalog = inject(CatalogLookupService);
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

  /**
   * Marcas para el buscador de Productos en movimiento, ordenadas por nombre.
   * Se piden una sola vez, la primera vez que se abre el buscador.
   */
  readonly brands = signal<BrandView[]>([]);
  readonly brandsLoading = signal(false);
  private brandsRequested = false;

  loadBrands(): void {
    if (this.brandsRequested) return;
    this.brandsRequested = true;
    this.brandsLoading.set(true);
    this.catalog.brands().subscribe({
      next: (list) => {
        this.brands.set([...list].sort((a, b) => a.name.localeCompare(b.name, 'es')));
        this.brandsLoading.set(false);
      },
      error: () => {
        // Sin marcas queda solo "Todas las marcas"; se reintenta al volver a abrir.
        this.brandsRequested = false;
        this.brandsLoading.set(false);
      },
    });
  }

  /** Nombre de la marca elegida, para el pie y el vacío de Productos en movimiento. */
  readonly productsBrandName = computed(() => {
    const id = this.productsBrandId();
    return id === null ? null : (this.brands().find((b) => b.brandId === id)?.name ?? null);
  });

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
    if (this.active()) return;
    this.active.set(true);
    this.markRefreshed();
    this.startAutoRefresh();
  }

  /** No acepta fechas futuras ni vacías. */
  setDate(date: string): void {
    if (!date || date > todayIso() || date === this.date()) return;
    this.date.set(date);
    this.lastDayRefresh = Date.now(); // la fecha nueva ya pide sus bloques
  }

  /** "Actualizar": vuelve a pedir los seis bloques. */
  refreshAll(): void {
    for (const block of this.blocks) block.reload();
    this.markRefreshed();
  }

  // ---- Refresco automático (md 103 §7) ----
  // Solo con la ventana visible: hoy, los bloques del día cada 2 min; el
  // Centro de gestión (siempre a hoy) cada 5 min. En días pasados los
  // bloques del día no se refrescan solos. Al volver a la ventana se
  // refresca lo que ya cumplió su intervalo. Los filtros se conservan:
  // `reload()` repite el pedido con los parámetros actuales.

  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dayBlocks = [
    this.sales,
    this.salesByHour,
    this.customers,
    this.topSalespeople,
    this.topProducts,
  ];
  private lastDayRefresh = 0;
  private lastPendingRefresh = 0;

  private markRefreshed(): void {
    this.lastDayRefresh = this.lastPendingRefresh = Date.now();
  }

  private startAutoRefresh(): void {
    const timer = setInterval(() => this.refreshDue(), REFRESH_TICK_MS);
    const onVisibility = () => this.refreshDue();
    this.document.addEventListener('visibilitychange', onVisibility);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      this.document.removeEventListener('visibilitychange', onVisibility);
    });
  }

  private refreshDue(): void {
    if (this.document.visibilityState !== 'visible') return;
    const now = Date.now();
    if (this.isToday() && now - this.lastDayRefresh >= DAY_REFRESH_MS) {
      for (const block of this.dayBlocks) block.reload();
      this.lastDayRefresh = now;
    }
    if (now - this.lastPendingRefresh >= PENDING_REFRESH_MS) {
      this.pending.reload();
      this.lastPendingRefresh = now;
    }
  }
}
