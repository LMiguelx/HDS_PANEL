import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, switchMap, tap } from 'rxjs/operators';
import { UiButton } from '../../shared/ui/button/button';
import { UiStatus } from '../../shared/ui/status/status';
import { UiEmpty } from '../../shared/ui/empty/empty';
import { UiCard } from '../../shared/ui/card/card';
import { UiBadge } from '../../shared/ui/badge/badge';
import { UiAlert } from '../../shared/ui/alert/alert';
import { UiTag } from '../../shared/ui/tag/tag';
import { UiMenu } from '../../shared/ui/menu/menu';
import { UiDialogService } from '../../shared/ui/dialog/dialog';
import { HasPermissionDirective } from '../../shared/directives/has-permission';
import { AuthService } from '../../core/auth/auth';
import { ToastAction, ToastService } from '../../core/ui/toast';
import { PERMISSIONS } from '../../core/auth/permissions';
import { OrderAdminService } from './order-admin';
import { PendingBonusAdminService } from './pending-bonus-admin';
import {
  SubstituteBonusDialog,
  SubstituteBonusDialogData,
  SubstituteBonusDialogResult,
} from './ui/substitute-bonus-dialog';
import { PromoService } from '../promos/promo';
import { CatalogLookupService } from '../catalog/catalog-lookup';
import { OrderDetail, OrderItemView, ReturnedLineView } from '../../shared/models/order.models';
import { AdjustmentCommand } from '../../shared/models/order-adjustment.models';
import { ApplicationView, PendingChoiceView } from '../promos/promo.types';
import { PromoChoiceDialog, PromoChoiceDialogResult } from '../promos/ui/promo-choice-dialog';
import { quantityText } from '../sales-reports/sales-report-format';
import { TelesalesApi } from '../televentas/data-access/televentas.api';
import {
  MobileOrderChoiceOptionView,
  MobileOrderChoiceView,
} from '../televentas/domain/televentas.models';
import {
  ORDER_LINE_TYPE_COLOR_VAR,
  deliveryStatusName,
  isOrderChangedError,
  orderLineType,
  orderLineTypeName,
  orderStatusName,
} from './order-format';
import { CounterOrderAdminService } from './counter-order-admin';
import { CounterSessionStore } from './counter-session-store';
import { openAdjustmentEditor } from './adjustments/adjustment-editor-dialog';
import { AdjustmentBaseline } from './adjustments/adjustment-preview-rows';
import {
  AdjustmentRule,
  SoldProduct,
  effectText,
  ruleSlot,
  scopeText,
  toCommand,
} from './adjustments/adjustment-rules';
import { AdjustmentsCard } from './adjustments/adjustments-card';
import { adjustedOrderLines, adjustedOrderTotals } from './adjustments/adjusted-order-lines';
import { AdjustedOrderTable } from './adjustments/adjusted-order-table';
import { AdjustedTotals } from './adjustments/adjusted-totals';
import { SoldProductStore } from './adjustments/sold-product-store';
import { dateTimeText } from '../assignments/assignment-format';
import { formatSoles } from '../../shared/pipes/money';
import { IntakeStatusService } from '../../core/order-intake/intake-status.service';
import { closedUntilText } from '../../shared/utils/order-intake-closure-text';

