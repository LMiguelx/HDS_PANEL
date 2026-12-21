import { Component, booleanAttribute, input, model } from '@angular/core';

let nextId = 0;

/**
 * Interruptor 56×30. La explicación va siempre al lado, nunca en tooltip.
 * Uso: <ui-toggle [(checked)]="combina" label="Se combina con otras promociones" />
 *
 * `compact` (v2, opt-in): interruptor 32×18 con el texto a la derecha, en
 * 13/600, para filtros dentro de una tarjeta. `tone="warn"` lo pinta en
 * --tone-warn cuando está activo (p. ej. "Solo alertas").
 */
@Component({
  selector: 'ui-toggle',
  host: { '[class.compact]': 'compact()', '[attr.data-tone]': 'tone()' },
  template: `
    @if (compact()) {
      <button
        type="button"
        role="switch"
        class="ui-toggle-compact"
        [class.on]="checked()"
        [attr.aria-checked]="checked()"
        [disabled]="disabled() || saving()"
        (click)="onToggle()"
      >
        <span class="ui-toggle-track sm" [class.on]="checked()"
          ><span class="ui-toggle-knob"></span
        ></span>
        {{ label() }}
      </button>
    } @else {
      <div class="ui-toggle-row">
        @if (label()) {
          <div class="ui-toggle-label">
            <span class="ui-toggle-title">{{ label() }}</span>
            <span class="ui-toggle-state">{{ checked() ? 'Activado' : 'Desactivado' }}</span>
          </div>
        }
        <button
          type="button"
          role="switch"
          [id]="id"
          class="ui-toggle-track"
          [class.on]="checked()"
          [attr.aria-checked]="checked()"
          [disabled]="disabled() || saving()"
          (click)="onToggle()"
        >
          <span class="ui-toggle-knob"></span>
        </button>
      </div>
      @if (hint()) {
        <div class="ui-toggle-hint">{{ hint() }}</div>
      }
    }
  `,
  styles: [
    `
      .ui-toggle-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
      }
      .ui-toggle-label {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .ui-toggle-title {
        font-weight: 800;
        font-size: 16px;
        color: var(--ink);
      }
      .ui-toggle-state {
        font-size: 13px;
        color: var(--ink-muted);
      }
      .ui-toggle-track {
        appearance: none;
        width: 56px;
        height: 30px;
        min-height: 0;
        flex: none;
        border: 1px solid var(--ink-muted);
        background: var(--surface-sunk);
        border-radius: var(--radius-pill);
        cursor: pointer;
        position: relative;
        padding: 0;
        transition:
          background var(--dur-fast) var(--ease-standard),
          border-color var(--dur-fast) var(--ease-standard);
      }
      .ui-toggle-track.on {
        background: var(--accent);
        border-color: var(--accent);
      }
      .ui-toggle-track:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .ui-toggle-track:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .ui-toggle-knob {
        position: absolute;
        top: 3px;
        left: 3px;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: var(--surface);
        box-shadow: 0 1px 3px var(--scrim);
        transition: transform var(--dur-fast) var(--ease-standard);
      }
      .ui-toggle-track.on .ui-toggle-knob {
        transform: translateX(26px);
      }
      :host([data-tone='warn']) .ui-toggle-track.on {
        background: var(--tone-warn);
        border-color: var(--tone-warn);
      }
      .ui-toggle-compact {
        appearance: none;
        display: inline-flex;
        align-items: center;
        gap: var(--sp-2);
        min-height: 0;
        padding: 0;
        border: 0;
        background: none;
        font: inherit;
        font-size: var(--fs-meta);
        font-weight: 600;
        color: var(--ink);
        white-space: nowrap;
        cursor: pointer;
      }
      .ui-toggle-compact:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .ui-toggle-compact:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
        border-radius: 4px;
      }
      .ui-toggle-track.sm {
        display: inline-block;
        width: 32px;
        height: 18px;
        border: 0;
        background: var(--faint);
      }
      .ui-toggle-track.sm.on {
        background: var(--accent);
      }
      :host([data-tone='warn']) .ui-toggle-track.sm.on {
        background: var(--tone-warn);
      }
      .ui-toggle-track.sm .ui-toggle-knob {
        top: 2px;
        left: 2px;
        width: 14px;
        height: 14px;
      }
      .ui-toggle-track.sm.on .ui-toggle-knob {
        transform: translateX(14px);
      }
      .ui-toggle-compact:disabled .ui-toggle-track {
        opacity: 1;
      }
      .ui-toggle-hint {
        margin-top: 6px;
        font-size: 13px;
        color: var(--ink-muted);
      }
    `,
  ],
})
export class UiToggle {
  label = input('');
  disabled = input(false);
  saving = input(false);
  /** Explicación debajo del interruptor, a todo el ancho. */
  hint = input('');
  /** Variante v2 chica, texto a la derecha (opt-in). */
  compact = input(false, { transform: booleanAttribute });
  /** Color cuando está activo. */
  tone = input<'accent' | 'warn'>('accent');

  checked = model(false);

  protected id = `ui-toggle-${nextId++}`;

  protected onToggle() {
    this.checked.set(!this.checked());
  }
}
