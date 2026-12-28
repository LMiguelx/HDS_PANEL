import { Component, computed, input, output } from '@angular/core';
import { UiAlert } from '../../../shared/ui/alert/alert';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiTag } from '../../../shared/ui/tag/tag';
import { dateTimeText } from '../../assignments/assignment-format';
import {
  AdjustmentRule,
  RULE_ICON,
  SCOPE_SHORT,
  effectText,
  groupRules,
  ruleSlot,
  scopeWithReason,
} from './adjustment-rules';

/** Tarjeta "Ajustes de supervisión" con la lista de reglas — md 109, secciones 7.1 y 8.4. */
@Component({
  selector: 'app-adjustments-card',
  imports: [UiAlert, UiButton, UiCard, UiTag],
  template: `
    <ui-card
      title="Ajustes de supervisión"
      subtitle="Precio de otra lista, precio manual, descuentos y bonificaciones sin promoción. Gana el ajuste más específico: producto, luego marca, luego pedido."
      icon="tune"
      [highlight]="true"
    >
      @if (editable()) {
        <button
          uiButton
          cardActions
          variant="secondary"
          size="sm"
          [disabled]="busy() || !!blockedReason()"
          [title]="blockedReason()"
          (click)="add.emit()"
        >
          <span class="material-icons adj-card__add" aria-hidden="true">add</span>
          Agregar ajuste
        </button>
      }

      <div class="adj-card">
        @for (group of groups(); track group.type) {
          <h4 class="adj-card__group">{{ group.label }}</h4>
          @for (rule of group.rules; track ruleSlot(rule)) {
            <div class="adj-card__rule">
              <span class="adj-card__icon" [attr.data-type]="rule.type">
                <span class="material-icons" aria-hidden="true">{{ RULE_ICON[rule.type] }}</span>
              </span>
              <span class="adj-card__text">
                <b>{{ effectText(rule) }}</b>
                <span class="adj-card__meta">{{ scopeWithReason(rule) }}</span>
                @if (authorText(rule); as author) {
                  <span class="adj-card__meta">{{ author }}</span>
                }
              </span>
              <ui-tag>
                {{ rule.scope ? 'Alcance: ' + SCOPE_SHORT[rule.scope] : 'Sin promoción' }}
              </ui-tag>
              @if (editable()) {
                <span class="adj-card__actions">
                  <button
                    uiButton
                    variant="icon"
                    size="sm"
                    title="Editar"
                    [attr.aria-label]="'Editar: ' + effectText(rule)"
                    [disabled]="busy() || !!blockedReason()"
                    (click)="edit.emit(rule)"
                  >
                    <span class="material-icons" aria-hidden="true">edit</span>
                  </button>
                  <button
                    uiButton
                    variant="icon"
                    size="sm"
                    title="Quitar"
                    [attr.aria-label]="'Quitar: ' + effectText(rule)"
                    [disabled]="busy()"
                    (click)="remove.emit(rule)"
                  >
                    <span class="material-icons" aria-hidden="true">delete</span>
                  </button>
                </span>
              }
            </div>
          }
        } @empty {
          <p class="adj-card__empty">
            @if (context() === 'detail') {
              Sin ajustes vigentes. El pedido sigue marcado como ajustado por supervisión, pero ya
              no es venta cerrada.
            } @else {
              Sin ajustes. El pedido se calcula con la lista de precios del cliente y sus
              promociones.
            }
          </p>
        }

        @if (context() === 'detail') {
          @if (fullDeliveryOnly()) {
            <ui-alert tone="warn" icon="lock" title="Venta cerrada de supervisión">
              En reparto solo se puede entregar o rechazar completa. El vendedor ya no puede
              editarlo ni anularlo desde la app.
            </ui-alert>
          }
        } @else if (rules().length > 0) {
          @if (deliverNow()) {
            <ui-alert tone="info">
              Se entrega en el momento: no pasa a reparto, así que no aplica la venta cerrada.
            </ui-alert>
          } @else {
            <ui-alert tone="warn" icon="lock" title="Venta cerrada de supervisión">
              Al registrarlo, en reparto solo se podrá entregar o rechazar completa, y el vendedor
              no podrá editarlo ni anularlo desde la app.
            </ui-alert>
          }
        }
      </div>
    </ui-card>
  `,
  styles: [
    `
      .adj-card {
        display: grid;
        gap: var(--sp-2);
      }
      .adj-card__add,
      .adj-card__actions .material-icons {
        font-size: var(--fs-icon-sm);
      }
      .adj-card__group {
        margin: var(--sp-1) 0 0;
        font-size: var(--fs-label);
        font-weight: 600;
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .adj-card__rule {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        padding: 10px var(--sp-3);
        border: var(--border-hair);
        border-radius: var(--radius-md);
      }
      .adj-card__icon {
        --rule-tone: var(--accent-ink);
        flex: none;
        display: grid;
        place-items: center;
        width: 36px;
        height: 36px;
        border-radius: var(--radius-control);
        color: var(--rule-tone);
        background: color-mix(in srgb, var(--rule-tone) 12%, var(--surface));
      }
      .adj-card__icon[data-type='DISCOUNT'] {
        --rule-tone: var(--highlight);
      }
      .adj-card__icon[data-type='BONUS'] {
        --rule-tone: var(--tone-ok);
      }
      .adj-card__icon .material-icons {
        font-size: var(--fs-icon);
      }
      .adj-card__text {
        flex: 1;
        min-width: 0;
        font-size: var(--fs-meta);
        overflow-wrap: anywhere;
      }
      .adj-card__text b,
      .adj-card__meta {
        display: block;
      }
      .adj-card__meta {
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .adj-card__actions {
        flex: none;
        display: flex;
        gap: var(--sp-1);
      }
      .adj-card__empty {
        margin: 0;
        padding: var(--sp-4);
        border: 1.5px dashed var(--divider);
        border-radius: var(--radius-md);
        text-align: center;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
    `,
  ],
})
export class AdjustmentsCard {
  readonly rules = input.required<readonly AdjustmentRule[]>();
  readonly editable = input(false);
  /** `detail`: pedido ya registrado; muestra quién puso cada ajuste. */
  readonly context = input<'new' | 'detail'>('new');
  /** Solo en el detalle: el backend dice si es venta cerrada. */
  readonly fullDeliveryOnly = input(false);
  /** Hay un cambio guardándose: los botones esperan. */
  readonly busy = input(false);
  /** "El cliente se lo lleva ahora": no hay reparto ni venta cerrada. */
  readonly deliverNow = input(false);
  /** Qué falta para poder abrir el modal; vacío si se puede. */
  readonly blockedReason = input('');

  readonly add = output<void>();
  readonly edit = output<AdjustmentRule>();
  readonly remove = output<AdjustmentRule>();

  protected readonly groups = computed(() => groupRules(this.rules()));
  protected readonly RULE_ICON = RULE_ICON;
  protected readonly SCOPE_SHORT = SCOPE_SHORT;
  protected readonly effectText = effectText;
  protected readonly scopeWithReason = scopeWithReason;
  protected readonly ruleSlot = ruleSlot;

  /** "por {nombre} · dd/MM/yyyy HH:mm"; vacío en una regla sin guardar. */
  protected authorText(rule: AdjustmentRule): string {
    if (!rule.createdAt) return '';
    const date = dateTimeText(rule.createdAt);
    return rule.createdByName ? `por ${rule.createdByName} · ${date}` : date;
  }
}
