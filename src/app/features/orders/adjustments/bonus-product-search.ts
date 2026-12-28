import { Component, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap, timer } from 'rxjs';
import { BonusProductOptionView } from '../../../shared/models/order-adjustment.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiField } from '../../../shared/ui/field/field';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiTag } from '../../../shared/ui/tag/tag';
import { quantityLabel } from './adjustment-rules';
import { OrderAdminService } from '../order-admin';

type SearchState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; query: string; options: BonusProductOptionView[] };

const DEBOUNCE_MS = 300;

/** Buscador de códigos de bonificación por nombre o código — md 109, sección 6.5. */
@Component({
  selector: 'app-bonus-product-search',
  imports: [UiButton, UiField, UiSkeleton, UiTag],
  template: `
    <ui-field
      label="Producto a bonificar"
      placeholder="Busca por nombre o código de bonificación"
      autocomplete="off"
      [compact]="true"
      [(value)]="query"
    />
    <div class="bonus-search__list">
      @let s = state();
      @switch (s.status) {
        @case ('loading') {
          @for (i of [1, 2, 3]; track i) {
            <div class="bonus-search__loading" role="status" aria-label="Cargando">
              <ui-skeleton width="60%" />
              <ui-skeleton width="40%" [height]="12" />
            </div>
          }
        }
        @case ('error') {
          <div class="bonus-search__message">
            No se pudieron cargar los códigos de bonificación.
            <button uiButton variant="secondary" size="sm" (click)="retry()">Reintentar</button>
          </div>
        }
        @case ('ready') {
          @for (o of s.options; track o.productId) {
            <button type="button" class="bonus-search__option" (click)="picked.emit(o)">
              <span class="bonus-search__name">
                {{ o.name }}
                <span class="bonus-search__meta">{{ o.code }} · {{ o.brandName }}</span>
              </span>
              @if (o.stock !== null) {
                @if (o.stock > 0) {
                  <span class="bonus-search__meta">Stock {{ quantityLabel(o.stock) }}</span>
                } @else {
                  <ui-tag color="var(--tone-warn)" [mix]="14">Sin stock</ui-tag>
                }
              }
            </button>
          } @empty {
            <div class="bonus-search__message">
              Ningún código de bonificación coincide con “{{ s.query }}”.
            </div>
          }
        }
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: 6px;
      }
      .bonus-search__list {
        display: flex;
        flex-direction: column;
        gap: var(--sp-half);
        max-height: 220px;
        overflow: auto;
        padding: 6px;
        border: var(--border-hair);
        border-radius: var(--radius-control);
      }
      .bonus-search__loading {
        display: grid;
        gap: 6px;
        padding: var(--sp-2) 10px;
      }
      .bonus-search__option {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--sp-3);
        padding: var(--sp-2) 10px;
        border: 0;
        border-radius: var(--radius-sm-control);
        background: none;
        color: var(--ink);
        font: inherit;
        font-size: var(--fs-meta);
        text-align: left;
        cursor: pointer;
      }
      .bonus-search__option:hover {
        background: var(--surface-sunk);
      }
      .bonus-search__option:focus-visible {
        outline: var(--border-focus);
        outline-offset: -2px;
      }
      .bonus-search__name {
        min-width: 0;
        font-weight: 600;
      }
      .bonus-search__meta {
        flex: none;
        font-size: var(--fs-label);
        font-weight: 400;
        color: var(--ink-muted);
        font-variant-numeric: var(--tnum);
      }
      .bonus-search__name .bonus-search__meta {
        display: block;
      }
      .bonus-search__message {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: var(--sp-3);
        padding: var(--sp-3);
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
    `,
  ],
})
export class BonusProductSearch {
  private readonly orderSvc = inject(OrderAdminService);

  readonly picked = output<BonusProductOptionView>();

  protected readonly quantityLabel = quantityLabel;
  protected readonly query = signal('');
  private readonly attempt = signal(0);
  private readonly request = computed(() => ({
    query: this.query().trim(),
    attempt: this.attempt(),
  }));
  protected readonly state = signal<SearchState>({ status: 'loading' });

  constructor() {
    toObservable(this.request)
      .pipe(
        switchMap(({ query }, index) =>
          // La primera lista (campo vacío) sale al abrir, sin esperar.
          timer(index === 0 ? 0 : DEBOUNCE_MS).pipe(
            switchMap(() => this.orderSvc.bonusProducts(query)),
            map((options): SearchState => ({ status: 'ready', query, options })),
            catchError(() => of<SearchState>({ status: 'error' })),
            startWith<SearchState>({ status: 'loading' }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected retry(): void {
    this.attempt.update((n) => n + 1);
  }
}
