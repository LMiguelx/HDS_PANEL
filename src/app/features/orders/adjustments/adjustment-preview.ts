import { Component, computed, input } from '@angular/core';
import { UiAlert } from '../../../shared/ui/alert/alert';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { formatSoles } from '../../../shared/pipes/money';
import { PreviewRow } from './adjustment-preview-rows';

export type AdjustmentPreviewState =
  | { status: 'invalid'; message: string }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; before: number | null; after: number; rows: PreviewRow[] };

/** Vista previa de una regla antes de guardarla — md 109, sección 6.3. Solo pinta. */
@Component({
  selector: 'app-adjustment-preview',
  imports: [UiAlert, UiSkeleton],
  template: `
    <section class="adj-preview" aria-live="polite" aria-label="Vista previa">
      <div class="adj-preview__head">Vista previa{{ total() }}</div>
      @let s = state();
      @switch (s.status) {
        @case ('invalid') {
          <div class="adj-preview__row adj-preview__muted">{{ s.message }}</div>
        }
        @case ('loading') {
          @for (i of [1, 2, 3]; track i) {
            <div class="adj-preview__row" role="status" aria-label="Cargando">
              <ui-skeleton width="45%" />
              <ui-skeleton width="25%" />
            </div>
          }
        }
        @case ('error') {
          <ui-alert tone="danger" class="adj-preview__error">{{ s.message }}</ui-alert>
        }
        @case ('ready') {
          @for (row of s.rows; track row.key) {
            <div class="adj-preview__row" [class.adj-preview__row--off]="!row.applies">
              <span class="adj-preview__name">
                {{ row.name }}
                @if (!row.applies || !row.before) {
                  <span class="adj-preview__muted adj-preview__note">{{ row.note }}</span>
                }
              </span>
              <span class="adj-preview__value">
                @if (!row.applies) {
                  sin cambio
                } @else if (row.before) {
                  {{ row.before }} → <b>{{ row.after }}</b>
                } @else {
                  {{ row.after }}
                  @if (row.stockPending) {
                    · <b class="adj-preview__warn">pendiente de stock</b>
                  }
                }
              </span>
            </div>
          }
        }
      }
      @if (s.status !== 'invalid') {
        @if (replaces()) {
          <div class="adj-preview__row adj-preview__muted">
            <span class="adj-preview__swap">
              <span class="material-icons" aria-hidden="true">swap_horiz</span>
              Reemplaza: {{ replaces() }}
            </span>
          </div>
        }
        @if (brandScope()) {
          <div class="adj-preview__row adj-preview__muted">
            También valdrá para los productos de esta marca que se agreguen después.
          </div>
        }
      }
    </section>
  `,
  styles: [
    `
      .adj-preview {
        border: var(--border-hair);
        border-radius: var(--radius-md);
        overflow: hidden;
      }
      .adj-preview__head {
        padding: var(--sp-2) var(--sp-3);
        background: var(--surface-sunk);
        font-size: var(--fs-label);
        font-weight: 600;
        color: var(--ink-muted);
        font-variant-numeric: var(--tnum);
      }
      .adj-preview__row {
        display: flex;
        justify-content: space-between;
        gap: var(--sp-3);
        padding: var(--sp-2) var(--sp-3);
        border-top: var(--border-hair);
        font-size: var(--fs-meta);
        font-variant-numeric: var(--tnum);
      }
      .adj-preview__row--off,
      .adj-preview__muted {
        color: var(--ink-muted);
      }
      .adj-preview__name {
        min-width: 0;
      }
      .adj-preview__note {
        display: block;
        font-size: var(--fs-label);
      }
      .adj-preview__value {
        flex: none;
        max-width: 60%;
        text-align: right;
      }
      .adj-preview__warn {
        color: var(--tone-warn);
      }
      .adj-preview__swap {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
      }
      .adj-preview__swap .material-icons {
        font-size: var(--fs-icon-sm);
      }
      .adj-preview__error {
        margin: var(--sp-3);
      }
    `,
  ],
})
export class AdjustmentPreview {
  readonly state = input.required<AdjustmentPreviewState>();
  /** "{efecto} · {alcance}" de la regla que se pierde; vacío si no pisa ninguna. */
  readonly replaces = input('');
  readonly brandScope = input(false);

  protected readonly total = computed(() => {
    const s = this.state();
    return s.status === 'ready'
      ? ` · Total ${formatSoles(s.before)} → ${formatSoles(s.after)}`
      : '';
  });
}
