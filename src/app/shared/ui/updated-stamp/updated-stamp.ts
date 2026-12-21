import { Component, input } from '@angular/core';

/**
 * "● Actualizado HH:mm" (+ aviso opcional "No se pudo actualizar") (md 103 §3, md 104 §3). El punto late suave solo
 * con `live` (la fecha es hoy y la página se refresca sola): es una de las
 * pocas animaciones en bucle permitidas. Quieto con movimiento reducido.
 */
@Component({
  selector: 'ui-updated-stamp',
  template: `
    <span class="uus-dot" [class.on]="live() && !failed()" aria-hidden="true"></span>
    Actualizado {{ time() }}
    @if (failed()) {
      <span class="uus-failed" role="status">
        <span class="material-icons" aria-hidden="true">sync_problem</span>
        No se pudo actualizar
      </span>
    }
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }
      .uus-dot {
        width: var(--sp-2);
        height: var(--sp-2);
        border-radius: 50%;
        background: var(--ink-muted);
      }
      .uus-failed {
        display: inline-flex;
        align-items: center;
        gap: var(--sp-1);
        margin-left: var(--sp-1);
        color: var(--tone-warn);
        font-weight: 600;
      }
      .uus-failed .material-icons {
        font-size: 16px;
      }
      .uus-dot.on {
        background: var(--tone-ok);
        animation: uus-live 2.4s infinite;
      }
      @keyframes uus-live {
        0% {
          box-shadow: 0 0 0 0 color-mix(in srgb, var(--tone-ok) 45%, transparent);
        }
        70%,
        100% {
          box-shadow: 0 0 0 6px transparent;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .uus-dot.on {
          animation: none;
        }
      }
    `,
  ],
})
export class UiUpdatedStamp {
  /** "17:48". */
  readonly time = input.required<string>();
  readonly live = input(false);
  /**
   * Falló el último refresco: la hora queda en el último éxito y se avisa
   * "No se pudo actualizar" (md 104 §7). El siguiente éxito lo quita.
   */
  readonly failed = input(false);
}
