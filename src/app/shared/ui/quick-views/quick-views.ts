import { Component, ElementRef, input, model, viewChildren } from '@angular/core';

export interface UiQuickView<T extends string = string> {
  value: T;
  label: string;
  icon: string;
  /** `null` = sin dato (muestra "—"); `undefined` = cargando (esqueleto). */
  count: number | null | undefined;
  /** Contador en tono warning mientras la vista NO está activa. */
  tone?: 'warn';
}

/**
 * Vistas rápidas excluyentes (md 107 §6.2): fila de botones con ícono,
 * nombre y contador; una sola activa (`--accent-wash`, borde `--accent`,
 * contador en pill `--accent`). `role="tablist"`, se recorre con flechas.
 * Uso: <ui-quick-views ariaLabel="Vistas" [views]="views()" [(value)]="view" />
 */
@Component({
  selector: 'ui-quick-views',
  host: { role: 'tablist', '[attr.aria-label]': 'ariaLabel() || null' },
  template: `
    @for (v of views(); track v.value; let i = $index) {
      <button
        #tab
        type="button"
        role="tab"
        class="ui-qv"
        [class.on]="v.value === value()"
        [class.warn]="v.tone === 'warn' && v.value !== value()"
        [attr.aria-selected]="v.value === value()"
        [attr.tabindex]="v.value === value() ? 0 : -1"
        (click)="value.set(v.value)"
        (keydown)="onKey($event, i)"
      >
        <span class="material-icons" aria-hidden="true">{{ v.icon }}</span>
        {{ v.label }}
        @if (v.count === undefined) {
          <span class="ui-qv-count ui-qv-loading" aria-label="Cargando"></span>
        } @else {
          <span class="ui-qv-count">{{ v.count === null ? '—' : v.count }}</span>
        }
      </button>
    }
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
      }
      .ui-qv {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-2);
        height: 34px;
        min-height: 0;
        padding: 0 var(--sp-3);
        border: var(--border-hair);
        border-radius: var(--radius-pill);
        background: var(--surface);
        font: inherit;
        font-size: var(--fs-meta);
        font-weight: 600;
        color: var(--ink);
        white-space: nowrap;
        cursor: pointer;
        transition:
          background var(--dur-fast) var(--ease-standard),
          border-color var(--dur-fast) var(--ease-standard);
      }
      .ui-qv:hover {
        background: var(--surface-sunk);
      }
      .ui-qv:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .ui-qv .material-icons {
        font-size: var(--sp-4);
        color: var(--ink-muted);
      }
      .ui-qv.on {
        background: var(--accent-wash);
        border-color: var(--accent);
        color: var(--accent-ink);
      }
      .ui-qv.on .material-icons {
        color: var(--accent-ink);
      }
      .ui-qv-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 20px;
        padding: 0 6px;
        border-radius: var(--radius-pill);
        background: var(--surface-sunk);
        font-size: var(--fs-label);
        font-variant-numeric: tabular-nums;
        color: var(--ink);
      }
      .ui-qv.on .ui-qv-count {
        background: var(--accent);
        color: var(--on-accent);
      }
      .ui-qv.warn .ui-qv-count {
        background: color-mix(in srgb, var(--tone-warn) 16%, var(--surface));
        color: var(--tone-warn);
      }
      .ui-qv-loading {
        width: 22px;
        background: var(--faint);
        animation: ui-qv-pulse 1.2s ease-in-out infinite;
      }
      @keyframes ui-qv-pulse {
        50% {
          opacity: 0.5;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .ui-qv-loading {
          animation: none;
        }
      }
    `,
  ],
})
export class UiQuickViews<T extends string = string> {
  readonly views = input.required<UiQuickView<T>[]>();
  readonly value = model.required<T>();
  readonly ariaLabel = input('');

  private readonly tabs = viewChildren<ElementRef<HTMLButtonElement>>('tab');

  protected onKey(e: KeyboardEvent, i: number): void {
    const n = this.views().length;
    const next =
      e.key === 'ArrowRight'
        ? (i + 1) % n
        : e.key === 'ArrowLeft'
          ? (i - 1 + n) % n
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    this.value.set(this.views()[next].value);
    this.tabs()[next]?.nativeElement.focus();
  }
}
