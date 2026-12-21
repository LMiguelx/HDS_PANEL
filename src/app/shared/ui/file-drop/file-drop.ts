import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

/**
 * Zona para elegir un archivo arrastrándolo o con clic (md 108 §8). Sin
 * archivo muestra la zona punteada con `title` y `help`; con archivo, la
 * ficha (ícono, nombre y `detail`) con [Cambiar archivo]. Valida con
 * `validate` (o, si no viene, con `accept` y `maxBytes`) y emite `picked`
 * con el `File` o `invalid` con el texto del error. Enter o espacio abren
 * el selector.
 */
@Component({
  selector: 'ui-file-drop',
  template: `
    <input
      #picker
      type="file"
      class="ui-file-drop__input"
      tabindex="-1"
      aria-hidden="true"
      [attr.accept]="accept()"
      (change)="onInput($event)"
    />
    @if (file(); as f) {
      <div class="ui-file-drop__card">
        <span class="material-icons ui-file-drop__card-icon" aria-hidden="true">description</span>
        <div class="ui-file-drop__card-text">
          <b class="ui-file-drop__name" [title]="f.name">{{ f.name }}</b>
          @if (detail()) {
            <small class="ui-file-drop__detail">{{ detail() }}</small>
          }
        </div>
        <button type="button" class="ui-file-drop__change" [disabled]="disabled()" (click)="open()">
          Cambiar archivo
        </button>
      </div>
    } @else {
      <div
        class="ui-file-drop__zone"
        role="button"
        tabindex="0"
        [class.ui-file-drop__zone--over]="dragging()"
        [attr.aria-disabled]="disabled() || null"
        [attr.aria-label]="title()"
        (click)="open()"
        (keydown.enter)="open($event)"
        (keydown.space)="open($event)"
        (dragover)="onDragOver($event)"
        (dragleave)="dragging.set(false)"
        (drop)="onDrop($event)"
      >
        <span class="material-icons ui-file-drop__icon" aria-hidden="true">cloud_upload</span>
        <b class="ui-file-drop__title">{{ title() }}</b>
        @if (help()) {
          <span class="ui-file-drop__help">{{ help() }}</span>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .ui-file-drop__input {
        display: none;
      }
      .ui-file-drop__zone {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 26px;
        text-align: center;
        font-size: 13px;
        color: var(--ink-muted);
        background: var(--surface-sunk);
        border: 1.5px dashed var(--divider);
        border-radius: var(--radius-card);
        cursor: pointer;
        transition:
          border-color var(--dur-fast) var(--ease-standard),
          background var(--dur-fast) var(--ease-standard);
      }
      .ui-file-drop__zone:hover,
      .ui-file-drop__zone--over {
        border-color: var(--accent);
        background: var(--accent-wash);
      }
      .ui-file-drop__zone:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .ui-file-drop__zone[aria-disabled='true'] {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .ui-file-drop__icon {
        font-size: 34px;
        color: var(--accent-ink);
      }
      .ui-file-drop__title {
        margin: 6px 0 2px;
        font-size: 15px;
        color: var(--ink);
      }
      .ui-file-drop__card {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        padding: var(--sp-3) 14px;
        border: 1px solid var(--hairline);
        border-radius: var(--radius-md);
      }
      .ui-file-drop__card-icon {
        font-size: 26px;
        color: var(--tone-ok);
      }
      .ui-file-drop__card-text {
        flex: 1;
        min-width: 0;
      }
      .ui-file-drop__name {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--ink);
      }
      .ui-file-drop__detail {
        color: var(--ink-muted);
      }
      .ui-file-drop__change {
        flex: none;
        appearance: none;
        height: 32px;
        padding: 0 var(--sp-3);
        border: 0;
        border-radius: var(--radius-sm-control);
        background: transparent;
        font: inherit;
        font-weight: 600;
        color: var(--accent-ink);
        cursor: pointer;
      }
      .ui-file-drop__change:hover:not(:disabled) {
        background: var(--surface-sunk);
      }
      .ui-file-drop__change:focus-visible {
        outline: var(--border-focus);
      }
    `,
  ],
})
export class UiFileDrop {
  /** Extensiones para el selector del sistema, p. ej. `.csv,.txt`. */
  readonly accept = input('');
  readonly maxBytes = input(0);
  /** Si viene, reemplaza la validación por `accept`/`maxBytes`: devuelve el error o null. */
  readonly validate = input<((file: File) => string | null) | null>(null);
  readonly title = input('Arrastra el archivo aquí o haz clic para elegirlo');
  readonly help = input('');
  /** Archivo elegido (lo guarda el llamador): con él se muestra la ficha. */
  readonly file = input<File | null>(null);
  /** Línea bajo el nombre en la ficha (p. ej. tamaño o filas). */
  readonly detail = input('');
  readonly disabled = input(false);

  readonly picked = output<File>();
  readonly invalid = output<string>();

  protected dragging = signal(false);
  private picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');

  open(ev?: Event) {
    ev?.preventDefault();
    if (this.disabled()) return;
    const el = this.picker().nativeElement;
    el.value = ''; // permite volver a elegir el mismo archivo
    el.click();
  }

  protected onInput(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (f) this.take(f);
  }

  protected onDragOver(ev: DragEvent) {
    ev.preventDefault();
    if (!this.disabled()) this.dragging.set(true);
  }

  protected onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragging.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (f && !this.disabled()) this.take(f);
  }

  private take(f: File) {
    const error = this.check(f);
    if (error) this.invalid.emit(error);
    else this.picked.emit(f);
  }

  private check(f: File): string | null {
    const custom = this.validate();
    if (custom) return custom(f);
    const accepted = this.accept()
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const name = f.name.toLowerCase();
    if (accepted.length && !accepted.some((ext) => name.endsWith(ext))) {
      return `El archivo debe ser ${accepted.join(' o ')}.`;
    }
    if (this.maxBytes() && f.size > this.maxBytes()) return 'El archivo es demasiado grande.';
    return null;
  }
}
