import { CdkTrapFocus } from '@angular/cdk/a11y';
import { Component, input, output } from '@angular/core';

/**
 * Panel lateral derecho v2 (md 106 §6.6): ancho `min(640px, 96vw)`, entra
 * deslizando 280 ms con velo `--scrim` detrás. Se cierra con la ✕, clic en
 * el velo o Esc (emite `closed`; quien lo usa lo quita con `@if`).
 * Slots: `[drawerHead]` (junto a la ✕), el cuerpo con scroll propio y
 * `[drawerFoot]` (acciones fijas abajo).
 */
@Component({
  selector: 'ui-drawer',
  imports: [CdkTrapFocus],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="ui-drawer-scrim" (click)="closed.emit()"></div>
    <aside
      class="ui-drawer"
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="ariaLabel() || null"
      cdkTrapFocus
      cdkTrapFocusAutoCapture
    >
      <header class="ui-drawer-head">
        <div class="ui-drawer-head-main"><ng-content select="[drawerHead]" /></div>
        <button type="button" class="ui-drawer-close" aria-label="Cerrar" (click)="closed.emit()">
          <span class="material-icons" aria-hidden="true">close</span>
        </button>
      </header>
      <div class="ui-drawer-body"><ng-content /></div>
      <ng-content select="[drawerFoot]" />
    </aside>
  `,
  styles: [
    `
      :host {
        position: fixed;
        inset: 0;
        z-index: 60;
      }
      .ui-drawer-scrim {
        position: absolute;
        inset: 0;
        background: var(--scrim);
        animation: ui-drawer-fade var(--dur-base) var(--ease-standard) both;
      }
      .ui-drawer {
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        width: min(640px, 96vw);
        display: flex;
        flex-direction: column;
        background: var(--surface);
        border-left: var(--border-hair);
        box-shadow: var(--elev-dialog);
        animation: ui-drawer-in 280ms var(--ease-standard) both;
      }
      .ui-drawer-head {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-3);
        padding: var(--sp-5) var(--sp-6) var(--sp-4);
        border-bottom: var(--border-hair);
      }
      .ui-drawer-head-main {
        flex: 1;
        min-width: 0;
      }
      .ui-drawer-close {
        flex: none;
        display: grid;
        place-items: center;
        width: 34px;
        height: 34px;
        min-height: 0;
        padding: 0;
        border: 0;
        border-radius: var(--radius-sm-control);
        background: none;
        color: var(--ink-muted);
        cursor: pointer;
      }
      .ui-drawer-close:hover {
        background: var(--surface-sunk);
        color: var(--ink);
      }
      .ui-drawer-close:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .ui-drawer-body {
        flex: 1;
        overflow: auto;
        padding: var(--sp-5) var(--sp-6) var(--sp-6);
        display: flex;
        flex-direction: column;
        gap: var(--sp-5);
      }
      @keyframes ui-drawer-in {
        from {
          transform: translateX(102%);
        }
      }
      @keyframes ui-drawer-fade {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .ui-drawer,
        .ui-drawer-scrim {
          animation: none;
        }
      }
    `,
  ],
})
export class UiDrawer {
  readonly ariaLabel = input('');
  /** ✕, clic en el velo o Esc. */
  readonly closed = output<void>();
}
