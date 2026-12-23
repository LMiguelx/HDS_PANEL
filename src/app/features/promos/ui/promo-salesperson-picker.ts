import { Component, computed, input, model, output, signal } from '@angular/core';
import { UiAlert } from '../../../shared/ui/alert/alert';
import { UiButton } from '../../../shared/ui/button/button';
import { UiField } from '../../../shared/ui/field/field';
import { UiOptionCard } from '../../../shared/ui/option-card/option-card';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiTag } from '../../../shared/ui/tag/tag';
import { SalespersonTarget } from '../promo.types';
import { SalespersonMode, filterSalespeople, otherChannelsText } from '../domain/promo-salespeople';

/**
 * Paso 4 del asistente — md 107 §7.2: "¿Qué vendedores la pueden dar?".
 * Todos los del canal, o solo algunos elegidos de la lista de elegibles.
 */
@Component({
  selector: 'promo-salesperson-picker',
  imports: [UiAlert, UiButton, UiField, UiOptionCard, UiSkeleton, UiTag],
  template: `
    <h3 class="psp-title">
      <span class="material-icons" aria-hidden="true">badge</span>
      ¿Qué vendedores la pueden dar?
    </h3>
    <p class="psp-sub">
      @if (channelNames().length) {
        Canal de la promoción: <b>{{ channelNames().join(' · ') }}</b
        >. Solo se pueden elegir vendedores de esos canales.
      } @else {
        La promoción es para todos los canales: puedes elegir cualquier vendedor.
      }
    </p>

    @if (error()) {
      <ui-alert tone="danger" class="psp-block">{{ error() }}</ui-alert>
    }
    @if (notice()) {
      <ui-alert tone="info" class="psp-block">{{ notice() }}</ui-alert>
    }

    <div class="psp-options">
      <ui-option-card [selected]="mode() === 'all'" (pick)="mode.set('all')">
        <span class="psp-opt-title">Todos los vendedores del canal</span>
        <span class="psp-opt-text">
          {{ eligible() ? eligible()!.length : '…' }} vendedores hoy. Los que entren al canal
          después también la tendrán.
        </span>
      </ui-option-card>
      <ui-option-card
        [selected]="mode() === 'some'"
        [disabled]="eligible()?.length === 0"
        (pick)="mode.set('some')"
      >
        <span class="psp-opt-title">Solo algunos vendedores</span>
        <span class="psp-opt-text">
          La promoción se aplica solo en los pedidos de los vendedores elegidos.
        </span>
      </ui-option-card>
    </div>

    @if (mode() === 'some') {
      @if (loadError()) {
        <ui-alert tone="danger" class="psp-block">
          No se pudo cargar la lista de vendedores.
          <button
            alertAction
            type="button"
            uiButton
            variant="secondary"
            size="sm"
            (click)="retry.emit()"
          >
            Reintentar
          </button>
        </ui-alert>
      } @else if (!eligible()) {
        <div class="psp-list" aria-busy="true">
          @for (i of skeletonRows; track i) {
            <div class="psp-row"><ui-skeleton [height]="14" /></div>
          }
        </div>
      } @else if (!eligible()!.length) {
        <p class="psp-empty">No hay vendedores activos en estos canales.</p>
      } @else {
        <ui-field
          class="psp-search"
          label="Buscar vendedor"
          [hideLabel]="true"
          icon="search"
          placeholder="Buscar por código o nombre"
          [value]="query()"
          (valueChange)="query.set($event)"
        />
        <div class="psp-head">
          <span class="psp-count"
            ><b>{{ selected().length }}</b> elegidos de {{ eligible()!.length }}</span
          >
          <span class="psp-head-tools">
            <button type="button" uiButton variant="ghost" size="sm" (click)="pickVisible(true)">
              Elegir todos
            </button>
            <button type="button" uiButton variant="ghost" size="sm" (click)="pickVisible(false)">
              Quitar todos
            </button>
          </span>
        </div>
        <div class="psp-list">
          @for (v of visible(); track v.userId) {
            <label class="psp-row psp-row--pick">
              <input type="checkbox" [checked]="isPicked(v.userId)" (change)="toggle(v.userId)" />
              <span class="psp-code">{{ v.code }}</span>
              <span class="psp-name">{{ v.name }}</span>
              @if (v.salesChannelName) {
                <ui-tag>{{ v.salesChannelName }}</ui-tag>
              }
            </label>
          } @empty {
            <div class="psp-row psp-row--off">Ningún vendedor con esa búsqueda.</div>
          }
          @if (othersText() && !query().trim()) {
            <div class="psp-row psp-row--off">
              <span class="material-icons" aria-hidden="true">block</span>
              {{ othersText() }}
            </div>
          }
        </div>
        @if (!selected().length) {
          <ui-alert tone="warn" class="psp-block">
            Elige al menos un vendedor, o cambia a "Todos los vendedores del canal".
          </ui-alert>
        }
      }
      <p class="psp-note">
        <span class="material-icons" aria-hidden="true">storefront</span>
        En mostrador se aplica si la venta se le da a uno de estos vendedores. Una venta a nombre
        del supervisor no la recibe.
      </p>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .psp-title {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 4px;
        font-size: 16px;
        font-weight: 600;
        color: var(--ink);
      }
      .psp-title .material-icons {
        font-size: 20px;
        color: var(--accent-ink);
      }
      .psp-sub {
        margin: 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .psp-sub b {
        color: var(--ink);
        font-weight: 600;
      }
      .psp-block {
        display: block;
        margin-top: 12px;
      }
      .psp-options {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
        margin-top: 14px;
      }
      .psp-opt-title {
        display: block;
        font-weight: 600;
      }
      .psp-opt-text {
        display: block;
        margin-top: 2px;
        font-size: 12px;
        font-weight: 400;
        color: var(--ink-muted);
      }
      .psp-search {
        display: block;
        margin-top: 14px;
      }
      .psp-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 10px;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .psp-count b {
        color: var(--ink);
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .psp-head-tools {
        display: flex;
        gap: 4px;
      }
      .psp-list {
        max-height: 330px;
        margin-top: 8px;
        overflow: auto;
        border: 1px solid var(--hairline);
        border-radius: var(--radius-control);
      }
      .psp-row {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: 40px;
        padding: 8px 12px;
        border-bottom: 1px solid var(--hairline);
        font-size: 14px;
      }
      .psp-row:last-child {
        border-bottom: 0;
      }
      .psp-row--pick {
        cursor: pointer;
      }
      .psp-row--pick:hover {
        background: var(--surface-sunk);
      }
      .psp-row input {
        width: 16px;
        height: 16px;
        margin: 0;
        accent-color: var(--accent);
      }
      .psp-row input:focus-visible {
        outline: var(--border-focus);
        outline-offset: 2px;
      }
      .psp-code {
        flex: none;
        min-width: 10ch; /* código del ERP: 10 dígitos */
        white-space: nowrap;
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }
      .psp-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 500;
      }
      .psp-row--off {
        color: var(--ink-muted);
        font-size: 13px;
      }
      .psp-row--off .material-icons {
        font-size: 18px;
      }
      .psp-empty {
        margin: 14px 0 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .psp-note {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin: 12px 0 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .psp-note .material-icons {
        font-size: 18px;
      }
      @container content (max-width: 900px) {
        .psp-options {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class PromoSalespersonPicker {
  /** Nombres de los canales del paso 1; vacío = todos los canales. */
  readonly channelNames = input<string[]>([]);
  /** `null` = cargando. */
  readonly eligible = input<SalespersonTarget[] | null>(null);
  readonly loadError = input(false);
  readonly others = input<{ count: number; channels: string[] }>({ count: 0, channels: [] });
  /** `detail` del 409 al guardar (§4.3), tal cual. */
  readonly error = input('');
  /** Aviso de vendedores que se quitaron solos. */
  readonly notice = input('');
  readonly mode = model<SalespersonMode>('all');
  readonly selected = model<number[]>([]);
  readonly retry = output<void>();

  protected readonly skeletonRows = [1, 2, 3, 4, 5];
  protected query = signal('');
  protected visible = computed(() => filterSalespeople(this.eligible() ?? [], this.query()));
  protected othersText = computed(() => otherChannelsText(this.others()));
  private pickedSet = computed(() => new Set(this.selected()));

  protected isPicked(id: number): boolean {
    return this.pickedSet().has(id);
  }

  protected toggle(id: number) {
    const set = new Set(this.selected());
    if (set.has(id)) set.delete(id);
    else set.add(id);
    this.selected.set(this.inEligibleOrder(set));
  }

  /** Elegir todos / Quitar todos: actúan sobre la lista filtrada. */
  protected pickVisible(on: boolean) {
    const set = new Set(this.selected());
    for (const v of this.visible()) {
      if (on) set.add(v.userId);
      else set.delete(v.userId);
    }
    this.selected.set(this.inEligibleOrder(set));
  }

  private inEligibleOrder(set: Set<number>): number[] {
    return (this.eligible() ?? []).filter((v) => set.has(v.userId)).map((v) => v.userId);
  }
}
