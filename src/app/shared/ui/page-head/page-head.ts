import { Component, input } from '@angular/core';

/**
 * Cabecera de página de la plantilla Reporte y dashboard (DESIGN.md §10.5;
 * md 103 §3, md 104 §3): a la izquierda eyebrow, título 28/700 y línea
 * meta; a la derecha las herramientas que se proyectan. Sin título queda
 * solo la fila de herramientas, alineada a la derecha (p. ej. dentro de
 * una pestaña que ya tiene la cabecera de su página).
 */
@Component({
  selector: 'ui-page-head',
  template: `
    @if (title()) {
      <div class="uph-text">
        @if (eyebrow()) {
          <p class="uph-eyebrow">{{ eyebrow() }}</p>
        }
        <h1 class="uph-title">{{ title() }}</h1>
        @if (meta()) {
          <p class="uph-meta">{{ meta() }}</p>
        }
      </div>
    }
    <div class="uph-actions">
      <ng-content />
    </div>
  `,
  styles: [
    `
      :host {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--sp-4) var(--sp-6);
        margin-bottom: var(--sp-5);
      }
      .uph-eyebrow {
        margin: 0 0 var(--sp-1);
        font-size: var(--fs-label);
        font-weight: 600;
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .uph-title {
        margin: 0;
        font-size: var(--fs-metric); // 28/700 (prototipo)
        line-height: 1.2;
        font-weight: 700;
        letter-spacing: -0.01em;
      }
      .uph-meta {
        margin: 6px 0 0;
        color: var(--ink-muted);
      }
      .uph-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--sp-2);
        margin-left: auto;
      }
    `,
  ],
})
export class UiPageHead {
  readonly eyebrow = input('');
  /** Vacío = solo la fila de herramientas. */
  readonly title = input('');
  readonly meta = input('');
}
