import { Component, computed, input, model } from '@angular/core';
import { UiButton } from '../button/button';
import { formatInt } from '../../utils/number-format';

/**
 * Paginador v2 (DESIGN.md §11.1): "1–50 de 11,383" + Anterior / páginas /
 * Siguiente. `page` empieza en 0 (como Spring) y es un modelo.
 * Uso: <ui-paginator [(page)]="page" [size]="50" [total]="total()" />
 */
@Component({
  selector: 'ui-paginator',
  imports: [UiButton],
  host: { class: 'ui-paginator' },
  template: `
    <span class="ui-paginator__range">{{ rangeText() }}</span>
    @if (pageCount() > 1) {
      <nav class="ui-paginator__nav" aria-label="Paginación">
        <button
          type="button"
          uiButton
          variant="ghost"
          size="sm"
          [disabled]="page() === 0"
          (click)="go(page() - 1)"
        >
          <span class="material-icons" aria-hidden="true">chevron_left</span>
          Anterior
        </button>
        @for (n of pages(); track $index) {
          @if (n === null) {
            <span class="ui-paginator__gap" aria-hidden="true">…</span>
          } @else {
            <button
              type="button"
              class="ui-paginator__page"
              [class.on]="n === page()"
              [attr.aria-current]="n === page() ? 'page' : null"
              [attr.aria-label]="'Página ' + (n + 1)"
              (click)="go(n)"
            >
              {{ n + 1 }}
            </button>
          }
        }
        <button
          type="button"
          uiButton
          variant="ghost"
          size="sm"
          [disabled]="page() + 1 >= pageCount()"
          (click)="go(page() + 1)"
        >
          Siguiente
          <span class="material-icons" aria-hidden="true">chevron_right</span>
        </button>
      </nav>
    }
  `,
  styles: [
    `
      :host {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--sp-3);
        font-size: 13px;
        color: var(--ink-muted);
      }
      .ui-paginator__range {
        font-variant-numeric: tabular-nums;
      }
      .ui-paginator__nav {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .ui-paginator__nav .material-icons {
        font-size: 18px;
      }
      .ui-paginator__page {
        min-width: 32px;
        height: 32px;
        padding: 0 6px;
        border: 1px solid transparent;
        border-radius: var(--radius-control);
        background: none;
        color: var(--ink);
        font: inherit;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
      }
      .ui-paginator__page:hover {
        background: var(--surface-sunk);
      }
      .ui-paginator__page.on {
        border-color: var(--accent);
        background: var(--accent-wash);
        color: var(--accent-ink);
        font-weight: 600;
      }
      .ui-paginator__page:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .ui-paginator__gap {
        padding: 0 4px;
      }
    `,
  ],
})
export class UiPaginator {
  readonly page = model(0);
  readonly size = input(50);
  readonly total = input(0);

  protected pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.size())));

  protected rangeText = computed(() => {
    const total = this.total();
    if (!total) return '0 de 0';
    const from = this.page() * this.size() + 1;
    const to = Math.min(total, from + this.size() - 1);
    return `${formatInt(from)}–${formatInt(to)} de ${formatInt(total)}`;
  });

  /** Primera, última y las vecinas de la actual; `null` = "…". */
  protected pages = computed<(number | null)[]>(() => {
    const count = this.pageCount();
    const cur = this.page();
    const keep = new Set([0, count - 1, cur - 1, cur, cur + 1]);
    const out: (number | null)[] = [];
    for (let i = 0; i < count; i++) {
      if (!keep.has(i)) continue;
      const prev = out[out.length - 1];
      if (out.length && prev !== null && i - prev > 1) out.push(null);
      out.push(i);
    }
    return out;
  });

  protected go(n: number) {
    const target = Math.min(this.pageCount() - 1, Math.max(0, n));
    if (target !== this.page()) this.page.set(target);
  }
}
