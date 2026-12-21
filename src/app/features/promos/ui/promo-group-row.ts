import { Component, computed, input, output } from '@angular/core';
import { PromoBrandGroup, groupPills } from '../domain/promo-groups';

/**
 * Fila de grupo de marca del listado (md 107 §6.4). Se usa sobre un `<tr>`;
 * toda la fila es el botón que abre o cierra el grupo.
 * Uso: <tr promoGroupRow [group]="g" [open]="isOpen(g.key)" [colspan]="7" (toggle)="…"></tr>
 */
@Component({
  selector: 'tr[promoGroupRow]',
  host: { class: 'promo-group-row', '[class.promo-group-row--closed]': '!open()' },
  template: `
    <td [attr.colspan]="colspan()">
      <button
        type="button"
        class="promo-group-row__btn"
        [attr.aria-expanded]="open()"
        (click)="toggle.emit()"
      >
        <span class="material-icons promo-group-row__icon" aria-hidden="true">expand_more</span>
        <span class="promo-group-row__name">{{ group().key }}</span>
        @for (pill of pills(); track pill.text) {
          <span class="promo-group-row__pill" [class.promo-group-row__pill--warn]="pill.warn">{{
            pill.text
          }}</span>
        }
      </button>
    </td>
  `,
  styles: [
    `
      :host > td {
        padding: 0 !important;
        background: var(--surface-sunk) !important;
        position: static !important;
      }
      .promo-group-row__btn {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        width: 100%;
        min-height: 44px;
        padding: 8px var(--sp-3);
        border: 0;
        background: none;
        color: var(--ink);
        font: inherit;
        font-size: 13px;
        text-align: left;
        cursor: pointer;
      }
      .promo-group-row__btn:focus-visible {
        outline: var(--border-focus);
        outline-offset: -2px;
      }
      .promo-group-row__icon {
        font-size: 18px;
        color: var(--ink-muted);
        transition: transform var(--dur-base) var(--ease-standard);
      }
      :host(.promo-group-row--closed) .promo-group-row__icon {
        transform: rotate(-90deg);
      }
      .promo-group-row__name {
        font-weight: 600;
      }
      .promo-group-row__pill {
        display: inline-flex;
        align-items: center;
        height: 20px;
        padding: 0 7px;
        border-radius: 6px;
        border: 1px solid var(--hairline);
        background: var(--surface);
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
      }
      .promo-group-row__pill--warn {
        color: var(--tone-warn);
        border-color: color-mix(in srgb, var(--tone-warn) 30%, var(--hairline));
      }
    `,
  ],
})
export class PromoGroupRow {
  readonly group = input.required<PromoBrandGroup>();
  readonly open = input(false);
  readonly colspan = input(7);
  readonly toggle = output<void>();

  protected pills = computed(() => groupPills(this.group()));
}
