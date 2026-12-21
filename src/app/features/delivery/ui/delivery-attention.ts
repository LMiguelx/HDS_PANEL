import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BatchSummary } from '../../../shared/models/delivery.models';
import { formatSoles } from '../../../shared/pipes/money';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { formatPct } from '../../../shared/utils/number-format';
import { attentionItems } from '../domain/delivery-day';

/**
 * Necesitan atención (md 104 §6.4): una fila con tono por cada cosa a
 * resolver, con su acción. "Asignar equipo" reutiliza la acción de
 * Planillas (la abre la página); "Ver devoluciones" abre esa pestaña del
 * detalle; "Revisar" lleva a Planillas (sin fecha, decisión de Miguel).
 */
@Component({
  selector: 'app-delivery-attention',
  imports: [RouterLink, UiButton, UiCard],
  template: `
    <ui-card variant="block" title="Necesitan atención" subtitle="Lo que conviene resolver ahora">
      @if (items().length) {
        <ul class="da-list">
          @for (it of items(); track it.kind + it.batchId) {
            <li class="da-row" [style.--tone]="'var(--tone-' + it.tone + ')'">
              <span class="da-icon material-icons" aria-hidden="true">{{ it.icon }}</span>
              <div class="da-text">
                <b>{{ it.title }}</b>
                <span>{{ it.detail }}</span>
              </div>
              @switch (it.kind) {
                @case ('no-team') {
                  <button
                    uiButton
                    variant="primary"
                    size="sm"
                    type="button"
                    (click)="assignTeam.emit(it.batchId!)"
                  >
                    Asignar equipo
                  </button>
                }
                @case ('high-return') {
                  <button
                    uiButton
                    variant="secondary"
                    size="sm"
                    type="button"
                    [routerLink]="['/reparto', it.batchId]"
                    [queryParams]="{ vista: 'devoluciones' }"
                  >
                    Ver devoluciones
                  </button>
                }
                @case ('rejected') {
                  <button
                    uiButton
                    variant="secondary"
                    size="sm"
                    type="button"
                    routerLink="/reparto"
                  >
                    Revisar
                  </button>
                }
              }
            </li>
          }
        </ul>
      } @else {
        <div class="da-ok">
          <span class="material-icons" aria-hidden="true">task_alt</span>
          <div>
            <b>Todo en orden</b>
            <span>Todas las planillas tienen equipo y ninguna supera el 5 % de devolución.</span>
          </div>
        </div>
      }
    </ui-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .da-list {
        display: flex;
        flex-direction: column;
        gap: var(--sp-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .da-row {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        padding: var(--sp-3) 14px;
        border-radius: var(--radius-md);
        border: 1px solid color-mix(in srgb, var(--tone) 28%, transparent);
        background: color-mix(in srgb, var(--tone) 8%, var(--surface));
      }
      .da-icon {
        flex: none;
        display: grid;
        place-items: center;
        width: 34px;
        height: 34px;
        border-radius: var(--radius-control);
        background: color-mix(in srgb, var(--tone) 16%, var(--surface));
        color: var(--tone);
        font-size: 20px;
      }
      .da-text {
        flex: 1;
        min-width: 0;
      }
      .da-text b {
        display: block;
        font-weight: 600;
      }
      .da-text span {
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .da-ok {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: var(--sp-4);
        border-radius: var(--radius-md);
        background: color-mix(in srgb, var(--tone-ok) 8%, var(--surface));
      }
      .da-ok .material-icons {
        color: var(--tone-ok);
      }
      .da-ok b {
        display: block;
      }
      .da-ok span {
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
    `,
  ],
})
export class DeliveryAttention {
  readonly batches = input.required<BatchSummary[]>();
  /** "Asignar equipo" en una planilla sin equipo. */
  readonly assignTeam = output<number>();

  protected readonly items = computed(() => attentionItems(this.batches(), formatSoles, formatPct));
}
