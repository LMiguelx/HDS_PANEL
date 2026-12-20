import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { matchesSearch } from '../../utils/search-text';

export interface UiSearchSelectOption<T = string> {
  value: T;
  label: string;
}

let nextId = 0;

/**
 * Selector con buscador (md 103 §6.7, buscador de marca): un botón con
 * ícono + la opción elegida + `expand_more` que abre un desplegable
 * (`--surface-raise`, `--elev-menu`) con un campo de búsqueda sin tildes
 * ni mayúsculas y la lista, con la elegida marcada. `Esc` cierra, las
 * flechas navegan y `Enter` elige; un clic afuera también cierra.
 * `opened` avisa cada apertura, para cargar las opciones al vuelo.
 */
@Component({
  selector: 'ui-search-select',
  template: `
    <button
      #trigger
      type="button"
      class="uss-btn"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="ariaLabel() + ': ' + selectedLabel()"
      (click)="toggle()"
    >
      @if (icon()) {
        <span class="material-icons" aria-hidden="true">{{ icon() }}</span>
      }
      <span class="uss-text">{{ selectedLabel() }}</span>
      <span class="material-icons" aria-hidden="true">expand_more</span>
    </button>
    @if (open()) {
      <div class="uss-pop" (keydown)="onKey($event)">
        <input
          #search
          class="uss-search"
          type="text"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          aria-expanded="true"
          [attr.aria-controls]="listId"
          [attr.aria-activedescendant]="activeId()"
          [attr.aria-label]="ariaLabel()"
          [placeholder]="searchPlaceholder()"
          [value]="query()"
          (input)="onSearch($event)"
        />
        <div class="uss-opts" role="listbox" [id]="listId" [attr.aria-label]="ariaLabel()">
          @for (o of filtered(); track o.value; let i = $index) {
            <div
              role="option"
              class="uss-opt"
              [id]="listId + '-' + i"
              [class.on]="o.value === value()"
              [class.active]="i === active()"
              [attr.aria-selected]="o.value === value()"
              (mousedown)="$event.preventDefault()"
              (mouseenter)="active.set(i)"
              (click)="pick(o)"
            >
              {{ o.label }}
            </div>
          } @empty {
            <div class="uss-none">{{ loading() ? 'Cargando…' : 'Sin resultados' }}</div>
          }
        </div>
      </div>
    }
  `,
  styles: [
    `
      :host {
        position: relative;
        display: inline-block;
        max-width: 100%;
      }
      .uss-btn {
        height: 34px;
        min-width: 180px;
        max-width: 100%;
        padding: 0 10px;
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        border: 1px solid var(--divider);
        border-radius: var(--radius-sm-control);
        background: var(--surface);
        color: var(--ink);
        font: inherit;
        font-size: var(--fs-meta);
        cursor: pointer;
        transition: border-color var(--dur-fast) var(--ease-standard);
      }
      .uss-btn:hover {
        border-color: var(--ink-muted);
      }
      .uss-btn:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }
      .uss-btn .material-icons {
        font-size: 18px;
        color: var(--ink-muted);
      }
      .uss-text {
        flex: 1;
        min-width: 0;
        text-align: left;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .uss-pop {
        position: absolute;
        right: 0;
        top: calc(100% + 6px);
        z-index: 20;
        width: 260px;
        max-width: calc(100vw - var(--sp-8));
        padding: 6px;
        background: var(--surface-raise);
        border: 1px solid var(--hairline);
        border-radius: var(--radius-md);
        box-shadow: var(--elev-menu);
        animation: uss-in var(--dur-base) var(--ease-standard);
      }
      @keyframes uss-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
      }
      .uss-search {
        width: 100%;
        height: 34px;
        margin-bottom: 6px;
        padding: 0 10px;
        border: 1px solid var(--divider);
        border-radius: var(--radius-sm-control);
        background: var(--surface);
        color: var(--ink);
        font: inherit;
        font-size: var(--fs-meta);
        outline: none;
      }
      .uss-search:focus {
        border-color: var(--accent);
        box-shadow: var(--halo-focus);
      }
      .uss-opts {
        max-height: 220px;
        overflow: auto;
      }
      .uss-opt {
        padding: var(--sp-2) 10px;
        border-radius: var(--radius-sm-control);
        font-size: var(--fs-meta);
        cursor: pointer;
      }
      .uss-opt.active {
        background: var(--surface-sunk);
      }
      .uss-opt.on {
        background: var(--accent-wash);
        color: var(--accent-ink);
        font-weight: 600;
      }
      .uss-none {
        padding: var(--sp-2) 10px;
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      @media (prefers-reduced-motion: reduce) {
        .uss-pop {
          animation: none;
        }
      }
    `,
  ],
  host: { '(document:click)': 'onDocumentClick($event)' },
})
export class UiSearchSelect<T> {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);

  readonly options = input.required<UiSearchSelectOption<T>[]>();
  readonly value = model<T>();
  readonly icon = input('');
  readonly ariaLabel = input.required<string>();
  readonly searchPlaceholder = input('Buscar…');
  /** Mientras llegan las opciones, el vacío dice "Cargando…". */
  readonly loading = input(false);
  /** Cada apertura: para pedir las opciones solo si alguien las mira. */
  readonly opened = output<void>();

  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');

  protected readonly listId = `uss-${nextId++}`;
  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly active = signal(0);

  protected readonly selectedLabel = computed(
    () => this.options().find((o) => o.value === this.value())?.label ?? '',
  );
  protected readonly filtered = computed(() =>
    this.options().filter((o) => matchesSearch(o.label, this.query())),
  );
  protected readonly activeId = computed(() =>
    this.filtered().length ? `${this.listId}-${this.active()}` : null,
  );

  protected toggle(): void {
    if (this.open()) {
      this.close(false);
      return;
    }
    this.query.set('');
    const selected = this.options().findIndex((o) => o.value === this.value());
    this.active.set(Math.max(0, selected));
    this.open.set(true);
    this.opened.emit();
    this.afterRender(() => {
      this.search()?.nativeElement.focus();
      this.scrollActiveIntoView();
    });
  }

  protected onSearch(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.active.set(0);
  }

  protected pick(option: UiSearchSelectOption<T>): void {
    this.value.set(option.value);
    this.close(true);
  }

  protected onKey(event: KeyboardEvent): void {
    const count = this.filtered().length;
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        this.close(true);
        break;
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (!count) return;
        this.active.update((i) => (i + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);
        this.scrollActiveIntoView();
        break;
      case 'Enter': {
        event.preventDefault();
        const option = this.filtered()[this.active()];
        if (option) this.pick(option);
        break;
      }
      case 'Tab':
        this.close(false);
        break;
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close(false);
  }

  private close(refocus: boolean): void {
    this.open.set(false);
    if (refocus) this.trigger().nativeElement.focus();
  }

  private scrollActiveIntoView(): void {
    this.afterRender(() => {
      const id = this.activeId();
      if (id) this.host.nativeElement.querySelector(`#${id}`)?.scrollIntoView({ block: 'nearest' });
    });
  }

  /** El desplegable aparece en el próximo render: el foco y el scroll van después. */
  private afterRender(fn: () => void): void {
    afterNextRender(fn, { injector: this.injector });
  }
}
