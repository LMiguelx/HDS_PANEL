import { Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStatus } from '../../../shared/ui/status/status';
import { UiTag } from '../../../shared/ui/tag/tag';
import { SegmentAdminService } from '../segment-admin';
import { SegmentPromo } from '../segment.models';
import { promoModeText, promoRangeText, promoStatusTone } from '../domain/segment-detail';

type PromosState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; promos: SegmentPromo[] };

/**
 * Pestaña "Promociones que lo usan" (md 108 §6.2). Clic en la fila abre el
 * detalle de la promoción.
 */
@Component({
  selector: 'app-segment-promos-tab',
  imports: [RouterLink, UiEmpty, UiSkeleton, UiStatus, UiTag],
  template: `
    @switch (state().kind) {
      @case ('loading') {
        <div class="seg-promos__skeleton" role="status" aria-label="Cargando promociones">
          @for (i of [1, 2, 3]; track i) {
            <div class="seg-promos__skeleton-row">
              <ui-skeleton width="32%" [height]="12" />
              <ui-skeleton width="16%" [height]="12" />
              <ui-skeleton width="10%" [height]="12" />
              <ui-skeleton width="10%" [height]="12" />
            </div>
          }
        </div>
      }
      @case ('error') {
        <ui-empty
          compact
          variant="error"
          icon="error_outline"
          title="No se pudieron cargar las promociones"
          actionLabel="Reintentar"
          (action)="retry()"
        />
      }
      @default {
        @if (!promos().length) {
          <ui-empty
            compact
            variant="sin-resultados"
            icon="sell"
            title="Ninguna promoción usa este segmento"
          />
        } @else {
          <div class="ui-table-scroll">
            <table class="ui-table-grid ui-table-v2 seg-promos__table">
              <colgroup>
                <col />
                <col class="seg-promos__col-range" />
                <col class="seg-promos__col-mode" />
                <col class="seg-promos__col-status" />
              </colgroup>
              <thead>
                <tr>
                  <th>Promoción</th>
                  <th>Vigencia</th>
                  <th>Cómo lo usa</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                @for (p of promos(); track p.promoId) {
                  <tr class="seg-promos__row" (click)="open(p, $event)">
                    <td>
                      <a
                        class="seg-promos__name"
                        [title]="p.name"
                        [routerLink]="['/promociones', p.promoId]"
                        >{{ p.name }}</a
                      >
                      <div class="seg-promos__meta">{{ p.code }}</div>
                    </td>
                    <td class="seg-promos__range">{{ range(p) }}</td>
                    <td>
                      <ui-tag
                        [color]="
                          p.mode === 'EXCLUDE' ? 'var(--tone-danger)' : 'var(--chart-series-5)'
                        "
                        >{{ modeText(p.mode) }}</ui-tag
                      >
                    </td>
                    <td>
                      <ui-status [label]="p.statusLabel" [tone]="tone(p.status)" />
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="seg-promos__note">
            <span class="material-icons" aria-hidden="true">info</span>
            Si agregas o quitas clientes, el cambio se aplica a estas promociones desde el siguiente
            pedido.
          </p>
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .seg-promos__table {
        table-layout: fixed;
        min-width: 640px;
      }
      .seg-promos__col-range {
        width: 170px;
      }
      .seg-promos__col-mode {
        width: 130px;
      }
      .seg-promos__col-status {
        width: 130px;
      }
      .seg-promos__row {
        cursor: pointer;
      }
      .seg-promos__name {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 600;
        color: var(--ink);
        text-decoration: none;
      }
      .seg-promos__name:hover {
        text-decoration: underline;
      }
      .seg-promos__meta {
        margin-top: 2px;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .seg-promos__range {
        font-variant-numeric: var(--tnum);
        color: var(--ink-muted);
      }
      .seg-promos__note {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-2);
        margin: 10px 0 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .seg-promos__note .material-icons {
        font-size: 18px;
      }
      .seg-promos__skeleton-row {
        display: flex;
        align-items: center;
        gap: var(--sp-6);
        height: 52px;
        border-bottom: var(--border-hair);
      }
    `,
  ],
})
export class SegmentPromosTab {
  private api = inject(SegmentAdminService);
  private router = inject(Router);

  readonly segmentId = input.required<number>();

  protected range = promoRangeText;
  protected modeText = promoModeText;
  protected tone = promoStatusTone;

  protected state = signal<PromosState>({ kind: 'loading' });
  protected promos = () => {
    const s = this.state();
    return s.kind === 'ok' ? s.promos : [];
  };
  private reloads = signal(0);

  constructor() {
    combineLatest([toObservable(this.segmentId), toObservable(this.reloads)])
      .pipe(
        switchMap(([id]) => {
          this.state.set({ kind: 'loading' });
          return this.api.promos(id).pipe(
            map((promos): PromosState => ({ kind: 'ok', promos })),
            catchError(() => of<PromosState>({ kind: 'error' })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((s) => this.state.set(s));
  }

  protected retry() {
    this.reloads.update((n) => n + 1);
  }

  protected open(p: SegmentPromo, ev: MouseEvent) {
    if ((ev.target as HTMLElement).closest('a')) return;
    this.router.navigate(['/promociones', p.promoId]);
  }
}
