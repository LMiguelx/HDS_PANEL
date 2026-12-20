import { Component, ElementRef, input, model, viewChildren } from '@angular/core';

export interface UiSegmentedOption<T = string> {
  value: T;
  label: string;
}

/**
 * Segmentado (DESIGN.md §11.3): elección excluyente de pocas opciones en
 * filtros. Contenedor `--surface-sunk` con borde; la elegida en `--surface`
 * con sombra leve. Es un `radiogroup`: Tab entra a la opción elegida y las
 * flechas cambian de opción.
 */
@Component({
  selector: 'ui-segmented',
  template: `
    <div class="useg" role="radiogroup" [attr.aria-label]="ariaLabel()">
      @for (o of options(); track o.value; let i = $index) {
        <button
          #opt
          type="button"
          role="radio"
          class="useg-opt"
          [attr.aria-checked]="o.value === value()"
          [attr.tabindex]="o.value === value() ? 0 : -1"
          (click)="value.set(o.value)"
          (keydown)="onKey($event, i)"
        >
          {{ o.label }}
        </button>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: inline-block;
        max-width: 100%;
      }
      .useg {
        display: inline-flex;
        flex-wrap: wrap;
        gap: var(--sp-half);
        padding: 3px;
        background: var(--surface-sunk);
        border: var(--border-hair);
        border-radius: var(--radius-control);
      }
      .useg-opt {
        height: 28px;
        padding: 0 10px;
        border: 0;
        border-radius: 7px;
        background: none;
        color: var(--ink-muted);
        font: inherit;
        font-size: var(--fs-meta);
        font-weight: 500;
        white-space: nowrap;
        cursor: pointer;
      }
      .useg-opt:hover {
        color: var(--ink);
      }
      .useg-opt[aria-checked='true'] {
        background: var(--surface);
        color: var(--ink);
        font-weight: 600;
        box-shadow: var(--shadow-card);
      }
      .useg-opt:focus-visible {
        outline: var(--border-focus);
        outline-offset: 1px;
      }
    `,
  ],
})
export class UiSegmented<T = string> {
  readonly options = input.required<UiSegmentedOption<T>[]>();
  readonly value = model.required<T>();
  readonly ariaLabel = input('');

  private buttons = viewChildren<ElementRef<HTMLButtonElement>>('opt');

  protected onKey(ev: KeyboardEvent, index: number): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!step) return;
    ev.preventDefault();
    const opts = this.options();
    const next = (index + step + opts.length) % opts.length;
    this.value.set(opts[next].value);
    this.buttons()[next]?.nativeElement.focus();
  }
}
