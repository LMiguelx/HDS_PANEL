import { Component, input } from '@angular/core';

/**
 * Etiqueta chica v2 (11/600, alto 20, radio 6): texto en `color` sobre ese
 * color al `mix` % con la superficie, con ícono opcional de 14 px. Para
 * canales, alertas y otras marcas cortas dentro de filas y tablas.
 * Uso: <ui-tag color="var(--tone-warn)" [mix]="14" icon="trending_down">Bajo la mediana</ui-tag>
 */
@Component({
  selector: 'ui-tag',
  host: { '[style.--tag]': 'color()', '[style.--tag-mix.%]': 'mix()' },
  template: `
    @if (icon()) {
      <span class="material-icons" aria-hidden="true">{{ icon() }}</span>
    }
    <ng-content />
  `,
  styles: [
    `
      :host {
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        height: 20px;
        padding: 0 7px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.02em;
        line-height: 1;
        white-space: nowrap;
        color: var(--tag);
        background: color-mix(in srgb, var(--tag) var(--tag-mix), var(--surface));
      }
      .material-icons {
        font-size: 14px;
      }
    `,
  ],
})
export class UiTag {
  /** Color del texto y base del fondo (un token: `var(--chart-series-1)`…). */
  readonly color = input('var(--ink-muted)');
  /** % del color en el fondo. */
  readonly mix = input(12);
  readonly icon = input('');
}
