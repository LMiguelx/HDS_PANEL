import { Component, computed, input } from '@angular/core';

export type UiAlertTone = 'info' | 'ok' | 'warn' | 'danger';

const TONE_ICON: Record<UiAlertTone, string> = {
  info: 'info',
  ok: 'check_circle',
  warn: 'warning',
  danger: 'error',
};

/**
 * Aviso en línea por tono (DESIGN.md §11.4): fondo lavado del tono, borde del
 * tono al 30 %, ícono + título + texto. El texto va proyectado.
 * Uso: <ui-alert tone="danger" title="No pudimos iniciar sesión">{{ detalle }}</ui-alert>
 */
@Component({
  selector: 'ui-alert',
  host: {
    class: 'ui-alert',
    '[attr.data-tone]': 'tone()',
    '[attr.role]': 'tone() === "danger" || tone() === "warn" ? "alert" : "status"',
  },
  template: `
    <span class="material-icons ui-alert-icon" aria-hidden="true">{{ shownIcon() }}</span>
    <div class="ui-alert-body">
      @if (title()) {
        <strong class="ui-alert-title">{{ title() }}</strong>
      }
      <ng-content />
    </div>
    <ng-content select="[alertAction]" />
  `,
  styles: [
    `
      :host {
        --tone: var(--tone-info);
        display: flex;
        align-items: flex-start;
        gap: var(--sp-3);
        padding: var(--sp-3) var(--sp-4);
        border-radius: var(--radius-control);
        background: color-mix(in srgb, var(--tone) 12%, var(--surface));
        border: 1px solid color-mix(in srgb, var(--tone) 30%, transparent);
        color: var(--ink);
        font-size: var(--fs-meta);
        line-height: var(--lh-meta);
      }
      :host([data-tone='ok']) {
        --tone: var(--tone-ok);
      }
      :host([data-tone='warn']) {
        --tone: var(--tone-warn);
      }
      :host([data-tone='danger']) {
        --tone: var(--tone-danger);
      }
      .ui-alert-icon {
        flex: none;
        font-size: var(--fs-icon-sm);
        color: var(--tone);
      }
      .ui-alert-body {
        flex: 1;
        min-width: 0;
      }
      .ui-alert-title {
        display: block;
        font-size: var(--fs-body);
        font-weight: 600;
      }
    `,
  ],
})
export class UiAlert {
  tone = input<UiAlertTone>('info');
  title = input('');
  /** Ícono propio; vacío = el del tono. */
  icon = input('');

  protected shownIcon = computed(() => this.icon() || TONE_ICON[this.tone()]);
}
