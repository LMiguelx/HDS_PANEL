import { Component, input } from '@angular/core';

export interface UiRankRow {
  title: string;
  /** Chip junto al título (canal, marca). */
  tag?: string;
  value: string;
  subValue?: string;
  /** 0..1, ancho de la barra relativo al primero. */
  ratio: number;
}

/**
 * Ranking (md 103 §8): posición (la numera el componente; el 1.º en
 * `--accent`), título con elipsis y su chip, valor y subvalor a la derecha,
 * y debajo una barra de 8 px del color dado. Las barras crecen una vez al
 * aparecer, escalonadas.
 */
@Component({
  selector: 'ui-rank-list',
  template: `
    <ol class="url">
      @for (r of rows(); track $index; let i = $index) {
        <li class="url-row">
          <span class="url-pos" [class.first]="i === 0">{{ i + 1 }}</span>
          <span class="url-name">
            <b [title]="r.title">{{ r.title }}</b>
            @if (r.tag) {
              <span class="url-tag">{{ r.tag }}</span>
            }
          </span>
          <span class="url-val">
            {{ r.value }}
            @if (r.subValue) {
              <small>{{ r.subValue }}</small>
            }
          </span>
          <span class="url-bar">
            <span
              [style.width.%]="r.ratio * 100"
              [style.background]="barColor()"
              [style.animation-delay.ms]="i * 60"
            ></span>
          </span>
        </li>
      }
    </ol>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .url {
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .url-row {
        display: grid;
        grid-template-columns: 24px minmax(0, 1fr) auto;
        align-items: center;
        gap: var(--sp-1) var(--sp-3);
      }
      .url-pos {
        grid-row: span 2;
        width: 24px;
        height: 24px;
        display: grid;
        place-items: center;
        border-radius: 7px;
        background: var(--surface-sunk);
        color: var(--ink-muted);
        font-size: var(--fs-label);
        font-weight: 700;
      }
      .url-pos.first {
        background: var(--accent);
        color: var(--on-accent);
      }
      .url-name {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        min-width: 0;
      }
      .url-name b {
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .url-tag {
        flex: none;
        padding: 1px var(--sp-2);
        border-radius: var(--radius-pill);
        background: var(--surface-sunk);
        color: var(--ink-muted);
        font-size: var(--fs-label);
        white-space: nowrap;
      }
      .url-val {
        text-align: right;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .url-val small {
        display: block;
        font-size: var(--fs-label);
        font-weight: 500;
        color: var(--ink-muted);
      }
      .url-bar {
        grid-column: 2 / 4;
        height: 8px;
        border-radius: 4px;
        background: var(--faint);
        overflow: hidden;
      }
      .url-bar span {
        display: block;
        height: 100%;
        border-radius: 4px;
        transform-origin: left;
        animation: url-grow 600ms var(--ease-standard) both;
      }
      @keyframes url-grow {
        from {
          transform: scaleX(0);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .url-bar span {
          animation: none;
        }
      }
    `,
  ],
})
export class UiRankList {
  readonly rows = input.required<UiRankRow[]>();
  /** Color CSS de las barras, p. ej. `var(--chart-series-1)`. */
  readonly barColor = input('var(--chart-series-1)');
}
