import { Component, booleanAttribute, input, output } from '@angular/core';
import { UiButton } from '../button/button';

export type UiEmptyVariant = 'al-dia' | 'sin-resultados' | 'sin-permisos' | 'error';

/**
 * Estado vacío: siempre título + qué hacer + una acción. Alineado a la
 * izquierda, sin ilustración.
 */
@Component({
  selector: 'ui-empty',
  imports: [UiButton],
  template: `
    <div
      class="ui-empty"
      [class.ui-empty-compact]="compact()"
      [class.ui-empty-error]="variant() === 'error'"
    >
      @if (icon()) {
        <span class="ui-empty-icon material-icons" aria-hidden="true">{{ icon() }}</span>
      }
      @if (eyebrow()) {
        <div class="ui-empty-eyebrow">{{ eyebrow() }}</div>
      }
      <h3 class="ui-empty-title">{{ title() }}</h3>
      <p class="ui-empty-body">{{ body() }}</p>
      @if (actionLabel()) {
        <button uiButton variant="secondary" (click)="action.emit()">{{ actionLabel() }}</button>
      }
    </div>
  `,
  styles: [
    `
      .ui-empty {
        border: 1px solid var(--hairline);
        padding: 48px 32px;
        text-align: left;
        max-width: 560px;
      }
      /* Compacto: dentro de una tarjeta (vacío de un bloque), centrado y sin borde. */
      .ui-empty-compact {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        max-width: none;
        min-height: 160px;
        padding: 28px var(--sp-4);
        border: 0;
        text-align: center;
        color: var(--ink-muted);
      }
      .ui-empty-icon {
        font-size: 28px;
        color: var(--divider);
      }
      .ui-empty-error .ui-empty-icon {
        color: var(--tone-danger);
      }
      .ui-empty-compact .ui-empty-title {
        margin: 0;
        font-size: var(--fs-body);
        font-weight: 700;
      }
      .ui-empty-compact .ui-empty-body {
        margin: 0;
        font-size: var(--fs-meta);
      }
      .ui-empty-eyebrow {
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .ui-empty-title {
        font-size: 22px;
        margin: 6px 0 8px;
        color: var(--ink);
      }
      .ui-empty-body {
        font-size: 14px;
        color: var(--ink-muted);
        margin: 0 0 16px;
        line-height: 1.5;
      }
    `,
  ],
})
export class UiEmpty {
  variant = input<UiEmptyVariant>('al-dia');
  eyebrow = input('');
  title = input.required<string>();
  body = input('');
  actionLabel = input('');
  /** Ícono (ligadura de Material Icons) sobre el título. Opcional. */
  icon = input('');
  /** Versión chica y centrada para el vacío de un bloque dentro de una tarjeta. */
  compact = input(false, { transform: booleanAttribute });

  action = output<void>();
}
