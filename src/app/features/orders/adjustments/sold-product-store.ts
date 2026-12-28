import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, forkJoin, from, map, mergeMap } from 'rxjs';
import { BrandView } from '../../../shared/models/catalog.models';
import { cacheForSession } from '../../../shared/utils/cache-for-session';
import { CatalogLookupService } from '../../catalog/catalog-lookup';
import { ProductAdminService } from '../../catalog/product-admin';
import { SoldProduct } from './adjustment-rules';

type ProductInfo = Pick<SoldProduct, 'code' | 'brandId' | 'brandName'>;

const PARALLEL_REQUESTS = 4;

/**
 * Código y marca de los productos vendidos de un pedido. Ni el buscador ni la
 * simulación traen la marca, y el catálogo solo da su nombre: se cruza con
 * GET /catalog/brands para tener el id que pide una regla de marca (md 109 §6.1).
 * Se pide una vez por producto y sesión.
 */
@Injectable({ providedIn: 'root' })
export class SoldProductStore {
  private readonly productSvc = inject(ProductAdminService);
  private readonly brands$: Observable<BrandView[]> = cacheForSession(
    inject(CatalogLookupService).brands(),
  );
  private readonly requested = new Set<number>();

  private readonly infoSig = signal<ReadonlyMap<number, ProductInfo>>(new Map());
  readonly info = this.infoSig.asReadonly();

  ensure(productIds: readonly number[], warehouseId: number): void {
    const missing = productIds.filter((id) => !this.requested.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => this.requested.add(id));

    from(missing)
      .pipe(mergeMap((id) => this.load(id, warehouseId), PARALLEL_REQUESTS))
      .subscribe(([id, info]) => this.infoSig.update((current) => new Map(current).set(id, info)));
  }

  private load(id: number, warehouseId: number): Observable<[number, ProductInfo]> {
    return forkJoin({
      product: this.productSvc.detail(id, warehouseId, true),
      brands: this.brands$,
    }).pipe(
      map(({ product, brands }): [number, ProductInfo] => [
        id,
        {
          code: product.code,
          brandId: brands.find((b) => b.name === product.brandName)?.brandId ?? null,
          brandName: product.brandName,
        },
      ]),
      catchError(() => {
        this.requested.delete(id); // el próximo cambio del carrito lo vuelve a pedir
        return EMPTY;
      }),
    );
  }
}
