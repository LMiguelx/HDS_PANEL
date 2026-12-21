import { Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiInfoTip } from '../../../shared/ui/info-tip/info-tip';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { SegmentAdminService } from '../segment-admin';
import { SegmentHistory } from '../segment.models';
import {
  historyDateText,
  historyFileTip,
  historyMethodText,
  historyNumbers,
} from '../domain/segment-detail';

type HistoryState =
  { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; rows: SegmentHistory[] };

/**
 * Pestaña "Historial de cargas" (md 108 §6.2). `version` cambia cuando el
 * padre agrega o quita clientes, para mostrar la carga nueva.
 */
@Component({
  selector: 'app-segment-history-tab',
  imports: [UiEmpty, UiInfoTip, UiSkeleton],
  template: `
    @switch (state().kind) {
      @case ('loading') {
        <div class="seg-history__skeleton" role="status" aria-label="Cargando historial">
          @for (i of [1, 2, 3]; track i) {
            <div class="seg-history__skeleton-row">
              <ui-skeleton width="16%" [height]="12" />
              <ui-skeleton width="30%" [height]="12" />
              <ui-skeleton width="14%" [height]="12" />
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
          title="No se pudo cargar el historial"
          actionLabel="Reintentar"
          (action)="retry()"
        />
      }
      @default {
        @if (!rows().length) {
          <ui-empty
            compact
            variant="sin-resultados"
            icon="history"
            title="Sin historial: este segmento se creó antes de que se registraran las cargas."
          />
        } @else {
          <div class="ui-table-scroll">
            <table class="ui-table-grid ui-table-v2 seg-history__table">
              <colgroup>
                <col class="seg-history__col-date" />
                <col />
                <col class="seg-history__col-user" />
                <col class="seg-history__col-num" />
                <col class="seg-history__col-num" />
                <col class="seg-history__col-num seg-history__col-num--wide" />
              </colgroup>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cómo</th>
                  <th>Usuario</th>
                  <th class="num">Agregados</th>
                  <th class="num">Quitados</th>
                  <th class="num">No encontrados</th>
                </tr>
              </thead>
              <tbody>
                @for (h of rows(); track h.historyId) {
                  @let n = numbers(h);
                  <tr>
                    <td class="seg-history__date">{{ dateText(h.createdAt) }}</td>
                    <td>
                      <span class="seg-history__how">
                        <span class="seg-history__how-text" [title]="method(h)">{{
                          method(h)
                        }}</span>
                        @if (fileTip(h); as tip) {
                          <span [uiInfoTip]="tip"></span>
                        }
                      </span>
                    </td>
                    <td class="seg-history__muted seg-history__user" [title]="h.userName">
                      {{ h.userName }}
                    </td>
                    <td class="num">{{ n.added }}</td>
                    <td class="num">{{ n.removed }}</td>
                    <td class="num">{{ n.notFound }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .seg-history__table {
        table-layout: fixed;
        min-width: 720px;
      }
      .seg-history__col-date {
        width: 150px;
      }
      .seg-history__col-user {
        width: 150px;
      }
      .seg-history__col-num {
        width: 120px;
      }
      .seg-history__col-num--wide {
        width: 150px;
      }
      .seg-history__date {
        font-variant-numeric: var(--tnum);
      }
      .seg-history__how {
        display: flex;
        align-items: center;
        gap: var(--sp-1);
        max-width: 100%;
      }
      .seg-history__how-text {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .seg-history__user {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .seg-history__muted {
        color: var(--ink-muted);
      }
      .seg-history__skeleton-row {
        display: flex;
        align-items: center;
        gap: var(--sp-6);
        height: 52px;
        border-bottom: var(--border-hair);
      }
    `,
  ],
})
export class SegmentHistoryTab {
  private api = inject(SegmentAdminService);

  readonly segmentId = input.required<number>();
  readonly version = input(0);

  protected dateText = historyDateText;
  protected method = historyMethodText;
  protected numbers = historyNumbers;
  protected fileTip = historyFileTip;

  protected state = signal<HistoryState>({ kind: 'loading' });
  protected rows = () => {
    const s = this.state();
    return s.kind === 'ok' ? s.rows : [];
  };
  private reloads = signal(0);

  constructor() {
    combineLatest([
      toObservable(this.segmentId),
      toObservable(this.version),
      toObservable(this.reloads),
    ])
      .pipe(
        switchMap(([id]) => {
          this.state.set({ kind: 'loading' });
          return this.api.history(id).pipe(
            map((rows): HistoryState => ({ kind: 'ok', rows })),
            catchError(() => of<HistoryState>({ kind: 'error' })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((s) => this.state.set(s));
  }

  protected retry() {
    this.reloads.update((n) => n + 1);
  }
}
