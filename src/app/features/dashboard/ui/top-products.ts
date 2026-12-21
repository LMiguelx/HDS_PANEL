import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiRankList } from '../../../shared/ui/rank-list/rank-list';
import {
  UiSearchSelect,
  UiSearchSelectOption,
} from '../../../shared/ui/search-select/search-select';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { formatSoles } from '../../../shared/pipes/money';
import { BrandView } from '../../../shared/models/catalog.models';
import { BlockState } from '../../../shared/data-access/block-resource';
import { TopProductSalesView, TopProductsLimit } from '../domain/dashboard.models';
import { productRanking } from '../domain/dashboard.format';
import { DashboardBlock } from './dashboard-block';

const ALL_BRANDS = 'Todas las marcas';
const LIMITS: UiSegmentedOption<TopProductsLimit>[] = [
  { value: 5, label: 'Top 5' },
  { value: 10, label: 'Top 10' },
];

/**
 * Productos en movimiento — md 103 §6.7: unidades vendidas en el día (sin
 * bonificación), filtrable por marca (buscador) y por tamaño del top; cada
 * filtro pide solo `/top-products`. Las marcas se piden al abrir el
 * buscador por primera vez.
 */
@Component({
  selector: 'app-top-products',
  imports: [DashboardBlock, RouterLink, UiEmpty, UiRankList, UiSearchSelect, UiSegmented, UiSkeleton],
  template: `
    <app-dashboard-block
      title="Productos en movimiento"
      subtitle="Unidades vendidas en el día (sin bonificación)"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <div blockSkeleton class="rk-skeleton">
        @for (i of skeletonRows; track i) {
          <ui-skeleton [height]="32" />
        }
      </div>
      <div blockActions class="rk-actions">
        <ui-search-select
          icon="sell"
          ariaLabel="Marca"
          searchPlaceholder="Buscar marca…"
          [options]="brandOptions()"
          [value]="brandId()"
          [loading]="brandsLoading()"
          (valueChange)="brandChange.emit($event ?? null)"
          (opened)="brandsNeeded.emit()"
        />
        <ui-segmented
          ariaLabel="Tamaño del ranking"
          [options]="limits"
          [value]="limit()"
          (valueChange)="limitChange.emit($event)"
        />
      </div>

      @if (rows(); as rows) {
        @if (rows.length) {
          <ui-rank-list [rows]="rows" barColor="var(--chart-series-3)" />
          <div class="rk-foot">
            <span>{{ brandLabel() }}</span>
            @if (canSeeReport()) {
              <a class="rk-link" routerLink="/reportes-ventas/marcas-productos" [queryParams]="reportParams()">
                Ver reporte de movimiento
                <span class="material-icons" aria-hidden="true">chevron_right</span>
              </a>
            }
          </div>
        } @else {
          <ui-empty
            compact
            icon="inventory_2"
            [title]="emptyTitle()"
            body="Los productos aparecen con el primer pedido del día."
          />
        }
      }
    </app-dashboard-block>
  `,
  styleUrl: './ranking.scss',
  host: { style: 'display: block; min-width: 0' },
})
export class TopProducts {
  readonly state = input.required<BlockState<TopProductSalesView[]>>();
  readonly date = input.required<string>();
  readonly brands = input<BrandView[]>([]);
  readonly brandsLoading = input(false);
  readonly brandId = input<number | null>(null);
  /** Nombre de la marca elegida (puede llegar antes que la lista de marcas). */
  readonly brandName = input<string | null>(null);
  readonly limit = input<TopProductsLimit>(5);
  /** Permiso de Reportes de ventas: sin él no se muestra el enlace. */
  readonly canSeeReport = input(false);
  readonly brandChange = output<number | null>();
  readonly limitChange = output<TopProductsLimit>();
  /** El buscador se abrió: hay que tener las marcas. */
  readonly brandsNeeded = output<void>();
  readonly retry = output<void>();

  protected readonly limits = LIMITS;
  protected readonly skeletonRows = [1, 2, 3, 4, 5];

  protected readonly brandOptions = computed<UiSearchSelectOption<number | null>[]>(() => [
    { value: null, label: ALL_BRANDS },
    ...this.brands().map((b) => ({ value: b.brandId, label: b.name })),
  ]);

  protected readonly brandLabel = computed(() =>
    this.brandId() === null ? ALL_BRANDS : (this.brandName() ?? ALL_BRANDS),
  );

  protected readonly rows = computed(() => {
    const list = this.state().data;
    return list ? productRanking(list, this.brandId() === null, formatSoles) : null;
  });

  protected readonly emptyTitle = computed(() => {
    const name = this.brandId() === null ? null : this.brandName();
    return name ? `Sin movimiento de ${name} todavía` : 'Sin movimiento todavía';
  });

  /** Por ahora va a Reportes de ventas → Marcas y productos (md 103 §6.7). */
  protected readonly reportParams = computed(() => {
    const id = this.brandId();
    return {
      from: this.date(),
      to: this.date(),
      ...(id === null ? {} : { brandId: id }),
    };
  });
}
