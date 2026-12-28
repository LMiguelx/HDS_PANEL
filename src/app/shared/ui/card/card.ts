import { Component, computed, input, output } from '@angular/core';

export type UiCardVariant = 'container' | 'section' | 'work' | 'block';

/**
 * Tarjeta del sistema de diseño (ver DESIGN.md): superficie elevada sobre
 * el lienzo de página, radio 14px. `title`/`subtitle` opcionales pintan la
 * cabecera "título + texto de ayuda" que piden las pantallas nuevas; si se
 * omiten, el contenido proyectado ocupa toda la tarjeta como antes.
 *
 * Los manejadores de eventos NO devuelven valor a propósito: en Angular, un
 * manejador que devuelve `false` llama a `preventDefault()`, y eso cancelaba
 * los clics y el Enter de todo lo que hubiera dentro de la tarjeta
 * (checkboxes, enlaces, saltos de línea en un textarea).
 */
@Component({
  selector: 'ui-card',
  template: `
    <div
      class="ui-card"
      [class]="hostClass()"
      [attr.role]="clickable() ? 'button' : null"
      [attr.tabindex]="clickable() ? 0 : null"
      (click)="onClick()"
      (keydown.enter)="onEnter($event)"
    >
      @if (title()) {
        <div class="ui-card-head">
          <div class="ui-card-head-text">
            <h3 class="ui-card-title">
              @if (icon()) {
                <span class="material-icons ui-card-icon" aria-hidden="true">{{ icon() }}</span>
              }
              {{ title() }}
            </h3>
            @if (subtitle()) {
              <p class="ui-card-subtitle">{{ subtitle() }}</p>
            }
          </div>
          <ng-content select="[cardActions]"></ng-content>
        </div>
      }
      <ng-content></ng-content>
    </div>
  `,
  styles: [
    `
      .ui-card {
        background: var(--surface);
        border-radius: var(--radius-card, 0);
      }
      .ui-card-container {
        border: 2px solid var(--divider);
        padding: 18px;
      }
      .ui-card-section {
        border: 1px solid var(--hairline);
        padding: 14px 16px;
      }
      .ui-card-work {
        border: 2px solid var(--divider);
        padding: 18px;
      }
      /* Bloque de dashboard (DESIGN.md §10.5): borde fino, padding 20/24. */
      .ui-card-block {
        border: var(--border-hair);
        box-shadow: var(--shadow-card);
        padding: var(--sp-5) var(--sp-6);
        min-width: 0;
      }
      .ui-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--sp-3);
        margin-bottom: 14px;
      }
      .ui-card-block .ui-card-head {
        margin-bottom: var(--sp-4);
      }
      .ui-card-title {
        margin: 0;
        font-size: 16px;
        font-weight: 700;
        color: var(--ink);
      }
      .ui-card-icon {
        margin-right: var(--sp-1);
        font-size: var(--fs-icon);
        vertical-align: middle;
      }
      .ui-card-highlight {
        border-color: color-mix(in srgb, var(--highlight) 30%, var(--divider));
      }
      .ui-card-highlight .ui-card-head-text {
        flex: 1 1 0;
        min-width: 240px;
      }
      .ui-card-highlight .ui-card-icon {
        color: var(--highlight);
      }
      .ui-card-subtitle {
        margin: 2px 0 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .ui-card-clickable {
        cursor: pointer;
      }
      .ui-card-clickable:hover {
        border-color: var(--accent);
      }
      .ui-card-clickable:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .ui-card-selected {
        border-color: var(--accent);
        background: var(--accent-wash);
      }
      .ui-card-resolved {
        opacity: 0.6;
      }
      .ui-card-saving {
        opacity: 0.75;
        pointer-events: none;
      }
    `,
  ],
})
export class UiCard {
  variant = input<UiCardVariant>('container');
  clickable = input(false);
  selected = input(false);
  resolved = input(false);
  saving = input(false);
  title = input('');
  subtitle = input('');
  /** Ícono (ligadura de Material Icons) antes del título. Opcional. */
  icon = input('');
  /** Borde e ícono en el tono de destaque (md 109 §7.1). */
  highlight = input(false);

  cardClick = output<void>();

  protected hostClass = computed(() => {
    const classes = [`ui-card-${this.variant()}`];
    if (this.clickable()) classes.push('ui-card-clickable');
    if (this.selected()) classes.push('ui-card-selected');
    if (this.resolved()) classes.push('ui-card-resolved');
    if (this.highlight()) classes.push('ui-card-highlight');
    if (this.saving()) classes.push('ui-card-saving');
    return classes.join(' ');
  });

  protected onClick(): void {
    if (this.clickable()) this.cardClick.emit();
  }

  /** Solo con el foco en la tarjeta misma: un Enter dentro de un campo es del campo. */
  protected onEnter(event: Event): void {
    if (this.clickable() && event.target === event.currentTarget) this.cardClick.emit();
  }
}
