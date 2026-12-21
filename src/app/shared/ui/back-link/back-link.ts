import { Component } from '@angular/core';

/**
 * Enlace "← Volver a…" arriba del título de un detalle (md 108 §3.2,
 * prototipo `.back`). Se pone sobre un `<a>` con `routerLink`; el texto
 * se proyecta.
 */
@Component({
  selector: 'a[uiBackLink]',
  host: { class: 'ui-back-link' },
  template: `<span class="material-icons" aria-hidden="true">arrow_back</span><ng-content />`,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
        margin-bottom: var(--sp-2);
        font-size: 13px;
        font-weight: 600;
        color: var(--accent-ink);
        text-decoration: none;
        border-radius: var(--radius-sm-control);
      }
      :host:hover {
        text-decoration: underline;
      }
      :host:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }
      .material-icons {
        font-size: 18px;
      }
    `,
  ],
})
export class UiBackLink {}
