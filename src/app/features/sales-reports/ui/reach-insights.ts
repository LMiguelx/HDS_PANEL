import { Component, input } from '@angular/core';
import { ReachInsight } from '../domain/reach-chart.models';

/**
 * Tarjetas de lectura bajo un gráfico por filas (md 105 §6.3, md 106 §6.4):
 * caja `--surface-sunk`, ícono en `--accent-ink` (o `--tone-warn`), nombre
 * en negrita y una frase.
 */
@Component({
  selector: 'app-reach-insights',
  template: `
    @for (i of items(); track i.icon) {
      <div class="ri">
        <span class="material-icons" [class.warn]="i.warn" aria-hidden="true">{{ i.icon }}</span>
        <div>
          <b>{{ i.name }}</b>
          {{ i.text }}
        </div>
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: var(--sp-3);
        margin-top: var(--sp-4);
      }
      :host:empty {
        display: none;
      }
      .ri {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: var(--sp-3) 14px;
        border-radius: var(--radius-md);
        background: var(--surface-sunk);
        font-size: var(--fs-meta);
      }
      .ri .material-icons {
        font-size: var(--fs-icon);
        color: var(--accent-ink);
      }
      .ri .material-icons.warn {
        color: var(--tone-warn);
      }
      .ri b {
        display: block;
        font-size: var(--fs-body);
      }
    `,
  ],
})
export class ReachInsights {
  readonly items = input.required<ReachInsight[]>();
}
