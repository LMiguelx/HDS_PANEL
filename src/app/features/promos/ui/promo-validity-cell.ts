import { Component, input } from '@angular/core';
import { UiProgressLine } from '../../../shared/ui/progress-line/progress-line';
import { PromoValidity } from '../domain/promo-validity';

/** Celda Vigencia del listado (md 107 §6.6): fechas, días y barra fina. */
@Component({
  selector: 'promo-validity-cell',
  imports: [UiProgressLine],
  host: { class: 'promo-validity', '[class.promo-validity--near]': 'validity().near' },
  template: `
    <span class="promo-validity__range">{{ validity().range }}</span>
    @if (validity().text) {
      <span class="promo-validity__text">{{ validity().text }}</span>
    }
    @if (validity().bar !== null) {
      <ui-progress-line
        class="promo-validity__bar"
        [value]="validity().bar ?? 0"
        [tone]="validity().near ? 'warning' : 'accent'"
      />
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        flex-direction: column;
        gap: 2px;
        max-width: 100%;
        font-variant-numeric: tabular-nums;
      }
      .promo-validity__range {
        font-size: 13px;
        color: var(--ink);
        white-space: nowrap;
      }
      .promo-validity__text {
        font-size: 12px;
        color: var(--ink-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      :host(.promo-validity--near) .promo-validity__text {
        color: var(--tone-warn);
        font-weight: 600;
      }
      .promo-validity__bar {
        margin-top: 4px;
      }
    `,
  ],
})
export class PromoValidityCell {
  readonly validity = input.required<PromoValidity>();
}
