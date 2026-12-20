import { Component, input } from '@angular/core';

/**
 * Esqueleto de carga (DESIGN.md §11.1, §15): un bloque `--faint` con brillo
 * suave en bucle de 1.4 s; con movimiento reducido queda quieto. Se arma la
 * forma del contenido combinando varios. Decorativo: quien lo usa marca su
 * zona con `role="status"` y `aria-label="Cargando"`.
 */
@Component({
  selector: 'ui-skeleton',
  host: {
    class: 'ui-skeleton',
    'aria-hidden': 'true',
    '[style.width]': 'width()',
    '[style.height.px]': 'height()',
  },
  template: '',
  styles: [
    `
      :host {
        display: block;
        border-radius: var(--radius-sm-control);
        background: linear-gradient(
          90deg,
          var(--faint) 0%,
          color-mix(in srgb, var(--faint) 40%, var(--surface)) 50%,
          var(--faint) 100%
        );
        background-size: 200% 100%;
        animation: ui-skeleton-shine 1.4s linear infinite;
      }
      @keyframes ui-skeleton-shine {
        from {
          background-position: 200% 0;
        }
        to {
          background-position: -200% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        :host {
          animation: none;
        }
      }
    `,
  ],
})
export class UiSkeleton {
  /** Alto en px. */
  readonly height = input(14);
  /** Ancho CSS (`100%`, `180px`, `60%`…). */
  readonly width = input('100%');
}
