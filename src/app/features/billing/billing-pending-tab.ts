import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { UiAlert } from '../../shared/ui/alert/alert';
import { UiTag } from '../../shared/ui/tag/tag';
import { UiButton } from '../../shared/ui/button/button';
import { UiField } from '../../shared/ui/field/field';
import { UiTypeahead, UiLookupItem } from '../../shared/ui/typeahead/typeahead';
import { UiEmpty } from '../../shared/ui/empty/empty';
import { UiCheckbox } from '../../shared/ui/checkbox/checkbox';
import { UiDialogService } from '../../shared/ui/dialog/dialog';
import { UiExportMenu } from '../../shared/ui/export-menu/export-menu';
import { ToastService } from '../../core/ui/toast';
import { TableExporter } from '../../shared/utils/export/table-exporter.service';
import { ExportFormat } from '../../shared/utils/export/export.models';
import { LookupService, toUiLookup } from '../promos/lookup';
import { OrderAdminService } from '../orders/order-admin';
import { PendingBonusAdminService } from '../orders/pending-bonus-admin';
import {
  SubstituteBonusDialog,
  SubstituteBonusDialogData,
  SubstituteBonusDialogResult,
} from '../orders/ui/substitute-bonus-dialog';
import { BillingValidationAdminService } from './billing-validation-admin';
import { BillingValidationModuleTabs } from './ui/billing-module-tabs';
import { AdminOrderSummary } from '../../shared/models/order.models';
import {
  BillingAction,
  BillingIssue,
  OrderBillingSendOutcome,
  OrderBillingValidation,
  OrderRecalculationOutcome,
} from '../../shared/models/billing-validation.models';
import { NegativeStockReport } from '../../shared/models/sales-report.models';
import { originName } from '../orders/order-format';
import {
  BILLING_ACTION_ORDER,
  billingActionLabel,
  billingActionTone,
  elsewhereLinkFor,
  recalcOutcomeText,
} from './billing-validation-format';
import { erpUploadScreenText } from '../sales-reports/stock-validation-format';
import { dateTimeText, timeText } from '../assignments/assignment-format';
import { formatSoles } from '../../shared/pipes/money';
import { CounterSessionStore } from '../orders/counter-session-store';
import { IntakeStatusService } from '../../core/order-intake/intake-status.service';
import { SalesReportAdminService } from '../sales-reports/sales-report-admin';
import { negativeStockExportTable } from '../sales-reports/domain/negative-stock.columns';
import { StockCutsListDialog } from './ui/stock-cuts-list-dialog';
import { StockCutDialog } from './ui/stock-cut-dialog';
import { ApplyStockCutsResult } from '../../shared/models/stock-cuts.models';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Phase = 'browse' | 'validating' | 'results' | 'sending' | 'sent';
/** doc 65, sección 1.7 — chips "Por resolver": Todos, Válidos o una acción. */
type GroupFilter = 'all' | 'valid' | BillingAction;

const VALIDATE_CHUNK = 200;
const SEND_CHUNK = 100;
const RECALCULATE_CHUNK = 100;

/**
 * Validación de pedidos — "Por enviar" (doc 32, secciones 5 a 8). Reúne en
 * una sola pantalla: el listado de abiertos del día, validarlos (todos o
 * los marcados), corregirlos y enviar los válidos a facturación.
 */