/** Detalle de un pedido con sus líneas (GET /orders/{id}) y sus acciones (doc 30, sección 8). */
@Component({
  selector: 'app-order-detail',
  imports: [
    AdjustedOrderTable,
    AdjustedTotals,
    AdjustmentsCard,
    NgTemplateOutlet,
    RouterLink,
    UiAlert,
    UiButton,
    UiStatus,
    UiEmpty,
    UiCard,
    UiBadge,
    UiMenu,
    UiTag,
    HasPermissionDirective,
  ],
  template: `
    <section class="od-page">
      @if (loading()) {
        <div class="od-skeleton" role="status" aria-label="Cargando"></div>
      } @else if (error()) {
        <ui-empty
          variant="error"
          title="No pudimos cargar el pedido"
          body="Intenta de nuevo en unos segundos."
          actionLabel="Reintentar"
          (action)="load()"
        />
      } @else if (order(); as o) {
        <div class="od-head">
          <div>
            <h1>Pedido #{{ o.orderId }}</h1>
            <div class="od-badges">
              <ui-status [label]="statusName(o.statusCode)" />
              @if (o.originCode === 'COUNTER') {
                <span class="od-origin-tag">Mostrador</span>
              } @else if (o.originCode === 'TELESALES') {
                <span class="od-origin-tag od-origin-telesales">Televentas</span>
              }
              @if (o.adjusted) {
                <ui-tag color="var(--highlight)" icon="tune">Ajustado por supervisión</ui-tag>
              }
              @if (o.fullDeliveryOnly) {
                <ui-tag
                  color="var(--tone-warn)"
                  [mix]="14"
                  icon="lock"
                  title="En reparto solo se entrega o se rechaza completo"
                >
                  Venta cerrada
                </ui-tag>
              }
            </div>
            <p class="od-meta">
              @if (canViewCustomer()) {
                <a [routerLink]="['/clientes', o.customerId]" class="od-customer-link">{{
                  o.customerName
                }}</a>
              } @else {
                {{ o.customerName }}
              }
              · {{ dateTimeText(o.orderDate) }} · Vendedor: {{ o.salespersonName }}
              @if (o.createdByName !== o.salespersonName) {
                · Registró: {{ o.createdByName }}
              }
              @if (o.salesChannelName) {
                · Canal: {{ o.salesChannelName }}
              }
            </p>
          </div>
          <div class="od-actions">
            @if (canEdit(o)) {
              <button
                uiButton
                variant="secondary"
                *hasPermission="['order.edit', 'order.manage']"
                [disabled]="recalculatingOrderPromos() || !!editBlockedReason()"
                [title]="editBlockedReason()"
                [routerLink]="
                  recalculatingOrderPromos() || editBlockedReason()
                    ? null
                    : ['/pedidos/editar', o.orderId]
                "
              >
                Editar
              </button>
              <button
                uiButton
                variant="secondary"
                *hasPermission="['order.edit', 'order.manage']"
                [loading]="recalculatingOrderPromos()"
                [disabled]="recalculatingOrderPromos() || adjustLocked()"
                [title]="adjustLocked() ? ADJUSTED_LOCK : ''"
                (click)="recalculateOrderPromotions(o)"
              >
                <span class="material-icons" aria-hidden="true">autorenew</span>
                Recalcular pedido
              </button>
            }
            @if (canAdjust()) {
              <button
                uiButton
                variant="primary"
                [disabled]="adjustBusy() || !!editBlockedReason()"
                [title]="editBlockedReason()"
                (click)="openAdjustment()"
              >
                <span class="material-icons" aria-hidden="true">tune</span>
                Ajustar
              </button>
            }
            @if (canDeliver(o)) {
              <button
                uiButton
                variant="secondary"
                *hasPermission="'order.manage'"
                [disabled]="blockedForClosing() || recalculatingOrderPromos()"
                [title]="blockedForClosing() ? 'Resuelve lo pendiente antes de entregar' : ''"
                [loading]="delivering()"
                (click)="deliverAtCounter(o)"
              >
                Entregar en mostrador
              </button>
            }
            @if (canValidateForBilling(o)) {
              <button
                uiButton
                variant="secondary"
                *hasPermission="'order.send_to_billing'"
                [class.od-btn-disabled]="recalculatingOrderPromos()"
                [routerLink]="recalculatingOrderPromos() ? null : ['/validacion-facturacion']"
                [queryParams]="{ orderId: o.orderId }"
              >
                <span class="material-icons" aria-hidden="true">fact_check</span>
                Validar para facturar
              </button>
            }
            @if (canCancel(o)) {
              <button
                uiButton
                variant="secondary"
                *hasPermission="'order.cancel'"
                [disabled]="recalculatingOrderPromos() || !!editBlockedReason()"
                [title]="editBlockedReason()"
                [loading]="cancelling()"
                (click)="cancelOrder(o)"
              >
                Anular
              </button>
            }
          </div>
        </div>

        @if (o.adjusted) {
          <ui-alert class="od-adjusted-notice" tone="info" icon="tune" [title]="adjustedTitle(o)">
            @if (hasAdjustPermission) {
              El vendedor ya no puede editarlo ni anularlo desde la app. Si cambias las líneas, los
              ajustes se vuelven a aplicar.
            } @else {
              Solo supervisión con permiso de ajustes puede editar, recalcular o anular este pedido.
            }
          </ui-alert>
        }

        @if (counterReadonlyNotice(o)) {
          <div class="od-readonly-note">
            Pedido registrado por supervisión: solo supervisión puede editarlo o anularlo.
          </div>
        }

        @if (o.note) {
          <div class="od-note">{{ o.note }}</div>
        }

        @if (o.statusCode === 'OPEN' && pendingChoices().length > 0) {
          <div class="od-alert od-alert-warn">
            <strong>Falta elegir un premio</strong> de una promoción. No se puede enviar a
            facturación hasta resolverlo.
            @for (item of pendingChoices(); track item.promoApplicationId) {
              <div class="od-choice-card">
                <span class="od-choice-label">
                  {{ item.promoName }} — {{ item.groupLabel || 'Elige tu premio' }}
                </span>
                <button
                  type="button"
                  uiButton
                  variant="secondary"
                  size="sm"
                  *hasPermission="'promo.resolve_choice'"
                  [disabled]="adjustLocked()"
                  [title]="adjustLocked() ? ADJUSTED_LOCK : ''"
                  (click)="openChoiceDialog(item)"
                >
                  Resolver
                </button>
              </div>
            }
          </div>
        }
        @if (o.statusCode === 'OPEN' && stockPendingLines().length > 0) {
          <div class="od-alert od-alert-warn">
            <strong
              >Este pedido tiene {{ stockPendingLines().length }} bonificación{{
                stockPendingLines().length === 1 ? '' : 'es'
              }}
              pendiente{{ stockPendingLines().length === 1 ? '' : 's' }} de stock:</strong
            >
            no se puede enviar a facturación ni entregar en mostrador hasta resolverlas.
            <div class="od-alert-actions">
              <button
                uiButton
                variant="secondary"
                size="sm"
                [loading]="recalculating()"
                [disabled]="adjustLocked()"
                [title]="adjustLocked() ? ADJUSTED_LOCK : ''"
                (click)="recalculateAndRevalidate(o)"
              >
                Reintentar stock
              </button>
              <button
                uiButton
                variant="ghost"
                size="sm"
                routerLink="/pedidos/bonificaciones-sin-stock"
              >
                Ver bonificaciones sin stock
              </button>
            </div>
          </div>
        }

        <!-- Qué hacer con una bonificación pendiente de stock. -->
        <ng-template #pendingActions let-item>
          @if (item.allocationId != null) {
            <span class="od-pending-alloc-hint">Edita la dotación del pedido para resolverla.</span>
          } @else if (o.statusCode === 'OPEN') {
            <ui-menu
              *hasPermission="PERMISSIONS.ORDER_MANAGE"
              triggerLabel="Resolver"
              label="Resolver bonificación pendiente"
            >
              <button type="button" (click)="openSubstituteForLine(o, item)">Sustituir…</button>
              <button type="button" (click)="declineLine(o, item)">No otorgar</button>
            </ui-menu>
          }
        </ng-template>

        <div class="od-grid" [class.od-grid--adjusted]="o.adjusted">
          <div class="od-main">
            <ui-card>
              <h2 class="od-section-title">Líneas</h2>
              @if (o.adjusted) {
                <app-adjusted-order-table
                  [lines]="adjustedLines()"
                  [pendingActions]="pendingActions"
                />
              } @else {
                <table class="ui-table-grid od-table-desktop">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Producto</th>
                      <th>Tipo</th>
                      <th>Cantidad</th>
                      <th>Precio unit.</th>
                      <th>Subtotal</th>
                      <th>Descuento</th>
                      <th>Neto</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (item of sortedItems(); track item.lineNumber) {
                      <tr [class.od-row-pending]="item.stockPending">
                        <td class="od-muted">{{ item.lineNumber }}</td>
                        <td>{{ item.productName }}</td>
                        <td>
                          @if (lineType(item) === 'SALE') {
                            Venta
                          } @else {
                            <span class="od-type-tag" [style.color]="typeColorVar(item)">{{
                              lineTypeName(item)
                            }}</span>
                          }
                        </td>
                        <td class="od-muted">{{ item.quantity }}</td>
                        <td class="od-muted">
                          {{ item.bonus ? '—' : formatSoles(item.unitPrice) }}
                        </td>
                        <td class="od-muted">
                          {{ item.bonus ? '—' : formatSoles(item.subtotal) }}
                        </td>
                        <td class="od-discount">
                          {{
                            item.bonus || !item.discountAmount
                              ? '—'
                              : '− ' + formatSoles(item.discountAmount)
                          }}
                        </td>
                        <td class="od-net">
                          {{ item.bonus ? '—' : formatSoles(item.netSubtotal) }}
                        </td>
                      </tr>
                      @if (item.stockPending) {
                        <tr class="od-pending-note-row">
                          <td colspan="8">
                            <div class="od-pending-note-inner">
                              <span class="od-pending-note">⚠ Pendiente de stock</span>
                              <ng-container
                                [ngTemplateOutlet]="pendingActions"
                                [ngTemplateOutletContext]="{ $implicit: item }"
                              />
                            </div>
                          </td>
                        </tr>
                      }
                    }
                  </tbody>
                  @if (o.discountAmount) {
                    <tfoot>
                      <tr class="od-totals-row">
                        <td colspan="5" class="od-muted">Subtotal</td>
                        <td class="od-muted">{{ formatSoles(o.totalAmount) }}</td>
                        <td class="od-discount">− {{ formatSoles(o.discountAmount) }}</td>
                        <td class="od-net">{{ formatSoles(o.netAmount) }}</td>
                      </tr>
                    </tfoot>
                  }
                </table>

                <div class="od-cards-mobile">
                  @for (item of sortedItems(); track item.lineNumber) {
                    <div class="od-card-mobile">
                      <div class="od-card-mobile-head">
                        <span class="od-card-mobile-name">{{ item.productName }}</span>
                        @if (lineType(item) !== 'SALE') {
                          <span class="od-type-tag" [style.color]="typeColorVar(item)">{{
                            lineTypeName(item)
                          }}</span>
                        }
                      </div>
                      <div class="od-muted">
                        {{ item.quantity }}
                        @if (!item.bonus) {
                          × {{ formatSoles(item.unitPrice) }} = {{ formatSoles(item.subtotal) }}
                          @if (item.discountAmount) {
                            ·
                            <span class="od-discount"
                              >− {{ formatSoles(item.discountAmount) }}</span
                            >
                            · <span class="od-net">{{ formatSoles(item.netSubtotal) }}</span>
                          }
                        }
                      </div>
                      @if (item.stockPending) {
                        <div class="od-pending-note-inner">
                          <span class="od-pending-note">⚠ Pendiente de stock</span>
                          <ng-container
                            [ngTemplateOutlet]="pendingActions"
                            [ngTemplateOutletContext]="{ $implicit: item }"
                          />
                        </div>
                      }
                    </div>
                  }
                </div>

                @if (o.discountAmount) {
                  <p class="od-discount-note">
                    Cada promoción descuenta sobre el precio de lista de los productos que la
                    activaron. Si un producto recibe varias, se suman.
                  </p>
                }
              }
            </ui-card>

            @if (o.adjusted) {
              <app-adjustments-card
                class="od-adjustments"
                context="detail"
                [rules]="o.adjustment?.rules ?? []"
                [editable]="canAdjust()"
                [fullDeliveryOnly]="o.fullDeliveryOnly"
                [blockedReason]="editBlockedReason()"
                [busy]="adjustBusy() || !!editBlockedReason()"
                (add)="openAdjustment()"
                (edit)="openAdjustment($event)"
                (remove)="removeAdjustment($event)"
              />
            }

            @if (o.originCode === 'TELESALES' && mobileOrderChoices().length > 0) {
              <ui-card>
                <h2 class="od-section-title">Premios a elegir</h2>
                @for (c of mobileOrderChoices(); track mobileChoiceKey(c)) {
                  <div class="od-mchoice-card">
                    <div class="od-mchoice-head">
                      <span class="od-mchoice-title">✦ {{ c.promoName }} · {{ c.modeText }}</span>
                      <ui-status [label]="c.statusLabel || ''" />
                    </div>
                    @if (c.status === 'DECLINED') {
                      <p class="od-muted">Supervisión decidió no otorgar este premio.</p>
                    } @else {
                      @for (opt of c.options; track opt.benefitLine) {
                        <label
                          class="od-mchoice-option"
                          [class.disabled]="isEditingMobileChoice(c) && !opt.available"
                        >
                          <input
                            [type]="(c.chooseCount ?? 1) > 1 ? 'checkbox' : 'radio'"
                            [name]="mobileChoiceKey(c)"
                            [disabled]="!isEditingMobileChoice(c) || !opt.available"
                            [checked]="isMobileChoiceOptionChecked(c, opt)"
                            (change)="toggleMobileChoiceOption(c, opt)"
                          />
                          {{ opt.displayText }}
                          @if (
                            isEditingMobileChoice(c) && !opt.available && opt.unavailableReason
                          ) {
                            <span class="od-mchoice-unavailable">{{ opt.unavailableReason }}</span>
                          }
                        </label>
                      }
                      @if (c.editable) {
                        <div class="od-mchoice-actions">
                          @if (isEditingMobileChoice(c)) {
                            <button
                              type="button"
                              uiButton
                              variant="primary"
                              size="sm"
                              [disabled]="!canSaveMobileChoice(c) || savingMobileChoice()"
                              [loading]="savingMobileChoice()"
                              (click)="saveMobileChoice(o.orderId, c)"
                            >
                              Guardar elección
                            </button>
                          } @else {
                            <button
                              type="button"
                              uiButton
                              variant="secondary"
                              size="sm"
                              [disabled]="adjustLocked()"
                              [title]="adjustLocked() ? ADJUSTED_LOCK : ''"
                              (click)="startEditingMobileChoice(c)"
                            >
                              {{ c.status === 'PENDING' ? 'Elegir premio' : 'Cambiar elección' }}
                            </button>
                          }
                        </div>
                      }
                    }
                  </div>
                }
              </ui-card>
            }

            @if (applicationsError()) {
              <ui-card>
                <h2 class="od-section-title">Promociones del pedido</h2>
                <ui-empty
                  variant="error"
                  title="No pudimos cargar las promociones del pedido"
                  body="Intenta de nuevo en unos segundos."
                  actionLabel="Reintentar"
                  (action)="loadApplications(o.orderId)"
                />
              </ui-card>
            } @else if (visibleApplications().length > 0) {
              <ui-card>
                <div class="od-promo-head">
                  <h2 class="od-section-title">Promociones del pedido</h2>
                  <button type="button" class="od-history-toggle" (click)="toggleHistory()">
                    {{ showHistory() ? 'Ocultar historial' : 'Ver historial' }}
                  </button>
                </div>
                <table class="ui-table-grid od-promo-table">
                  <thead>
                    <tr>
                      <th>Promoción</th>
                      <th>Premio</th>
                      <th>Producto</th>
                      <th>Valor</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (a of visibleApplications(); track a.promoApplicationId) {
                      <tr [class.od-row-muted]="a.status === 'REVERSED'">
                        <td>{{ a.promoName }}</td>
                        <td class="od-muted">{{ a.benefitTypeName }}</td>
                        <td class="od-muted">{{ a.productName || '—' }}</td>
                        <td class="od-muted">{{ applicationValueText(a) }}</td>
                        <td><ui-status [label]="a.statusLabel || ''" /></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </ui-card>
            }

            <ui-card>
              <h2 class="od-section-title">Reparto</h2>
              <!-- El backend siempre envía deliveryStatus; sin planilla llega con statusCode null. -->
              @if (!o.deliveryStatus?.statusCode) {
                <ui-empty
                  title="Sin información de reparto"
                  body="Este pedido todavía no tiene planilla asociada."
                />
              } @else {
                <div class="od-delivery">
                  <ui-status [label]="deliveryName(o.deliveryStatus!.statusCode)" />
                  @if (o.deliveryStatus!.returnedLines.length === 0) {
                    <p class="od-muted od-delivery-note">Sin líneas devueltas.</p>
                  } @else {
                    <div class="od-returns">
                      @for (line of o.deliveryStatus!.returnedLines; track line.productId) {
                        <div class="od-return-row">
                          <span>{{ productName(line) }}</span>
                          <span class="od-muted">
                            {{ line.quantity }} unid.
                            @if (line.bonus) {
                              · Bonificado
                            }
                          </span>
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </ui-card>
          </div>

          <div class="od-side">
            <ui-card title="Resumen" class="od-card-stack">
              <div class="od-summary-row">
                <span>Condición de pago</span
                ><span>{{ paymentConditionName(o.paymentConditionId) }}</span>
              </div>
              @if (adjustedTotals(); as totals) {
                <app-adjusted-totals class="od-adjusted-totals" [totals]="totals" />
                @if (o.fullDeliveryOnly) {
                  <ui-alert class="od-closed-sale" tone="warn" icon="lock" title="Venta cerrada">
                    Solo entrega o rechazo total.
                  </ui-alert>
                }
              } @else {
                <div class="od-summary-row">
                  <span>Total</span><span>{{ formatSoles(o.totalAmount) }}</span>
                </div>
                <div class="od-summary-row">
                  <span>Descuento</span><span>{{ formatSoles(o.discountAmount) }}</span>
                </div>
                <div class="od-summary-row od-summary-strong">
                  <span>Neto a cobrar</span><span>{{ formatSoles(o.netAmount) }}</span>
                </div>
              }
              @if (o.sentToBillingAt) {
                <div class="od-summary-row">
                  <span>Enviado a facturación</span>
                  <span>
                    {{ dateTimeText(o.sentToBillingAt) }}
                    @if (o.erpUploaded) {
                      <ui-badge tone="success">Recibido</ui-badge>
                    } @else {
                      <ui-badge tone="warning">Pendiente</ui-badge>
                    }
                  </span>
                </div>
              }
            </ui-card>

            @if (bonusLines().length > 0) {
              <ui-card title="Bonificaciones" class="od-card-stack">
                <p class="od-muted">
                  {{ bonusLines().length }} línea{{ bonusLines().length === 1 ? '' : 's' }} ·
                  {{ bonusUnits() }} unidad{{ bonusUnits() === 1 ? '' : 'es' }}
                </p>
                @if (stockPendingLines().length > 0) {
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    class="od-bonus-pending-link"
                    routerLink="/pedidos/bonificaciones-sin-stock"
                  >
                    {{ stockPendingLines().length }} pendiente{{
                      stockPendingLines().length === 1 ? '' : 's'
                    }}
                    de stock · ver
                  </button>
                }
              </ui-card>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: [
    `
      .od-page {
        width: 100%;
        box-sizing: border-box;
        padding: var(--sp-8);
      }
      .od-skeleton {
        height: 240px;
        background: var(--faint);
      }
      .od-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 24px;
        flex-wrap: wrap;
      }
      .od-badges {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 6px;
      }
      .od-origin-tag {
        display: inline-block;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--st-counter-delivered);
        border: 1px solid var(--st-counter-delivered);
        padding: 1px 6px;
        white-space: nowrap;
      }
      .od-origin-telesales {
        color: var(--st-telesales);
        border-color: var(--st-telesales);
      }
      h1 {
        font: var(--fw-display) var(--fs-display) / var(--lh-display) var(--font-sans);
        margin: 6px 0 4px;
        color: var(--ink);
      }
      .od-meta {
        margin: 0;
        color: var(--ink-muted);
        font-size: 14px;
      }
      .od-customer-link {
        color: var(--accent);
        font-weight: 800;
        text-decoration: none;
      }
      .od-customer-link:hover {
        text-decoration: underline;
      }
      .od-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .od-btn-disabled {
        opacity: 0.5;
        pointer-events: none;
      }
      .od-note {
        margin-top: 14px;
        border-left: 3px solid var(--accent);
        padding: 10px 14px;
        font-size: 13px;
        color: var(--ink-muted);
        background: var(--faint);
      }
      .od-alert {
        margin-top: 16px;
        padding: 12px 16px;
        border: 1px solid var(--st-no-purchase);
        border-radius: var(--radius-control, 0);
        font-size: 13px;
        color: var(--ink);
      }
      .od-alert-warn {
        background: color-mix(in srgb, var(--st-no-purchase) 10%, transparent);
      }
      .od-alert-actions {
        display: flex;
        gap: 8px;
        margin-top: 10px;
      }
      .od-readonly-note {
        margin-top: 16px;
        padding: 12px 16px;
        border-radius: var(--radius-control);
        background: var(--faint);
        font-size: 13px;
        color: var(--ink-muted);
      }
      .od-choice-card {
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px dashed var(--hairline);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .od-choice-label {
        font-size: 13px;
        font-weight: 600;
      }
      .od-adjusted-notice {
        margin-top: var(--sp-4);
      }
      .od-adjusted-totals {
        margin-top: var(--sp-3);
      }
      .od-closed-sale {
        margin-bottom: var(--sp-3);
      }
      .od-grid {
        display: grid;
        grid-template-columns: 1fr 360px;
        gap: 20px;
        margin-top: 20px;
        align-items: start;
      }
      .od-main {
        display: grid;
        gap: 20px;
        min-width: 0;
      }
      .od-side {
        display: grid;
        gap: 20px;
        position: sticky;
        top: var(--sp-6);
      }
      .od-card-stack {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .od-summary-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        font-size: 14px;
        color: var(--ink-muted);
      }
      .od-summary-row:last-child {
        align-items: flex-start;
      }
      .od-summary-strong {
        padding-top: 8px;
        border-top: 1px solid var(--hairline);
        font-weight: 700;
        color: var(--ink);
        font-size: 16px;
      }
      .od-bonus-pending-link {
        color: var(--st-pendiente);
        justify-content: flex-start;
        padding: 0;
      }
      .od-section-title {
        font-size: 15px;
        font-weight: 700;
        margin: 0 0 14px;
        color: var(--ink);
      }
      .od-muted {
        color: var(--ink-muted);
        font-size: 13px;
      }
      .od-type-tag {
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .od-row-pending {
        background: color-mix(in srgb, var(--st-no-purchase) 8%, transparent);
      }
      .od-pending-note-row td {
        padding: 0 0 10px;
        border: 0;
      }
      .od-pending-note-inner {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .od-pending-note {
        font-size: 12px;
        font-weight: 700;
        color: var(--st-no-purchase);
      }
      .od-pending-alloc-hint {
        font-size: 12px;
        color: var(--ink-muted);
      }
      .od-cards-mobile {
        display: none;
      }
      .od-mchoice-card {
        padding: 12px 14px;
        border: 2px solid var(--accent);
        background: color-mix(in srgb, var(--accent) 6%, transparent);
        display: grid;
        gap: 6px;
        margin-bottom: 10px;
      }
      .od-mchoice-card:last-child {
        margin-bottom: 0;
      }
      .od-mchoice-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .od-mchoice-title {
        font-weight: 700;
        font-size: 14px;
      }
      .od-mchoice-option {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        color: var(--ink);
      }
      .od-mchoice-option input {
        accent-color: var(--accent);
      }
      .od-mchoice-option input:not(:disabled) {
        cursor: pointer;
      }
      .od-mchoice-option.disabled {
        color: var(--ink-muted);
      }
      .od-mchoice-unavailable {
        font-size: 12px;
        color: var(--ink-muted);
      }
      .od-mchoice-actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 4px;
      }
      .od-promo-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 14px;
      }
      .od-promo-head .od-section-title {
        margin: 0;
      }
      .od-history-toggle {
        background: none;
        border: none;
        padding: 0;
        font-size: 13px;
        font-weight: 700;
        color: var(--accent-ink);
        cursor: pointer;
      }
      .od-promo-table {
        width: 100%;
      }
      .od-row-muted {
        opacity: 0.55;
      }
      .od-discount {
        color: var(--status-danger);
        font-variant-numeric: var(--tnum);
      }
      .od-net {
        font-weight: 700;
        color: var(--ink);
        font-variant-numeric: var(--tnum);
      }
      .od-totals-row td {
        border-top: 2px solid var(--divider);
        font-weight: 700;
      }
      .od-discount-note {
        margin: 10px 0 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .od-delivery {
        display: grid;
        gap: 10px;
      }
      .od-delivery-note {
        margin: 0;
      }
      .od-returns {
        display: grid;
        gap: 1px;
        background: var(--hairline);
        border: 1px solid var(--hairline);
      }
      .od-return-row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        background: var(--surface);
        padding: 8px 10px;
        font-size: 13px;
      }
      /* Una columna: líneas, resumen, ajustes y después lo demás (md 109 §3.3). */
      @container content (max-width: 1100px) {
        .od-grid--adjusted {
          grid-template-columns: minmax(0, 1fr);
        }
        .od-grid--adjusted .od-main,
        .od-grid--adjusted .od-side {
          display: contents;
        }
        .od-grid--adjusted .od-main > * {
          order: 3;
          min-width: 0;
        }
        .od-grid--adjusted .od-main > :first-child {
          order: 0;
        }
        .od-grid--adjusted .od-side > * {
          order: 1;
        }
        .od-grid--adjusted .od-main > .od-adjustments {
          order: 2;
        }
      }
      @media (max-width: 900px) {
        .od-grid {
          grid-template-columns: 1fr;
        }
        .od-side {
          position: static;
        }
      }
      @media (max-width: 767px) {
        .od-page {
          padding: var(--sp-4);
        }
        .od-table-desktop {
          display: none;
        }
        .od-cards-mobile {
          display: grid;
          gap: 10px;
        }
        .od-card-mobile {
          border: 1px solid var(--hairline);
          padding: 12px 14px;
          display: grid;
          gap: 4px;
        }
        .od-card-mobile-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .od-card-mobile-name {
          font-weight: 800;
        }
      }
    `,
  ],
})
export class OrderDetailPage {
  private orderSvc = inject(OrderAdminService);
  private pendingBonusSvc = inject(PendingBonusAdminService);
  private promoSvc = inject(PromoService);
  private telesalesApi = inject(TelesalesApi);
  private catalogSvc = inject(CatalogLookupService);
  private auth = inject(AuthService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private intake = inject(IntakeStatusService);
  private counterOrderSvc = inject(CounterOrderAdminService);
  private counterSession = inject(CounterSessionStore);
  private soldProductStore = inject(SoldProductStore);

  orderId = input<string>('');

  protected PERMISSIONS = PERMISSIONS;
  /** doc 65, sección 2.7 — cierre en curso que bloquea a este usuario (null si no hay). */
  protected blocksMe = computed(() => {
    const s = this.intake.status();
    return s?.blocksMe && s.current ? s.current : null;
  });
  protected statusName = orderStatusName;
  protected deliveryName = deliveryStatusName;
  protected dateTimeText = dateTimeText;
  protected formatSoles = formatSoles;
  protected lineType = orderLineType;
  protected lineTypeName = (item: OrderItemView) => orderLineTypeName(orderLineType(item));
  protected typeColorVar = (item: OrderItemView) => {
    const v = ORDER_LINE_TYPE_COLOR_VAR[orderLineType(item)];
    return v ? `var(${v})` : null;
  };

  protected order = signal<OrderDetail | null>(null);
  protected loading = signal(true);
  protected error = signal(false);

  protected pendingChoices = signal<PendingChoiceView[]>([]);
  protected applications = signal<ApplicationView[]>([]);
  protected mobileOrderChoices = signal<MobileOrderChoiceView[]>([]);
  private mobileChoiceEditing = signal<Set<string>>(new Set());
  private mobileChoiceSelections = signal<Map<string, number[]>>(new Map());
  protected savingMobileChoice = signal(false);
  protected applicationsError = signal(false);
  protected showHistory = signal(false);

  /** Por defecto solo lo vigente; "Ver historial" agrega REVERSED — doc 47, sección 12.2. */
  protected visibleApplications = computed(() =>
    this.showHistory()
      ? this.applications()
      : this.applications().filter((a) => a.status !== 'REVERSED'),
  );

  // — Ajustes de supervisión (md 109, sección 8) —
  protected readonly ADJUSTED_LOCK = 'Pedido ajustado por supervisión';
  protected readonly hasAdjustPermission = this.auth.has(PERMISSIONS.ORDER_ADJUST);
  protected savingAdjustment = signal(false);
  protected adjustBusy = computed(() => this.savingAdjustment() || this.recalculatingOrderPromos());
  /** Ajustado y sin el permiso: no se edita, recalcula, anula ni se elige premio. */
  protected adjustLocked = computed(() => !!this.order()?.adjusted && !this.hasAdjustPermission);
  /** Por qué Editar, Ajustar y Anular están deshabilitados; vacío si se puede. */
  protected editBlockedReason = computed(() => {
    if (this.adjustLocked()) return this.ADJUSTED_LOCK;
    const closure = this.blocksMe();
    return closure ? `Toma de pedidos cerrada hasta ${closedUntilText(closure)}` : '';
  });
  /** Las mismas condiciones que Editar, más el permiso de ajustes. */
  protected canAdjust = computed(() => {
    const o = this.order();
    return (
      !!o &&
      this.canEdit(o) &&
      this.hasAdjustPermission &&
      this.auth.hasAny('order.edit', 'order.manage')
    );
  });
  /** Tipo de cliente del pedido: el detalle no lo trae y el modal lo menciona. */
  private customerType = signal<{ id: number | null; name: string | null } | null>(null);
  private soldProducts = computed<SoldProduct[]>(() => {
    const info = this.soldProductStore.info();
    return (this.order()?.items ?? [])
      .filter((i) => !i.bonus)
      .map((i) => ({
        productId: i.productId,
        name: i.productName,
        code: info.get(i.productId)?.code ?? null,
        brandId: info.get(i.productId)?.brandId ?? null,
        brandName: info.get(i.productId)?.brandName ?? null,
      }));
  });
  protected adjustedLines = computed(() => {
    const o = this.order();
    return o?.adjusted ? adjustedOrderLines(o, this.sortedItems(), this.soldProducts()) : [];
  });
  protected adjustedTotals = computed(() => {
    const o = this.order();
    return o?.adjusted ? adjustedOrderTotals(o) : null;
  });
  private adjustmentBaseline = computed<AdjustmentBaseline | null>(() => {
    const o = this.order();
    if (!o) return null;
    const manual = new Map(
      o.adjustment?.lines.map((l) => [l.productId, l.manualDiscountAmount]) ?? [],
    );
    return {
      netAmount: o.netAmount,
      lines: new Map(
        o.items
          .filter((i) => !i.bonus)
          .map((i) => [
            i.productId,
            { unitPrice: i.unitPrice, manualDiscountAmount: manual.get(i.productId) ?? 0 },
          ]),
      ),
    };
  });

  protected delivering = signal(false);
  protected cancelling = signal(false);
  protected recalculating = signal(false);
  protected recalculatingOrderPromos = signal(false);

  private paymentConditionNames = signal<Map<number, string>>(new Map());

  protected canViewCustomer = computed(() => this.auth.hasAny('customer.view'));

  /** Ventas primero, luego bonificaciones; dentro de cada grupo, por lineNumber — doc 36, sección 5.4. */
  protected sortedItems = computed(() => {
    const items = this.order()?.items ?? [];
    return [...items].sort((a, b) => {
      if (a.bonus !== b.bonus) return a.bonus ? 1 : -1;
      return a.lineNumber - b.lineNumber;
    });
  });
  protected bonusLines = computed(() => this.order()?.items.filter((i) => i.bonus) ?? []);
  protected bonusUnits = computed(() => this.bonusLines().reduce((sum, i) => sum + i.quantity, 0));
  protected stockPendingLines = computed(() => this.bonusLines().filter((i) => i.stockPending));
  protected blockedForClosing = computed(
    () => this.pendingChoices().length > 0 || this.stockPendingLines().length > 0,
  );

  private loadEffect = effect(() => {
    if (this.orderId()) this.load();
  });

  constructor() {
    this.catalogSvc.paymentConditions().subscribe((list) => {
      this.paymentConditionNames.set(new Map(list.map((p) => [p.paymentConditionId, p.name])));
    });

    // Lo que el modal de ajustes necesita y el detalle no trae: el tipo de
    // cliente y la marca de cada producto (también nombra la regla que ganó).
    if (this.hasAdjustPermission) this.counterSession.ensureLoaded();
    effect(() => {
      const warehouseId = this.counterSession.warehouseId();
      const o = this.order();
      if (!this.hasAdjustPermission || !o || warehouseId == null) return;
      const productIds = o.items.filter((i) => !i.bonus).map((i) => i.productId);
      untracked(() => this.soldProductStore.ensure(productIds, warehouseId));
    });
    toObservable(computed(() => (this.canAdjust() ? this.order()!.customerId : null)))
      .pipe(
        switchMap((customerId) =>
          customerId == null
            ? of(null)
            : this.counterOrderSvc
                .customerContext(customerId, true)
                .pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((c) =>
        this.customerType.set(c && { id: c.customerTypeId, name: c.customerTypeName }),
      );
  }

  protected paymentConditionName(id: number): string {
    return this.paymentConditionNames().get(id) ?? '—';
  }

  /** `quiet`: vuelve a pedir el pedido sin quitar de la vista el que ya se muestra. */
  load(quiet = false) {
    const id = Number(this.orderId());
    if (!id) return;
    if (!quiet) this.loading.set(true);
    this.error.set(false);
    this.orderSvc.detail(id).subscribe({
      next: (detail) => {
        this.order.set(detail);
        this.loading.set(false);
        this.loadPendingChoices(detail);
        this.loadApplications(id);
        if (detail.originCode === 'TELESALES') this.loadMobileOrderChoices(id);
      },
      error: () => {
        if (quiet) return; // queda lo que respondió el guardado
        this.loading.set(false);
        this.error.set(true);
      },
    });
  }

  private loadPendingChoices(detail: OrderDetail) {
    if (detail.statusCode !== 'OPEN') {
      this.pendingChoices.set([]);
      return;
    }
    forkJoin({
      choices: this.promoSvc.pendingChoices().pipe(catchError(() => of([]))),
    }).subscribe(({ choices }) => {
      this.pendingChoices.set(choices.filter((c) => c.orderId === detail.orderId));
    });
  }

  loadApplications(orderId: number) {
    this.applicationsError.set(false);
    this.promoSvc.applicationsByOrder(orderId).subscribe({
      next: (list) => this.applications.set(list),
      error: (err) => {
        // Sin permiso para este endpoint: no mostrar la tarjeta — doc 47, sección 12.2.
        if (err?.status === 403) {
          this.applications.set([]);
          return;
        }
        this.applicationsError.set(true);
      },
    });
  }

  protected toggleHistory() {
    this.showHistory.update((v) => !v);
  }

  protected applicationValueText(a: ApplicationView): string {
    if (a.productName) return quantityText(a.quantity ?? 0) + ' und';
    if (a.discountAmount) return formatSoles(a.discountAmount);
    return '—';
  }

  /** Abre la tarjeta de un premio pendiente en un panel flotante — doc 47, sección 12.2. */
  protected openChoiceDialog(item: PendingChoiceView) {
    this.dialog
      .open<PromoChoiceDialog, PendingChoiceView, PromoChoiceDialogResult>(PromoChoiceDialog, {
        data: item,
      })
      .afterClosed()
      .subscribe((result) => {
        if (result) this.load();
      });
  }

  /** GET /api/mobile/orders/{orderId}/promo-choices — doc 49, sección 10.2. */
  private loadMobileOrderChoices(orderId: number) {
    this.telesalesApi
      .orderChoices(orderId)
      .pipe(catchError(() => of([])))
      .subscribe((list) => {
        this.mobileOrderChoices.set(list);
        this.mobileChoiceEditing.set(new Set());
        this.mobileChoiceSelections.set(new Map());
      });
  }

  protected mobileChoiceKey(c: MobileOrderChoiceView): string {
    return `${c.promoId}-${c.tier}-${c.benefitGroup}`;
  }

  protected isEditingMobileChoice(c: MobileOrderChoiceView): boolean {
    return this.mobileChoiceEditing().has(this.mobileChoiceKey(c));
  }

  protected startEditingMobileChoice(c: MobileOrderChoiceView) {
    const key = this.mobileChoiceKey(c);
    this.mobileChoiceEditing.update((set) => new Set(set).add(key));
    this.mobileChoiceSelections.update((map) => {
      const next = new Map(map);
      next.set(key, []);
      return next;
    });
  }

  protected isMobileChoiceOptionChecked(
    c: MobileOrderChoiceView,
    opt: MobileOrderChoiceOptionView,
  ): boolean {
    if (!this.isEditingMobileChoice(c)) return opt.chosen;
    return (this.mobileChoiceSelections().get(this.mobileChoiceKey(c)) ?? []).includes(
      opt.benefitLine,
    );
  }

  protected toggleMobileChoiceOption(c: MobileOrderChoiceView, opt: MobileOrderChoiceOptionView) {
    if (!this.isEditingMobileChoice(c)) return;
    const key = this.mobileChoiceKey(c);
    this.mobileChoiceSelections.update((map) => {
      const next = new Map(map);
      if ((c.chooseCount ?? 1) <= 1) {
        next.set(key, [opt.benefitLine]);
        return next;
      }
      const current = next.get(key) ?? [];
      next.set(
        key,
        current.includes(opt.benefitLine)
          ? current.filter((l) => l !== opt.benefitLine)
          : [...current, opt.benefitLine],
      );
      return next;
    });
  }

  /** Deshabilitado hasta elegir exactamente `chooseCount` opciones distintas de las actuales. */
  protected canSaveMobileChoice(c: MobileOrderChoiceView): boolean {
    const selected = this.mobileChoiceSelections().get(this.mobileChoiceKey(c)) ?? [];
    if (selected.length !== (c.chooseCount ?? 1)) return false;
    const current = [...(c.chosenBenefitLines ?? [])].sort();
    const next = [...selected].sort();
    return JSON.stringify(current) !== JSON.stringify(next);
  }

  protected saveMobileChoice(orderId: number, c: MobileOrderChoiceView) {
    if (!this.canSaveMobileChoice(c)) return;
    const benefitLines = this.mobileChoiceSelections().get(this.mobileChoiceKey(c)) ?? [];
    this.savingMobileChoice.set(true);
    this.telesalesApi
      .saveOrderChoices(orderId, {
        choices: [{ promoId: c.promoId, tier: c.tier, benefitGroup: c.benefitGroup, benefitLines }],
      })
      .subscribe({
        next: (detail) => {
          this.savingMobileChoice.set(false);
          this.order.set(detail);
          this.toast.success('Elección actualizada');
          this.loadMobileOrderChoices(orderId);
        },
        error: (err) => {
          this.savingMobileChoice.set(false);
          const detalle = err?.error?.detail ?? err?.error?.message;
          this.toast.error(detalle || 'No pudimos guardar la elección.');
        },
      });
  }

  protected productName(line: ReturnedLineView): string {
    return this.order()?.items.find((i) => i.productId === line.productId)?.productName ?? '—';
  }

  /**
   * Un pedido de mostrador abierto por supervisión no lo edita el vendedor
   * desde Mis pedidos (doc 42, sección 9.2); quien SÍ puede operarlo
   * (`order.manage`) lo sigue viendo editable, igual que antes.
   */
  private editableOrigin(o: OrderDetail): boolean {
    return o.originCode !== 'COUNTER' || this.auth.hasAny('order.manage');
  }

  protected canEdit(o: OrderDetail): boolean {
    return o.statusCode === 'OPEN' && this.editableOrigin(o);
  }

  protected canDeliver(o: OrderDetail): boolean {
    return o.statusCode === 'OPEN' && o.originCode === 'COUNTER';
  }

  /** "Validar para facturar" — doc 62, sección 6.2: mismas condiciones que antes tenía Enviar a facturación. */
  protected canValidateForBilling(o: OrderDetail): boolean {
    return o.statusCode === 'OPEN';
  }

  protected canCancel(o: OrderDetail): boolean {
    return o.statusCode === 'OPEN' && this.editableOrigin(o);
  }

  /** Doc 42, sección 9.2: por qué no hay Editar/Anular en un OPEN de mostrador ajeno. */
  protected counterReadonlyNotice(o: OrderDetail): boolean {
    return o.statusCode === 'OPEN' && o.originCode === 'COUNTER' && !this.editableOrigin(o);
  }

  protected deliverAtCounter(o: OrderDetail) {
    this.dialog
      .confirm({
        title: 'Entregar en mostrador',
        message:
          '¿Confirmas que el cliente se lleva el pedido ahora? No pasará a facturación ni a reparto desde el panel.',
        confirmLabel: 'Entregar',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.delivering.set(true);
        this.orderSvc.deliverAtCounter(o.orderId).subscribe({
          next: () => {
            this.delivering.set(false);
            this.toast.success('Pedido entregado en mostrador.');
            this.load();
          },
          error: (err) => {
            this.delivering.set(false);
            const detalle = err?.error?.detail ?? err?.error?.message;
            this.toast.error(detalle || 'No pudimos entregar el pedido.');
          },
        });
      });
  }

  /**
   * "Recalcular pedido" de la cabecera — doc 59, sección 3; doc 62, sección
   * 4. Siempre recalcula (no depende de una validación previa). Actualiza
   * el precio vigente de las líneas de venta además de promociones,
   * descuentos y totales; no cambia cantidades, productos, cliente,
   * vendedor ni condición de pago.
   */
  protected recalculateOrderPromotions(o: OrderDetail) {
    this.dialog
      .confirm({
        title: '¿Recalcular este pedido?',
        message:
          'Se actualizarán los precios al vigente y se volverán a calcular promociones, descuentos y totales. Las cantidades no cambian.',
        confirmLabel: 'Recalcular',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.recalculatingOrderPromos.set(true);
        const before = o;
        this.orderSvc.recalculatePromos(o.orderId).subscribe({
          next: (updated) => {
            this.recalculatingOrderPromos.set(false);
            this.order.set(updated);
            this.loadPendingChoices(updated);
            const changed =
              updated.netAmount !== before.netAmount ||
              updated.discountAmount !== before.discountAmount ||
              JSON.stringify(updated.items) !== JSON.stringify(before.items);
            if (changed) {
              this.toast.success('Pedido recalculado');
            } else {
              this.toast.info('El pedido ya estaba al día');
            }
          },
          error: (err) => {
            this.recalculatingOrderPromos.set(false);
            if (err?.status === 400 || err?.status === 409) {
              // 400/409 de negocio (p. ej. producto sin precio vigente): el
              // `detail` ya viene listo para mostrar — doc 62, sección 4.
              const detalle = err?.error?.detail;
              this.toast.error(detalle || 'No se pudo recalcular; intente de nuevo');
              if (err.status === 409) this.load();
            } else if (err?.status === 404) {
              this.toast.error('No se encontró el pedido');
              this.router.navigateByUrl('/pedidos');
            } else if (err?.status === 403) {
              this.toast.error('No tiene permisos para esta operación.');
            } else {
              this.toast.error('No se pudo recalcular; intente de nuevo');
            }
          },
        });
      });
  }

  // ---- Ajustes de supervisión (md 109 §8.4) ----

  protected adjustedTitle(o: OrderDetail): string {
    return `Ajustado por ${o.adjustedByName ?? '—'} el ${dateTimeText(o.adjustedAt)}`;
  }

  /** Nuevo ajuste, o editar uno; el modal guarda el pedido antes de cerrarse. */
  protected openAdjustment(editing?: AdjustmentRule) {
    const o = this.order();
    if (!o) return;
    openAdjustmentEditor(this.dialog, {
      context: 'detail',
      customerName: o.customerName,
      customerTypeId: this.customerType()?.id ?? null,
      customerTypeName: this.customerType()?.name ?? null,
      order: {
        customerId: o.customerId,
        paymentConditionId: o.paymentConditionId,
        salesChannelId: o.salesChannelId ?? 0,
        salespersonId: o.salespersonId,
        lines: o.items
          .filter((i) => !i.bonus)
          .map((i) => ({ productId: i.productId, quantity: i.quantity })),
      },
      products: this.soldProducts,
      rules: o.adjustment?.rules ?? [],
      editing,
      baseline: this.adjustmentBaseline,
      save: (rules) => this.saveAdjustments(o, rules),
      reload: () => this.load(),
    }).subscribe((rules) => {
      if (rules) this.toast.success(editing ? 'Ajuste actualizado.' : 'Ajuste agregado.');
    });
  }

  protected removeAdjustment(rule: AdjustmentRule) {
    const o = this.order();
    if (!o) return;
    const remaining = (o.adjustment?.rules ?? []).filter((r) => ruleSlot(r) !== ruleSlot(rule));
    const isLast = remaining.length === 0;
    this.dialog
      .confirm({
        title: isLast ? '¿Quitar el último ajuste?' : '¿Quitar este ajuste?',
        message: isLast
          ? 'El pedido se vuelve a calcular y deja de ser venta cerrada. Seguirá marcado como ajustado por supervisión.'
          : `${effectText(rule)} · ${scopeText(rule)}. El pedido se vuelve a calcular.`,
        confirmLabel: 'Quitar',
        destructive: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.savingAdjustment.set(true);
        this.saveAdjustments(o, remaining).subscribe({
          next: () => {
            this.savingAdjustment.set(false);
            this.toast.success('Ajuste quitado.');
          },
          error: (err) => {
            this.savingAdjustment.set(false);
            this.toast.error(
              err?.error?.detail || 'No pudimos quitar el ajuste.',
              this.reloadAction(err),
            );
          },
        });
      });
  }

  /** Reemplaza todos los ajustes del pedido y vuelve a pedir el detalle. */
  private saveAdjustments(
    o: OrderDetail,
    rules: readonly AdjustmentCommand[],
  ): Observable<OrderDetail> {
    return this.orderSvc
      .updateItems(
        o.orderId,
        { adjustments: rules.map(toCommand), expectedUpdatedAt: o.updatedAt },
        true,
      )
      .pipe(
        tap((updated) => {
          this.order.set(updated);
          this.load(true);
        }),
      );
  }

  /** "Volver a cargar" en el aviso, si el pedido cambió mientras se editaba. */
  private reloadAction(err: HttpErrorResponse): ToastAction | undefined {
    return isOrderChangedError(err)
      ? { label: 'Volver a cargar', onClick: () => this.load() }
      : undefined;
  }

  protected recalculateAndRevalidate(o: OrderDetail) {
    this.dialog
      .confirm({
        title: 'Recalcular pedido',
        message: `Se actualizarán los precios y las promociones del pedido ${o.orderId}, y se reintentará el stock de sus bonificaciones. Su total puede cambiar. ¿Recalcular?`,
        confirmLabel: 'Recalcular',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.recalculating.set(true);
        const catalogItems = o.items
          .filter((i) => !i.bonus)
          .map((i) => ({ productId: i.productId, newQuantity: i.quantity }));
        this.orderSvc
          .updateItems(o.orderId, {
            catalogItems,
            predictedItems: [],
            expectedUpdatedAt: o.updatedAt,
          })
          .subscribe({
            next: () => {
              this.recalculating.set(false);
              this.toast.success('Pedido recalculado.');
              this.load();
            },
            error: (err) => {
              this.recalculating.set(false);
              const detalle = err?.error?.detail ?? err?.error?.message;
              this.toast.error(
                detalle || 'No pudimos recalcular el pedido.',
                this.reloadAction(err),
              );
            },
          });
      });
  }

  /** Modal "Sustituir premio" de la línea pendiente — doc 51, sección 9.1. */
  protected openSubstituteForLine(o: OrderDetail, item: OrderItemView) {
    const data: SubstituteBonusDialogData = {
      promoName: '',
      originalProductName: item.productName,
      contextText: `Pedido N.º ${o.orderId}`,
      sameQuantityLabel: `La misma que se debía (${item.quantity})`,
      defaultQuantity: item.quantity,
      branchId: null,
      excludeOrderId: o.orderId,
    };
    this.dialog
      .open<SubstituteBonusDialog, SubstituteBonusDialogData, SubstituteBonusDialogResult>(
        SubstituteBonusDialog,
        { data, width: '560px' },
      )
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        const message = `El pedido ${o.orderId} entregará ${result.quantity ?? item.quantity} de ${result.product.name} en lugar de ${item.productName}. ¿Sustituir?`;
        this.dialog
          .confirm({ title: 'Sustituir premio', message, confirmLabel: 'Sustituir' })
          .subscribe((confirmed) => {
            if (confirmed)
              this.applyBonusResolution(o, item, result.product.productId, result.quantity);
          });
      });
  }

  /** Confirmación "No otorgar" — doc 51, sección 7.3. */
  protected declineLine(o: OrderDetail, item: OrderItemView) {
    const message = `El cliente ${o.customerName} no recibirá ${item.quantity} de ${item.productName} de la promoción. Esta decisión se mantiene aunque el pedido se edite. ¿No otorgar?`;
    this.dialog
      .confirm({ title: 'No otorgar', message, confirmLabel: 'No otorgar', destructive: true })
      .subscribe((confirmed) => {
        if (confirmed) this.applyBonusResolution(o, item, null, null);
      });
  }

  private applyBonusResolution(
    o: OrderDetail,
    item: OrderItemView,
    substituteProductId: number | null,
    substituteQuantity: number | null,
  ) {
    this.pendingBonusSvc
      .resolve(o.orderId, {
        resolutions: [
          { originalProductId: item.productId, substituteProductId, substituteQuantity },
        ],
      })
      .subscribe({
        next: (detail) => {
          this.order.set(detail);
          this.toast.success(substituteProductId ? 'Premio sustituido' : 'Premio no otorgado');
        },
        error: (err) => {
          const detalle = err?.error?.detail;
          this.toast.error(detalle || 'No se pudo completar la acción. Inténtalo de nuevo.');
        },
      });
  }

  protected cancelOrder(o: OrderDetail) {
    this.dialog
      .confirm({
        title: 'Anular pedido',
        message: '¿Anular este pedido? Se devolverá el stock y se revertirán las promociones.',
        confirmLabel: 'Anular',
        destructive: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.cancelling.set(true);
        this.orderSvc.cancel(o.orderId).subscribe({
          next: () => {
            this.cancelling.set(false);
            this.toast.success('Pedido anulado.');
            this.load();
          },
          error: (err) => {
            this.cancelling.set(false);
            const detalle = err?.error?.detail ?? err?.error?.message;
            this.toast.error(detalle || 'No pudimos anular el pedido.');
          },
        });
      });
  }
}