@Component({
  selector: 'app-billing-pending-tab',
  imports: [
    RouterLink,
    UiAlert,
    UiButton,
    UiField,
    UiTypeahead,
    UiEmpty,
    UiCheckbox,
    UiExportMenu,
    UiTag,
    BillingValidationModuleTabs,
  ],
  template: `
    <app-billing-validation-module-tabs />
    <section class="bpt-page">
      @if (phase() === 'browse') {
        <div class="bpt-head">
          <div>
            <h1>
              Validación de pedidos
              <button type="button" class="bpt-help-link" (click)="helpOpen.set(true)">
                ¿Cómo cerrar el día?
              </button>
            </h1>
            <p class="bpt-sub">Pedidos abiertos del {{ dayLongText() }}</p>
          </div>
          <div class="bpt-toolbar-actions">
            <button
              uiButton
              variant="secondary"
              [disabled]="selectedCount() === 0"
              (click)="validateSelected()"
            >
              Validar seleccionados ({{ selectedCount() }})
            </button>
            <button
              uiButton
              variant="primary"
              [disabled]="totalElements() === 0"
              (click)="validateAllDay()"
            >
              Validar todos
            </button>
          </div>
        </div>

        <div class="bpt-info-banner">
          <span class="material-icons" aria-hidden="true">info</span>
          <span
            >Validar revisa el pedido, el cliente y vendedor, los productos, los precios, los
            totales y las promociones antes de dejarlos listos para enviar.</span
          >
        </div>

        <div class="bpt-stat-cards">
          <div class="bpt-stat-card">
            <span class="bpt-stat-label">Pedidos abiertos</span>
            <span class="bpt-stat-value">{{ totalElements() }}</span>
          </div>
          <div class="bpt-stat-card">
            <span class="bpt-stat-label">Seleccionados</span>
            <span class="bpt-stat-value">{{ selectedCount() }}</span>
            <span class="bpt-stat-sub">{{ formatSoles(selectedNetTotal()) }}</span>
          </div>
          <div class="bpt-stat-card">
            <span class="bpt-stat-label">Neto por validar</span>
            <span class="bpt-stat-value">{{ formatSoles(pageNetTotal()) }}</span>
          </div>
        </div>

        <div class="bpt-filters">
          <ui-field label="Fecha" type="date" [(value)]="dayFilter" />
          <ui-typeahead
            label="Vendedor"
            placeholder="Todos"
            [clearOnPick]="false"
            [search]="userSearch"
            [(selected)]="vendorFilter"
          />
          <ui-field
            label="Buscar"
            icon="search"
            placeholder="Cliente o número de pedido"
            [(value)]="searchQuery"
          />
        </div>

        @if (loading()) {
          <div class="bpt-skeleton" role="status" aria-label="Cargando"></div>
        } @else if (error()) {
          <ui-empty
            variant="error"
            title="No pudimos cargar los pedidos"
            body="Intenta de nuevo en unos segundos."
            actionLabel="Reintentar"
            (action)="load()"
          />
        } @else if (rows().length === 0) {
          <ui-empty title="Sin pedidos abiertos" body="No hay pedidos abiertos en esta fecha." />
        } @else if (filteredRows().length === 0) {
          <ui-empty
            title="Sin resultados"
            body="Prueba con otro texto de búsqueda."
            actionLabel="Limpiar búsqueda"
            (action)="searchQuery.set('')"
          />
        } @else {
          <table class="ui-table-grid bpt-table-desktop">
            <thead>
              <tr>
                <th class="bpt-check-cell">
                  <input
                    type="checkbox"
                    [checked]="allPageSelected()"
                    (change)="toggleSelectPage($event)"
                  />
                </th>
                <th>N.º</th>
                <th>Cliente</th>
                <th>Vendedor</th>
                <th>Hora</th>
                <th>Origen</th>
                <th>Neto</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (o of filteredRows(); track o.orderId) {
                <tr class="bpt-order-row" (click)="toggleSelect(o)">
                  <td class="bpt-check-cell" (click)="$event.stopPropagation()">
                    <input
                      type="checkbox"
                      [checked]="selectedIds().has(o.orderId)"
                      (change)="toggleSelect(o)"
                    />
                  </td>
                  <td class="bpt-cell-strong">{{ o.orderId }}</td>
                  <td>{{ o.customerName }}</td>
                  <td class="bpt-muted">{{ o.salespersonName }}</td>
                  <td class="bpt-muted">{{ timeText(o.orderDate) }}</td>
                  <td class="bpt-muted">
                    <span class="bpt-origin-pill">{{ originName(o.originCode) }}</span>
                  </td>
                  <td class="bpt-cell-strong">{{ formatSoles(o.netAmount) }}</td>
                  <td class="bpt-chevron">›</td>
                </tr>
              }
            </tbody>
          </table>

          <div class="bpt-cards-mobile">
            @for (o of filteredRows(); track o.orderId) {
              <label class="bpt-card-mobile">
                <input
                  type="checkbox"
                  [checked]="selectedIds().has(o.orderId)"
                  (change)="toggleSelect(o)"
                />
                <div>
                  <div class="bpt-card-mobile-head">
                    <span class="bpt-card-mobile-name">#{{ o.orderId }} {{ o.customerName }}</span>
                    <span class="bpt-cell-strong">{{ formatSoles(o.netAmount) }}</span>
                  </div>
                  <div class="bpt-muted">
                    {{ o.salespersonName }} · {{ timeText(o.orderDate) }} ·
                    {{ originName(o.originCode) }}
                  </div>
                </div>
              </label>
            }
          </div>

          <div class="bpt-pager">
            <button
              uiButton
              variant="secondary"
              size="sm"
              [disabled]="page() === 0"
              (click)="prevPage()"
            >
              Anterior
            </button>
            <span class="bpt-pager-label"
              >Página {{ page() + 1 }} de {{ totalPages() || 1 }} · {{ countText() }}</span
            >
            <button
              uiButton
              variant="secondary"
              size="sm"
              [disabled]="page() + 1 >= totalPages()"
              (click)="nextPage()"
            >
              Siguiente
            </button>
            <span class="bpt-pager-total">Total neto {{ formatSoles(pageNetTotal()) }}</span>
          </div>
        }
      }

      @if (phase() === 'validating') {
        <div class="bpt-progress-block">
          <div class="bpt-progress-head">
            <span>Validando {{ validatedSoFar() }} de {{ totalToValidate() }} pedidos…</span>
            <button uiButton variant="ghost" size="sm" (click)="cancelValidation()">
              Cancelar
            </button>
          </div>
          <div class="bpt-progress-track">
            <div class="bpt-progress-fill" [style.width.%]="validatingPct()"></div>
          </div>
          <p class="bpt-muted">{{ validCount() }} válidos · {{ invalidCount() }} con motivos</p>
        </div>
      }

      @if (phase() === 'results') {
        <div class="bpt-head">
          <div>
            <h1>Resultado de la validación</h1>
            <p class="bpt-sub">{{ dayLongText() }}</p>
          </div>
          <div class="bpt-head-actions">
            @if (intakeOpen()) {
              <span class="bpt-muted bpt-head-actions-note"
                >La toma de pedidos sigue abierta: pueden entrar pedidos nuevos</span
              >
            }
            <button
              uiButton
              variant="ghost"
              size="sm"
              [disabled]="recalculatingBatch()"
              (click)="validateAllDay()"
            >
              Validar todo de nuevo
            </button>
            <button
              uiButton
              variant="secondary"
              [disabled]="recalculatingBatch() || invalidCount() === 0"
              (click)="revalidateInvalid()"
            >
              <span class="material-icons" aria-hidden="true">refresh</span>
              Validar de nuevo
            </button>
          </div>
        </div>

        @if (notFoundCount() > 0) {
          <p class="bpt-notice">
            {{ notFoundCount() }} pedido{{ notFoundCount() === 1 ? '' : 's' }} ya no
            {{ notFoundCount() === 1 ? 'está disponible' : 'están disponibles' }}.
          </p>
        }

        @if (invalidCount() === 0) {
          <div class="bpt-ok-banner">
            <span class="material-icons" aria-hidden="true">check_circle</span>
            <div>
              <strong>Todo en orden</strong>
              <div>
                Los {{ validCount() }} pedido{{ validCount() === 1 ? '' : 's' }} pasaron las 6
                validaciones y {{ validCount() === 1 ? 'está listo' : 'están listos' }} para enviar.
              </div>
            </div>
          </div>
        } @else {
          <div class="bpt-warn-banner">
            <span class="material-icons" aria-hidden="true">warning</span>
            <div class="bpt-warn-banner-text">
              <strong
                >{{ invalidCount() }} pedido{{ invalidCount() === 1 ? '' : 's' }} con
                motivos</strong
              >
              <div>
                @if (recalculableCount() > 0) {
                  {{ recalculableCount() }} se corrige{{ recalculableCount() === 1 ? '' : 'n' }}
                  recalculando sus promociones.
                } @else {
                  Revísalos uno por uno abajo.
                }
              </div>
            </div>
          </div>
        }

        @if (recalculatingBatch()) {
          <div class="bpt-recalc-progress">
            <span class="bpt-recalc-spinner" aria-hidden="true">⟳</span>
            <div class="bpt-recalc-progress-text">
              <strong>Recalculando promociones…</strong>
              <span class="bpt-muted"
                >{{ recalculateBatchProgress().done }} de
                {{ recalculateBatchProgress().total }} pedidos</span
              >
            </div>
            <div class="bpt-progress-track bpt-recalc-track">
              <div
                class="bpt-progress-fill bpt-recalc-fill"
                [style.width.%]="recalculateBatchPct()"
              ></div>
            </div>
          </div>
        }

        @if (showRecalculateResult() && recalculateResultView(); as rr) {
          <div class="bpt-recalc-result">
            <div class="bpt-recalc-result-head">
              <h3>Recálculo terminado</h3>
            </div>
            <p class="bpt-recalc-result-summary">
              <span class="bpt-recalc-ok"
                >✓ {{ rr.recalculatedCount }} recalculado{{
                  rr.recalculatedCount === 1 ? '' : 's'
                }}</span
              >
              @if (rr.failedOutcomes.length > 0) {
                <span class="bpt-recalc-fail"
                  >✕ {{ rr.failedOutcomes.length }} no recalculado{{
                    rr.failedOutcomes.length === 1 ? '' : 's'
                  }}</span
                >
              }
              @if (rr.alreadyValidCount > 0) {
                <span class="bpt-muted"
                  >{{ rr.alreadyValidCount }} ya estaba{{
                    rr.alreadyValidCount === 1 ? '' : 'n'
                  }}
                  correcto{{ rr.alreadyValidCount === 1 ? '' : 's' }}</span
                >
              }
            </p>

            @if (rr.stockPendingCount > 0 || rr.choicePendingCount > 0) {
              <div class="bpt-recalc-pending">
                <div class="bpt-recalc-pending-title">Quedaron pendientes</div>
                @if (rr.stockPendingCount > 0) {
                  <div class="bpt-recalc-pending-row">
                    <span>{{ rr.stockPendingCount }} con bonificaciones sin stock</span>
                    <a
                      routerLink="/pedidos/bonificaciones-sin-stock"
                      [queryParams]="{ today: '1' }"
                      class="bpt-issue-link"
                      >Ir a la bandeja</a
                    >
                  </div>
                }
                @if (rr.choicePendingCount > 0) {
                  <div class="bpt-recalc-pending-row">
                    <span>{{ rr.choicePendingCount }} con premio por elegir</span>
                  </div>
                }
              </div>
            }

            @if (rr.manualFixOutcomes.length > 0) {
              <div class="bpt-recalc-pending">
                <div class="bpt-recalc-pending-title">
                  Recalculados con motivos por corregir a mano
                </div>
                @for (o of rr.manualFixOutcomes; track o.orderId) {
                  <div class="bpt-issue-row">
                    <span class="bpt-cell-strong">{{ o.orderId }}</span>
                    {{ o.customerName }} — {{ o.reason }}
                  </div>
                }
              </div>
            }

            @if (rr.failedOutcomes.length > 0) {
              <div class="bpt-recalc-pending">
                <div class="bpt-recalc-pending-title">No recalculados</div>
                @for (o of rr.failedOutcomes; track o.orderId) {
                  <div class="bpt-issue-row">
                    <span class="bpt-cell-strong">{{ o.orderId }}</span>
                    {{ o.customerName }} — {{ recalcOutcomeText(o) }}
                  </div>
                }
              </div>
            }

            <div class="bpt-recalc-result-actions">
              <button uiButton variant="secondary" size="sm" (click)="closeRecalculateResult()">
                Cerrar
              </button>
            </div>
          </div>
        }

        <div class="bpt-summary-row">
          <button
            type="button"
            class="bpt-summary-card bpt-summary-card-filter"
            [class.bpt-summary-card-on]="groupFilter() === 'all'"
            (click)="groupFilter.set('all')"
          >
            <span class="bpt-summary-value">{{ validatedTotal() }}</span>
            <span class="bpt-summary-label">Validados</span>
          </button>
          <button
            type="button"
            class="bpt-summary-card bpt-summary-card-filter"
            [class.bpt-summary-card-on]="groupFilter() === 'valid'"
            (click)="groupFilter.set('valid')"
          >
            <span class="bpt-summary-value">{{ validCount() }}</span>
            <span class="bpt-summary-label">Válidos</span>
          </button>
          <button
            type="button"
            class="bpt-summary-card bpt-summary-card-filter bpt-summary-card-warn"
            (click)="activateFirstIssueGroup()"
          >
            <span class="bpt-summary-value">{{ invalidCount() }}</span>
            <span class="bpt-summary-label">Con motivos</span>
          </button>
          @if (negError()) {
            <div class="bpt-summary-card bpt-summary-card-neg">
              <span class="bpt-summary-label">Negativos</span>
              <span class="bpt-summary-value bpt-summary-value-muted">—</span>
            </div>
          } @else if (negReport(); as nr) {
            <div
              class="bpt-summary-card bpt-summary-card-neg"
              [class.bpt-summary-card-warn]="nr.negativeCount > 0"
              [class.bpt-summary-card-ok]="nr.negativeCount === 0"
            >
              <span class="bpt-summary-label">Negativos</span>
              <span class="bpt-summary-value">
                {{
                  nr.negativeCount > 0
                    ? nr.negativeCount + ' producto' + (nr.negativeCount === 1 ? '' : 's')
                    : 'Sin negativos'
                }}
              </span>
              <div class="bpt-summary-actions-row">
                <button
                  type="button"
                  class="bpt-summary-action"
                  [disabled]="negLoading()"
                  (click)="viewNegatives()"
                >
                  Ver
                </button>
                <button
                  type="button"
                  class="bpt-summary-action"
                  [disabled]="negLoading()"
                  (click)="openStockCutsList()"
                >
                  Recortar negativos
                </button>
                <ui-export-menu
                  [formats]="['xlsx', 'pdf']"
                  [disabled]="nr.negativeCount === 0"
                  [busy]="exportingNeg()"
                  (export)="exportNegatives($event)"
                />
              </div>
            </div>
          }
        </div>

        @if (negReport(); as nr) {
          @if (nr.pendingUploads > 0) {
            <div class="bpt-neg-banner bpt-neg-banner-amber">
              El ERP está terminando de subir el stock. Espere y vuelva a validar.
            </div>
          } @else if (!nr.lastErpUploadAt) {
            <div class="bpt-neg-banner bpt-neg-banner-gray">
              El ERP no ha subido stock a este almacén: no se pueden validar negativos.
            </div>
          } @else if (nr.negativeCount > 0) {
            <div class="bpt-neg-banner bpt-neg-banner-red">
              <div>
                {{ nr.negativeCount }} producto{{ nr.negativeCount === 1 ? '' : 's' }} vendido{{
                  nr.negativeCount === 1 ? '' : 's'
                }}
                el {{ shortDate(nr.date) }} no alcanza{{ nr.negativeCount === 1 ? '' : 'n' }} con el
                stock del ERP (subida {{ erpUploadScreenText(nr.lastErpUploadAt) }}). Envíe el
                reporte a almacén para que corrija antes de facturar.
              </div>
              <button type="button" class="bpt-summary-action" (click)="viewNegatives()">
                Ver negativos
              </button>
            </div>
          }
        }

        <div class="bpt-group-chips">
          <span class="bpt-group-chips-label">Por resolver</span>
          <button
            type="button"
            class="bpt-group-chip"
            [class.on]="groupFilter() === 'all'"
            (click)="groupFilter.set('all')"
          >
            Todos <span class="bpt-group-chip-count">{{ validatedTotal() }}</span>
          </button>
          <button
            type="button"
            class="bpt-group-chip"
            [class.on]="groupFilter() === 'valid'"
            (click)="groupFilter.set('valid')"
          >
            Válidos <span class="bpt-group-chip-count">{{ validCount() }}</span>
          </button>
          @for (chip of visibleActionChips(); track chip.action) {
            <button
              type="button"
              class="bpt-group-chip"
              [class.on]="groupFilter() === chip.action"
              (click)="groupFilter.set(chip.action)"
            >
              {{ chip.label }} <span class="bpt-group-chip-count">{{ chip.count }}</span>
            </button>
          }
        </div>

        @if (groupFilter() === 'EDIT_QUANTITY') {
          <div class="bpt-neg-banner bpt-neg-banner-red">
            <div>
              Estos pedidos venden más de lo que tiene el ERP. Baje la cantidad o quite el producto
              en el pedido que corresponda. Si el almacén va a subir stock, espere la subida y pulse
              <strong>Validar de nuevo</strong>.
            </div>
            <button type="button" class="bpt-summary-action" (click)="openStockCutsList()">
              Recortar negativos
            </button>
          </div>
        }

        @if (filteredValidationOrders().length === 0) {
          <ui-empty
            variant="al-dia"
            eyebrow="Al día"
            title="Nada que mostrar con este filtro"
            body="Prueba con otro filtro de arriba."
          />
        } @else {
          <div class="bpt-select-all-bar">
            <ui-checkbox
              [label]="
                'Seleccionar ' +
                (groupFilter() === 'all'
                  ? 'los ' + activeGroupIds().length + ' pedidos de la lista'
                  : 'los ' + activeGroupIds().length + ' pedidos de «' + groupFilterLabel() + '»')
              "
              [checked]="activeGroupAllSelected()"
              [indeterminate]="activeGroupIndeterminate()"
              (checkedChange)="toggleSelectAllGroup()"
            />
          </div>
          <div class="bpt-result-list">
            @for (o of filteredValidationOrders(); track o.orderId) {
              <div class="bpt-result-row">
                <div class="bpt-result-summary">
                  <input
                    type="checkbox"
                    class="bpt-result-check"
                    [checked]="resultsSelected().has(o.orderId)"
                    (click)="$event.stopPropagation()"
                    (change)="toggleResultSelect(o.orderId)"
                  />
                  <button
                    type="button"
                    class="bpt-expand-btn"
                    (click)="toggleExpand(o.orderId)"
                    [attr.aria-label]="
                      expandedIds().has(o.orderId) ? 'Ocultar detalle' : 'Ver detalle'
                    "
                  >
                    <span class="bpt-expand-arrow">{{
                      expandedIds().has(o.orderId) ? '▾' : '▸'
                    }}</span>
                    <span class="bpt-cell-strong">{{ o.orderId }}</span>
                  </button>
                  @if (o.adjusted) {
                    <ui-tag color="var(--highlight)" icon="tune" title="Ajustado por supervisión">
                      Ajustado
                    </ui-tag>
                  }
                  <div class="bpt-result-customer">
                    <div>{{ o.customerName }}</div>
                    <div class="bpt-checks-sub" [class.fail]="!o.valid">
                      {{ o.valid ? '✓' : '✗' }} {{ passedChecksCount(o) }}/{{ o.checks.length }}
                      validaciones
                    </div>
                  </div>
                  <span class="bpt-muted bpt-result-zone">{{ o.salespersonName }}</span>
                  <span class="bpt-cell-strong">{{ formatSoles(o.netAmount) }}</span>
                  @if (o.valid) {
                    <span class="bpt-badge bpt-badge-ok">● Válido</span>
                  } @else if (o.nextAction; as action) {
                    <span
                      class="bpt-badge bpt-badge-action"
                      [style.color]="'var(' + billingActionTone(action) + ')'"
                      [style.background]="
                        'color-mix(in srgb, var(' +
                        billingActionTone(action) +
                        ') 14%, transparent)'
                      "
                      >● {{ billingActionLabel(action) }}</span
                    >
                    @if (rowExtraActionsText(o)) {
                      <span class="bpt-badge-more">{{ rowExtraActionsText(o) }}</span>
                    }
                  }
                  <button
                    uiButton
                    variant="secondary"
                    size="sm"
                    [routerLink]="['/pedidos/detalle', o.orderId]"
                  >
                    Ver pedido
                  </button>
                  @if (o.nextAction === 'DEFINE_PRICE' && priceIssueProductId(o); as productId) {
                    <button
                      uiButton
                      variant="secondary"
                      size="sm"
                      [routerLink]="['/catalogo', productId]"
                    >
                      Definir precio
                    </button>
                  } @else if (o.nextAction === 'EDIT_QUANTITY') {
                    <button
                      uiButton
                      variant="secondary"
                      size="sm"
                      [routerLink]="['/pedidos/editar', o.orderId]"
                      [queryParams]="{ returnTo: 'validacion-facturacion' }"
                    >
                      Editar pedido
                    </button>
                    @if (stockShortfallProductId(o); as productId) {
                      <button
                        type="button"
                        uiButton
                        variant="secondary"
                        size="sm"
                        (click)="openStockCut(productId)"
                      >
                        Recortar negativos
                      </button>
                    }
                  } @else if (o.nextAction === 'BONUS_TRAY') {
                    <button
                      uiButton
                      variant="secondary"
                      size="sm"
                      routerLink="/pedidos/bonificaciones-sin-stock"
                      [queryParams]="{ orderId: o.orderId, today: '1' }"
                    >
                      Resolver
                    </button>
                  } @else if (o.nextAction === 'CHOOSE_PRIZE') {
                    <button
                      uiButton
                      variant="secondary"
                      size="sm"
                      routerLink="/promociones/pendientes"
                    >
                      Elegir premio
                    </button>
                  }
                  <button
                    type="button"
                    class="bpt-cancel-link"
                    [disabled]="cancelingId() === o.orderId"
                    (click)="cancelOrder(o)"
                  >
                    Anular
                  </button>
                </div>

                @if (expandedIds().has(o.orderId)) {
                  <div class="bpt-result-detail">
                    @if (o.nextAction; as action) {
                      <p class="bpt-next-action-line">
                        Qué hacer:
                        <span [style.color]="'var(' + billingActionTone(action) + ')'">{{
                          billingActionLabel(action)
                        }}</span>
                        @if (o.actions.length > 1) {
                          · Después: {{ billingActionLabel(o.actions[1]) }}
                        }
                      </p>
                    }
                    <div class="bpt-checks-row">
                      <div class="bpt-checks-row-title">Validaciones realizadas</div>
                      @for (c of o.checks; track c.group) {
                        <span class="bpt-check-pill" [class.fail]="!c.passed">
                          {{ c.passed ? '✓' : '✗' }} {{ c.groupName }}
                        </span>
                      }
                    </div>

                    @if (o.issues.length > 0) {
                      @for (group of groupedIssues(o); track group.group) {
                        <div class="bpt-issue-group">
                          <div class="bpt-issue-group-title">{{ group.groupName }}</div>
                          @for (issue of group.issues; track $index) {
                            <div class="bpt-issue-row">
                              • {{ issueText(issue) }}
                              @if (
                                issue.code === 'BONUS_STOCK_PENDING' && issue.productId != null
                              ) {
                                <button
                                  type="button"
                                  uiButton
                                  variant="secondary"
                                  size="sm"
                                  class="bpt-issue-resolve"
                                  [loading]="
                                    resolvingBonusKey() === o.orderId + '-' + issue.productId
                                  "
                                  (click)="resolveBonusIssue(o, issue)"
                                >
                                  Resolver
                                </button>
                              } @else if (
                                issue.code === 'STOCK_SHORTFALL' && issue.productId != null
                              ) {
                                <a
                                  [routerLink]="['/reportes-ventas/validacion-stock']"
                                  [queryParams]="{ productId: issue.productId }"
                                  class="bpt-issue-link"
                                  >Ver en Validación de stock</a
                                >
                              } @else if (elsewhereLink(issue.code); as link) {
                                <a [routerLink]="link.route" class="bpt-issue-link">{{
                                  link.label
                                }}</a>
                              }
                            </div>
                          }
                        </div>
                      }
                    }

                    <!-- Avisos, no motivos: no impiden enviar el pedido (md 109 §9). -->
                    @if (o.notes?.length) {
                      <ui-alert tone="info" title="Avisos">
                        @for (note of o.notes; track $index) {
                          <div>{{ note }}</div>
                        }
                      </ui-alert>
                    }

                    @if (o.recalculable) {
                      <div class="bpt-row-actions">
                        <button
                          uiButton
                          variant="secondary"
                          size="sm"
                          [loading]="recalculatingId() === o.orderId"
                          (click)="recalculateRow(o)"
                        >
                          <span class="material-icons" aria-hidden="true">autorenew</span>
                          Recalcular pedido
                        </button>
                      </div>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }

        <div class="bpt-send-footer">
          <button
            uiButton
            variant="secondary"
            [disabled]="resultsSelectedRecalculableIds().length === 0 || recalculatingBatch()"
            [title]="
              resultsSelectedRecalculableIds().length === 0
                ? 'Ninguno de los pedidos seleccionados se corrige recalculando'
                : ''
            "
            (click)="recalculateSelected()"
          >
            <span class="material-icons" aria-hidden="true">autorenew</span>
            Recalcular seleccionados ({{ resultsSelectedRecalculableIds().length }})
          </button>
          <span
            >{{ validCount() }} pedido{{ validCount() === 1 ? '' : 's' }} válido{{
              validCount() === 1 ? '' : 's'
            }}</span
          >
          <span class="bpt-send-footer-net">Neto total {{ formatSoles(validNetTotal()) }}</span>
          <button
            uiButton
            variant="primary"
            [disabled]="validCount() === 0 || recalculatingBatch()"
            (click)="confirmSend()"
          >
            Enviar {{ validCount() }} válidos
          </button>
        </div>
      }

      @if (phase() === 'sending') {
        <div class="bpt-progress-block">
          <div class="bpt-progress-head">
            <span>Enviando {{ sentSoFar() }} de {{ totalToSend() }} pedidos…</span>
          </div>
          <div class="bpt-progress-track">
            <div class="bpt-progress-fill" [style.width.%]="sendingPct()"></div>
          </div>
        </div>
      }

      @if (phase() === 'sent') {
        <div class="bpt-head">
          <h1>Resultado del envío</h1>
          <button uiButton variant="secondary" (click)="backToBrowse()">Volver al listado</button>
        </div>

        <div class="bpt-summary-row">
          <div class="bpt-summary-card">
            <span class="bpt-summary-value">{{ sendOutcomes().length }}</span>
            <span class="bpt-summary-label">Procesados</span>
          </div>
          <div class="bpt-summary-card">
            <span class="bpt-summary-value">{{ sentOkCount() }}</span>
            <span class="bpt-summary-label">Enviados</span>
          </div>
          <div class="bpt-summary-card bpt-summary-card-warn">
            <span class="bpt-summary-value">{{ notSentOutcomes().length }}</span>
            <span class="bpt-summary-label">No enviados</span>
          </div>
        </div>

        @if (notSentOutcomes().length === 0) {
          <ui-empty
            variant="al-dia"
            eyebrow="Al día"
            title="Se enviaron todos los pedidos"
            body="No quedó ningún pedido pendiente en esta tanda."
          />
        } @else {
          <div class="bpt-result-list">
            @for (o of notSentOutcomes(); track o.orderId) {
              <div class="bpt-result-row">
                <div class="bpt-not-sent-row">
                  <span class="bpt-cell-strong">{{ o.orderId }}</span>
                  <span class="bpt-result-customer">{{ o.customerName || '—' }}</span>
                  <span class="bpt-muted">{{
                    o.netAmount != null ? formatSoles(o.netAmount) : '—'
                  }}</span>
                  <span class="bpt-badge bpt-badge-warn">No enviado</span>
                  <span class="bpt-muted">{{ o.reason }}</span>
                </div>
                @if (o.issues.length > 0) {
                  <div class="bpt-result-detail">
                    @for (issue of o.issues; track $index) {
                      <div class="bpt-issue-row">• {{ issueText(issue) }}</div>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }
      }
    </section>

    @if (helpOpen()) {
      <div class="bpt-help-backdrop" (click)="helpOpen.set(false)"></div>
      <aside class="bpt-help-panel">
        <div class="bpt-help-head">
          <h2>¿Cómo cerrar el día?</h2>
          <button
            type="button"
            class="bpt-help-close"
            aria-label="Cerrar"
            (click)="helpOpen.set(false)"
          >
            ✕
          </button>
        </div>
        <ol class="bpt-help-steps">
          <li [class.bpt-help-done]="activeClosure()">
            <strong>Empresa → Sistema → Toma de pedidos:</strong> programa el cierre (p. ej. de
            18:00 a 06:00).
            @if (activeClosure(); as c) {
              <div class="bpt-help-done-note">
                Hecho — cierra hasta {{ dateTimeText(c.endsAt) }}
              </div>
            }
          </li>
          <li><strong>Validación de pedidos:</strong> Validar todos.</li>
          <li><strong>Tarjeta Negativos:</strong> exporta el reporte y envíalo a almacén.</li>
          <li><strong>ERP / almacén:</strong> el almacén sube el stock.</li>
          <li><strong>Validación de pedidos:</strong> Validar de nuevo (solo los con motivos).</li>
          <li><strong>Chip Recalcular:</strong> Seleccionar todos → Recalcular seleccionados.</li>
          <li>
            <strong>Recortar negativos:</strong> por cada producto negativo, vista previa y Aplicar
            recorte (automático o eligiendo pedidos).
          </li>
          <li>
            <strong>Chip Bonificación sin stock:</strong> bandeja con Hoy, sustituye o no otorga
            leyendo la regla de la promoción.
          </li>
          <li>
            <strong>Chips Premio por elegir, Definir precio, Corregir a mano:</strong> resuelve uno
            por uno.
          </li>
          <li><strong>Validación de pedidos:</strong> Validar de nuevo y Enviar válidos.</li>
        </ol>
        <p class="bpt-help-note">
          Recortar negativos va antes de Bonificación sin stock: quitar un producto puede hacer que
          un pedido deje de ganar una promoción y ya no deba el premio.
        </p>
      </aside>
    }
  `,
  styles: [
    `
      .bpt-page {
        width: 100%;
        box-sizing: border-box;
        padding: var(--sp-8);
        padding-bottom: 100px;
      }
      .bpt-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 24px;
        flex-wrap: wrap;
      }
      h1 {
        font: var(--fw-display) var(--fs-display) / var(--lh-display) var(--font-sans);
        margin: 0 0 4px;
        color: var(--ink);
      }
      .bpt-sub {
        margin: 0;
        color: var(--ink-muted);
        font-size: 14px;
      }
      .bpt-help-link {
        appearance: none;
        border: 0;
        background: none;
        padding: 0;
        margin-left: 12px;
        cursor: pointer;
        font-family: var(--font-sans);
        font-size: 13px;
        font-weight: 700;
        color: var(--accent-ink);
        vertical-align: middle;
      }
      .bpt-help-backdrop {
        position: fixed;
        inset: 0;
        background: color-mix(in srgb, black 35%, transparent);
        z-index: 1200;
      }
      .bpt-help-panel {
        position: fixed;
        top: 0;
        right: 0;
        bottom: 0;
        width: min(380px, 100%);
        background: var(--bg);
        border-left: 1px solid var(--divider);
        box-shadow: var(--elev-dialog);
        z-index: 1201;
        padding: var(--sp-5);
        overflow-y: auto;
        box-sizing: border-box;
      }
      .bpt-help-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: var(--sp-4);
      }
      .bpt-help-head h2 {
        margin: 0;
        font-size: var(--fs-h2);
        color: var(--ink);
      }
      .bpt-help-close {
        appearance: none;
        border: 0;
        background: none;
        cursor: pointer;
        color: var(--ink-muted);
        font-size: 16px;
        padding: 4px;
      }
      .bpt-help-steps {
        margin: 0;
        padding-left: 20px;
        display: grid;
        gap: 14px;
        font-size: 13px;
        color: var(--ink);
      }
      .bpt-help-steps li {
        padding-left: 4px;
      }
      .bpt-help-done {
        color: var(--success);
      }
      .bpt-help-done-note {
        margin-top: 4px;
        font-weight: 700;
      }
      .bpt-help-note {
        margin: 16px 0 0;
        padding-top: 12px;
        border-top: 1px solid var(--hairline);
        font-size: 12px;
        color: var(--ink-muted);
      }
      .bpt-toolbar-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .bpt-head-actions {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .bpt-head-actions-note {
        font-size: 12px;
      }
      .bpt-info-banner {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        margin-top: 20px;
        padding: 12px 16px;
        border: 1px solid var(--hairline);
        background: var(--faint);
        font-size: 13px;
        color: var(--ink-muted);
      }
      .bpt-info-banner .material-icons {
        flex: none;
        font-size: 18px;
        color: var(--ink-muted);
      }
      .bpt-stat-cards {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(200px, 100%), 1fr));
        gap: 16px;
        margin-top: 16px;
      }
      .bpt-stat-card {
        border: 1px solid var(--hairline);
        padding: 16px 20px;
      }
      .bpt-stat-label {
        display: block;
        font-size: var(--fs-label, 11px);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .bpt-stat-value {
        display: block;
        margin-top: 6px;
        font-size: var(--fs-metric);
        font-weight: var(--fw-metric);
        color: var(--ink);
        font-variant-numeric: var(--tnum);
      }
      .bpt-stat-sub {
        display: block;
        margin-top: 2px;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .bpt-filters {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
        gap: 12px;
        margin: 20px 0 0;
        padding-bottom: 20px;
        border-bottom: var(--border-hair);
      }
      .bpt-skeleton {
        height: 200px;
        background: var(--faint);
        margin-top: 16px;
      }
      .bpt-table-desktop {
        width: 100%;
        margin-top: 16px;
      }
      .bpt-check-cell {
        width: 36px;
        text-align: center;
      }
      .bpt-cell-strong {
        font-weight: 800;
      }
      .bpt-muted {
        color: var(--ink-muted);
        font-size: 13px;
      }
      .bpt-origin-pill {
        display: inline-block;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 700;
        background: var(--faint);
        border: 1px solid var(--hairline);
      }
      .bpt-order-row {
        cursor: pointer;
      }
      .bpt-order-row:hover {
        background: var(--faint);
      }
      .bpt-chevron {
        color: var(--ink-muted);
        text-align: right;
        font-size: 18px;
      }
      .bpt-pager {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 16px;
        margin-top: 24px;
        flex-wrap: wrap;
      }
      .bpt-pager-label {
        font-size: 13px;
        color: var(--ink-muted);
        font-variant-numeric: var(--tnum);
      }
      .bpt-pager-total {
        margin-left: auto;
        font-size: 13px;
        font-weight: 800;
        color: var(--ink);
        font-variant-numeric: var(--tnum);
      }
      .bpt-cards-mobile {
        display: none;
      }

      .bpt-progress-block {
        margin-top: 24px;
        display: grid;
        gap: 10px;
      }
      .bpt-progress-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        font-size: 14px;
        font-weight: 700;
        color: var(--ink);
      }
      .bpt-progress-track {
        height: 10px;
        background: var(--faint);
      }
      .bpt-progress-fill {
        height: 100%;
        background: var(--accent);
        transition: width var(--dur-base) var(--ease-standard);
      }

      .bpt-notice {
        margin: 12px 0 0;
        padding: 10px 14px;
        border-left: 3px solid var(--st-pendiente);
        background: color-mix(in srgb, var(--st-pendiente) 10%, transparent);
        font-size: 13px;
      }
      .bpt-ok-banner {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        margin-top: 20px;
        padding: 14px 18px;
        border: 1px solid var(--success);
        background: color-mix(in srgb, var(--success) 10%, transparent);
        color: var(--ink);
        font-size: 13px;
      }
      .bpt-ok-banner .material-icons {
        flex: none;
        font-size: 22px;
        color: var(--success);
      }
      .bpt-warn-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 20px;
        padding: 14px 18px;
        border: 1px solid var(--accent);
        background: color-mix(in srgb, var(--accent) 8%, transparent);
        color: var(--ink);
        font-size: 13px;
      }
      .bpt-warn-banner .material-icons {
        flex: none;
        font-size: 22px;
        color: var(--accent-ink);
      }
      .bpt-warn-banner-text {
        flex: 1;
      }
      .bpt-recalc-progress {
        display: flex;
        align-items: center;
        gap: 14px;
        margin-top: 20px;
        padding: 14px 18px;
        border: 1px solid var(--accent);
        background: color-mix(in srgb, var(--accent) 6%, transparent);
      }
      .bpt-recalc-spinner {
        flex: none;
        font-size: 24px;
        color: var(--accent-ink);
        animation: bpt-recalc-spin 1.1s linear infinite;
      }
      @keyframes bpt-recalc-spin {
        to {
          transform: rotate(360deg);
        }
      }
      .bpt-recalc-progress-text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 220px;
      }
      .bpt-recalc-progress-text strong {
        font-size: 14px;
        color: var(--ink);
      }
      .bpt-recalc-track {
        flex: 1;
      }
      .bpt-recalc-fill {
        background: var(--accent-ink);
      }
      .bpt-recalc-result {
        margin-top: 20px;
        border: 2px solid var(--divider);
        padding: 16px 20px;
        display: grid;
        gap: 12px;
      }
      .bpt-recalc-result-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
      }
      .bpt-recalc-result-head h3 {
        margin: 0;
        font-size: var(--fs-h2);
        color: var(--ink);
      }
      .bpt-recalc-result-actions {
        display: flex;
        justify-content: flex-end;
      }
      .bpt-recalc-result-summary {
        margin: 0;
        display: flex;
        gap: 16px;
        flex-wrap: wrap;
        font-size: 13px;
        font-weight: 700;
      }
      .bpt-recalc-ok {
        color: var(--success);
      }
      .bpt-recalc-fail {
        color: var(--status-danger);
      }
      .bpt-recalc-pending {
        border-top: 1px dashed var(--hairline);
        padding-top: 10px;
        display: grid;
        gap: 6px;
      }
      .bpt-recalc-pending-title {
        font-size: var(--fs-label, 11px);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .bpt-recalc-pending-row {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 13px;
        color: var(--ink);
      }
      .bpt-result-check {
        flex: none;
        accent-color: var(--accent);
      }
      .bpt-badge-action {
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 800;
        padding: 4px 10px;
        border-radius: var(--radius-pill);
        white-space: nowrap;
      }
      .bpt-badge-more {
        flex: none;
        font-size: 12px;
        color: var(--ink-muted);
        white-space: nowrap;
      }
      .bpt-group-chips {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 20px;
      }
      .bpt-group-chips-label {
        font-size: var(--fs-label, 11px);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--ink-muted);
        margin-right: 4px;
      }
      .bpt-group-chip {
        appearance: none;
        border: 1px solid var(--divider);
        background: transparent;
        color: var(--ink);
        font-family: var(--font-sans);
        font-weight: 700;
        font-size: 13px;
        padding: 6px 14px;
        border-radius: var(--radius-pill);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .bpt-group-chip.on {
        background: var(--accent-wash);
        border-color: var(--accent);
        color: var(--accent-ink);
      }
      .bpt-group-chip-count {
        font-variant-numeric: var(--tnum);
        font-weight: 800;
      }
      .bpt-select-all-bar {
        margin-top: 16px;
        padding: 10px 16px;
        border: 1px solid var(--hairline);
        border-bottom: none;
        background: var(--faint);
      }
      .bpt-summary-action {
        appearance: none;
        background: none;
        border: 0;
        padding: 0;
        margin-top: 6px;
        cursor: pointer;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-family: var(--font-sans);
        font-size: 12px;
        font-weight: 800;
        color: var(--accent-ink);
      }
      .bpt-summary-action .material-icons {
        font-size: 14px;
      }
      .bpt-summary-action:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .bpt-summary-row {
        display: flex;
        align-items: stretch;
        gap: 16px;
        margin-top: 20px;
        flex-wrap: wrap;
      }
      .bpt-summary-card {
        border: 1px solid var(--hairline);
        padding: 14px 20px;
        min-width: 110px;
      }
      .bpt-summary-card-filter {
        appearance: none;
        text-align: left;
        background: var(--bg);
        font-family: var(--font-sans);
        cursor: pointer;
      }
      .bpt-summary-card-filter:hover {
        border-color: var(--accent);
      }
      .bpt-summary-card-on {
        border-color: var(--ink);
        border-width: 2px;
      }
      .bpt-summary-card-warn {
        border-color: var(--st-pendiente);
      }
      .bpt-summary-card-neg {
        display: flex;
        flex-direction: column;
      }
      .bpt-summary-card-neg.bpt-summary-card-warn {
        border-color: var(--st-mismatch);
      }
      .bpt-summary-card-neg.bpt-summary-card-warn .bpt-summary-value {
        color: var(--st-mismatch);
      }
      .bpt-summary-card-neg.bpt-summary-card-ok {
        border-color: var(--st-vigente);
      }
      .bpt-summary-card-neg.bpt-summary-card-ok .bpt-summary-value {
        color: var(--st-vigente);
      }
      .bpt-summary-value-muted {
        color: var(--ink-muted);
      }
      .bpt-summary-actions-row {
        display: flex;
        align-items: center;
        gap: 14px;
        margin-top: 6px;
      }
      .bpt-summary-value {
        display: block;
        font-size: var(--fs-metric);
        font-weight: var(--fw-metric);
        color: var(--ink);
        font-variant-numeric: var(--tnum);
      }
      .bpt-summary-card-warn .bpt-summary-value {
        color: var(--st-pendiente);
      }
      .bpt-summary-label {
        display: block;
        margin-top: 4px;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .bpt-neg-banner {
        margin-top: 16px;
        padding: 12px 16px;
        font-size: 13px;
        border-left: 3px solid var(--hairline);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
      }
      .bpt-neg-banner-amber {
        border-color: var(--st-pendiente);
        background: color-mix(in srgb, var(--st-pendiente) 10%, transparent);
      }
      .bpt-neg-banner-gray {
        border-color: var(--hairline);
        background: var(--faint);
        color: var(--ink-muted);
      }
      .bpt-neg-banner-red {
        border-color: var(--st-mismatch);
        background: color-mix(in srgb, var(--st-mismatch) 8%, transparent);
      }

      .bpt-result-list {
        border: 1px solid var(--hairline);
        display: grid;
        gap: 1px;
        background: var(--hairline);
      }
      .bpt-result-row {
        background: var(--bg);
      }
      .bpt-result-summary {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 12px 16px;
        flex-wrap: wrap;
      }
      .bpt-expand-btn {
        display: flex;
        align-items: center;
        gap: 10px;
        border: 0;
        background: transparent;
        font-family: var(--font-sans);
        cursor: pointer;
        padding: 0;
      }
      .bpt-expand-arrow {
        color: var(--ink-muted);
        width: 14px;
        flex: none;
      }
      .bpt-result-customer {
        flex: 1;
        color: var(--ink);
        min-width: 160px;
      }
      .bpt-checks-sub {
        margin-top: 2px;
        font-size: 12px;
        color: var(--success);
      }
      .bpt-checks-sub.fail {
        color: var(--st-vencida, #d13b3b);
      }
      .bpt-result-zone {
        flex: none;
      }
      .bpt-badge {
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 800;
        padding: 4px 10px;
        border-radius: var(--radius-pill);
        white-space: nowrap;
      }
      .bpt-badge-ok {
        color: var(--success);
        background: color-mix(in srgb, var(--success) 14%, transparent);
      }
      .bpt-badge-warn {
        color: var(--st-vencida, #d13b3b);
        background: color-mix(in srgb, var(--st-vencida, #d13b3b) 12%, transparent);
      }
      .bpt-cancel-link {
        flex: none;
        appearance: none;
        background: none;
        border: 0;
        cursor: pointer;
        color: var(--st-vencida, #d13b3b);
        font-weight: 700;
        font-size: 13px;
        padding: 6px 4px;
      }
      .bpt-cancel-link:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .bpt-result-detail {
        padding: 0 16px 16px 44px;
        display: grid;
        gap: 12px;
      }
      .bpt-next-action-line {
        margin: 0;
        font-size: 13px;
        font-weight: 700;
        color: var(--ink);
      }
      .bpt-checks-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        font-size: 12px;
      }
      .bpt-checks-row-title {
        font-size: var(--fs-label, 11px);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--ink-muted);
        width: 100%;
      }
      .bpt-check-pill {
        display: inline-block;
        padding: 4px 10px;
        border-radius: var(--radius-pill);
        color: var(--success);
        background: color-mix(in srgb, var(--success) 12%, transparent);
      }
      .bpt-check-pill.fail {
        color: var(--st-vencida, #d13b3b);
        background: color-mix(in srgb, var(--st-vencida, #d13b3b) 12%, transparent);
        font-weight: 700;
      }
      .bpt-issue-group {
        font-size: 13px;
      }
      .bpt-issue-group-title {
        font-weight: 800;
        color: var(--ink);
        margin-bottom: 2px;
      }
      .bpt-issue-row {
        color: var(--ink-muted);
        padding: 2px 0;
      }
      .bpt-issue-link {
        margin-left: 6px;
        color: var(--accent-ink);
        font-weight: 700;
        text-decoration: none;
      }
      .bpt-issue-link:hover {
        text-decoration: underline;
      }
      .bpt-issue-resolve {
        margin-left: 10px;
      }
      .bpt-row-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .bpt-not-sent-row {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 12px 16px;
        flex-wrap: wrap;
      }
      .bpt-send-footer {
        position: sticky;
        bottom: 0;
        display: flex;
        align-items: center;
        gap: 20px;
        margin-top: 24px;
        padding: 16px 20px;
        border: 1px solid var(--hairline);
        background: var(--surface);
        font-size: 14px;
        font-weight: 700;
        color: var(--ink);
      }
      .bpt-send-footer-net {
        margin-left: auto;
        color: var(--ink-muted);
        font-variant-numeric: var(--tnum);
      }

      @media (max-width: 767px) {
        .bpt-page {
          padding: var(--sp-4);
          padding-bottom: 100px;
        }
        .bpt-table-desktop {
          display: none;
        }
        .bpt-cards-mobile {
          display: grid;
          gap: 10px;
        }
        .bpt-card-mobile {
          display: flex;
          gap: 10px;
          align-items: flex-start;
          border: 1px solid var(--hairline);
          padding: 12px 14px;
        }
        .bpt-card-mobile-head {
          display: flex;
          justify-content: space-between;
          gap: 10px;
        }
        .bpt-card-mobile-name {
          font-weight: 800;
          font-size: 14px;
        }
        .bpt-result-summary {
          flex-wrap: wrap;
        }
        .bpt-send-footer {
          flex-wrap: wrap;
          gap: 8px;
        }
        .bpt-send-footer-net {
          margin-left: 0;
        }
      }
    `,
  ],
})
export class BillingPendingTab {
  private orderSvc = inject(OrderAdminService);
  private pendingBonusSvc = inject(PendingBonusAdminService);
  private billingSvc = inject(BillingValidationAdminService);
  private lookupSvc = inject(LookupService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private reportSvc = inject(SalesReportAdminService);
  private exporter = inject(TableExporter);
  private counterSession = inject(CounterSessionStore);
  private intake = inject(IntakeStatusService);

  /** doc 65, sección 4 — panel de ayuda "¿Cómo cerrar el día?". */
  protected helpOpen = signal(false);
  protected activeClosure = computed(() => this.intake.status()?.current ?? null);

  protected formatSoles = formatSoles;
  protected dateTimeText = dateTimeText;
  protected timeText = timeText;
  protected originName = originName;
  protected elsewhereLink = elsewhereLinkFor;
  protected recalcOutcomeText = recalcOutcomeText;
  protected erpUploadScreenText = erpUploadScreenText;

  protected shortDate(iso: string): string {
    return format(parseISO(iso), 'dd/MM');
  }

  protected userSearch = (q: string) =>
    this.lookupSvc.users(q, { role: 'VENDEDOR' }).pipe(map((items) => toUiLookup(items)));

  protected phase = signal<Phase>('browse');

  // — Fase "browse" —
  protected dayFilter = signal(todayIso());
  protected vendorFilter = signal<UiLookupItem | null>(null);
  protected searchQuery = signal('');
  protected rows = signal<AdminOrderSummary[]>([]);
  protected totalElements = signal(0);
  protected totalPages = signal(0);
  protected page = signal(0);
  protected loading = signal(true);
  protected error = signal(false);
  /** Guarda la fila completa (no solo el id) para poder sumar el neto seleccionado entre páginas. */
  protected selectedOrders = signal<Map<number, AdminOrderSummary>>(new Map());
  protected selectedIds = computed(() => new Set(this.selectedOrders().keys()));
  protected selectedCount = computed(() => this.selectedOrders().size);
  protected selectedNetTotal = computed(() =>
    Array.from(this.selectedOrders().values()).reduce((sum, o) => sum + o.netAmount, 0),
  );

  protected filteredRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.rows();
    return this.rows().filter(
      (o) => o.customerName.toLowerCase().includes(q) || String(o.orderId).includes(q),
    );
  });

  protected pageNetTotal = computed(() =>
    this.filteredRows().reduce((sum, o) => sum + o.netAmount, 0),
  );

  protected allPageSelected = computed(
    () =>
      this.filteredRows().length > 0 &&
      this.filteredRows().every((o) => this.selectedIds().has(o.orderId)),
  );

  private filtersEffect = effect(() => {
    this.dayFilter();
    this.vendorFilter();
    untracked(() => {
      this.page.set(0);
      this.load();
    });
  });

  /**
   * Llega desde "Validar para facturar" del detalle del pedido —
   * doc 62, sección 6.2: `?orderId=` valida ese pedido solo y abre su
   * detalle de validación, sin pasar por el listado del día.
   */
  constructor() {
    this.counterSession.ensureLoaded();
    // doc 78, sección 5.5: al volver de resolver bonificaciones (puede ser
    // más de un pedido a la vez), revalidar solo esos — "orderIds" en plural.
    const orderIdsParam = this.route.snapshot.queryParamMap.get('orderIds');
    if (orderIdsParam) {
      const ids = orderIdsParam
        .split(',')
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length > 0) this.validateFromLink(ids);
      return;
    }
    const orderId = Number(this.route.snapshot.queryParamMap.get('orderId'));
    if (orderId) this.validateFromLink([orderId]);
  }

  private validateFromLink(orderIds: number[]) {
    this.resetValidationState();
    this.validationDate.set(null);
    this.totalToValidate.set(orderIds.length);
    this.phase.set('validating');
    // Mostrar el pedido sin importar si quedó válido o con motivos — el
    // filtro por defecto (el primer grupo con pedidos) lo ocultaría si ya es válido.
    this.groupFilter.set('all');
    this.expandedIds.set(new Set(orderIds));
    const chunks: number[][] = [];
    for (let i = 0; i < orderIds.length; i += VALIDATE_CHUNK) {
      chunks.push(orderIds.slice(i, i + VALIDATE_CHUNK));
    }
    this.runValidateChunks(chunks, 0);
  }

  protected countText(): string {
    const n = this.totalElements();
    return n === 1 ? '1 pedido' : `${n} pedidos`;
  }

  protected dayLongText(): string {
    const [y, m, d] = this.dayFilter().split('-').map(Number);
    return format(new Date(y, m - 1, d), "EEEE d 'de' MMMM 'de' yyyy", { locale: es });
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    this.orderSvc
      .list({
        from: this.dayFilter(),
        to: this.dayFilter(),
        statusCode: 'OPEN',
        salespersonId: this.vendorFilter()?.id,
        page: this.page(),
        size: 20,
      })
      .subscribe({
        next: (result) => {
          this.rows.set(result.content ?? []);
          this.totalElements.set(result.totalElements ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }

  protected prevPage() {
    if (this.page() === 0) return;
    this.page.update((p) => p - 1);
    this.load();
  }
  protected nextPage() {
    if (this.page() + 1 >= this.totalPages()) return;
    this.page.update((p) => p + 1);
    this.load();
  }

  protected toggleSelect(o: AdminOrderSummary) {
    const next = new Map(this.selectedOrders());
    if (next.has(o.orderId)) next.delete(o.orderId);
    else next.set(o.orderId, o);
    this.selectedOrders.set(next);
  }

  protected toggleSelectPage(ev: Event) {
    const checked = (ev.target as HTMLInputElement).checked;
    const next = new Map(this.selectedOrders());
    for (const o of this.filteredRows()) {
      if (checked) next.set(o.orderId, o);
      else next.delete(o.orderId);
    }
    this.selectedOrders.set(next);
  }

  // — Validación por tandas (sección 6.4/6.5) —
  protected validationDate = signal<string | null>(null);
  protected validationOrders = signal<OrderBillingValidation[]>([]);
  protected notFoundCount = signal(0);
  protected totalToValidate = signal(0);
  protected validatedSoFar = signal(0);
  protected validCount = signal(0);
  protected invalidCount = signal(0);
  protected validatedTotal = computed(() => this.validCount() + this.invalidCount());
  protected validatingPct = computed(() =>
    this.totalToValidate() > 0
      ? Math.round((this.validatedSoFar() / this.totalToValidate()) * 100)
      : 0,
  );
  private cancelRequested = signal(false);
  /** doc 78, sección 2.2 — aviso junto a "Validar de nuevo" si pueden entrar pedidos nuevos. */
  protected intakeOpen = computed(() => this.intake.status()?.open ?? false);

  /** doc 65, sección 1.7 — chip activo por defecto es Todos. */
  protected groupFilter = signal<GroupFilter>('all');
  protected expandedIds = signal<Set<number>>(new Set());
  protected recalculatingId = signal<number | null>(null);
  protected resolvingBonusKey = signal<string | null>(null);
  protected cancelingId = signal<number | null>(null);

  // — Negativos del día — doc 63, sección 5 —
  protected negReport = signal<NegativeStockReport | null>(null);
  protected negLoading = signal(false);
  protected negError = signal(false);
  protected exportingNeg = signal(false);

  // — Recalcular (lote) — doc 55 —
  protected resultsSelected = signal<Set<number>>(new Set());
  protected resultsSelectedRecalculableIds = computed(() =>
    this.validationOrders()
      .filter((o) => this.resultsSelected().has(o.orderId) && o.recalculable)
      .map((o) => o.orderId),
  );
  protected recalculableCount = computed(
    () => this.validationOrders().filter((o) => o.recalculable).length,
  );
  protected recalculatingBatch = signal(false);
  protected recalculateBatchProgress = signal({ done: 0, total: 0 });
  protected recalculateBatchPct = computed(() => {
    const p = this.recalculateBatchProgress();
    return p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
  });
  protected recalculateOutcomes = signal<OrderRecalculationOutcome[]>([]);
  protected showRecalculateResult = signal(false);
  private static readonly MANUAL_FIX_PREFIX = 'Recalculado. Quedan motivos por corregir a mano: ';

  protected recalculateResultView = computed(() => {
    const outcomes = this.recalculateOutcomes();
    const recalculatedCount = outcomes.filter((o) => o.recalculated).length;
    const alreadyValidCount = outcomes.filter(
      (o) => !o.recalculated && o.reasonCode === 'ALREADY_VALID',
    ).length;
    const failedOutcomes = outcomes.filter(
      (o) => !o.recalculated && o.reasonCode !== 'ALREADY_VALID',
    );
    // Recalculados que igual quedaron con un motivo a mano — doc 62, sección 3.
    const manualFixOutcomes = outcomes
      .filter((o) => o.recalculated && !!o.reason)
      .map((o) => ({
        orderId: o.orderId,
        customerName: o.customerName,
        reason: o.reason!.startsWith(BillingPendingTab.MANUAL_FIX_PREFIX)
          ? o.reason!.slice(BillingPendingTab.MANUAL_FIX_PREFIX.length)
          : o.reason!,
      }));
    const involvedIds = new Set(outcomes.map((o) => o.orderId));
    const involvedOrders = this.validationOrders().filter((o) => involvedIds.has(o.orderId));
    const stockPendingCount = involvedOrders.filter((o) =>
      o.issues.some((i) => i.code === 'BONUS_STOCK_PENDING'),
    ).length;
    const choicePendingCount = involvedOrders.filter((o) =>
      o.issues.some((i) => i.code === 'PROMO_CHOICE_PENDING'),
    ).length;
    return {
      recalculatedCount,
      alreadyValidCount,
      failedOutcomes,
      manualFixOutcomes,
      stockPendingCount,
      choicePendingCount,
    };
  });

  protected validNetTotal = computed(() =>
    this.validationOrders()
      .filter((o) => o.valid)
      .reduce((sum, o) => sum + o.netAmount, 0),
  );

  /** doc 65, sección 1.7 — cuántos pedidos "con motivos" hay de cada acción. */
  protected groupCounts = computed(() => {
    const counts: Record<BillingAction, number> = {
      DEFINE_PRICE: 0,
      RECALCULATE: 0,
      EDIT_QUANTITY: 0,
      BONUS_TRAY: 0,
      CHOOSE_PRIZE: 0,
      MANUAL: 0,
    };
    for (const o of this.validationOrders()) {
      if (!o.valid && o.nextAction) counts[o.nextAction]++;
    }
    return counts;
  });

  /** Chips con pedidos (sección 1.7: un chip con 0 no se muestra, salvo Todos y Válidos). */
  protected visibleActionChips = computed(() => {
    const counts = this.groupCounts();
    return BILLING_ACTION_ORDER.filter((a) => counts[a] > 0).map((action) => ({
      action,
      label: billingActionLabel(action),
      count: counts[action],
    }));
  });

  protected groupFilterLabel = computed(() => {
    const f = this.groupFilter();
    if (f === 'all') return 'la lista';
    if (f === 'valid') return 'Válidos';
    return billingActionLabel(f);
  });

  protected billingActionLabel = billingActionLabel;
  protected billingActionTone = billingActionTone;

  protected filteredValidationOrders = computed(() => {
    const filter = this.groupFilter();
    const orders = this.validationOrders();
    if (filter === 'valid') return orders.filter((o) => o.valid);
    if (filter === 'all') return orders;
    return orders.filter((o) => !o.valid && o.nextAction === filter);
  });

  /** Fila del segundo motivo de la fila: "+ {siguiente}" o "+ N más" — sección 1.7. */
  protected rowExtraActionsText(o: OrderBillingValidation): string {
    if (o.actions.length <= 1) return '';
    if (o.actions.length === 2) return `+ ${billingActionLabel(o.actions[1])}`;
    return `+ ${o.actions.length - 1} más`;
  }

  // — Seleccionar todos del grupo activo — doc 65, sección 1.7 —
  protected activeGroupIds = computed(() => this.filteredValidationOrders().map((o) => o.orderId));
  protected activeGroupSelectedCount = computed(() => {
    const sel = this.resultsSelected();
    return this.activeGroupIds().filter((id) => sel.has(id)).length;
  });
  protected activeGroupAllSelected = computed(() => {
    const ids = this.activeGroupIds();
    return ids.length > 0 && this.activeGroupSelectedCount() === ids.length;
  });
  protected activeGroupIndeterminate = computed(() => {
    const n = this.activeGroupSelectedCount();
    return n > 0 && n < this.activeGroupIds().length;
  });

  protected toggleSelectAllGroup() {
    const ids = this.activeGroupIds();
    const selectAll = !this.activeGroupAllSelected();
    this.resultsSelected.update((set) => {
      const next = new Set(set);
      for (const id of ids) {
        if (selectAll) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  /** Tarjeta "Con motivos" — activa el primer grupo con pedidos, en el orden de prioridad (sección 1.5). */
  protected activateFirstIssueGroup() {
    const counts = this.groupCounts();
    const first = BILLING_ACTION_ORDER.find((a) => counts[a] > 0);
    if (first) this.groupFilter.set(first);
  }

  protected passedChecksCount(o: OrderBillingValidation): number {
    return o.checks.filter((c) => c.passed).length;
  }

  protected toggleResultSelect(orderId: number) {
    const next = new Set(this.resultsSelected());
    if (next.has(orderId)) next.delete(orderId);
    else next.add(orderId);
    this.resultsSelected.set(next);
  }

  private resetValidationState() {
    this.validationOrders.set([]);
    this.notFoundCount.set(0);
    this.totalToValidate.set(0);
    this.validatedSoFar.set(0);
    this.validCount.set(0);
    this.invalidCount.set(0);
    this.cancelRequested.set(false);
    this.expandedIds.set(new Set());
    this.groupFilter.set('all');
    this.resultsSelected.set(new Set());
    this.recalculateOutcomes.set([]);
    this.showRecalculateResult.set(false);
  }

  private accumulate(result: {
    validCount: number;
    invalidCount: number;
    notFoundOrderIds: number[];
    orders: OrderBillingValidation[];
  }) {
    this.validCount.update((n) => n + result.validCount);
    this.invalidCount.update((n) => n + result.invalidCount);
    this.notFoundCount.update((n) => n + result.notFoundOrderIds.length);
    this.validatedSoFar.update((n) => n + result.orders.length);
    this.validationOrders.update((list) =>
      [...list, ...result.orders].sort((a, b) => a.orderId - b.orderId),
    );
  }

  protected validateAllDay() {
    this.resetValidationState();
    this.validationDate.set(this.dayFilter());
    this.phase.set('validating');
    this.runValidatePage(0);
    this.loadNegatives();
  }

  /**
   * Reporte de negativos — doc 63, sección 5.1. En paralelo a validar el
   * día (no al validar una selección) y de nuevo tras cada recálculo.
   */
  private loadNegatives() {
    const warehouseId = this.counterSession.warehouseId();
    const date = this.validationDate();
    if (!warehouseId || !date) {
      this.negReport.set(null);
      return;
    }
    this.negLoading.set(true);
    this.negError.set(false);
    this.reportSvc.negatives(warehouseId, date).subscribe({
      next: (result) => {
        this.negReport.set(result);
        this.negLoading.set(false);
      },
      error: () => {
        this.negLoading.set(false);
        this.negError.set(true);
      },
    });
  }

  protected viewNegatives() {
    this.router.navigate(['/reportes-ventas/validacion-stock'], {
      queryParams: {
        tab: 'negativos',
        warehouseId: this.counterSession.warehouseId() ?? undefined,
        date: this.validationDate() ?? undefined,
      },
    });
  }

  protected exportNegatives(format: ExportFormat) {
    const r = this.negReport();
    if (!r || r.negativeCount === 0) return;
    this.exportingNeg.set(true);
    this.exporter
      .export(negativeStockExportTable(r), format)
      .catch((err) => {
        this.toast.error(err instanceof Error ? err.message : 'No se pudo generar el archivo.');
      })
      .finally(() => this.exportingNeg.set(false));
  }

  /** "Recortar negativos" — lista de hoy, doc 78, sección 4.4.1 y 4.4.3. */
  protected openStockCutsList() {
    const report = this.negReport();
    if (!report) return;
    this.dialog
      .open<StockCutsListDialog, { report: typeof report }, number | null>(StockCutsListDialog, {
        data: { report },
        width: 'min(960px, 94vw)',
      })
      .afterClosed()
      .subscribe((productId) => {
        if (productId != null) this.openStockCut(productId);
      });
  }

  /** Recorte directo de un producto — doc 78, sección 4.4.2 (desde una fila de Editar cantidades). */
  protected openStockCut(productId: number) {
    const warehouseId = this.counterSession.warehouseId();
    const date = this.validationDate();
    if (!warehouseId || !date) return;
    this.dialog.open(StockCutDialog, {
      width: 'min(960px, 94vw)',
      data: {
        warehouseId,
        productId,
        date,
        onApplied: (result: ApplyStockCutsResult) => this.handleStockCutApplied(result),
      },
    });
  }

  /** Efectos en Validación tras aplicar un recorte — doc 78, sección 4.7. */
  private handleStockCutApplied(result: ApplyStockCutsResult) {
    const cancelledIds = new Set(
      result.orders.filter((o) => o.result === 'ORDER_CANCELLED').map((o) => o.orderId),
    );
    this.validationOrders.update((list) => list.filter((o) => !cancelledIds.has(o.orderId)));
    if (result.validation) {
      this.replaceValidated(result.validation);
    } else {
      this.validCount.set(this.validationOrders().filter((o) => o.valid).length);
      this.invalidCount.set(this.validationOrders().filter((o) => !o.valid).length);
    }
    this.loadNegatives();
  }

  /** productId del primer motivo de faltante de stock de la fila (venta, no bonificación) — doc 78, sección 3.2. */
  protected stockShortfallProductId(o: OrderBillingValidation): number | null {
    return (
      o.issues.find((i) => i.code === 'STOCK_SHORTFALL' && i.productId != null)?.productId ?? null
    );
  }

  private runValidatePage(page: number) {
    if (this.cancelRequested()) {
      this.phase.set('results');
      return;
    }
    this.billingSvc.validate({ date: this.dayFilter(), page, size: VALIDATE_CHUNK }).subscribe({
      next: (result) => {
        this.totalToValidate.set(result.totalElements);
        this.accumulate(result);
        if (page + 1 < result.totalPages && !this.cancelRequested()) {
          this.runValidatePage(page + 1);
        } else {
          this.phase.set('results');
        }
      },
      error: () => this.phase.set('results'),
    });
  }

  protected validateSelected() {
    const ids = Array.from(this.selectedIds());
    if (ids.length === 0) return;
    this.resetValidationState();
    this.validationDate.set(null);
    this.totalToValidate.set(ids.length);
    this.phase.set('validating');
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += VALIDATE_CHUNK)
      chunks.push(ids.slice(i, i + VALIDATE_CHUNK));
    this.runValidateChunks(chunks, 0);
  }

  private runValidateChunks(chunks: number[][], index: number) {
    if (index >= chunks.length || this.cancelRequested()) {
      this.phase.set('results');
      if (this.notFoundCount() > 0) {
        this.toast.info(
          `${this.notFoundCount()} pedido${this.notFoundCount() === 1 ? '' : 's'} ya no ${this.notFoundCount() === 1 ? 'está disponible' : 'están disponibles'}.`,
        );
      }
      return;
    }
    this.billingSvc.validate({ orderIds: chunks[index] }).subscribe({
      next: (result) => {
        this.accumulate(result);
        this.runValidateChunks(chunks, index + 1);
      },
      error: () => this.phase.set('results'),
    });
  }

  protected cancelValidation() {
    this.cancelRequested.set(true);
  }

  protected backToBrowse() {
    this.phase.set('browse');
    this.selectedOrders.set(new Map());
    this.load();
  }

  /**
   * "Validar de nuevo" — doc 78, sección 2.2: ya no recorre el día entero,
   * solo revalida los pedidos con motivos que hay en pantalla. Las filas
   * válidas quedan como estaban.
   */
  protected revalidateInvalid() {
    const ids = this.validationOrders()
      .filter((o) => !o.valid)
      .map((o) => o.orderId);
    if (ids.length === 0 || this.recalculatingBatch()) return;
    this.cancelRequested.set(false);
    this.expandedIds.set(new Set());
    this.resultsSelected.set(new Set());
    this.recalculateOutcomes.set([]);
    this.showRecalculateResult.set(false);
    this.totalToValidate.set(ids.length);
    this.validatedSoFar.set(0);
    this.phase.set('validating');
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += VALIDATE_CHUNK)
      chunks.push(ids.slice(i, i + VALIDATE_CHUNK));
    this.runRevalidateChunks(chunks, 0);
  }

  private runRevalidateChunks(chunks: number[][], index: number) {
    if (index >= chunks.length || this.cancelRequested()) {
      this.phase.set('results');
      this.loadNegatives();
      return;
    }
    this.billingSvc.validate({ orderIds: chunks[index] }).subscribe({
      next: (result) => {
        this.replaceValidated(result);
        this.runRevalidateChunks(chunks, index + 1);
      },
      error: () => this.phase.set('results'),
    });
  }

  /** Reemplaza las filas revalidadas en lugar de duplicarlas — a diferencia de `accumulate()`. */
  private replaceValidated(result: {
    notFoundOrderIds: number[];
    orders: OrderBillingValidation[];
  }) {
    const updatedIds = new Set(result.orders.map((o) => o.orderId));
    const removedIds = new Set(result.notFoundOrderIds);
    this.validationOrders.update((list) =>
      [
        ...list.filter((o) => !updatedIds.has(o.orderId) && !removedIds.has(o.orderId)),
        ...result.orders,
      ].sort((a, b) => a.orderId - b.orderId),
    );
    this.notFoundCount.update((n) => n + result.notFoundOrderIds.length);
    this.validatedSoFar.update((n) => n + result.orders.length + result.notFoundOrderIds.length);
    this.validCount.set(this.validationOrders().filter((o) => o.valid).length);
    this.invalidCount.set(this.validationOrders().filter((o) => !o.valid).length);
  }

  protected toggleExpand(orderId: number) {
    const next = new Set(this.expandedIds());
    if (next.has(orderId)) next.delete(orderId);
    else next.add(orderId);
    this.expandedIds.set(next);
  }

  protected groupedIssues(
    o: OrderBillingValidation,
  ): { group: string; groupName: string; issues: BillingIssue[] }[] {
    const byGroup = new Map<string, { groupName: string; issues: BillingIssue[] }>();
    for (const issue of o.issues) {
      const groupName = o.checks.find((c) => c.group === issue.group)?.groupName ?? issue.group;
      if (!byGroup.has(issue.group)) byGroup.set(issue.group, { groupName, issues: [] });
      byGroup.get(issue.group)!.issues.push(issue);
    }
    return Array.from(byGroup, ([group, v]) => ({ group, ...v }));
  }

  protected issueText(issue: BillingIssue): string {
    return issue.lineNumber != null
      ? `Línea ${issue.lineNumber} · ${issue.message}`
      : issue.message;
  }

  /** `productId` del motivo `PRICE_NOT_DEFINED` — destino de "Definir precio" (sección 1.7). */
  protected priceIssueProductId(o: OrderBillingValidation): number | null {
    return o.issues.find((i) => i.code === 'PRICE_NOT_DEFINED')?.productId ?? null;
  }

  private replaceValidationOrder(updated: OrderBillingValidation) {
    const previous = this.validationOrders().find((o) => o.orderId === updated.orderId);
    if (previous) {
      this.validCount.update((n) => n + (updated.valid ? 1 : 0) - (previous.valid ? 1 : 0));
      this.invalidCount.update((n) => n + (updated.valid ? 0 : 1) - (previous.valid ? 0 : 1));
    }
    this.validationOrders.update((list) =>
      list.map((o) => (o.orderId === updated.orderId ? updated : o)),
    );
  }

  private removeValidationOrder(orderId: number) {
    const previous = this.validationOrders().find((o) => o.orderId === orderId);
    if (previous) {
      if (previous.valid) this.validCount.update((n) => Math.max(0, n - 1));
      else this.invalidCount.update((n) => Math.max(0, n - 1));
      this.validatedSoFar.update((n) => Math.max(0, n - 1));
    }
    this.validationOrders.update((list) => list.filter((o) => o.orderId !== orderId));
  }

  /** Un solo pedido, sin confirmación — doc 55, sección 7.2 (fila ya marca "Recalculable"). */
  protected recalculateRow(o: OrderBillingValidation) {
    this.recalculatingId.set(o.orderId);
    this.billingSvc.recalculate({ orderIds: [o.orderId] }).subscribe({
      next: (result) => {
        this.recalculatingId.set(null);
        const updated = result.validation.orders[0];
        if (updated) this.replaceValidationOrder(updated);
        const outcome = result.orders[0];
        if (outcome?.recalculated) {
          if (outcome.reason) {
            this.toast.info(`Pedido ${o.orderId} recalculado; quedan motivos por corregir a mano.`);
          } else {
            this.toast.success(`Pedido ${o.orderId} recalculado.`);
          }
        } else {
          this.toast.error(
            recalcOutcomeText(
              outcome ?? { recalculated: false, reasonCode: 'ERROR', reason: null },
            ),
          );
        }
        this.loadNegatives();
      },
      error: (err) => {
        this.recalculatingId.set(null);
        this.toast.error(
          err?.status === 403
            ? 'No tiene permiso para recalcular pedidos.'
            : 'No se pudo completar la acción. Inténtalo de nuevo.',
        );
      },
    });
  }

  /** Abre el modal "Sustituir premio" directo desde el aviso — doc 51, sección 10.2. */
  protected resolveBonusIssue(o: OrderBillingValidation, issue: BillingIssue) {
    if (issue.productId == null) return;
    const key = `${o.orderId}-${issue.productId}`;
    this.resolvingBonusKey.set(key);
    this.orderSvc.detail(o.orderId).subscribe({
      next: (detail) => {
        this.resolvingBonusKey.set(null);
        const line = detail.items.find(
          (i) => i.bonus && i.stockPending && i.productId === issue.productId,
        );
        const quantity = line?.quantity ?? 1;
        const data: SubstituteBonusDialogData = {
          promoName: '',
          originalProductName: issue.productName ?? '',
          contextText: `Pedido N.º ${o.orderId}`,
          sameQuantityLabel: `La misma que se debía (${quantity})`,
          defaultQuantity: quantity,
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
            const message = `El pedido ${o.orderId} entregará ${result.quantity ?? quantity} de ${result.product.name} en lugar de ${issue.productName}. ¿Sustituir?`;
            this.dialog
              .confirm({ title: 'Sustituir premio', message, confirmLabel: 'Sustituir' })
              .subscribe((confirmed) => {
                if (confirmed) {
                  this.applyBonusResolution(
                    o,
                    issue.productId!,
                    result.product.productId,
                    result.quantity,
                  );
                }
              });
          });
      },
      error: () => {
        this.resolvingBonusKey.set(null);
        this.toast.error('No se pudo completar la acción. Inténtalo de nuevo.');
      },
    });
  }

  /** Tras resolver, re-validar ese pedido (doc 51, sección 10.2). */
  private applyBonusResolution(
    o: OrderBillingValidation,
    originalProductId: number,
    substituteProductId: number,
    substituteQuantity: number | null,
  ) {
    this.pendingBonusSvc
      .resolve(o.orderId, {
        resolutions: [{ originalProductId, substituteProductId, substituteQuantity }],
      })
      .subscribe({
        next: () => {
          this.toast.success('Premio sustituido');
          this.billingSvc.validate({ orderIds: [o.orderId] }).subscribe((result) => {
            const updated = result.orders[0];
            if (updated) this.replaceValidationOrder(updated);
          });
        },
        error: (err) => {
          const detalle = err?.error?.detail;
          this.toast.error(detalle || 'No se pudo completar la acción. Inténtalo de nuevo.');
        },
      });
  }

  /** "Recalcular seleccionados (N)" — doc 55, sección 7.2: solo los seleccionados con recalculable = true. */
  protected recalculateSelected() {
    this.confirmAndRecalculateBatch(this.resultsSelectedRecalculableIds());
  }

  private confirmAndRecalculateBatch(orderIds: number[]) {
    if (orderIds.length === 0) return;
    this.dialog
      .confirm({
        title: `¿Recalcular ${orderIds.length} pedido${orderIds.length === 1 ? '' : 's'}?`,
        message:
          'Se actualizarán los precios al vigente y se volverán a calcular bonificaciones, descuentos y totales. Las cantidades no cambian. Las bonificaciones sin stock quedarán pendientes en su bandeja.',
        confirmLabel: 'Recalcular',
      })
      .subscribe((confirmed) => {
        if (confirmed) this.startRecalculateBatch(orderIds);
      });
  }

  private startRecalculateBatch(orderIds: number[]) {
    this.recalculateOutcomes.set([]);
    this.showRecalculateResult.set(false);
    this.recalculatingBatch.set(true);
    this.recalculateBatchProgress.set({ done: 0, total: orderIds.length });
    const chunks: number[][] = [];
    for (let i = 0; i < orderIds.length; i += RECALCULATE_CHUNK) {
      chunks.push(orderIds.slice(i, i + RECALCULATE_CHUNK));
    }
    this.runRecalculateBatchChunks(chunks, 0, new Set(orderIds));
  }

  private runRecalculateBatchChunks(chunks: number[][], index: number, target: Set<number>) {
    if (index >= chunks.length) {
      this.recalculatingBatch.set(false);
      this.showRecalculateResult.set(true);
      this.resultsSelected.update((set) => {
        const next = new Set(set);
        for (const id of target) next.delete(id);
        return next;
      });
      // doc 65, sección 1.8, punto 4: si el grupo activo quedó en 0, pasar al siguiente con pedidos.
      const filter = this.groupFilter();
      if (filter !== 'all' && filter !== 'valid' && this.groupCounts()[filter] === 0) {
        const next = BILLING_ACTION_ORDER.find((a) => a !== filter && this.groupCounts()[a] > 0);
        if (next) this.groupFilter.set(next);
      }
      this.loadNegatives();
      return;
    }
    this.billingSvc.recalculate({ orderIds: chunks[index] }).subscribe({
      next: (result) => {
        this.recalculateOutcomes.update((list) => [...list, ...result.orders]);
        for (const updated of result.validation.orders) this.replaceValidationOrder(updated);
        this.recalculateBatchProgress.update((p) => ({
          ...p,
          done: p.done + chunks[index].length,
        }));
        this.runRecalculateBatchChunks(chunks, index + 1, target);
      },
      error: (err) => {
        this.recalculatingBatch.set(false);
        this.showRecalculateResult.set(true);
        this.toast.error(
          err?.status === 403
            ? 'No tiene permiso para recalcular pedidos.'
            : 'No se pudo completar la acción. Inténtalo de nuevo.',
        );
      },
    });
  }

  protected closeRecalculateResult() {
    this.showRecalculateResult.set(false);
  }

  protected cancelOrder(o: OrderBillingValidation) {
    this.dialog
      .confirm({
        title: 'Anular pedido',
        message: `¿Anular el pedido ${o.orderId} de ${o.customerName}? Se devolverá el stock y se revertirán las promociones.`,
        confirmLabel: 'Anular',
        destructive: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.cancelingId.set(o.orderId);
        this.orderSvc.cancel(o.orderId).subscribe({
          next: () => {
            this.cancelingId.set(null);
            this.removeValidationOrder(o.orderId);
            this.toast.success(`Pedido ${o.orderId} anulado.`);
          },
          error: (err) => {
            this.cancelingId.set(null);
            const detalle = err?.error?.detail ?? err?.error?.message;
            this.toast.error(detalle || 'No pudimos anular el pedido.');
          },
        });
      });
  }

  // — Envío por tandas (sección 8.5) —
  protected totalToSend = signal(0);
  protected sentSoFar = signal(0);
  protected sendOutcomes = signal<OrderBillingSendOutcome[]>([]);
  protected sentOkCount = computed(() => this.sendOutcomes().filter((o) => o.sent).length);
  protected notSentOutcomes = computed(() => this.sendOutcomes().filter((o) => !o.sent));
  protected sendingPct = computed(() =>
    this.totalToSend() > 0 ? Math.round((this.sentSoFar() / this.totalToSend()) * 100) : 0,
  );

  protected confirmSend() {
    const validIds = this.validationOrders()
      .filter((o) => o.valid)
      .map((o) => o.orderId);
    if (validIds.length === 0) return;
    this.dialog
      .confirm({
        title: 'Enviar a facturación',
        message: `Se enviarán ${validIds.length} pedidos a facturación. Después no se podrán editar ni anular. ¿Enviar?`,
        confirmLabel: 'Enviar',
      })
      .subscribe((confirmed) => {
        if (confirmed) this.startSend(validIds);
      });
  }

  private startSend(orderIds: number[]) {
    this.sendOutcomes.set([]);
    this.totalToSend.set(orderIds.length);
    this.sentSoFar.set(0);
    this.phase.set('sending');
    const chunks: number[][] = [];
    for (let i = 0; i < orderIds.length; i += SEND_CHUNK)
      chunks.push(orderIds.slice(i, i + SEND_CHUNK));
    this.runSendChunks(chunks, 0);
  }

  private runSendChunks(chunks: number[][], index: number) {
    if (index >= chunks.length) {
      this.phase.set('sent');
      return;
    }
    this.billingSvc.send({ orderIds: chunks[index] }).subscribe({
      next: (result) => {
        this.sentSoFar.update((n) => n + result.orders.length);
        this.sendOutcomes.update((list) => [...list, ...result.orders]);
        this.runSendChunks(chunks, index + 1);
      },
      error: () => this.phase.set('sent'),
    });
  }
}
