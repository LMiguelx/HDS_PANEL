import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, forkJoin, of, throwError } from 'rxjs';
import { catchError, debounceTime, map, switchMap } from 'rxjs/operators';
import { toObservable } from '@angular/core/rxjs-interop';
import { UiButton } from '../../shared/ui/button/button';
import { UiField, UiFieldOption } from '../../shared/ui/field/field';
import { UiToggle } from '../../shared/ui/toggle/toggle';
import { UiCheckbox } from '../../shared/ui/checkbox/checkbox';
import { UiTypeahead, UiLookupItem } from '../../shared/ui/typeahead/typeahead';
import { UiCard } from '../../shared/ui/card/card';
import { UiBadge } from '../../shared/ui/badge/badge';
import { UiMenu } from '../../shared/ui/menu/menu';
import { UiAlert } from '../../shared/ui/alert/alert';
import { todayIso } from '../../shared/utils/date';
import {
  PROMO_SAVED_STATE_KEY,
  PromoSavedState,
  landingView,
  savedToastText,
} from './domain/promo-saved';
import { HasPermissionDirective } from '../../shared/directives/has-permission';
import { UiDialogService } from '../../shared/ui/dialog/dialog';
import { UiWizardSteps, UiWizardStep } from './ui/wizard-steps/wizard-steps';
import { PromoConditionsTable } from './ui/promo-conditions-table';
import { PromoTiersTable } from './ui/promo-tiers-table';
import { PromoConfigList, PromoConfigRow } from './ui/promo-config-list';
import { PromoTargetsBlock } from './ui/promo-targets-block';
import { PromoSalespersonPicker } from './ui/promo-salesperson-picker';
import {
  SalespersonMode,
  otherChannels,
  reconcileSelection,
  removedNotice,
  salespersonShort,
} from './domain/promo-salespeople';
import { PromoService } from './promo';
import { LookupService } from './lookup';
import {
  ConditionCommand,
  ConditionGroupCommand,
  ConditionGroupView,
  ConditionView,
  CreatePromoCommand,
  CustomerTargetView,
  LookupItem,
  PromoDetail,
  SalespersonTarget,
  SegmentTargetView,
  TierView,
  UpdatePromoCommand,
} from './promo.types';
import {
  applicationsPerCustomerText,
  channelsLabelText,
  dateText,
  PRIORITY_OPTIONS,
  priorityText,
  repeatsText,
} from './promo-format';
import {
  benefitText,
  measureModeText,
  requiredConditionText,
  subgroupGainLineText,
  subgroupName,
  subgroupsGainJoinedText,
  subgroupsThresholdSum,
  subgroupsTierPhraseText,
  tierPhraseText,
  whatCountsText,
} from './domain/promo-texts';
import { ToastService } from '../../core/ui/toast';
import { formatSoles } from '../../shared/pipes/money';
import { quantityText } from '../sales-reports/sales-report-format';
import {
  ImportMembersDialog,
  ImportMembersDialogResult,
} from '../segments/ui/import-members-dialog';

// ─── Borrador local (vive solo en el navegador hasta guardar) ──────────────

interface ConditionDraft {
  scope: 'PRODUCT' | 'FAMILY' | 'BRAND';
  productId?: number;
  familyId?: number;
  brandId?: number;
  name: string;
  code?: string; // doc 44, sección 8.3 — solo tiene sentido para PRODUCT
  required?: boolean; // doc 57, sección 5.1 — "Obligatorio"
  minQuantity?: number; // doc 57, sección 5.1 — en unidades, > 0 si required
  /** Doc 90 — referencia estable al subgrupo (`ConditionGroupDraft.key`); undefined = sin subgrupos. */
  groupKey?: number;
}

/** Subgrupo de compra — doc 90, sección 1.2: mínimo propio, nombre opcional. `key` es estable; el
 * número 1..n que ve el usuario y el que se envía al guardar sale de la posición en el arreglo. */
interface ConditionGroupDraft {
  key: number;
  name: string;
  minQuantity: number | null;
}

interface BenefitDraft {
  key: number;
  benefitType: 'FREE_PRODUCT' | 'DISCOUNT_AMOUNT' | 'DISCOUNT_PERCENT';
  catalog: boolean; // true = producto de catálogo (productId); false = material promocional (label)
  productId?: number;
  productCode?: string; // doc 44, sección 8.3 — se guarda junto con el id, nunca solo el id
  productName?: string;
  quantity?: number;
  discountAmount?: number;
  discountPercent?: number;
  label?: string;
}

interface BenefitGroupDraft {
  key: number;
  benefitGroup: number;
  selectionMode: 'ALL' | 'CHOOSE';
  chooseCount: number;
  benefits: BenefitDraft[];
}

interface TierDraft {
  key: number;
  tier: number;
  /** Interpretado según el `measureType` del asistente (único, no por tramo) — doc 47, sección 6.1. */
  threshold: number | null;
  /** El backend trajo el umbral en la columna que no corresponde al measureType actual — sección 7.2. */
  thresholdMismatch?: boolean;
  benefitGroups: BenefitGroupDraft[];
}

interface AudienceDraft {
  kind: 'segment' | 'customer';
  id: number;
  name: string;
  mode: 'INCLUDE' | 'EXCLUDE';
  maxQuantity?: number; // solo clientes directos
}

let benefitKeySeq = 0;
let tierKeySeq = 0;
let groupKeySeq = 0;
let subgroupKeySeq = 0;

/** Subgrupo vacío recién creado — doc 90, sección 3.3: mínimo sin valor. */
function emptySubgroup(): ConditionGroupDraft {
  return { key: subgroupKeySeq++, name: '', minQuantity: null };
}

function slugCode(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .slice(0, 14);
  return `${base || 'PROMO'}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function emptyBenefit(): BenefitDraft {
  return { key: benefitKeySeq++, benefitType: 'FREE_PRODUCT', catalog: true, quantity: 1 };
}

/**
 * Un tramo nace con un solo grupo "Recibe todo" y un premio vacío listo para
 * completar — doc 47, sección 6.3. Nunca se crea un grupo "Elige" por
 * defecto: nace al pulsar "+ Agregar premio a elegir".
 */
function emptyTier(tierNumber: number): TierDraft {
  return {
    key: tierKeySeq++,
    tier: tierNumber,
    threshold: null,
    benefitGroups: [
      {
        key: groupKeySeq++,
        benefitGroup: 1,
        selectionMode: 'ALL',
        chooseCount: 1,
        benefits: [emptyBenefit()],
      },
    ],
  };
}

@Component({
  selector: 'app-promo-wizard',
  imports: [
    NgTemplateOutlet,
    UiButton,
    UiField,
    UiToggle,
    UiCheckbox,
    UiTypeahead,
    UiWizardSteps,
    HasPermissionDirective,
    UiCard,
    UiBadge,
    UiMenu,
    UiAlert,
    PromoConditionsTable,
    PromoTiersTable,
    PromoConfigList,
    PromoTargetsBlock,
    PromoSalespersonPicker,
  ],
  template: `
    <section class="wizard-page">
      <div class="wizard-head">
        <div>
          <div class="wizard-eyebrow">
            {{ editingId() ? 'Editar promoción' : 'Nueva promoción'
            }}{{ code() ? ' · ' + code() : '' }}
          </div>
          <h1>{{ name() || 'Sin nombre todavía' }}</h1>
        </div>
        @if (step() === 4 && draftId()) {
          <div class="wizard-saved-badge">
            <span class="material-icons" aria-hidden="true">check_circle</span>
            Guardada · apagada
          </div>
        }
      </div>

      <ui-wizard-steps
        [steps]="stepDefs"
        [current]="step()"
        [visited]="visited()"
        [errorSteps]="errorSteps()"
        (stepChange)="goToStep($event)"
      />

      <div class="wizard-body">
        @switch (step()) {
          @case (0) {
            <div class="wizard-step1-grid">
              <div class="wizard-col">
                <div class="wizard-2col">
                  <ui-field label="Código" [value]="code()" [readonly]="true" />
                  <ui-field
                    label="Nombre de la promoción"
                    [(value)]="name"
                    [error]="fieldError('name')"
                  />
                </div>
                <ui-field
                  label="Descripción (la ve el vendedor en el celular)"
                  type="textarea"
                  [(value)]="description"
                />
                <div class="wizard-channel-group">
                  <span class="wizard-channel-label">Canal de ventas</span>
                  <div class="wizard-channel-chips">
                    <button
                      type="button"
                      class="wizard-channel-chip"
                      [class.on]="selectedChannelIds().length === 0"
                      (click)="selectAllChannels()"
                    >
                      @if (selectedChannelIds().length === 0) {
                        <span class="material-icons" aria-hidden="true">check</span>
                      }
                      Todos los canales
                    </button>
                    @for (c of channelOptions(); track c.value) {
                      <button
                        type="button"
                        class="wizard-channel-chip"
                        [class.on]="isChannelSelected(c.value)"
                        (click)="toggleChannel(c.value)"
                      >
                        @if (isChannelSelected(c.value)) {
                          <span class="material-icons" aria-hidden="true">check</span>
                        }
                        {{ c.label }}
                      </button>
                    }
                  </div>
                  <p class="wizard-channel-hint">{{ channelHintText() }}</p>
                </div>
                <div class="wizard-2col">
                  <ui-field
                    label="Prioridad"
                    type="select"
                    [(value)]="priority"
                    [options]="priorityOptions"
                  />
                  <ui-field
                    label="Veces por cliente"
                    type="number"
                    [(value)]="maxApplicationsPerCustomer"
                    hint="Vacío = ilimitado"
                  />
                </div>
                <div class="wizard-2col">
                  <ui-field label="Desde" type="date" [(value)]="startDate" />
                  <ui-field
                    label="Hasta"
                    type="date"
                    [(value)]="endDate"
                    [error]="dateRangeError()"
                  />
                </div>
              </div>
              <div>
                <div class="wizard-toggle-card">
                  <ui-toggle label="Se combina con otras promociones" [(checked)]="stackable" />
                  <hr class="wizard-hr" />
                  <p class="wizard-toggle-text">
                    <strong>Activado:</strong> si el pedido también califica para otra campaña, el
                    cliente recibe los premios de las dos.
                  </p>
                  <p class="wizard-toggle-text wizard-toggle-text-muted">
                    <strong>Desactivado:</strong> solo se aplica esta y se descartan las demás. Se
                    usa cuando la campaña ya regala mucho y no quiere sumarse a un descuento.
                  </p>
                </div>
                @if (!editingId()) {
                  <div class="wizard-toggle-card">
                    <ui-checkbox label="Destacar en la app" [(checked)]="featured" />
                    <p class="wizard-toggle-text">
                      El vendedor la verá entre las primeras al atender a sus clientes. No cambia
                      cómo se aplica la promoción.
                    </p>
                  </div>
                } @else {
                  <div class="wizard-toggle-card">
                    <p class="wizard-toggle-text">
                      Destacada en la app: <strong>{{ featured() ? 'Sí' : 'No' }}</strong> · se
                      cambia desde el detalle de la promoción.
                    </p>
                  </div>
                }
              </div>
            </div>
          }
          @case (1) {
            @if (errorSteps().includes(1) && saveError()) {
              <div class="wizard-save-error wizard-save-error-top">{{ saveError() }}</div>
            }
            <div class="wizard-q-block">
              <h3 class="wizard-q-title">¿La promoción exige una compra?</h3>
              <p class="wizard-lede">El tipo no se puede cambiar después de crear la promoción.</p>

              <div class="wizard-mode-cards">
                <button
                  type="button"
                  class="wizard-mode-card"
                  [class.selected]="requiresPurchase()"
                  [disabled]="!!editingId()"
                  (click)="requiresPurchase.set(true)"
                >
                  <span class="wizard-mode-title">Por compra</span>
                  <span class="wizard-mode-body"
                    >Se gana comprando: elige qué productos cuentan y los tramos.</span
                  >
                </button>
                <button
                  type="button"
                  class="wizard-mode-card"
                  [class.selected]="!requiresPurchase()"
                  [disabled]="!!editingId()"
                  (click)="requiresPurchase.set(false)"
                >
                  <span class="wizard-mode-title">Por lista de clientes</span>
                  <span class="wizard-mode-body"
                    >Se otorga por estar en la lista, sin condición de compra.</span
                  >
                </button>
              </div>
            </div>

            @if (!requiresPurchase()) {
              <div class="wizard-toggle-card">
                <p class="wizard-toggle-text">
                  Se otorga por estar en la lista: no se mide ninguna compra. En el paso 4 elige a
                  qué clientes o segmentos llega.
                </p>
              </div>
            } @else {
              <div class="wizard-q-block">
                <h3 class="wizard-q-title">¿Qué productos cuentan?</h3>
                <p class="wizard-lede">Si eliges varios, se suman entre sí.</p>

                <div class="wizard-mode-cards">
                  <button
                    type="button"
                    class="wizard-mode-card"
                    [class.selected]="mode() === 'ambito'"
                    (click)="setMode('ambito')"
                  >
                    <span class="wizard-mode-title">Una marca o familia completa</span>
                    <span class="wizard-mode-body"
                      >Incluye los productos que se den de alta más adelante.</span
                    >
                  </button>
                  <button
                    type="button"
                    class="wizard-mode-card"
                    [class.selected]="mode() === 'surtido'"
                    (click)="setMode('surtido')"
                  >
                    <span class="wizard-mode-title">Productos específicos</span>
                    <span class="wizard-mode-body"
                      >Una lista de productos que se suman entre sí.</span
                    >
                  </button>
                </div>

                @if (mode() === 'surtido') {
                  <div class="wizard-q-block">
                    <h4 class="wizard-sum-mode-title">¿Cómo se suman los productos?</h4>
                    <div class="wizard-mode-cards">
                      <button
                        type="button"
                        class="wizard-mode-card"
                        [class.selected]="!subgroupsMode()"
                        (click)="setSubgroupsMode(false)"
                      >
                        <span class="wizard-mode-title">Todo junto</span>
                        <span class="wizard-mode-body"
                          >Todos los productos se suman para llegar al tramo.</span
                        >
                      </button>
                      <button
                        type="button"
                        class="wizard-mode-card"
                        [class.selected]="subgroupsMode()"
                        (click)="setSubgroupsMode(true)"
                      >
                        <span class="wizard-mode-title"
                          >Por subgrupos <ui-badge tone="accent">NUEVO</ui-badge></span
                        >
                        <span class="wizard-mode-body"
                          >Cada subgrupo debe llegar a su mínimo. Ej.: 6 de 1 kg + 6 de 4 kg.</span
                        >
                      </button>
                    </div>
                  </div>

                  @if (!subgroupsMode()) {
                    <div class="wizard-2col-wide">
                      <div>
                        <ui-typeahead
                          label="Agregar producto, familia o marca — busca escribiendo el nombre"
                          placeholder="Ej. Inca Kola"
                          [clearOnPick]="true"
                          [search]="scopeSearch"
                          (picked)="addCondition($event)"
                        />
                        <div class="wizard-condition-block">
                          <div class="wizard-condition-eyebrow">
                            Estas cantidades se suman entre sí
                          </div>
                          <div class="wizard-condition-list">
                            @for (c of conditions(); track c.name + c.scope) {
                              <div class="wizard-condition-row">
                                <div>
                                  <div class="wizard-condition-name">{{ c.name }}</div>
                                  <div class="wizard-condition-meta">{{ scopeLabel(c.scope) }}</div>
                                </div>
                                <div class="wizard-condition-required">
                                  <ui-checkbox
                                    label="Obligatorio"
                                    [checked]="!!c.required"
                                    (checkedChange)="setRequired(c, $event)"
                                  />
                                  @if (c.required) {
                                    <ui-field
                                      label="Cantidad mínima"
                                      type="number"
                                      [hasSuffix]="true"
                                      [value]="String(c.minQuantity ?? 1)"
                                      (valueChange)="setMinQuantity(c, $event)"
                                      [error]="requiredFieldError(c)"
                                    >
                                      <span fieldSuffix class="wizard-field-suffix">unidades</span>
                                    </ui-field>
                                  }
                                </div>
                                <div class="wizard-condition-actions">
                                  <button
                                    uiButton
                                    variant="icon"
                                    title="Quitar"
                                    (click)="removeCondition(c)"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            }
                          </div>
                          @if (conditions().length > 0) {
                            <p class="wizard-condition-help">
                              Con una línea obligatoria, el pedido debe llevar al menos su cantidad
                              mínima para ganar la promoción, aunque los demás productos ya sumen el
                              tramo.
                            </p>
                          }
                          @if (allConditionsRequired()) {
                            <p class="wizard-condition-help">
                              Todas las líneas son obligatorias: el pedido debe llevar todas.
                            </p>
                          }
                        </div>
                      </div>
                      <div class="wizard-side-card">
                        <div class="wizard-side-eyebrow">Productos que cuentan hoy</div>
                        @if (conditions().length === 0) {
                          <p class="wizard-side-text wizard-side-muted">
                            Agrega al menos un producto.
                          </p>
                        } @else {
                          <p class="wizard-side-text">
                            <strong>{{ conditions().length }}</strong> producto{{
                              conditions().length === 1 ? '' : 's'
                            }}
                            de {{ code() }}.
                          </p>
                        }
                      </div>
                    </div>
                  } @else {
                    @if (subgroupsStepBannerError()) {
                      <div class="wizard-save-error">{{ subgroupsStepBannerError() }}</div>
                    }
                    <div class="wizard-subgroups-layout">
                      <div class="wizard-subgroups-main">
                        @for (g of conditionGroups(); track g.key; let gi = $index) {
                          <div class="wizard-subgroup-card">
                            <div class="wizard-subgroup-head">
                              <span class="wizard-subgroup-title">SUBGRUPO {{ gi + 1 }}</span>
                              <ui-field
                                label="Nombre"
                                placeholder="Ej. Doffi 1 kg"
                                [value]="g.name"
                                (valueChange)="setGroupName(g, $event)"
                                [error]="groupNameError(g)"
                              />
                              <ui-field
                                label="Mínimo"
                                type="number"
                                [hasSuffix]="true"
                                [value]="g.minQuantity != null ? String(g.minQuantity) : ''"
                                (valueChange)="setGroupMinQuantity(g, $event)"
                                [error]="groupMinQuantityError(g)"
                              >
                                <span fieldSuffix class="wizard-field-suffix">unidades</span>
                              </ui-field>
                              <ui-menu label="Más acciones del subgrupo">
                                <button
                                  uiButton
                                  variant="ghost"
                                  [disabled]="gi === 0"
                                  (click)="moveSubgroupUp(g)"
                                >
                                  Subir
                                </button>
                                <button
                                  uiButton
                                  variant="ghost"
                                  [disabled]="gi === conditionGroups().length - 1"
                                  (click)="moveSubgroupDown(g)"
                                >
                                  Bajar
                                </button>
                              </ui-menu>
                              <button
                                uiButton
                                variant="icon"
                                title="Quitar subgrupo"
                                (click)="removeSubgroup(g)"
                              >
                                ✕
                              </button>
                            </div>

                            <ui-typeahead
                              label="Agregar producto, familia o marca a este subgrupo"
                              placeholder="Ej. Inca Kola"
                              [clearOnPick]="true"
                              [search]="scopeSearch"
                              (picked)="addConditionToGroup($event, g)"
                            />
                            @if (duplicateLineError()?.groupKey === g.key) {
                              <p class="wizard-duplicate-error">
                                {{ duplicateLineError()!.message }}
                              </p>
                            }

                            <div class="wizard-condition-list">
                              @for (c of groupLines(g); track c.name + c.scope) {
                                <div class="wizard-condition-row">
                                  <div>
                                    <div class="wizard-condition-name">{{ c.name }}</div>
                                    <div class="wizard-condition-meta">
                                      {{ scopeLabel(c.scope) }}
                                    </div>
                                  </div>
                                  <div class="wizard-condition-required">
                                    <ui-checkbox
                                      label="Obligatorio"
                                      [checked]="!!c.required"
                                      (checkedChange)="setRequired(c, $event)"
                                    />
                                    @if (c.required) {
                                      <ui-field
                                        label="Cantidad mínima"
                                        type="number"
                                        [hasSuffix]="true"
                                        [value]="String(c.minQuantity ?? 1)"
                                        (valueChange)="setMinQuantity(c, $event)"
                                        [error]="requiredFieldError(c)"
                                      >
                                        <span fieldSuffix class="wizard-field-suffix"
                                          >unidades</span
                                        >
                                      </ui-field>
                                    }
                                  </div>
                                  <div class="wizard-condition-actions">
                                    @if (otherGroups(c).length > 0) {
                                      <ui-menu label="Mover a otro subgrupo">
                                        @for (og of otherGroups(c); track og.key) {
                                          <button
                                            uiButton
                                            variant="ghost"
                                            (click)="moveConditionToGroup(c, og)"
                                          >
                                            Mover a → {{ groupDisplayName(og) }}
                                          </button>
                                        }
                                      </ui-menu>
                                    }
                                    <button
                                      uiButton
                                      variant="icon"
                                      title="Quitar"
                                      (click)="removeCondition(c)"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </div>
                              }
                            </div>
                            @if (groupEmptyError(g)) {
                              <p class="wizard-condition-help wizard-condition-help-error">
                                {{ groupEmptyError(g) }}
                              </p>
                            }
                            <p class="wizard-condition-help">
                              {{ groupLines(g).length }} línea{{
                                groupLines(g).length === 1 ? '' : 's'
                              }}
                              · se suman entre sí
                            </p>
                          </div>
                        }
                        <button uiButton variant="secondary" (click)="addSubgroup()">
                          + Agregar subgrupo
                        </button>
                      </div>

                      <div class="wizard-side-card wizard-subgroups-side">
                        <div class="wizard-side-eyebrow">Para ganar</div>
                        @if (subgroupsGainLines().length === 0) {
                          <p class="wizard-side-text wizard-side-muted">
                            Arma los subgrupos y su mínimo.
                          </p>
                        } @else {
                          @for (line of subgroupsGainLines(); track line.key) {
                            <p class="wizard-side-text">
                              {{ line.isFirst ? '' : '+ ' }}{{ line.text }}
                            </p>
                          }
                          <hr class="wizard-hr" />
                          <p class="wizard-side-text">
                            <strong
                              >Tramo: desde
                              {{ quantityText(subgroupsThresholdDisplay()) }} unidades</strong
                            >
                          </p>
                        }
                        <p class="wizard-side-text wizard-side-muted">
                          {{ conditions().length }} producto{{
                            conditions().length === 1 ? '' : 's'
                          }}
                          en {{ conditionGroups().length }} subgrupo{{
                            conditionGroups().length === 1 ? '' : 's'
                          }}
                        </p>
                      </div>
                    </div>

                    <p class="wizard-condition-help wizard-subgroups-tip">
                      ⓘ Cada subgrupo debe llegar a su mínimo, en cualquier mezcla de sus productos.
                      Con 10 de Doffi 1 kg y 2 de Doffi 4 kg no se gana, aunque sumen 12.
                    </p>
                  }
                } @else {
                  <div class="wizard-2col-wide">
                    <div>
                      <ui-typeahead
                        label="Marca o familia — busca escribiendo el nombre"
                        placeholder="Ej. Gaseosas Andinas"
                        [clearOnPick]="false"
                        [search]="brandFamilySearch"
                        [selected]="ambitoSelected()"
                        (picked)="setAmbito($event)"
                      />
                      @if (ambitoSelected()) {
                        <div class="wizard-ambito-hint">
                          Los productos que se den de alta más adelante entran solos, sin tocar la
                          campaña.
                        </div>
                      }
                    </div>
                    <div class="wizard-side-card">
                      <div class="wizard-side-eyebrow">Productos que cuentan hoy</div>
                      @if (!ambitoSelected()) {
                        <p class="wizard-side-text wizard-side-muted">
                          Elige una marca o familia para ver cuáles.
                        </p>
                      } @else if (ambitoIsFamily()) {
                        <p class="wizard-side-text">
                          Todos los productos de la familia
                          <strong>{{ ambitoSelected()!.name }}</strong
                          >, incluso los que se den de alta más adelante.
                        </p>
                      } @else if (ambitoProducts() === null) {
                        <p class="wizard-side-text wizard-side-muted">Cargando…</p>
                      } @else {
                        <p class="wizard-side-text">
                          <strong>{{ ambitoProducts()!.length }}</strong>
                          producto{{ ambitoProducts()!.length === 1 ? '' : 's' }} de
                          {{ ambitoSelected()!.name }}.
                        </p>
                        <ul class="wizard-products-today-list">
                          @for (
                            p of ambitoProducts()!.slice(
                              0,
                              ambitoProductsExpanded() ? undefined : 3
                            );
                            track p.id
                          ) {
                            <li>
                              <span class="wizard-side-muted">{{ p.code }}</span> {{ p.name }}
                            </li>
                          }
                        </ul>
                        @if (ambitoProducts()!.length > 3 && !ambitoProductsExpanded()) {
                          <button
                            type="button"
                            class="wizard-card-edit"
                            (click)="ambitoProductsExpanded.set(true)"
                          >
                            Ver los {{ ambitoProducts()!.length }} productos
                          </button>
                        }
                      }
                    </div>
                  </div>
                }
              </div>

              <div class="wizard-q-block">
                <h3 class="wizard-q-title">¿Cómo se cuenta la compra?</h3>
                <div class="wizard-mode-cards">
                  <button
                    type="button"
                    class="wizard-mode-card"
                    [class.selected]="measureType() === 'QUANTITY'"
                    (click)="selectMeasureType('QUANTITY')"
                  >
                    <span class="wizard-mode-title">Por unidades</span>
                    <span class="wizard-mode-body"
                      >Se suman las unidades de todos los productos que cuentan.</span
                    >
                  </button>
                  <button
                    type="button"
                    class="wizard-mode-card"
                    [class.selected]="measureType() === 'AMOUNT'"
                    [class.wizard-mode-card-disabled]="subgroupsMode()"
                    [disabled]="subgroupsMode()"
                    [title]="
                      subgroupsMode() ? 'Con subgrupos la compra se cuenta en unidades.' : ''
                    "
                    (click)="selectMeasureType('AMOUNT')"
                  >
                    <span class="wizard-mode-title">Por importe (S/)</span>
                    <span class="wizard-mode-body">
                      @if (subgroupsMode()) {
                        Con subgrupos la compra se cuenta en unidades.
                      } @else {
                        Se suma lo que vale cada producto que cuenta, a su precio de lista.
                      }
                    </span>
                  </button>
                </div>

                @if (measureType()) {
                  <div class="wizard-tier-phrase">
                    <strong>Así se cuenta</strong><br />
                    {{ measureModePhrase() }}.
                  </div>
                }
              </div>
            }
          }
          @case (2) {
            <div class="wizard-tramos-grid">
              <div class="wizard-tramos-main">
                <h2>Tramos y premios</h2>
                <p class="wizard-lede">
                  @if (subgroupsMode()) {
                    Con subgrupos hay un solo tramo: se gana cuando cada subgrupo llega a su mínimo.
                  } @else if (combineTiers()) {
                    Con "Sumar tramos": se toma el tramo más alto todas las veces que entre y
                    <strong>lo que sobra se cuenta con los tramos menores</strong>.
                  } @else {
                    Se otorga solo el tramo más alto que alcance el pedido:
                    <strong>los tramos no se suman</strong>.
                  }
                </p>

                <div class="wizard-measure-strip">
                  <span>
                    @if (requiresPurchase()) {
                      Se cuenta por {{ measureType() === 'AMOUNT' ? 'importe (S/)' : 'unidades' }} ·
                      {{ whatCountsPhrase() }}
                      @if (requiredConditionsCount() > 0) {
                        · {{ requiredConditionsCount() }} obligatorio{{
                          requiredConditionsCount() === 1 ? '' : 's'
                        }}
                      }
                    } @else {
                      Se otorga por estar en la lista
                    }
                  </span>
                  @if (requiresPurchase()) {
                    <button type="button" class="wizard-card-edit" (click)="goToStep(1)">
                      Cambiar en el paso 2 →
                    </button>
                  }
                </div>

                @if (requiresPurchase()) {
                  <div class="wizard-toggle-card">
                    <ui-toggle label="Se repite por múltiplos" [(checked)]="repeats" />
                    <p class="wizard-toggle-text wizard-toggle-text-muted">
                      Cada vez que el pedido junta otro mínimo, el premio se entrega otra vez.
                    </p>
                    <hr class="wizard-hr" />
                    <ui-toggle
                      label="Sumar tramos"
                      [(checked)]="combineTiers"
                      [disabled]="!!combineTiersDisabledReason()"
                    />
                    <p class="wizard-toggle-text wizard-toggle-text-muted">
                      {{ combineTiersDisabledReason() || combineTiersHelpText() }}
                    </p>
                    @if (repeats()) {
                      <hr class="wizard-hr" />
                      <ui-field
                        label="Tope por pedido"
                        type="number"
                        [(value)]="maxRepeatsPerOrder"
                        [error]="repeatsError()"
                      />
                      <p class="wizard-toggle-text wizard-toggle-text-muted">
                        {{ repeatsHelpText() }}
                      </p>
                      @if (!subgroupsMode()) {
                        <div class="wizard-sim-line">
                          <ui-field label="Si compra" type="number" [(value)]="simRepeatQuantity" />
                          <span class="wizard-total-text">{{ simRepeatResult() }}</span>
                        </div>
                      }
                    }
                  </div>

                  <div class="wizard-tier-ladder">
                    @for (t of tiers(); track t.key; let i = $index) {
                      <button
                        type="button"
                        class="wizard-tier-step"
                        [class.selected]="i === selectedTier()"
                        (click)="selectedTier.set(i)"
                      >
                        <span class="wizard-tier-step-eyebrow">Tramo {{ t.tier }}</span>
                        <span class="wizard-tier-step-value">{{ tierThresholdShort(t) }}</span>
                        <span class="wizard-tier-step-hint">{{ tierBenefitSummary(t) }}</span>
                      </button>
                    }
                    @if (!subgroupsMode()) {
                      <button type="button" class="wizard-add-tier-ladder" (click)="addTier()">
                        + Agregar tramo
                      </button>
                    }
                  </div>
                }

                @if (currentTier(); as t) {
                  <div class="wizard-tier-editor">
                    @if (requiresPurchase()) {
                      <div class="wizard-tier-editor-head">
                        <h3>Tramo {{ t.tier }}</h3>
                        @if (!subgroupsMode()) {
                          <button uiButton variant="secondary" (click)="duplicateTier()">
                            Duplicar tramo
                          </button>
                        }
                      </div>
                      @if (subgroupsMode()) {
                        <div class="wizard-tier-editor-from">
                          <div class="wizard-tier-locked">
                            <span class="wizard-tier-locked-label">Desde 🔒</span>
                            <span class="wizard-tier-locked-value"
                              >{{ quantityText(subgroupsThresholdDisplay()) }} unidades</span
                            >
                          </div>
                          <span class="wizard-total-text wizard-side-muted"
                            >({{ subgroupsGainJoined() }})</span
                          >
                        </div>
                      } @else {
                        <div class="wizard-tier-editor-from">
                          @if (measureType() === 'AMOUNT') {
                            <ui-field
                              label="Desde"
                              type="number"
                              prefix="S/"
                              [(value)]="tierThresholdModel"
                            />
                          } @else {
                            <ui-field
                              label="Desde"
                              type="number"
                              [hasSuffix]="true"
                              [(value)]="tierThresholdModel"
                            >
                              <span fieldSuffix class="wizard-field-suffix">unidades</span>
                            </ui-field>
                          }
                          <span class="wizard-total-text"
                            >de compra en los productos que cuentan</span
                          >
                        </div>
                      }
                      @if (t.thresholdMismatch) {
                        <div class="wizard-save-error">Revisa el mínimo de este tramo.</div>
                      }
                      @if (tierValidationError(t, selectedTier())) {
                        <div class="wizard-save-error">
                          {{ tierValidationError(t, selectedTier()) }}
                        </div>
                      }
                    }

                    @if (allGroup(t); as ag) {
                      <div class="wizard-group-card">
                        <div class="wizard-group-head">
                          <ui-badge tone="success">Siempre</ui-badge>
                          <span>Recibe todo</span>
                          <span class="wizard-group-hint"
                            >se entregan todos los premios de este grupo</span
                          >
                        </div>
                        <div class="wizard-group-body">
                          @for (b of ag.benefits; track b.key) {
                            <div class="wizard-benefit-row">
                              <ng-container
                                *ngTemplateOutlet="benefitEditor; context: { $implicit: b }"
                              />
                            </div>
                          }
                        </div>
                      </div>
                    }

                    @for (cg of chooseGroups(t); track cg.key) {
                      <div class="wizard-group-card">
                        <div class="wizard-group-head">
                          <ui-badge tone="neutral"
                            >Elige {{ cg.chooseCount }} de {{ cg.benefits.length }}</ui-badge
                          >
                          <span>Premio a elegir</span>
                          <span class="wizard-group-hint">
                            El cliente elige
                            <input
                              type="number"
                              class="wizard-choose-count"
                              min="1"
                              [max]="cg.benefits.length"
                              [value]="cg.chooseCount"
                              (change)="setChooseCount(cg, $event)"
                            />
                            de {{ cg.benefits.length }}
                          </span>
                        </div>
                        <div class="wizard-group-body">
                          @for (b of cg.benefits; track b.key) {
                            <div class="wizard-benefit-row">
                              <ng-container
                                *ngTemplateOutlet="benefitEditor; context: { $implicit: b }"
                              />
                            </div>
                          }
                          <p class="wizard-group-note">
                            Lo elige el vendedor al tomar el pedido. Si no elige, lo resuelve
                            supervisión en Premios pendientes.
                          </p>
                          <button uiButton variant="ghost" (click)="addChoiceOption(cg)">
                            + Agregar opción
                          </button>
                        </div>
                      </div>
                    }

                    <div class="wizard-tier-actions">
                      <button uiButton variant="ghost" (click)="addPremio(t)">
                        + Agregar premio
                      </button>
                      @if (!combineTiers()) {
                        <button uiButton variant="ghost" (click)="addPremioAElegir(t)">
                          + Agregar premio a elegir
                        </button>
                      }
                    </div>

                    <div class="wizard-tier-phrase">
                      <strong>Así lo verá el vendedor</strong><br />
                      {{ tierPhrase(t) }}
                      @if (combineTiers() && isHighestTier(t)) {
                        <br />Además, lo que sobre se cuenta con los tramos menores.
                      }
                    </div>
                  </div>
                }
              </div>

              <div class="wizard-tramos-side">
                <div class="wizard-side-card">
                  <div class="wizard-side-eyebrow">Cómo se aplican los tramos</div>
                  @for (t of tiers(); track t.key) {
                    <div class="wizard-tier-pill">
                      <span class="wizard-tier-pill-label">Tramo {{ t.tier }}</span>
                      <span>{{ tierThresholdShort(t) }} · {{ tierBenefitSummary(t) }}</span>
                    </div>
                  }
                  @if (combineTiers() && combineTiersExampleText()) {
                    <p class="wizard-side-text">{{ combineTiersExampleText() }}</p>
                  }
                </div>
                <div class="wizard-side-card">
                  <div class="wizard-side-eyebrow">Antes de continuar</div>
                  <ul class="wizard-checklist">
                    <li>Cada tramo pide más que el anterior.</li>
                    <li>Cada tramo tiene al menos un premio.</li>
                    <li>El premio a elegir ofrece al menos dos opciones.</li>
                    <li>
                      Los mínimos están en
                      {{ measureType() === 'AMOUNT' ? 'soles' : 'unidades' }}, como pide el paso 2.
                    </li>
                    @if (combineTiers()) {
                      <li>Sumar tramos: sin descuento en % ni premios a elegir.</li>
                    }
                  </ul>
                </div>
              </div>
            </div>
          }
          @case (3) {
            <div class="wizard-audience-grid">
              <div class="wizard-audience-main">
                <section class="wizard-sec">
                  <promo-salesperson-picker
                    [channelNames]="selectedChannelNames()"
                    [eligible]="eligibleSalespeople()"
                    [loadError]="eligibleError()"
                    [others]="otherSellers()"
                    [error]="targetsError()"
                    [notice]="sellersNotice()"
                    [(mode)]="sellerMode"
                    [(selected)]="salespersonIds"
                    (retry)="retryEligible()"
                  />
                </section>
                <section class="wizard-sec">
                  <h3 class="wizard-sec-title">
                    <span class="material-icons" aria-hidden="true">groups</span>
                    ¿A qué clientes llega?
                  </h3>
                  @if (hasIncludeTarget()) {
                    <div class="wizard-audience-banner">
                      <strong>Llega solo a los clientes incluidos.</strong>
                    </div>
                  } @else {
                    <div class="wizard-audience-banner">
                      <strong>Llega a todos los clientes.</strong>
                      Si la promoción tiene canal, solo cuando el pedido lo toma un vendedor de ese
                      canal.
                    </div>
                  }
                  @if (!requiresPurchase() && errorSteps().includes(3)) {
                    <div class="wizard-save-error">
                      Incluye al menos un segmento o cliente: esta promoción se otorga por lista.
                    </div>
                  }
                  <div class="wizard-audience-toolbar">
                    <ui-typeahead
                      label="Agregar segmento o cliente — busca escribiendo el nombre"
                      placeholder="Ej. Bodegas Lima Norte"
                      [clearOnPick]="true"
                      [search]="audienceSearch"
                      (picked)="addAudience($event)"
                    />
                    <button
                      uiButton
                      variant="secondary"
                      *hasPermission="'segment.manage'"
                      (click)="openCreateSegmentFromFile()"
                    >
                      Crear segmento desde archivo
                    </button>
                  </div>
                  <p class="wizard-audience-hint">
                    Para muchos clientes, usa un segmento. Los clientes sueltos son para
                    excepciones.
                  </p>
                  <div class="wizard-audience-list">
                    @for (a of audience(); track a.kind + a.id) {
                      <div class="wizard-condition-row">
                        <div>
                          <div class="wizard-condition-name">{{ a.name }}</div>
                          <div class="wizard-condition-meta">
                            {{ a.kind === 'segment' ? 'Segmento' : 'Cliente' }}
                          </div>
                        </div>
                        <div class="wizard-condition-actions">
                          @if (a.kind === 'customer') {
                            <ui-field
                              label="Tope de cantidad"
                              type="number"
                              [value]="String(a.maxQuantity ?? '')"
                              (valueChange)="setAudienceMaxQuantity(a, $event)"
                            />
                          }
                          <button uiButton variant="secondary" (click)="toggleAudienceMode(a)">
                            {{ a.mode === 'INCLUDE' ? 'Incluir' : 'Excluir' }}
                          </button>
                          <button
                            uiButton
                            variant="icon"
                            title="Quitar"
                            (click)="removeAudience(a)"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                </section>
              </div>
              <div class="wizard-side-card wizard-reach-card">
                <div class="wizard-side-eyebrow">Alcance</div>
                @if (reachLoading() && !reach()) {
                  <div class="wizard-metric">…</div>
                } @else if (reach(); as r) {
                  <div class="wizard-metric">{{ r.reachedCustomers ?? 0 }}</div>
                  <div class="wizard-side-text wizard-side-muted">
                    {{ r.fromSegments ?? 0 }} por segmento ·
                    {{ r.fromDirectCustomers ?? 0 }} directos
                    @if (r.excluded) {
                      · {{ r.excluded }} excluidos
                    }
                  </div>
                }
                <div class="wizard-reach-rows">
                  <div class="wizard-reach-row">
                    <span>Vendedores</span><b>{{ sellersReachText() }}</b>
                  </div>
                  <div class="wizard-reach-row">
                    <span>Canales</span><b>{{ channelsLabelText(selectedChannelNames()) }}</b>
                  </div>
                  <div class="wizard-reach-row">
                    <span>Segmentos</span><b>{{ segmentsReachText() }}</b>
                  </div>
                </div>
                @if (sellerMode() === 'some' && chosenSalespeople().length) {
                  <div class="wizard-reach-chips">
                    @for (v of chosenSalespeople().slice(0, 6); track v.userId) {
                      <span class="wizard-reach-chip">
                        {{ salespersonShort(v) }}
                        <button
                          type="button"
                          [attr.aria-label]="'Quitar ' + salespersonShort(v)"
                          (click)="unpickSalesperson(v.userId)"
                        >
                          <span class="material-icons" aria-hidden="true">close</span>
                        </button>
                      </span>
                    }
                    @if (chosenSalespeople().length > 6) {
                      <span class="wizard-side-muted">+{{ chosenSalespeople().length - 6 }}</span>
                    }
                  </div>
                }
                <p class="wizard-reach-note">
                  <span class="material-icons" aria-hidden="true">sync</span>
                  Se recalcula al agregar o quitar.
                </p>
              </div>
            </div>
          }
          @case (4) {
            <div class="wizard-step5">
              <div class="wizard-how">
                <span class="material-icons" aria-hidden="true">auto_awesome</span>
                <div>
                  <p>{{ firstTierPhrase() }}</p>
                  @if (extraTiersCount() > 0) {
                    <p class="wizard-how-extra">
                      +{{ extraTiersCount() }} tramo{{ extraTiersCount() === 1 ? '' : 's' }} más
                    </p>
                  }
                </div>
              </div>

              <div class="wizard-step5-grid">
                <div class="wizard-step5-main">
                  <ui-card>
                    <div class="wizard-card-head">
                      <div>
                        <div class="wizard-card-eyebrow">Paso 2</div>
                        <h3 class="wizard-card-title">
                          Qué debe comprar
                          @if (conditionsAsViews().length) {
                            <ui-badge tone="neutral"
                              >{{ conditionsAsViews().length }} producto{{
                                conditionsAsViews().length === 1 ? '' : 's'
                              }}</ui-badge
                            >
                          }
                          @if (subgroupsMode()) {
                            <ui-badge tone="neutral">Por subgrupos</ui-badge>
                          }
                        </h3>
                      </div>
                      <button type="button" class="wizard-card-edit" (click)="goToStep(1)">
                        Editar
                      </button>
                    </div>
                    <app-promo-conditions-table
                      [conditions]="conditionsAsViews()"
                      [conditionGroups]="conditionGroupsAsViews()"
                      [promoType]="requiresPurchase() ? 'TIERED' : 'CUSTOMER_LIST'"
                    />
                    @if (requiresPurchase()) {
                      <p class="wizard-card-note">{{ measureModePhrase() }}.</p>
                    }
                  </ui-card>

                  <ui-card>
                    <div class="wizard-card-head">
                      <div>
                        <div class="wizard-card-eyebrow">Paso 3</div>
                        <h3 class="wizard-card-title">
                          Tramos y premios
                          @if (tiers().length) {
                            <ui-badge tone="neutral"
                              >{{ tiers().length }} tramo{{
                                tiers().length === 1 ? '' : 's'
                              }}</ui-badge
                            >
                          }
                        </h3>
                      </div>
                      <button type="button" class="wizard-card-edit" (click)="goToStep(2)">
                        Editar
                      </button>
                    </div>
                    <app-promo-tiers-table
                      [tiers]="tiersAsViews()"
                      [measureType]="measureType()"
                      [promoType]="requiresPurchase() ? 'TIERED' : 'CUSTOMER_LIST'"
                    />
                  </ui-card>

                  <ui-card>
                    <div class="wizard-card-head">
                      <div>
                        <div class="wizard-card-eyebrow">Paso 4</div>
                        <h3 class="wizard-card-title">A quiénes llega</h3>
                      </div>
                      <button type="button" class="wizard-card-edit" (click)="goToStep(3)">
                        Editar
                      </button>
                    </div>
                    <app-promo-targets-block
                      [segments]="segmentsAsViews()"
                      [customers]="customersAsViews()"
                      [salesChannelNames]="selectedChannelNames()"
                      [salespeople]="chosenSalespeople()"
                      salespeopleView="summary"
                    />
                  </ui-card>
                </div>

                <div class="wizard-step5-side">
                  <ui-card>
                    <div class="wizard-card-head">
                      <div>
                        <div class="wizard-card-eyebrow">Paso 1</div>
                        <h3 class="wizard-card-title">Datos generales</h3>
                      </div>
                      <button type="button" class="wizard-card-edit" (click)="goToStep(0)">
                        Editar
                      </button>
                    </div>
                    <app-promo-config-list [rows]="datosGeneralesRows()" />
                  </ui-card>

                  <ui-card title="Antes de activar">
                    <p class="wizard-activate-text">
                      Simula un pedido para confirmar que la promoción se aplica como esperas antes
                      de encenderla.
                    </p>
                    @if (subgroupsMode()) {
                      <p class="wizard-activate-text">{{ subgroupsSimSuggestionText() }}</p>
                    } @else if (combineTiers()) {
                      <p class="wizard-activate-text">
                        Pruebe con una cantidad que pase el tramo más alto{{
                          combineTiersSimSuggestion()
                            ? ' (por ejemplo, ' + combineTiersSimSuggestion() + ')'
                            : ''
                        }}
                        para ver la suma.
                      </p>
                    }
                    @if (requiredConditionsCount() > 0) {
                      <p class="wizard-activate-text">
                        Pruebe un pedido sin el producto obligatorio: no debe ganar.
                      </p>
                    }
                    <button
                      uiButton
                      variant="secondary"
                      *hasPermission="'order.manage'"
                      (click)="goSimulate()"
                    >
                      Simular pedido
                    </button>
                  </ui-card>
                </div>
              </div>
            </div>
          }
        }
      </div>

      @if (step() === 4 && saveError()) {
        <ui-alert class="wizard-close-error" tone="danger">{{ saveError() }}</ui-alert>
      }
      <div class="wizard-footer">
        <div class="wizard-footer-start">
          <button uiButton variant="ghost" [disabled]="!!closing()" (click)="cancel()">
            Cancelar
          </button>
          <button uiButton variant="secondary" [disabled]="step() === 0" (click)="prevStep()">
            Atrás
          </button>
        </div>
        <div class="wizard-footer-hint">{{ stepHint() }}</div>
        @if (step() < 4) {
          <button
            uiButton
            variant="primary"
            [disabled]="step() === 3 && (sellersBlocked() || targetsSaving())"
            [loading]="step() === 3 && targetsSaving()"
            (click)="nextStep()"
          >
            Continuar
          </button>
        } @else {
          <div class="wizard-footer-actions">
            <button
              uiButton
              variant="secondary"
              [disabled]="!!closing()"
              [loading]="closing() === 'off'"
              (click)="saveOff()"
            >
              {{ closing() === 'off' ? 'Guardando…' : 'Guardar apagada' }}
            </button>
            <button
              uiButton
              variant="primary"
              *hasPermission="'promo.approve'"
              [disabled]="!!closing()"
              [loading]="closing() === 'on'"
              (click)="activatePromo()"
            >
              {{ closing() === 'on' ? 'Guardando…' : 'Activar promoción' }}
            </button>
          </div>
        }
      </div>
    </section>

    <ng-template #benefitEditor let-b>
      <div class="wizard-benefit-editor">
        <ui-field
          label="Tipo de premio"
          type="select"
          [options]="benefitTypeOptionsAvailable()"
          [(value)]="b.benefitType"
        />
        @if (b.benefitType === 'FREE_PRODUCT') {
          <div class="wizard-benefit-catalog-toggle">
            <button
              type="button"
              uiButton
              [variant]="b.catalog ? 'secondary' : 'ghost'"
              (click)="b.catalog = true"
            >
              Del catálogo
            </button>
            <button
              type="button"
              uiButton
              [variant]="!b.catalog ? 'secondary' : 'ghost'"
              (click)="b.catalog = false"
            >
              Material promocional
            </button>
          </div>
          @if (b.catalog) {
            <ui-typeahead
              label="Producto"
              [clearOnPick]="false"
              [search]="scopeProductSearch"
              [selected]="benefitProductSelected(b)"
              (picked)="setBenefitProduct(b, $event)"
            />
          } @else {
            <ui-field
              label="Nombre del material"
              [value]="b.label || ''"
              (valueChange)="b.label = $event"
            />
          }
          <ui-field
            label="Cantidad"
            type="number"
            [value]="String(b.quantity ?? 1)"
            (valueChange)="b.quantity = numberOr(1, $event)"
          />
        } @else if (b.benefitType === 'DISCOUNT_AMOUNT') {
          <ui-field
            label="Monto (S/)"
            type="number"
            [value]="String(b.discountAmount ?? '')"
            (valueChange)="b.discountAmount = numberOr(0, $event)"
          />
        } @else {
          <ui-field
            label="Porcentaje (%)"
            type="number"
            [value]="String(b.discountPercent ?? '')"
            (valueChange)="b.discountPercent = numberOr(0, $event)"
          />
        }
        <button uiButton variant="icon" title="Quitar" (click)="removeBenefit(b)">✕</button>
        <p class="wizard-benefit-help">{{ benefitHelpText(b) }}</p>
      </div>
    </ng-template>
  `,
  styles: [
    `
      .wizard-page {
        width: 100%;
        box-sizing: border-box;
      }
      .wizard-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 24px;
        padding: 22px var(--sp-8) 18px;
      }
      .wizard-eyebrow {
        font-size: var(--fs-label);
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      h1 {
        font: var(--fw-display) var(--fs-display) / var(--lh-display) var(--font-sans);
        margin: 2px 0 0;
        color: var(--ink);
      }
      .wizard-saved-badge {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: none;
        padding: var(--sp-2) var(--sp-3);
        border-radius: var(--radius-pill);
        border: 1px solid color-mix(in srgb, var(--status-ok) 40%, var(--hairline));
        background: color-mix(in srgb, var(--status-ok) 10%, transparent);
        font-size: var(--fs-meta);
        font-weight: 700;
        color: var(--ink);
      }
      .wizard-saved-badge .material-icons {
        font-size: 16px;
        color: var(--status-ok);
      }
      .wizard-body {
        padding: var(--sp-8);
        width: 100%;
        box-sizing: border-box;
      }
      h2 {
        font-size: 24px;
        margin: 0 0 4px;
        color: var(--ink);
      }
      .wizard-lede {
        color: var(--ink-muted);
        max-width: 620px;
        font-size: 14px;
      }
      .wizard-step1-grid {
        display: grid;
        grid-template-columns: 1.2fr 1fr;
        gap: 40px;
      }
      .wizard-col {
        display: grid;
        gap: 18px;
      }
      .wizard-2col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 18px;
      }
      .wizard-2col-wide {
        display: grid;
        grid-template-columns: 1fr 320px;
        gap: 32px;
        align-items: start;
      }
      .wizard-channel-group {
        display: grid;
        gap: 8px;
      }
      .wizard-channel-label {
        font-size: 13px;
        font-weight: 700;
        color: var(--ink);
      }
      .wizard-channel-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .wizard-channel-chip {
        appearance: none;
        cursor: pointer;
        border: 2px solid var(--divider);
        background: var(--surface);
        color: var(--ink-muted);
        font-weight: 700;
        font-size: 13px;
        padding: 7px 14px;
        border-radius: var(--radius-pill);
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .wizard-channel-chip .material-icons {
        font-size: 16px;
      }
      .wizard-channel-chip.on {
        border-color: var(--accent);
        background: var(--accent);
        color: var(--on-accent);
      }
      .wizard-channel-hint {
        margin: 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .wizard-toggle-card {
        border: 1px solid var(--divider);
        padding: 18px;
      }
      .wizard-hr {
        border: 0;
        border-top: var(--border-hair);
        margin: 16px 0;
      }
      .wizard-toggle-text {
        font-size: 14px;
        margin: 0 0 10px;
        color: var(--ink);
      }
      .wizard-toggle-text-muted {
        color: var(--ink-muted);
        margin: 0;
      }
      .wizard-mode-cards {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin: 20px 0 28px;
      }
      .wizard-mode-card {
        text-align: left;
        border: 1px solid var(--divider);
        background: var(--bg);
        padding: 16px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .wizard-mode-card.selected {
        border: 2px solid var(--accent);
      }
      .wizard-mode-card-disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
      .wizard-mode-eyebrow {
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .wizard-mode-title {
        font-weight: 800;
        font-size: 18px;
      }
      .wizard-mode-body {
        font-size: 14px;
        color: var(--ink-muted);
        line-height: 1.5;
      }
      /* La barra roja del mockup es el borde izquierdo; los hijos (rótulo,
         lista y bloque «=») se apilan, no van en fila. */
      .wizard-condition-block {
        margin-top: 22px;
        border-left: 3px solid var(--accent);
        padding-left: 16px;
      }
      .wizard-condition-eyebrow {
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--accent-ink);
        font-weight: 800;
        margin-bottom: 10px;
      }
      .wizard-condition-list {
        display: grid;
        gap: 2px;
      }
      .wizard-condition-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 12px 14px;
        background: var(--faint);
        border: 1px solid var(--hairline);
        min-height: 56px;
      }
      .wizard-condition-name {
        font-weight: 800;
      }
      .wizard-condition-meta {
        font-size: 12px;
        color: var(--ink-muted);
      }
      .wizard-condition-actions {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .wizard-condition-required {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
      }
      .wizard-condition-required ui-field {
        width: 150px;
      }
      .wizard-sum-mode-title {
        font-size: 13px;
        font-weight: 700;
        color: var(--ink);
        margin: 0 0 10px;
      }
      .wizard-subgroups-layout {
        display: grid;
        grid-template-columns: 1fr 300px;
        gap: 32px;
        align-items: start;
      }
      .wizard-subgroups-main {
        display: grid;
        gap: 22px;
        min-width: 0;
      }
      .wizard-subgroup-card {
        border: 1px solid var(--divider);
        border-left: 3px solid var(--accent);
        padding: 18px;
      }
      .wizard-subgroup-head {
        display: flex;
        align-items: flex-end;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: 16px;
      }
      .wizard-subgroup-title {
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--accent-ink);
        font-weight: 800;
        flex: none;
        align-self: center;
      }
      .wizard-subgroup-head ui-field:nth-of-type(1) {
        flex: 1 1 220px;
      }
      .wizard-subgroup-head ui-field:nth-of-type(2) {
        width: 150px;
        flex: none;
      }
      .wizard-subgroups-side {
        position: sticky;
        top: var(--sp-6);
      }
      .wizard-subgroups-tip {
        margin-top: 16px;
        border-left: 3px solid var(--hairline);
        padding-left: 12px;
      }
      .wizard-footer-start {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
      }
      .wizard-close-error {
        display: block;
        margin-top: var(--sp-4);
      }
      .wizard-duplicate-error {
        margin: 8px 0 0;
        font-size: 12px;
        font-weight: 700;
        color: var(--status-danger);
      }
      .wizard-condition-help-error {
        color: var(--status-danger);
        font-weight: 700;
      }
      .wizard-tier-locked {
        display: flex;
        align-items: baseline;
        gap: 10px;
      }
      .wizard-tier-locked-label {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink);
      }
      .wizard-tier-locked-value {
        font-size: 22px;
        font-weight: 800;
        color: var(--ink);
      }
      .wizard-condition-help {
        margin: 10px 0 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .wizard-total-text {
        font-size: 15px;
      }
      .wizard-q-block {
        margin-bottom: 32px;
      }
      .wizard-q-title {
        font-size: var(--fs-h2);
        font-weight: var(--fw-h2);
        margin: 0 0 4px;
        color: var(--ink);
      }
      .wizard-products-today-list {
        list-style: none;
        margin: 10px 0 0;
        padding: 0;
        display: grid;
        gap: 6px;
        font-size: 13px;
      }
      .wizard-field-suffix {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        font-size: var(--fs-dense);
        font-weight: 700;
        color: var(--ink-muted);
        pointer-events: none;
      }
      .wizard-ambito-hint {
        margin-top: 16px;
        font-size: 13px;
        color: var(--ink-muted);
        border-left: 3px solid var(--hairline);
        padding-left: 12px;
      }
      .wizard-side-card {
        border: 1px solid var(--divider);
        padding: 18px;
      }
      .wizard-side-eyebrow {
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .wizard-side-text {
        font-size: 14px;
        margin: 10px 0 0;
        line-height: 1.5;
      }
      .wizard-side-muted {
        color: var(--ink-muted);
      }
      .wizard-metric {
        font-size: 44px;
        font-weight: 800;
        line-height: 1.05;
        margin: 6px 0 2px;
        font-variant-numeric: var(--tnum);
      }
      .wizard-tier-ladder {
        display: flex;
        align-items: stretch;
        gap: 0;
        margin: 24px 0 28px;
        border: 1px solid var(--hairline);
      }
      .wizard-tier-step {
        text-align: left;
        border: 0;
        border-right: 1px solid var(--hairline);
        background: var(--bg);
        padding: 14px 18px;
        cursor: pointer;
        min-width: 130px;
      }
      .wizard-tier-step.selected {
        background: var(--faint);
        box-shadow: inset 0 -3px 0 var(--accent);
      }
      .wizard-tier-step-eyebrow {
        display: block;
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-muted);
      }
      .wizard-tier-step-value {
        display: block;
        font-size: 26px;
        font-weight: 800;
        margin-top: 2px;
      }
      .wizard-tier-step-hint {
        display: block;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .wizard-add-tier-ladder {
        flex: none;
        align-self: stretch;
        border: 0;
        border-left: 1px dashed var(--hairline);
        background: var(--faint);
        padding: 14px 18px;
        font-size: 13px;
        font-weight: 700;
        color: var(--accent-ink);
        cursor: pointer;
        white-space: nowrap;
      }
      .wizard-measure-strip {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--sp-3);
        padding: var(--sp-3) var(--sp-4);
        background: var(--surface-sunk);
        border: 1px solid var(--hairline);
        font-size: var(--fs-dense);
        color: var(--ink);
        margin-top: var(--sp-4);
        flex-wrap: wrap;
      }
      .wizard-tramos-grid {
        display: grid;
        grid-template-columns: 1fr 300px;
        gap: 32px;
        align-items: start;
      }
      .wizard-tramos-main {
        min-width: 0;
      }
      .wizard-tramos-side {
        display: grid;
        gap: var(--sp-5);
        position: sticky;
        top: var(--sp-6);
      }
      .wizard-tier-pill {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: var(--sp-2) 0;
        border-bottom: 1px solid var(--hairline);
        font-size: 13px;
        color: var(--ink-muted);
      }
      .wizard-tier-pill:last-child {
        border-bottom: 0;
      }
      .wizard-tier-pill-label {
        font-weight: 800;
        color: var(--ink);
      }
      .wizard-checklist {
        margin: 10px 0 0;
        padding: 0 0 0 18px;
        font-size: 13px;
        color: var(--ink-muted);
        display: grid;
        gap: 6px;
      }
      .wizard-tier-editor {
        border: 2px solid var(--divider);
        padding: 22px;
      }
      .wizard-tier-editor-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
        flex-wrap: wrap;
      }
      .wizard-tier-editor-head h3 {
        margin: 0;
        font-size: var(--fs-h2);
        font-weight: var(--fw-h2);
        color: var(--ink);
      }
      .wizard-tier-editor-from {
        display: flex;
        align-items: flex-end;
        gap: 14px;
        margin-top: 14px;
      }
      .wizard-group-card {
        border: 1px solid var(--divider);
        margin-top: 22px;
      }
      .wizard-group-head {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 16px;
        border-bottom: 1px solid var(--hairline);
        background: var(--faint);
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }
      .wizard-group-hint {
        text-transform: none;
        font-weight: 400;
        font-size: 12px;
        color: var(--ink-muted);
        letter-spacing: normal;
      }
      .wizard-choose-count {
        width: 40px;
        text-align: center;
        font-family: var(--font-sans);
        font-size: 12px;
        font-weight: 800;
        border: 1px solid var(--divider);
        border-radius: var(--radius-control, 0);
        background: var(--surface-sunk);
        color: var(--ink);
      }
      .wizard-group-body {
        padding: 14px 16px;
        display: grid;
        gap: 10px;
      }
      .wizard-group-note {
        margin: 4px 0 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .wizard-benefit-row {
        border: 1px solid var(--hairline);
        padding: 12px 14px;
      }
      .wizard-benefit-editor {
        display: grid;
        grid-template-columns: 1fr 1fr auto;
        gap: 10px;
        align-items: end;
      }
      .wizard-benefit-catalog-toggle {
        display: flex;
        gap: 6px;
        grid-column: 1 / -1;
      }
      .wizard-benefit-help {
        grid-column: 1 / -1;
        margin: 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .wizard-tier-actions {
        display: flex;
        gap: var(--sp-3);
        margin-top: 18px;
      }
      .wizard-tier-phrase {
        margin-top: 18px;
        padding: 14px 16px;
        background: var(--faint);
        border-left: 3px solid var(--accent);
        font-size: 15px;
      }
      .wizard-audience-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 300px;
        gap: 24px;
        align-items: start;
      }
      /* md 107 §3.2: secciones del paso 4 y tarjeta Alcance fija. */
      .wizard-audience-main {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
        min-width: 0;
      }
      .wizard-sec {
        padding: 18px 20px;
        border: 1px solid var(--hairline);
        border-radius: var(--radius-card);
        background: var(--surface);
      }
      .wizard-sec-title {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 4px;
        font-size: 16px;
        font-weight: 600;
        color: var(--ink);
      }
      .wizard-sec-title .material-icons {
        font-size: 20px;
        color: var(--accent-ink);
      }
      .wizard-reach-card {
        position: sticky;
        top: 16px;
      }
      .wizard-reach-rows {
        margin-top: 14px;
      }
      .wizard-reach-row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 0;
        border-top: 1px solid var(--hairline);
        font-size: 13px;
        color: var(--ink-muted);
      }
      .wizard-reach-row b {
        color: var(--ink);
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        text-align: right;
      }
      .wizard-reach-chips {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-top: 10px;
      }
      .wizard-reach-chip {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        height: 26px;
        padding: 0 4px 0 9px;
        border-radius: var(--radius-pill);
        background: var(--accent-wash);
        color: var(--accent-ink);
        font-size: 12px;
        font-weight: 600;
      }
      .wizard-reach-chip button {
        display: inline-grid;
        place-items: center;
        width: 20px;
        height: 20px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: none;
        color: inherit;
        cursor: pointer;
      }
      .wizard-reach-chip button:focus-visible {
        outline: var(--border-focus);
      }
      .wizard-reach-chip .material-icons {
        font-size: 14px;
      }
      .wizard-reach-note {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 12px 0 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .wizard-reach-note .material-icons {
        font-size: 16px;
      }
      @container content (max-width: 1100px) {
        .wizard-audience-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        .wizard-reach-card {
          position: static;
        }
      }
      .wizard-audience-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px 18px;
        border: 2px solid var(--divider);
        margin: 16px 0 24px;
        font-size: 15px;
      }
      .wizard-audience-toolbar {
        display: flex;
        align-items: flex-end;
        gap: 12px;
      }
      .wizard-audience-toolbar ui-typeahead {
        flex: 1;
      }
      .wizard-audience-hint {
        margin: 8px 0 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .wizard-audience-list {
        display: grid;
        gap: 2px;
        margin-top: 20px;
      }
      .wizard-condition-actions ui-field {
        width: 130px;
      }
      .wizard-step5 {
        display: grid;
        gap: var(--sp-5);
      }
      .wizard-how {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-3);
        padding: var(--sp-4);
        border-radius: var(--radius-card);
        border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--hairline));
        background: color-mix(in srgb, var(--accent) 8%, transparent);
      }
      .wizard-how .material-icons {
        color: var(--accent-ink);
        font-size: 20px;
      }
      .wizard-how p {
        margin: 0;
        font-size: var(--fs-body);
        line-height: 1.5;
        color: var(--ink);
      }
      .wizard-how .wizard-how-extra {
        margin-top: 4px;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .wizard-step5-grid {
        display: grid;
        grid-template-columns: 1fr 360px;
        gap: var(--sp-6);
        align-items: start;
      }
      .wizard-step5-main {
        display: grid;
        gap: var(--sp-5);
        min-width: 0;
      }
      .wizard-step5-side {
        display: grid;
        gap: var(--sp-5);
        position: sticky;
        top: var(--sp-6);
      }
      .wizard-card-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--sp-3);
        flex-wrap: wrap;
        margin-bottom: var(--sp-4);
      }
      .wizard-card-eyebrow {
        font-size: var(--fs-label);
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
        margin-bottom: 2px;
      }
      .wizard-card-title {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        font-size: var(--fs-h2);
        font-weight: var(--fw-h2);
        color: var(--ink);
        margin: 0;
      }
      .wizard-card-note {
        margin: var(--sp-3) 0 0;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .wizard-card-edit {
        flex: none;
        background: none;
        border: none;
        padding: 0;
        font-size: var(--fs-meta);
        font-weight: 700;
        color: var(--accent-ink);
        cursor: pointer;
      }
      .wizard-card-edit:hover {
        text-decoration: underline;
      }
      .wizard-activate-text {
        margin: 0 0 var(--sp-4);
        font-size: var(--fs-dense);
        color: var(--ink-muted);
      }

      @media (max-width: 900px) {
        .wizard-step5-grid {
          grid-template-columns: 1fr;
        }
        .wizard-step5-side {
          position: static;
        }
      }
      .wizard-save-error {
        margin-top: 14px;
        color: var(--accent-ink);
        font-size: 13px;
      }
      .wizard-save-error-top {
        margin-top: 0;
        margin-bottom: 20px;
      }
      .wizard-sim-line {
        display: grid;
        grid-template-columns: 1fr 96px;
        gap: 10px;
        align-items: end;
        margin-top: 10px;
      }
      .wizard-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        border-top: var(--border-rule);
        padding: 16px var(--sp-8);
        position: sticky;
        bottom: 0;
        background: var(--bg);
      }
      .wizard-footer-hint {
        font-size: 13px;
        color: var(--ink-muted);
      }
      .wizard-footer-actions {
        display: flex;
        gap: 10px;
      }

      @media (max-width: 900px) {
        .wizard-step1-grid,
        .wizard-2col-wide,
        .wizard-audience-grid,
        .wizard-tramos-grid,
        .wizard-subgroups-layout {
          grid-template-columns: 1fr;
        }
        .wizard-tramos-side,
        .wizard-subgroups-side {
          position: static;
        }
      }

      @media (max-width: 767px) {
        .wizard-head,
        .wizard-body,
        .wizard-footer {
          padding-left: var(--sp-4);
          padding-right: var(--sp-4);
        }
        .wizard-2col,
        .wizard-mode-cards,
        .wizard-benefit-editor,
        .wizard-sim-line {
          grid-template-columns: 1fr;
        }
        /* La escalera envuelve en vez de desplazarse de lado (regla 4). */
        .wizard-tier-ladder {
          flex-wrap: wrap;
        }
        .wizard-tier-step {
          flex: 1 0 auto;
          min-width: 108px;
        }
        .wizard-add-tier-ladder {
          flex: 1 0 100%;
          border-left: 0;
          border-top: 1px solid var(--hairline);
        }
        .wizard-tier-editor-from {
          flex-wrap: wrap;
        }
        .wizard-tier-actions {
          flex-wrap: wrap;
        }
        .wizard-footer-hint {
          display: none;
        }
        .wizard-footer-actions {
          flex-wrap: wrap;
          justify-content: flex-end;
        }
      }
    `,
  ],
})
export class PromoWizardPage {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private promoSvc = inject(PromoService);
  private lookupSvc = inject(LookupService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);

  protected stepDefs: UiWizardStep[] = [
    { label: 'Datos generales' },
    { label: 'Qué debe comprar' },
    { label: 'Tramos y premios' },
    { label: 'A quiénes llega' },
    { label: 'Resumen y simulación' },
  ];
  protected step = signal(0);
  protected visited = signal<number[]>([0]);
  protected errorSteps = signal<number[]>([]);

  // Paso 1
  protected code = signal('');
  protected name = signal('');
  protected description = signal('');
  /** `[]` = todos los canales — doc 98, parte 1.1. */
  protected selectedChannelIds = signal<number[]>([]);
  protected priority = signal('100');
  protected priorityOptions: UiFieldOption[] = PRIORITY_OPTIONS;
  protected startDate = signal('');
  protected endDate = signal('');
  protected maxApplicationsPerCustomer = signal('');
  protected stackable = signal(true);
  /** Solo se usa al crear/duplicar — doc 49, sección 8.2: editar no cambia `featured`. */
  protected featured = signal(false);
  protected channelOptions = signal<UiFieldOption[]>([]);

  // Paso 2
  protected requiresPurchase = signal(true); // No → CUSTOMER_LIST
  protected mode = signal<'surtido' | 'ambito'>('surtido');
  protected conditions = signal<ConditionDraft[]>([]);
  // — Subgrupos de compra — doc 90 —
  protected subgroupsMode = signal(false);
  protected conditionGroups = signal<ConditionGroupDraft[]>([]);
  /** Mensaje "Ya está en el Subgrupo N" al elegir una línea repetida (sección 3.4). */
  protected duplicateLineError = signal<{ groupKey: number; message: string } | null>(null);
  protected ambitoSelected = signal<UiLookupItem | null>(null);
  protected ambitoProducts = signal<LookupItem[] | null>(null);
  protected ambitoProductsExpanded = signal(false);
  protected ambitoIsFamily = computed(() => this.ambitoSelected()?.extraInfo === 'Familia');
  /** Sin valor por defecto en una promoción nueva — doc 47, sección 6.2: el usuario elige. */
  protected measureType = signal<'QUANTITY' | 'AMOUNT' | ''>('');

  // Paso 3
  protected repeats = signal(false);
  protected maxRepeatsPerOrder = signal('');
  protected combineTiers = signal(false); // doc 57, sección 6.1 — "Sumar tramos"
  protected simRepeatQuantity = signal('30');
  protected tiers = signal<TierDraft[]>([emptyTier(1)]);
  protected selectedTier = signal(0);
  protected benefitTypeOptions: UiFieldOption[] = [
    { value: 'FREE_PRODUCT', label: 'Producto gratis' },
    { value: 'DISCOUNT_AMOUNT', label: 'Descuento en soles' },
    { value: 'DISCOUNT_PERCENT', label: 'Descuento en %' },
  ];

  // Paso 4
  protected audience = signal<AudienceDraft[]>([]);
  protected reach = signal<{
    reachedCustomers?: number;
    fromSegments?: number;
    fromDirectCustomers?: number;
    excluded?: number;
    salespeople?: number;
    allSalespeople?: boolean;
  } | null>(null);
  protected reachLoading = signal(false);

  // Paso 5
  protected draftId = signal<number | null>(null);
  protected savedAt = signal<Date | null>(null);
  protected savingDraft = signal(false);
  protected activating = signal(false);
  protected saveError = signal('');
  /** Nombre repetido con otra promoción — se revisa contra el servidor antes de guardar. */
  protected nameError = signal('');

  protected editingId = signal<number | null>(null);
  /**
   * Vendedores elegidos (md 107 §4.2). `PUT /targets` reemplaza todo: al
   * editar o duplicar se conservan los que trae el detalle. El selector del
   * paso 4 llega en la Fase 4.
   */
  protected salespersonIds = signal<number[]>([]);
  /** "Todos los vendedores del canal" o "Solo algunos" (md 107 §7.2). */
  protected sellerMode = signal<SalespersonMode>('all');
  /** Vendedores elegibles de los canales del paso 1; `null` = cargando. */
  protected eligibleSalespeople = signal<SalespersonTarget[] | null>(null);
  protected eligibleError = signal(false);
  private eligibleTick = signal(0);
  /** Todos los vendedores (sin canal): para contar los de otros canales. */
  private allSalespeople = signal<SalespersonTarget[]>([]);
  /** Todo vendedor visto (detalle y listas): nombres de los que se quitan solos. */
  private knownSalespeople = new Map<number, SalespersonTarget>();
  protected sellersNotice = signal('');
  /** `detail` del 409 de `PUT /targets` (§4.3), dentro de la sección. */
  protected targetsError = signal('');
  protected targetsSaving = signal(false);
  protected otherSellers = computed(() =>
    this.selectedChannelIds().length
      ? otherChannels(this.allSalespeople(), this.eligibleSalespeople() ?? [])
      : { count: 0, channels: [] },
  );
  /** Los ids que viajan a `/targets`: `[]` con "Todos". */
  protected effectiveSalespersonIds = computed(() =>
    this.sellerMode() === 'all' ? [] : this.salespersonIds(),
  );
  /** Elegidos como objetos, en el orden de la lista (chips, resumen). */
  protected chosenSalespeople = computed(() => {
    this.eligibleSalespeople();
    return this.effectiveSalespersonIds()
      .map((id) => this.knownSalespeople.get(id))
      .filter((v): v is SalespersonTarget => !!v);
  });
  protected salespersonShort = salespersonShort;
  protected sellersBlocked = computed(
    () => this.sellerMode() === 'some' && this.salespersonIds().length === 0,
  );
  /** Estado de la promoción al abrirla para editar (texto del toast). */
  private loadedActive = signal(false);
  /** Botón del paso 5 que se está guardando: deshabilita los dos (§5). */
  protected closing = signal<'off' | 'on' | null>(null);
  /** Lo último guardado o cargado; distinto de la foto actual = cambios sin guardar. */
  private cleanSnapshot = '';

  protected scopeSearch = (q: string) => this.combinedScopeSearch(q);
  protected brandFamilySearch = (q: string) => this.combinedBrandFamilySearch(q);
  protected scopeProductSearch = (q: string) =>
    this.lookupSvc.products(q).pipe(map((items) => this.toLookup(items)));
  protected audienceSearch = (q: string) => this.combinedAudienceSearch(q);

  protected String = String;
  protected channelsLabelText = channelsLabelText;
  protected quantityText = quantityText;

  constructor() {
    this.lookupSvc.salesChannels().subscribe((items) => {
      // "Ninguno" (id 0) no es un canal de venta — doc 98, parte 1.1: nunca
      // se ofrece en promociones. "Todos los canales" es el chip aparte,
      // no una entrada de este catálogo.
      this.channelOptions.set(
        items.filter((i) => i.id !== 0).map((i) => ({ value: String(i.id), label: i.name ?? '' })),
      );
    });

    effect(() => {
      this.name();
      this.nameError.set('');
    });

    effect(() => {
      const brand = this.ambitoSelected();
      this.ambitoProductsExpanded.set(false);
      this.ambitoProducts.set(null);
      // El lookup de productos solo filtra por marca (no por familia) — para
      // una familia se muestra el nombre elegido, sin lista (ver plantilla).
      if (this.mode() === 'ambito' && brand && brand.name && brand.extraInfo !== 'Familia') {
        this.lookupSvc.products('', { brandId: brand.id, limit: 50 }).subscribe((items) => {
          this.ambitoProducts.set(items);
        });
      }
    });

    // Alcance sin guardar (md 107 §7.2): 400 ms después de cambiar vendedores,
    // segmentos o clientes.
    toObservable(computed(() => this.buildTargetsCommand()))
      .pipe(
        debounceTime(400),
        switchMap((cmd) => {
          this.reachLoading.set(true);
          return this.promoSvc.previewTargets(cmd).pipe(catchError(() => of(null)));
        }),
      )
      .subscribe((r) => {
        this.reach.set(r);
        this.reachLoading.set(false);
      });

    // Vendedores elegibles: se vuelven a pedir si cambian los canales del paso 1.
    this.promoSvc
      .eligibleSalespeople()
      .pipe(catchError(() => of([] as SalespersonTarget[])))
      .subscribe((all) => {
        this.remember(all);
        this.allSalespeople.set(all);
      });
    toObservable(computed(() => ({ ids: this.selectedChannelIds(), tick: this.eligibleTick() })))
      .pipe(
        switchMap(({ ids }) => {
          this.eligibleSalespeople.set(null);
          this.eligibleError.set(false);
          return this.promoSvc.eligibleSalespeople(ids).pipe(catchError(() => of(null)));
        }),
      )
      .subscribe((list) => {
        if (!list) {
          this.eligibleError.set(true);
          return;
        }
        this.remember(list);
        this.eligibleSalespeople.set(list);
        this.reconcileSellers();
      });

    const editId = this.route.snapshot.paramMap.get('id');
    const duplicateFrom = this.route.snapshot.queryParamMap.get('duplicateFrom');
    const jumpToStep = this.route.snapshot.queryParamMap.get('step');
    if (editId) {
      this.editingId.set(Number(editId));
      this.loadInto(Number(editId), true, jumpToStep === '5');
    } else if (duplicateFrom) {
      this.loadInto(Number(duplicateFrom), false);
      this.code.set(slugCode('PROMO'));
    } else {
      // Autogenerado y fijo mientras no se edite una promoción existente —
      // no se recalcula con cada tecla del nombre (sección 8.2 del doc).
      this.code.set(slugCode('PROMO'));
    }
    this.markClean();
  }

  private toLookup(items: LookupItem[]): UiLookupItem[] {
    return items.map((i) => ({
      id: i.id!,
      code: i.code,
      name: i.name ?? '',
      extraInfo: i.extraInfo,
    }));
  }

  private combinedScopeSearch(q: string): Observable<UiLookupItem[]> {
    return forkJoin([
      this.lookupSvc.products(q, { limit: 6 }).pipe(catchError(() => of([]))),
      this.lookupSvc.families(q, { limit: 6 }).pipe(catchError(() => of([]))),
      this.lookupSvc.brands(q, { limit: 6 }).pipe(catchError(() => of([]))),
    ]).pipe(
      map(([products, families, brands]) => [
        ...products.map((i) => this.tag(i, 'PRODUCT')),
        ...families.map((i) => this.tag(i, 'FAMILY')),
        ...brands.map((i) => this.tag(i, 'BRAND')),
      ]),
    );
  }

  private combinedBrandFamilySearch(q: string): Observable<UiLookupItem[]> {
    return forkJoin([
      this.lookupSvc.brands(q, { limit: 8 }).pipe(catchError(() => of([]))),
      this.lookupSvc.families(q, { limit: 8 }).pipe(catchError(() => of([]))),
    ]).pipe(
      map(([brands, families]) => [
        ...brands.map((i) => this.tag(i, 'BRAND')),
        ...families.map((i) => this.tag(i, 'FAMILY')),
      ]),
    );
  }

  private combinedAudienceSearch(q: string): Observable<UiLookupItem[]> {
    return forkJoin([
      this.lookupSvc.segments(q, { limit: 8 }).pipe(catchError(() => of([]))),
      this.lookupSvc.customers(q, { limit: 8 }).pipe(catchError(() => of([]))),
    ]).pipe(
      map(([segments, customers]) => [
        ...segments.map((i) => this.tag(i, 'segment' as never, 'Segmento')),
        ...customers.map((i) => this.tag(i, 'customer' as never, 'Cliente')),
      ]),
    );
  }

  private tag(
    i: LookupItem,
    kind: 'PRODUCT' | 'FAMILY' | 'BRAND' | 'segment' | 'customer',
    label?: string,
  ): UiLookupItem {
    return {
      id: i.id!,
      code: i.code,
      name: i.name ?? '',
      extraInfo: label ?? this.scopeLabel(kind as 'PRODUCT' | 'FAMILY' | 'BRAND'),
      recent: i.recent,
    };
  }

  protected scopeLabel(scope: 'PRODUCT' | 'FAMILY' | 'BRAND'): string {
    return { PRODUCT: 'Producto', FAMILY: 'Familia', BRAND: 'Marca' }[scope];
  }

  protected addCondition(item: UiLookupItem) {
    const scope = (
      item.extraInfo === 'Marca' ? 'BRAND' : item.extraInfo === 'Familia' ? 'FAMILY' : 'PRODUCT'
    ) as 'PRODUCT' | 'FAMILY' | 'BRAND';
    if (this.conditions().some((c) => c.name === item.name && c.scope === scope)) return;
    const draft: ConditionDraft = { scope, name: item.name };
    if (scope === 'PRODUCT') {
      draft.productId = item.id;
      draft.code = item.code ?? undefined;
    }
    if (scope === 'FAMILY') draft.familyId = item.id;
    if (scope === 'BRAND') draft.brandId = item.id;
    this.conditions.update((list) => [...list, draft]);
  }

  protected removeCondition(c: ConditionDraft) {
    this.conditions.update((list) => list.filter((x) => x !== c));
  }

  /** "Obligatorio" por línea — doc 57, sección 5.2: nace con cantidad mínima 1. */
  protected setRequired(c: ConditionDraft, required: boolean) {
    c.required = required;
    c.minQuantity = required ? (c.minQuantity ?? 1) : undefined;
    this.conditions.update((list) => [...list]);
  }

  protected setMinQuantity(c: ConditionDraft, raw: string) {
    c.minQuantity = this.numberOr(1, raw);
    this.conditions.update((list) => [...list]);
  }

  protected requiredFieldError(c: ConditionDraft): string {
    if (!this.errorSteps().includes(1)) return '';
    if (c.required && (!c.minQuantity || c.minQuantity <= 0)) {
      return 'Indique la cantidad mínima, mayor a cero';
    }
    // doc 90, sección 3.4: obligatorio mayor que el mínimo de su subgrupo.
    if (c.required && c.minQuantity && this.subgroupsMode()) {
      const group = this.groupOf(c);
      if (group?.minQuantity != null && c.minQuantity > group.minQuantity) {
        return `No puede pedir más que el mínimo del subgrupo (${quantityText(group.minQuantity)}).`;
      }
    }
    return '';
  }

  protected allConditionsRequired(): boolean {
    return this.conditions().length > 0 && this.conditions().every((c) => !!c.required);
  }

  // — Subgrupos de compra — doc 90. `ConditionDraft.groupKey` referencia la
  // identidad estable del subgrupo (`ConditionGroupDraft.key`), no su
  // posición: así mover/quitar/reordenar subgrupos nunca exige remapear las
  // líneas. La numeración 1..n que ve el usuario y la que se envía al
  // guardar sale siempre de la posición actual en `conditionGroups()`.

  protected groupPosition(g: ConditionGroupDraft): number {
    return this.conditionGroups().indexOf(g) + 1;
  }

  protected groupDisplayName(g: ConditionGroupDraft): string {
    return subgroupName({ groupNumber: this.groupPosition(g), name: g.name });
  }

  protected groupOf(c: ConditionDraft): ConditionGroupDraft | undefined {
    return this.conditionGroups().find((g) => g.key === c.groupKey);
  }

  protected groupLines(g: ConditionGroupDraft): ConditionDraft[] {
    return this.conditions().filter((c) => c.groupKey === g.key);
  }

  /** "Todo junto" ⇄ "Por subgrupos" — doc 90, sección 3.2. */
  protected setSubgroupsMode(on: boolean) {
    if (on === this.subgroupsMode()) return;
    if (on) {
      const existing = this.conditions();
      if (existing.length > 0) {
        const g1 = emptySubgroup();
        const g2 = emptySubgroup();
        this.conditions.set(existing.map((c) => ({ ...c, groupKey: g1.key })));
        this.conditionGroups.set([g1, g2]);
        this.toast.info(
          'Tus productos quedaron en el Subgrupo 1. Arma el Subgrupo 2 con los demás.',
        );
      } else {
        this.conditionGroups.set([emptySubgroup(), emptySubgroup()]);
      }
      this.subgroupsMode.set(true);
      this.measureType.set('QUANTITY');
      this.combineTiers.set(false);
      if (this.tiers().length > 1) this.tiers.set([this.tiers()[0]]);
      return;
    }
    const groupCount = this.conditionGroups().length;
    const lineCount = this.conditions().length;
    this.dialog
      .confirm({
        title: 'Volver a "Todo junto"',
        message: `Se juntarán los ${lineCount} producto${lineCount === 1 ? '' : 's'} en una sola lista y se perderán los mínimos de ${groupCount === 1 ? 'su subgrupo' : 'cada subgrupo'}. ¿Continuar?`,
        confirmLabel: 'Continuar',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.conditions.update((list) => list.map((c) => ({ ...c, groupKey: undefined })));
        this.conditionGroups.set([]);
        this.subgroupsMode.set(false);
        this.duplicateLineError.set(null);
      });
  }

  protected addSubgroup() {
    this.conditionGroups.update((list) => [...list, emptySubgroup()]);
  }

  protected removeSubgroup(g: ConditionGroupDraft) {
    const lines = this.groupLines(g);
    const doRemove = () => {
      this.conditionGroups.update((list) => list.filter((x) => x !== g));
      this.conditions.update((list) => list.filter((c) => c.groupKey !== g.key));
      this.duplicateLineError.set(null);
    };
    if (lines.length === 0) {
      doRemove();
      return;
    }
    this.dialog
      .confirm({
        title: 'Quitar subgrupo',
        message: `¿Quitar el subgrupo ${this.groupDisplayName(g)} y sus ${lines.length} producto${lines.length === 1 ? '' : 's'}?`,
        confirmLabel: 'Quitar',
        destructive: true,
      })
      .subscribe((confirmed) => {
        if (confirmed) doRemove();
      });
  }

  protected moveSubgroupUp(g: ConditionGroupDraft) {
    this.conditionGroups.update((list) => {
      const i = list.indexOf(g);
      if (i <= 0) return list;
      const copy = [...list];
      [copy[i - 1], copy[i]] = [copy[i], copy[i - 1]];
      return copy;
    });
  }

  protected moveSubgroupDown(g: ConditionGroupDraft) {
    this.conditionGroups.update((list) => {
      const i = list.indexOf(g);
      if (i < 0 || i >= list.length - 1) return list;
      const copy = [...list];
      [copy[i + 1], copy[i]] = [copy[i], copy[i + 1]];
      return copy;
    });
  }

  protected setGroupName(g: ConditionGroupDraft, raw: string) {
    g.name = raw.slice(0, 60);
    this.conditionGroups.update((list) => [...list]);
  }

  protected setGroupMinQuantity(g: ConditionGroupDraft, raw: string) {
    g.minQuantity = raw === '' ? null : this.numberOr(g.minQuantity ?? 0, raw);
    this.conditionGroups.update((list) => [...list]);
  }

  protected groupMinQuantityError(g: ConditionGroupDraft): string {
    if (!this.errorSteps().includes(1)) return '';
    return !g.minQuantity || g.minQuantity <= 0 ? 'Indica el mínimo, mayor a cero.' : '';
  }

  protected groupNameError(g: ConditionGroupDraft): string {
    if (!this.errorSteps().includes(1)) return '';
    return g.name.length > 60 ? 'Hasta 60 caracteres.' : '';
  }

  protected groupEmptyError(g: ConditionGroupDraft): string {
    if (!this.errorSteps().includes(1)) return '';
    return this.groupLines(g).length === 0
      ? 'Agrega al menos un producto, familia o marca a este subgrupo.'
      : '';
  }

  /** Banner de la cabecera del paso 2 — doc 90, sección 3.4 (solo lo que no se ve en el campo). */
  protected subgroupsStepBannerError(): string {
    if (!this.errorSteps().includes(1) || !this.subgroupsMode()) return '';
    if (this.conditionGroups().length < 2) {
      return 'Con subgrupos se necesitan al menos dos. Con uno solo, usa una línea obligatoria.';
    }
    return '';
  }

  protected addConditionToGroup(item: UiLookupItem, g: ConditionGroupDraft) {
    this.duplicateLineError.set(null);
    const scope = (
      item.extraInfo === 'Marca' ? 'BRAND' : item.extraInfo === 'Familia' ? 'FAMILY' : 'PRODUCT'
    ) as 'PRODUCT' | 'FAMILY' | 'BRAND';
    const existing = this.conditions().find((c) => c.name === item.name && c.scope === scope);
    if (existing) {
      const existingGroup = this.groupOf(existing);
      const label = existingGroup ? this.groupDisplayName(existingGroup) : '';
      this.duplicateLineError.set({ groupKey: g.key, message: `Ya está en el ${label}.` });
      return;
    }
    const draft: ConditionDraft = { scope, name: item.name, groupKey: g.key };
    if (scope === 'PRODUCT') {
      draft.productId = item.id;
      draft.code = item.code ?? undefined;
    }
    if (scope === 'FAMILY') draft.familyId = item.id;
    if (scope === 'BRAND') draft.brandId = item.id;
    this.conditions.update((list) => [...list, draft]);
  }

  protected moveConditionToGroup(c: ConditionDraft, g: ConditionGroupDraft) {
    c.groupKey = g.key;
    this.duplicateLineError.set(null);
    this.conditions.update((list) => [...list]);
  }

  /** Subgrupos de `c` para el menú "Mover a →" — todos menos el suyo propio. */
  protected otherGroups(c: ConditionDraft): ConditionGroupDraft[] {
    return this.conditionGroups().filter((g) => g.key !== c.groupKey);
  }

  /** "6 de Doffi 1 kg" por subgrupo, para el recuadro "Para ganar" (sección 3.3). */
  protected subgroupsGainLines = computed(() =>
    this.conditionGroups()
      .filter((g) => g.minQuantity != null)
      .map((g, i) => ({
        key: g.key,
        text: subgroupGainLineText({
          groupNumber: this.groupPosition(g),
          name: g.name,
          minQuantity: g.minQuantity!,
        }),
        isFirst: i === 0,
      })),
  );

  protected subgroupsThresholdDisplay = computed(() =>
    subgroupsThresholdSum(
      this.conditionGroups()
        .filter((g) => g.minQuantity != null)
        .map((g) => ({
          groupNumber: this.groupPosition(g),
          name: g.name,
          minQuantity: g.minQuantity!,
        })),
    ),
  );

  protected subgroupsGainJoined = computed(() =>
    subgroupsGainJoinedText(
      this.conditionGroups()
        .filter((g) => g.minQuantity != null)
        .map((g) => ({
          groupNumber: this.groupPosition(g),
          name: g.name,
          minQuantity: g.minQuantity!,
        })),
    ),
  );

  protected setAmbito(item: UiLookupItem) {
    this.ambitoSelected.set(item);
  }

  /** Los subgrupos (doc 90) solo existen en modo "surtido" — se limpian al pasar a "ambito". */
  protected setMode(mode: 'surtido' | 'ambito') {
    if (mode === 'ambito' && this.subgroupsMode()) {
      this.subgroupsMode.set(false);
      this.conditionGroups.set([]);
      this.conditions.update((list) => list.map((c) => ({ ...c, groupKey: undefined })));
      this.duplicateLineError.set(null);
    }
    this.mode.set(mode);
  }

  protected addAudience(item: UiLookupItem) {
    const kind = item.extraInfo === 'Cliente' ? 'customer' : 'segment';
    if (this.audience().some((a) => a.id === item.id && a.kind === kind)) return;
    this.audience.update((list) => [
      ...list,
      { kind, id: item.id, name: item.name, mode: 'INCLUDE' },
    ]);
  }

  protected removeAudience(a: AudienceDraft) {
    this.audience.update((list) => list.filter((x) => x !== a));
  }

  protected toggleAudienceMode(a: AudienceDraft) {
    a.mode = a.mode === 'INCLUDE' ? 'EXCLUDE' : 'INCLUDE';
    this.audience.update((list) => [...list]);
  }

  protected currentTier(): TierDraft | null {
    return this.tiers()[this.selectedTier()] ?? null;
  }

  /** "Qué cuenta" en forma de condiciones genéricas, para las frases de texto. */
  protected effectiveConditionsForText(): {
    scope: 'PRODUCT' | 'FAMILY' | 'BRAND';
    productCode?: string;
    productName?: string;
    familyName?: string;
    brandName?: string;
  }[] {
    if (!this.requiresPurchase()) return [];
    if (this.mode() === 'ambito' && this.ambitoSelected()) {
      const sel = this.ambitoSelected()!;
      return sel.extraInfo === 'Familia'
        ? [{ scope: 'FAMILY', familyName: sel.name }]
        : [{ scope: 'BRAND', brandName: sel.name }];
    }
    return this.conditions().map((c) => ({
      scope: c.scope,
      productCode: c.code,
      productName: c.name,
      familyName: c.scope === 'FAMILY' ? c.name : undefined,
      brandName: c.scope === 'BRAND' ? c.name : undefined,
    }));
  }

  protected whatCountsPhrase(): string {
    if (this.subgroupsMode()) {
      const n = this.conditionGroups().length;
      return `${n} subgrupo${n === 1 ? '' : 's'} de productos`;
    }
    return whatCountsText(
      this.effectiveConditionsForText(),
      this.requiresPurchase() ? 'TIERED' : 'CUSTOMER_LIST',
    );
  }

  protected measureModePhrase(): string {
    if (this.subgroupsMode()) {
      return 'Cada subgrupo debe llegar a su mínimo, en cualquier mezcla de sus productos. Con 10 de Doffi 1 kg y 2 de Doffi 4 kg no se gana, aunque sumen 12';
    }
    return measureModeText(
      this.measureType() || 'QUANTITY',
      this.effectiveConditionsForText(),
      'TIERED',
    );
  }

  /**
   * Cambiar cómo se cuenta con tramos ya cargados borra sus mínimos — doc
   * 47, sección 6.2 — porque un mismo número significa algo distinto en
   * soles que en unidades.
   */
  protected selectMeasureType(value: 'QUANTITY' | 'AMOUNT') {
    if (value === 'AMOUNT' && this.subgroupsMode()) return; // doc 90: subgrupos siempre en unidades
    if (this.measureType() === value) return;
    const hasThresholds = this.tiers().some((t) => t.threshold != null);
    if (!hasThresholds) {
      this.measureType.set(value);
      return;
    }
    this.dialog
      .confirm({
        title: 'Cambiar cómo se cuenta',
        message:
          'Los tramos se miden distinto: se borrarán los mínimos de los tramos. Los premios se conservan. ¿Continuar?',
        confirmLabel: 'Continuar',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.measureType.set(value);
        this.tiers.update((list) =>
          list.map((t) => ({ ...t, threshold: null, thresholdMismatch: false })),
        );
      });
  }

  protected repeatsError(): string {
    if (this.errorSteps().includes(2) && this.repeats() && !this.maxRepeatsPerOrder()) {
      return 'Obligatorio cuando la promoción se repite.';
    }
    return '';
  }

  protected hasIncludeTarget(): boolean {
    return this.audience().some((a) => a.mode === 'INCLUDE');
  }

  protected setAudienceMaxQuantity(a: AudienceDraft, raw: string) {
    a.maxQuantity = raw ? this.numberOr(0, raw) : undefined;
    this.audience.update((list) => [...list]);
  }

  protected openCreateSegmentFromFile() {
    this.dialog
      .open<ImportMembersDialog, unknown, ImportMembersDialogResult>(ImportMembersDialog, {
        width: '560px',
      })
      .afterClosed()
      .subscribe((res) => {
        if (res?.segment) {
          this.audience.update((list) => [
            ...list,
            {
              kind: 'segment' as const,
              id: res.segment!.segmentId,
              name: res.segment!.name,
              mode: 'INCLUDE' as const,
            },
          ]);
        }
      });
  }

  protected get tierThresholdModel() {
    const t = this.currentTier();
    return t?.threshold != null ? String(t.threshold) : '';
  }
  protected set tierThresholdModel(v: string) {
    const t = this.currentTier();
    if (!t) return;
    t.threshold = v === '' ? null : this.numberOr(t.threshold ?? 0, v);
    t.thresholdMismatch = false;
    this.resortTiers();
  }

  /** "S/ 190.00" · "10" — valor corto para la escalera de tramos y el panel lateral. */
  protected tierThresholdShort(t: TierDraft): string {
    if (this.subgroupsMode()) return quantityText(this.subgroupsThresholdDisplay());
    if (t.threshold == null) return '—';
    return this.measureType() === 'AMOUNT' ? formatSoles(t.threshold) : quantityText(t.threshold);
  }

  protected allGroup(t: TierDraft): BenefitGroupDraft | undefined {
    return t.benefitGroups.find((g) => g.selectionMode === 'ALL');
  }

  protected chooseGroups(t: TierDraft): BenefitGroupDraft[] {
    return t.benefitGroups.filter((g) => g.selectionMode === 'CHOOSE');
  }

  private nextGroupNumber(t: TierDraft): number {
    return Math.max(0, ...t.benefitGroups.map((g) => g.benefitGroup)) + 1;
  }

  /** "+ Agregar premio" — doc 47, sección 6.3: agrega al grupo "Recibe todo", creándolo si hace falta. */
  protected addPremio(t: TierDraft) {
    let group = this.allGroup(t);
    if (!group) {
      group = {
        key: groupKeySeq++,
        benefitGroup: this.nextGroupNumber(t),
        selectionMode: 'ALL',
        chooseCount: 1,
        benefits: [],
      };
      t.benefitGroups = [group, ...t.benefitGroups];
    }
    group.benefits.push(emptyBenefit());
    this.tiers.update((list) => [...list]);
  }

  /** "+ Agregar premio a elegir" — crea un grupo nuevo con dos opciones vacías. */
  protected addPremioAElegir(t: TierDraft) {
    const group: BenefitGroupDraft = {
      key: groupKeySeq++,
      benefitGroup: this.nextGroupNumber(t),
      selectionMode: 'CHOOSE',
      chooseCount: 1,
      benefits: [emptyBenefit(), emptyBenefit()],
    };
    t.benefitGroups = [...t.benefitGroups, group];
    this.tiers.update((list) => [...list]);
  }

  /** "+ Agregar opción" dentro de un grupo "Elige" ya existente. */
  protected addChoiceOption(g: BenefitGroupDraft) {
    g.benefits.push(emptyBenefit());
    this.tiers.update((list) => [...list]);
  }

  protected setChooseCount(g: BenefitGroupDraft, ev: Event) {
    const raw = Number((ev.target as HTMLInputElement).value);
    g.chooseCount = Math.min(
      Math.max(1, Number.isFinite(raw) ? raw : 1),
      Math.max(1, g.benefits.length),
    );
    this.tiers.update((list) => [...list]);
  }

  protected removeBenefit(b: BenefitDraft) {
    // Un grupo sin premios desaparece — doc 47, sección 6.3.
    for (const t of this.tiers()) {
      for (const g of t.benefitGroups) {
        g.benefits = g.benefits.filter((x) => x !== b);
      }
      t.benefitGroups = t.benefitGroups.filter((g) => g.benefits.length > 0);
    }
    this.tiers.update((list) => [...list]);
  }

  protected benefitHelpText(b: BenefitDraft): string {
    if (b.benefitType === 'FREE_PRODUCT') {
      return 'Se agrega como bonificación. Si no hay stock, queda pendiente de stock.';
    }
    if (b.benefitType === 'DISCOUNT_PERCENT') {
      return this.requiresPurchase()
        ? 'Se descuenta de cada producto que cuenta, no del pedido completo.'
        : 'Se descuenta de todo el pedido.';
    }
    return this.requiresPurchase()
      ? 'Se reparte entre los productos que cuentan, según lo que vale cada uno.'
      : 'Se reparte entre todos los productos del pedido.';
  }

  protected benefitProductSelected(b: BenefitDraft): UiLookupItem | null {
    return b.productId ? { id: b.productId, code: b.productCode, name: b.productName ?? '' } : null;
  }
  protected setBenefitProduct(b: BenefitDraft, item: UiLookupItem) {
    b.productId = item.id;
    b.productCode = item.code ?? undefined;
    b.productName = item.name;
    this.tiers.update((list) => [...list]);
  }

  protected numberOr(fallback: number, raw: string): number {
    const n = Number(raw);
    return Number.isFinite(n) && raw !== '' ? n : fallback;
  }

  /** Reordena por umbral ascendente y renumera 1..n — doc 47, sección 8.2 regla 3. */
  private resortTiers() {
    const current = this.currentTier();
    const sorted = [...this.tiers()].sort(
      (a, b) => (a.threshold ?? Infinity) - (b.threshold ?? Infinity),
    );
    this.tiers.set(sorted.map((t, i) => ({ ...t, tier: i + 1 })));
    if (current) {
      const idx = this.tiers().findIndex((t) => t.key === current.key);
      if (idx >= 0) this.selectedTier.set(idx);
    }
  }

  protected addTier() {
    if (this.subgroupsMode()) return; // doc 90, sección 4: un solo tramo con subgrupos
    this.tiers.update((list) => [...list, emptyTier(list.length + 1)]);
    this.selectedTier.set(this.tiers().length - 1);
  }

  protected duplicateTier() {
    if (this.subgroupsMode()) return;
    const t = this.currentTier();
    if (!t) return;
    const clone: TierDraft = {
      key: tierKeySeq++,
      tier: 0,
      threshold: null,
      benefitGroups: t.benefitGroups.map((g) => ({
        ...g,
        key: groupKeySeq++,
        benefits: g.benefits.map((b) => ({ ...b, key: benefitKeySeq++ })),
      })),
    };
    this.tiers.update((list) => [...list, clone]);
    this.selectedTier.set(this.tiers().length - 1);
  }

  /** Mensaje de validación del tramo (sección 6.3) — vacío si el tramo está bien armado. */
  protected tierValidationError(t: TierDraft, index: number): string {
    // Con subgrupos el "desde" lo calcula el backend (suma de mínimos) — doc
    // 90, sección 2.2: nunca se valida ni se edita acá.
    if (this.requiresPurchase() && !this.subgroupsMode()) {
      if (t.threshold == null) return 'Indica desde cuánto se gana este tramo.';
      if (t.threshold <= 0) return 'El mínimo debe ser mayor a cero.';
      const prev = this.tiers()[index - 1];
      if (prev && prev.threshold != null && t.threshold <= prev.threshold) {
        return `El tramo ${t.tier} debe pedir más que el tramo ${prev.tier} (${this.tierThresholdShort(prev)}).`;
      }
    }
    if (!t.benefitGroups.some((g) => g.benefits.length > 0)) {
      return 'Agrega al menos un premio a este tramo.';
    }
    for (const g of t.benefitGroups) {
      if (g.selectionMode === 'CHOOSE' && g.benefits.length < 2) {
        return 'Un premio a elegir necesita al menos dos opciones.';
      }
      if (g.selectionMode === 'CHOOSE' && g.chooseCount > g.benefits.length) {
        return 'No puede pedir elegir más premios de los que ofrece.';
      }
    }
    for (const g of t.benefitGroups) {
      for (const b of g.benefits) {
        if (!this.benefitComplete(b)) return this.incompleteBenefitMessage(b);
      }
    }
    if (this.repeats() && !this.maxRepeatsPerOrder()) return 'Indica el tope de veces por pedido.';
    return '';
  }

  private benefitComplete(b: BenefitDraft): boolean {
    if (b.benefitType === 'FREE_PRODUCT') {
      return (b.catalog ? !!b.productId : !!b.label) && !!b.quantity && b.quantity > 0;
    }
    if (b.benefitType === 'DISCOUNT_AMOUNT') return !!b.discountAmount && b.discountAmount > 0;
    return !!b.discountPercent && b.discountPercent > 0 && b.discountPercent <= 100;
  }

  private incompleteBenefitMessage(b: BenefitDraft): string {
    if (b.benefitType === 'FREE_PRODUCT') return 'Elige el producto y la cantidad.';
    if (b.benefitType === 'DISCOUNT_AMOUNT') return 'Indica el monto del descuento.';
    return 'Indica el porcentaje (de 0.01 a 100).';
  }

  protected tierBenefitSummary(t: TierDraft): string {
    const all = t.benefitGroups.filter((g) => g.selectionMode === 'ALL').flatMap((g) => g.benefits);
    const choose = t.benefitGroups
      .filter((g) => g.selectionMode === 'CHOOSE')
      .flatMap((g) => g.benefits);
    const parts: string[] = [];
    if (choose.length) parts.push(`Elige 1 de ${choose.length}`);
    if (all.length) parts.push(this.benefitLabel(all[0]));
    return parts.join(' + ') || 'Sin premios todavía';
  }

  /** Único lugar que arma este texto (sección 10): nunca concatena un valor que puede ser `undefined`. */
  protected benefitLabel(b: BenefitDraft): string {
    return benefitText({
      benefitType: b.benefitType,
      quantity: b.quantity,
      productCode: b.catalog ? b.productCode : undefined,
      productName: b.catalog ? b.productName : undefined,
      label: !b.catalog ? b.label : undefined,
      discountAmount: b.discountAmount,
      discountPercent: b.discountPercent,
    });
  }

  /** Frase del tramo en vivo, al pie de su editor — doc 47, sección 5.4 y 6.3; doc 57, sección 6.4. */
  protected tierPhrase(t: TierDraft): string {
    if (this.subgroupsMode()) {
      return subgroupsTierPhraseText({
        groups: this.conditionGroups()
          .filter((g) => g.minQuantity != null)
          .map((g) => ({
            groupNumber: this.groupPosition(g),
            name: g.name,
            minQuantity: g.minQuantity!,
          })),
        benefits: t.benefitGroups.flatMap((g) => g.benefits),
      });
    }
    return tierPhraseText({
      promoType: this.requiresPurchase() ? 'TIERED' : 'CUSTOMER_LIST',
      measureType: this.measureType() || 'QUANTITY',
      fromQuantity: this.measureType() === 'QUANTITY' ? t.threshold : null,
      fromAmount: this.measureType() === 'AMOUNT' ? t.threshold : null,
      conditions: this.effectiveConditionsForText(),
      benefits: t.benefitGroups.flatMap((g) => g.benefits),
      requiredConditions: this.requiredConditionsForText(),
    });
  }

  /** Condiciones obligatorias con su mínimo, para las frases de 6.4 — solo aplica al surtido. */
  protected requiredConditionsForText(): {
    minQuantity: number;
    condition: {
      scope: 'PRODUCT' | 'FAMILY' | 'BRAND';
      productCode?: string;
      productName?: string;
      familyName?: string;
      brandName?: string;
    };
  }[] {
    if (this.mode() !== 'surtido') return [];
    return this.conditions()
      .filter((c) => c.required && c.minQuantity)
      .map((c) => ({
        minQuantity: c.minQuantity!,
        condition: {
          scope: c.scope,
          productCode: c.code,
          productName: c.name,
          familyName: c.scope === 'FAMILY' ? c.name : undefined,
          brandName: c.scope === 'BRAND' ? c.name : undefined,
        },
      }));
  }

  protected requiredConditionsCount(): number {
    return this.conditions().filter((c) => c.required).length;
  }

  protected isHighestTier(t: TierDraft): boolean {
    return t.tier === this.tiers().length;
  }

  /** Banner "Así funciona" del paso 5 — doc 47, sección 6.4; doc 57, sección 7: + "Los tramos se suman." */
  protected firstTierPhrase(): string {
    const t1 = this.tiers()[0];
    if (!t1) return '';
    const base = this.tierPhrase(t1);
    return this.combineTiers() ? `${base} Los tramos se suman.` : base;
  }

  protected extraTiersCount(): number {
    return Math.max(0, this.tiers().length - 1);
  }

  protected vigenciaSummary(): string {
    if (!this.startDate() && !this.endDate()) return 'Sin fecha de inicio';
    return `${dateText(this.startDate())} – ${dateText(this.endDate())}`;
  }

  /** Nombres en el mismo orden que `channelOptions()` — doc 98, parte 1.3. */
  protected selectedChannelNames(): string[] {
    const ids = this.selectedChannelIds();
    return this.channelOptions()
      .filter((o) => ids.includes(Number(o.value)))
      .map((o) => o.label);
  }

  protected isChannelSelected(value: string): boolean {
    return this.selectedChannelIds().includes(Number(value));
  }

  protected selectAllChannels() {
    this.selectedChannelIds.set([]);
  }

  /** Marcar desmarca "Todos"; marcar los 3 colapsa en "Todos"; desmarcar el último vuelve a "Todos". */
  protected toggleChannel(value: string) {
    const id = Number(value);
    const current = this.selectedChannelIds();
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    this.selectedChannelIds.set(next.length >= this.channelOptions().length ? [] : next);
  }

  protected channelHintText(): string {
    return this.selectedChannelIds().length === 0
      ? 'Llega a todos los vendedores.'
      : 'Llega a los pedidos de los canales marcados.';
  }

  // — Resumen estructurado del paso 5 (sección 8.5): mismas reglas de texto
  // que el detalle (domain/promo-texts.ts), armadas con el estado local.
  protected priorityLabel(): string {
    return priorityText(Number(this.priority()));
  }

  protected repeatsSummary(): string {
    return repeatsText(
      this.repeats(),
      this.maxRepeatsPerOrder() ? this.numberOr(1, this.maxRepeatsPerOrder()) : null,
    );
  }

  protected maxApplicationsSummary(): string {
    return applicationsPerCustomerText(
      this.maxApplicationsPerCustomer() ? Number(this.maxApplicationsPerCustomer()) : null,
    );
  }

  // — Adaptadores del borrador local a las formas ConditionView/TierView/
  // SegmentTargetView/CustomerTargetView: el paso 5 reusa las mismas piezas
  // compartidas que el detalle (doc 45, sección 1), no vuelve a dibujar las
  // tablas a mano.
  protected conditionsAsViews = computed((): ConditionView[] => {
    if (this.mode() === 'ambito' && this.ambitoSelected()) {
      const sel = this.ambitoSelected()!;
      const isFamily = sel.extraInfo === 'Familia';
      return [
        {
          lineNumber: 1,
          scope: isFamily ? 'FAMILY' : 'BRAND',
          scopeName: isFamily ? 'Familia' : 'Marca',
          familyId: isFamily ? sel.id : undefined,
          familyName: isFamily ? sel.name : undefined,
          brandId: !isFamily ? sel.id : undefined,
          brandName: !isFamily ? sel.name : undefined,
          required: false,
          minQuantity: null,
          requiredText: null,
        },
      ];
    }
    return this.conditions().map((c, i) => {
      const group = this.groupOf(c);
      return {
        lineNumber: i + 1,
        scope: c.scope,
        scopeName: this.scopeLabel(c.scope),
        productId: c.productId,
        productName: c.scope === 'PRODUCT' ? c.name : undefined,
        productCode: c.code,
        familyId: c.familyId,
        familyName: c.scope === 'FAMILY' ? c.name : undefined,
        brandId: c.brandId,
        brandName: c.scope === 'BRAND' ? c.name : undefined,
        required: !!c.required,
        minQuantity: c.required ? (c.minQuantity ?? null) : null,
        requiredText: c.required && c.minQuantity ? requiredConditionText(c.minQuantity) : null,
        groupNumber: group ? this.groupPosition(group) : null,
        groupName: group?.name || null,
      };
    });
  });

  /** Doc 90, sección 5: `ConditionGroupView.text` tal cual, para el resumen del paso 5. */
  protected conditionGroupsAsViews = computed((): ConditionGroupView[] =>
    this.conditionGroups().map((g) => {
      const groupNumber = this.groupPosition(g);
      const minQuantity = g.minQuantity ?? 0;
      return {
        groupNumber,
        name: g.name || null,
        minQuantity,
        lineCount: this.groupLines(g).length,
        text: `${subgroupName({ groupNumber, name: g.name })}: al menos ${quantityText(minQuantity)} unidad${minQuantity === 1 ? '' : 'es'}`,
      };
    }),
  );

  protected tiersAsViews = computed((): TierView[] =>
    this.tiers().map((t) => ({
      tier: t.tier,
      fromQuantity:
        this.requiresPurchase() && this.measureType() === 'QUANTITY'
          ? (t.threshold ?? undefined)
          : undefined,
      fromAmount:
        this.requiresPurchase() && this.measureType() === 'AMOUNT'
          ? (t.threshold ?? undefined)
          : undefined,
      benefitGroups: t.benefitGroups
        .filter((g) => g.benefits.length > 0)
        .map((g) => ({
          benefitGroup: g.benefitGroup,
          selectionMode: g.selectionMode,
          chooseCount: g.chooseCount,
          benefits: g.benefits.map((b, i) => ({
            benefitLine: i + 1,
            benefitType: b.benefitType,
            benefitTypeName: this.benefitTypeOptions.find((o) => o.value === b.benefitType)?.label,
            productId: b.productId,
            productName: b.catalog ? b.productName : undefined,
            productCode: b.catalog ? b.productCode : undefined,
            quantity: b.quantity,
            discountAmount: b.discountAmount,
            discountPercent: b.discountPercent,
            label: !b.catalog ? b.label : undefined,
          })),
        })),
    })),
  );

  protected segmentsAsViews = computed((): SegmentTargetView[] =>
    this.audience()
      .filter((a) => a.kind === 'segment')
      .map((a) => ({ segmentId: a.id, segmentName: a.name, mode: a.mode })),
  );

  protected customersAsViews = computed((): CustomerTargetView[] =>
    this.audience()
      .filter((a) => a.kind === 'customer')
      .map((a) => ({
        customerId: a.id,
        customerName: a.name,
        mode: a.mode,
        maxQuantity: a.maxQuantity,
      })),
  );

  protected datosGeneralesRows(): PromoConfigRow[] {
    return [
      { label: 'Código', value: this.code() },
      {
        label: 'Tipo',
        value: this.requiresPurchase() ? 'Por compra (tramos)' : 'Por lista de clientes',
      },
      ...(this.requiresPurchase()
        ? [
            {
              label: 'Se cuenta por',
              value: this.measureType() === 'AMOUNT' ? 'Importe (S/)' : 'Unidades',
            },
          ]
        : []),
      { label: 'Canal', value: channelsLabelText(this.selectedChannelNames()) },
      { label: 'Vigencia', value: this.vigenciaSummary() },
      { label: 'Prioridad', value: this.priorityLabel() },
      { label: 'Destacada en la app', value: this.featured() ? 'Sí' : 'No' },
      { label: 'Se combina con otras', value: this.stackable() ? 'Sí' : 'No' },
      { label: 'Se repite por múltiplos', value: this.repeatsSummary() },
      ...(this.requiresPurchase()
        ? [{ label: 'Sumar tramos', value: this.combineTiers() ? 'Sí' : 'No' }]
        : []),
      { label: 'Veces por cliente', value: this.maxApplicationsSummary() },
    ];
  }

  /** Doc 47, sección 6.4: el pie refleja el estado real del guardado, no un texto fijo. */
  protected stepHint(): string {
    if (this.step() === 4) {
      if (this.savingDraft()) return 'Guardando…';
      if (this.saveError()) return 'No se pudo guardar.';
      return 'Todo guardado · lista para activar';
    }
    return [
      'Guarda los datos generales de la campaña.',
      'Define qué compra cuenta para esta promoción.',
      'Arma los tramos y sus premios.',
      'Elige a quién llega la promoción.',
    ][this.step()];
  }

  protected fieldError(field: string): string {
    if (this.step() !== 0) return '';
    if (field === 'name') {
      if (this.nameError()) return this.nameError();
      if (this.errorSteps().includes(0) && !this.name().trim()) {
        return 'Escribe un nombre para la promoción.';
      }
    }
    return '';
  }

  protected dateRangeError(): string {
    if (this.startDate() && this.endDate() && this.endDate() < this.startDate()) {
      return 'No puede ser anterior a "Desde".';
    }
    return '';
  }

  /** Tramo alcanzado con una compra de `quantity`: el más alto cuyo umbral no la supera. */
  private reachedTier(quantity: number): TierDraft | null {
    const eligible = this.tiers()
      .filter((t) => t.threshold != null && t.threshold <= quantity)
      .sort((a, b) => (b.threshold ?? 0) - (a.threshold ?? 0));
    return eligible[0] ?? null;
  }

  /** "Si compra [N] → gana X premios" — fórmula de la sección 5.2, sin llamar al backend. */
  protected simRepeatResult(): string {
    const qty = this.numberOr(0, this.simRepeatQuantity());
    const tier = this.reachedTier(qty);
    const tope = this.numberOr(1, this.maxRepeatsPerOrder());
    if (!tier || tier.threshold == null || qty < tier.threshold) {
      return 'No alcanza ningún tramo todavía.';
    }
    const veces = Math.min(Math.floor(qty / tier.threshold), tope);
    return `Gana ${veces} ${veces === 1 ? 'vez' : 'veces'} el premio del tramo ${tier.tier}.`;
  }

  protected repeatsHelpText(): string {
    const tope = this.numberOr(3, this.maxRepeatsPerOrder());
    if (this.subgroupsMode()) {
      const groups = this.conditionGroups().filter((g) => !!g.minQuantity && g.minQuantity > 0);
      if (groups.length < 2) {
        return `Gana tantas veces como alcance el subgrupo que menos alcanza. Nunca más de ${tope} veces por pedido.`;
      }
      const [g1, g2] = groups;
      const n1 = this.groupDisplayName(g1);
      const n2 = this.groupDisplayName(g2);
      const double = (n: number) => quantityText(n * 2);
      return `Con ${double(g1.minQuantity!)} de ${n1} y ${double(g2.minQuantity!)} de ${n2} se gana 2 veces. Con ${double(g1.minQuantity!)} y ${quantityText(g2.minQuantity!)}, una sola vez. Nunca más de ${tope} veces por pedido.`;
    }
    if (this.combineTiers()) {
      return `Se cuentan todas las veces de todos los tramos juntos. Nunca más de ${tope} veces por pedido.`;
    }
    const t1 = this.tiers()[0];
    const umbral = t1?.threshold ?? 10;
    const unidad = this.measureType() === 'AMOUNT' ? 'soles' : 'unidades';
    const base = `Cada vez que el pedido junta otras ${umbral} ${unidad}, se entrega el premio otra vez: ${umbral * 2} → 2, ${umbral * 3} → 3. Nunca más de ${tope} veces por pedido.`;
    if (this.tiers().length > 1) {
      return `${base} Se repite solo el tramo más alto alcanzado; los tramos no se combinan.`;
    }
    return base;
  }

  // — Sumar tramos — doc 57, secciones 6.2 y 10.2 —

  protected combineTiersDisabledReason(): string {
    if (this.subgroupsMode()) return 'No se combina con subgrupos.';
    if (this.tiers().length < 2) return 'Agregue al menos dos tramos para sumarlos.';
    const hasPercent = this.tiers().some((t) =>
      t.benefitGroups.some((g) => g.benefits.some((b) => b.benefitType === 'DISCOUNT_PERCENT')),
    );
    if (hasPercent) return 'No se pueden sumar tramos con descuento en porcentaje.';
    const hasChoice = this.tiers().some((t) =>
      t.benefitGroups.some((g) => g.selectionMode === 'CHOOSE'),
    );
    if (hasChoice) return 'No se pueden sumar tramos con premios a elegir.';
    return '';
  }

  protected benefitTypeOptionsAvailable(): UiFieldOption[] {
    if (!this.combineTiers()) return this.benefitTypeOptions;
    return this.benefitTypeOptions.filter((o) => o.value !== 'DISCOUNT_PERCENT');
  }

  protected combineTiersHelpText(): string {
    return (
      this.combineTiersExampleText() ||
      'El tramo más alto se entrega todas las veces que entre y lo que sobra se cuenta con los tramos menores.'
    );
  }

  /** Ejemplo dinámico con los dos tramos más altos — doc 57, sección 10.2. */
  protected combineTiersExampleText(): string {
    const sorted = [...this.tiers()]
      .filter((t) => t.threshold != null)
      .sort((a, b) => (b.threshold ?? 0) - (a.threshold ?? 0));
    if (sorted.length < 2) return '';
    const [a, b] = sorted;
    const benefitOf = (t: TierDraft) =>
      t.benefitGroups.flatMap((g) => g.benefits).find((x) => x.benefitType === 'FREE_PRODUCT');
    const ba = benefitOf(a);
    const bb = benefitOf(b);
    if (!ba || !bb || a.threshold == null || b.threshold == null || !ba.quantity || !bb.quantity) {
      return '';
    }
    const amount = this.measureType() === 'AMOUNT';
    const totalText = amount
      ? formatSoles(a.threshold + b.threshold)
      : `${quantityText(a.threshold + b.threshold)} unidades`;
    const aText = amount ? formatSoles(a.threshold) : quantityText(a.threshold);
    const bText = amount ? formatSoles(b.threshold) : quantityText(b.threshold);
    const sameProduct =
      ba.catalog && bb.catalog
        ? ba.productId != null && ba.productId === bb.productId
        : !ba.catalog && !bb.catalog
          ? !!ba.label && ba.label === bb.label
          : false;
    if (sameProduct) {
      return `Ej.: ${totalText} → ${aText} da ${ba.quantity} y ${bText} da ${bb.quantity} = ${ba.quantity + bb.quantity}.`;
    }
    const nameOf = (x: BenefitDraft) =>
      x.catalog ? (x.productName ?? x.productCode ?? 'producto') : (x.label ?? 'producto');
    return `Ej.: ${totalText} → ${ba.quantity} × ${nameOf(ba)} + ${bb.quantity} × ${nameOf(bb)}.`;
  }

  /** "Prueba: 6 + 6 (gana)…" — doc 90, sección 5: casos de prueba con los mínimos del formulario. */
  protected subgroupsSimSuggestionText(): string {
    const mins = this.conditionGroups()
      .map((g) => g.minQuantity)
      .filter((n): n is number => n != null && n > 0);
    if (mins.length < 2) return 'Arma los subgrupos para ver los casos de prueba sugeridos.';
    const [a, b] = mins;
    const under = Math.max(0, b - Math.ceil(b / 3));
    return `Prueba: ${quantityText(a)} + ${quantityText(b)} (gana), ${quantityText(a * 2)} + ${quantityText(b * 2)} (gana el doble si se repite), ${quantityText(a)} + ${quantityText(under)} (no gana).`;
  }

  /** Cantidad sugerida para "Simular pedido" (paso 5) — doc 57, sección 7: suma de los dos tramos más altos. */
  protected combineTiersSimSuggestion(): string {
    const sorted = [...this.tiers()]
      .filter((t) => t.threshold != null)
      .sort((a, b) => (b.threshold ?? 0) - (a.threshold ?? 0));
    if (sorted.length < 2) return '';
    const total = (sorted[0].threshold ?? 0) + (sorted[1].threshold ?? 0);
    return this.measureType() === 'AMOUNT' ? formatSoles(total) : quantityText(total);
  }

  private validateStep(n: number): boolean {
    if (n === 0) return !!this.name().trim() && !this.dateRangeError();
    if (n === 1) {
      if (!this.requiresPurchase()) return true;
      if (this.mode() === 'surtido' && this.subgroupsMode()) {
        if (this.conditionGroups().length < 2) return false;
        if (this.conditionGroups().some((g) => this.groupLines(g).length === 0)) return false;
        if (this.conditionGroups().some((g) => !g.minQuantity || g.minQuantity <= 0)) return false;
        if (this.conditionGroups().some((g) => g.name.length > 60)) return false;
        const requiredExceeds = this.conditions().some((c) => {
          if (!c.required || !c.minQuantity) return false;
          const group = this.groupOf(c);
          return group?.minQuantity != null && c.minQuantity > group.minQuantity;
        });
        return !requiredExceeds;
      }
      const hasCondition =
        this.mode() === 'ambito' ? !!this.ambitoSelected() : this.conditions().length > 0;
      const requiredLinesValid =
        this.mode() === 'surtido'
          ? this.conditions().every((c) => !c.required || (!!c.minQuantity && c.minQuantity > 0))
          : true;
      return hasCondition && !!this.measureType() && requiredLinesValid;
    }
    if (n === 2) {
      return this.tiers().every((t, i) => !this.tierValidationError(t, i));
    }
    if (n === 3) {
      if (!this.requiresPurchase()) return this.audience().some((a) => a.mode === 'INCLUDE');
      return true;
    }
    return true;
  }

  protected nextStep() {
    if (!this.validateStep(this.step())) {
      this.errorSteps.update((s) => Array.from(new Set([...s, this.step()])));
      if (this.step() === 2) {
        const badIndex = this.tiers().findIndex((t, i) => !!this.tierValidationError(t, i));
        if (badIndex >= 0) this.selectedTier.set(badIndex);
      }
      return;
    }
    this.errorSteps.update((s) => s.filter((x) => x !== this.step()));
    if (this.step() === 3) {
      this.saveTargetsAndAdvance();
      return;
    }
    const leavingStep = this.step();
    const next = Math.min(4, leavingStep + 1);
    this.step.set(next);
    this.visited.update((v) => Array.from(new Set([...v, next])));

    // Sección 8.2: la promo ya queda guardada apagada al salir del paso de
    // tramos y premios; el paso de "a quiénes llega" guarda el targeting —
    // así en el resumen ya existe y se puede simular sin un guardado aparte.
    if (leavingStep === 2) {
      this.ensureSaved().subscribe({ error: () => {} });
    }
  }

  /**
   * Paso 4 → 5 (md 107 §7.2): `PUT /targets` con segmentos, clientes y
   * vendedores. Con 409 se muestra el `detail` en la sección y no se avanza.
   */
  private saveTargetsAndAdvance() {
    if (this.targetsSaving()) return;
    this.targetsSaving.set(true);
    this.targetsError.set('');
    this.ensureSaved()
      .pipe(switchMap((id) => this.promoSvc.setTargets(id, this.buildTargetsCommand())))
      .subscribe({
        next: () => {
          this.targetsSaving.set(false);
          this.markClean();
          this.step.set(4);
          this.visited.update((v) => Array.from(new Set([...v, 4])));
        },
        error: (err) => {
          this.targetsSaving.set(false);
          if (err instanceof Error) return; // nombre repetido: ensureSaved ya llevó al paso 1
          if (this.step() !== 3) return; // ensureSaved ya mostró su error en otro paso
          this.targetsError.set(
            err?.error?.detail || err?.error?.message || 'No se pudo guardar a quiénes llega.',
          );
        },
      });
  }

  // ---- Vendedores (md 107 §7.2) ----

  private remember(list: SalespersonTarget[]) {
    for (const v of list) this.knownSalespeople.set(v.userId, v);
  }

  /** Desmarca solos a los que ya no se pueden elegir y avisa. */
  private reconcileSellers() {
    const eligible = this.eligibleSalespeople();
    if (!eligible) return;
    // Sin vendedores activos en estos canales solo se puede elegir "Todos" (§8).
    if (!eligible.length && this.sellerMode() === 'some') this.sellerMode.set('all');
    if (!this.salespersonIds().length) return;
    const { kept, removed } = reconcileSelection(
      this.salespersonIds(),
      eligible,
      this.knownSalespeople,
    );
    if (!removed.length) return;
    this.salespersonIds.set(kept);
    this.sellersNotice.set(removedNotice(removed));
  }

  protected retryEligible() {
    this.eligibleTick.update((n) => n + 1);
  }

  protected unpickSalesperson(id: number) {
    this.salespersonIds.update((ids) => ids.filter((x) => x !== id));
  }

  /** Fila "Vendedores" de la tarjeta Alcance. */
  protected sellersReachText(): string {
    if (this.sellerMode() === 'all') {
      const list = this.eligibleSalespeople();
      return list ? `Todos (${list.length})` : 'Todos';
    }
    return String(this.salespersonIds().length);
  }

  protected segmentsReachText(): string {
    const n = this.audience().filter((a) => a.kind === 'segment').length;
    return n ? String(n) : '—';
  }

  protected prevStep() {
    this.step.update((s) => Math.max(0, s - 1));
  }

  protected goToStep(index: number) {
    if (index === this.step() || this.visited().includes(index)) this.step.set(index);
  }

  /**
   * Doc 47, sección 8.2: solo la columna de `measureType` lleva valor (nunca
   * las dos, nunca 0); tramos, grupos y premios se renumeran 1..n al
   * enviar — `tiers()` ya está ordenado por umbral (ver `resortTiers`).
   */
  private buildTiersCommand() {
    // Con subgrupos hay un solo tramo y el "desde" lo calcula el backend
    // (suma de mínimos) — doc 90, sección 2.2: se manda null en las dos
    // columnas, nunca el valor local (que ni siquiera se edita).
    const source = this.subgroupsMode()
      ? this.tiers().slice(0, 1)
      : this.requiresPurchase()
        ? this.tiers()
        : this.tiers().slice(0, 1);
    return source
      .filter((t) => t.benefitGroups.some((g) => g.benefits.length > 0))
      .map((t, ti) => ({
        tier: ti + 1,
        fromQuantity:
          this.requiresPurchase() && this.measureType() === 'QUANTITY' && !this.subgroupsMode()
            ? (t.threshold ?? undefined)
            : undefined,
        fromAmount:
          this.requiresPurchase() && this.measureType() === 'AMOUNT' && !this.subgroupsMode()
            ? (t.threshold ?? undefined)
            : undefined,
        benefitGroups: t.benefitGroups
          .filter((g) => g.benefits.length > 0)
          .map((g, gi) => {
            // Un grupo «elige» con una sola opción no es una elección: se
            // manda como entrega fija (el backend valida choiceMeaningful).
            const mode =
              g.selectionMode === 'CHOOSE' && g.benefits.length < 2 ? 'ALL' : g.selectionMode;
            return {
              benefitGroup: gi + 1,
              selectionMode: mode,
              chooseCount: mode === 'CHOOSE' ? g.chooseCount || 1 : undefined,
              label: mode === 'CHOOSE' ? 'Premio a elegir' : undefined,
              benefits: g.benefits.map((b, i) => ({
                benefitLine: i + 1,
                benefitType: b.benefitType,
                productId: b.benefitType === 'FREE_PRODUCT' && b.catalog ? b.productId : undefined,
                quantity: b.benefitType === 'FREE_PRODUCT' ? b.quantity : undefined,
                discountAmount: b.benefitType === 'DISCOUNT_AMOUNT' ? b.discountAmount : undefined,
                discountPercent:
                  b.benefitType === 'DISCOUNT_PERCENT' ? b.discountPercent : undefined,
                label: b.benefitType === 'FREE_PRODUCT' && !b.catalog ? b.label : undefined,
              })),
            };
          }),
      }));
  }

  private buildConditionsCommand(): ConditionCommand[] {
    if (!this.requiresPurchase()) return [];
    if (this.mode() === 'ambito' && this.ambitoSelected()) {
      const sel = this.ambitoSelected()!;
      const isFamily = sel.extraInfo === 'Familia';
      return isFamily
        ? [{ scope: 'FAMILY' as const, familyId: sel.id }]
        : [{ scope: 'BRAND' as const, brandId: sel.id }];
    }
    return this.conditions().map((c) => {
      const group = this.subgroupsMode() ? this.groupOf(c) : undefined;
      return {
        scope: c.scope,
        productId: c.productId,
        familyId: c.familyId,
        brandId: c.brandId,
        required: !!c.required,
        minQuantity: c.required ? (c.minQuantity ?? 1) : undefined,
        groupNumber: group ? this.groupPosition(group) : null,
      };
    });
  }

  /** Doc 90, sección 2.2: numerados 1, 2, 3… en el orden en que aparecen en pantalla. */
  private buildConditionGroupsCommand(): ConditionGroupCommand[] {
    if (!this.subgroupsMode()) return [];
    return this.conditionGroups().map((g, i) => ({
      groupNumber: i + 1,
      name: g.name || null,
      minQuantity: g.minQuantity ?? 0,
    }));
  }

  private buildCreateCommand(): CreatePromoCommand {
    return {
      code: this.code(),
      name: this.name(),
      description: this.description() || undefined,
      promoType: this.requiresPurchase() ? 'TIERED' : 'CUSTOMER_LIST',
      salesChannelIds: this.selectedChannelIds(), // doc 98 — [] = todos los canales
      salesChannelId: null, // doc 98 — forma anterior, siempre null
      // El backend exige un valor válido aunque no se use (lista de clientes) — sección 6.2.
      measureType: this.measureType() || 'QUANTITY',
      repeats: this.requiresPurchase() ? this.repeats() : false,
      maxRepeatsPerOrder:
        this.requiresPurchase() && this.repeats()
          ? this.numberOr(1, this.maxRepeatsPerOrder())
          : undefined,
      maxApplicationsPerCustomer: this.maxApplicationsPerCustomer()
        ? this.numberOr(1, this.maxApplicationsPerCustomer())
        : undefined,
      priority: Number(this.priority()),
      stackable: this.stackable(),
      startDate: this.startDate() || undefined,
      endDate: this.endDate() || undefined,
      conditions: this.buildConditionsCommand(),
      conditionGroups: this.buildConditionGroupsCommand(),
      tiers: this.buildTiersCommand(),
      featured: this.featured(),
      combineTiers: this.requiresPurchase() && this.combineTiers(),
    };
  }

  private buildUpdateCommand(): UpdatePromoCommand {
    return {
      name: this.name(),
      description: this.description() || undefined,
      salesChannelIds: this.selectedChannelIds(), // doc 98 — [] = todos los canales
      salesChannelId: null, // doc 98 — forma anterior, siempre null
      measureType: this.measureType() || 'QUANTITY',
      repeats: this.requiresPurchase() ? this.repeats() : false,
      maxRepeatsPerOrder:
        this.requiresPurchase() && this.repeats()
          ? this.numberOr(1, this.maxRepeatsPerOrder())
          : undefined,
      maxApplicationsPerCustomer: this.maxApplicationsPerCustomer()
        ? this.numberOr(1, this.maxApplicationsPerCustomer())
        : undefined,
      priority: Number(this.priority()),
      stackable: this.stackable(),
      startDate: this.startDate() || undefined,
      endDate: this.endDate() || undefined,
      conditions: this.buildConditionsCommand(),
      conditionGroups: this.buildConditionGroupsCommand(),
      tiers: this.buildTiersCommand(),
      combineTiers: this.requiresPurchase() && this.combineTiers(),
    };
  }

  private buildTargetsCommand() {
    return {
      segments: this.audience()
        .filter((a) => a.kind === 'segment')
        .map((a) => ({ segmentId: a.id, mode: a.mode })),
      customers: this.audience()
        .filter((a) => a.kind === 'customer')
        .map((a) => ({ customerId: a.id, mode: a.mode, maxQuantity: a.maxQuantity })),
      salespersonIds: this.effectiveSalespersonIds(), // md 107 §4.2: siempre, [] = todos
    };
  }

  private loadInto(id: number, keepId: boolean, jumpToSummary = false) {
    this.promoSvc.detail(id).subscribe((p: PromoDetail) => {
      // Sección 7.1: con definitionEditable = false no se abre el asistente
      // en modo edición, sea cual sea la pantalla desde la que se llegó —
      // la edición básica es la única vía. Se protege aquí, una sola vez,
      // para no repetir el chequeo en cada lugar que enlaza a esta ruta.
      if (keepId && !p.definitionEditable) {
        this.router.navigate(['/promociones', id]);
        return;
      }
      if (keepId) this.code.set(p.code ?? '');
      this.name.set(keepId ? (p.name ?? '') : `${p.name ?? ''} (copia)`);
      this.description.set(p.description ?? '');
      // Duplicar y editar copian salesChannelIds tal cual — doc 98, parte 2.3. Nunca salesChannelId.
      this.selectedChannelIds.set(p.salesChannelIds ?? []);
      this.priority.set(p.priority ? String(p.priority) : '100');
      this.startDate.set(p.startDate ?? '');
      this.endDate.set(p.endDate ?? '');
      this.maxApplicationsPerCustomer.set(
        p.maxApplicationsPerCustomer != null ? String(p.maxApplicationsPerCustomer) : '',
      );
      this.stackable.set(!!p.stackable);
      if (keepId) this.featured.set(!!p.featured); // duplicar: la copia nace sin destacar (sección 8.4)
      if (keepId) this.loadedActive.set(!!p.active);
      // md 107 §7.2: editar y duplicar conservan los vendedores elegidos.
      this.remember(p.salespeople ?? []);
      this.salespersonIds.set((p.salespeople ?? []).map((v) => v.userId));
      this.sellerMode.set(p.salespeople?.length ? 'some' : 'all');
      this.reconcileSellers();
      this.requiresPurchase.set(p.promoType !== 'CUSTOMER_LIST');
      this.measureType.set((p.measureType as 'QUANTITY' | 'AMOUNT') || 'QUANTITY');
      this.repeats.set(!!p.repeats);
      this.maxRepeatsPerOrder.set(p.maxRepeatsPerOrder != null ? String(p.maxRepeatsPerOrder) : '');
      this.combineTiers.set(!!p.combineTiers);
      const brandCond = (p.conditions ?? []).find(
        (c) => c.scope === 'BRAND' || c.scope === 'FAMILY',
      );
      if (brandCond) {
        this.mode.set('ambito');
        this.subgroupsMode.set(false);
        this.conditionGroups.set([]);
        this.ambitoSelected.set({
          id: (brandCond.brandId ?? brandCond.familyId)!,
          name: brandCond.brandName ?? brandCond.familyName ?? '',
          extraInfo: brandCond.scope === 'FAMILY' ? 'Familia' : 'Marca',
        });
      } else {
        this.mode.set('surtido');
        // Doc 90, sección 6: con subgrupos, cada `ConditionGroupDraft` nace
        // con una clave estable propia; `groupNumber` del backend (1..n, en
        // el orden en que vino) se traduce a esa clave para enlazar las
        // líneas, igual que al editar en pantalla.
        const hasGroups = (p.conditionGroups ?? []).length > 0;
        this.subgroupsMode.set(hasGroups);
        const keyByBackendNumber = new Map<number, number>();
        if (hasGroups) {
          const groups = (p.conditionGroups ?? []).map((g) => {
            const draft = emptySubgroup();
            draft.name = g.name ?? '';
            draft.minQuantity = g.minQuantity ?? null;
            keyByBackendNumber.set(g.groupNumber, draft.key);
            return draft;
          });
          this.conditionGroups.set(groups);
        } else {
          this.conditionGroups.set([]);
        }
        this.conditions.set(
          (p.conditions ?? []).map((c) => ({
            scope: (c.scope as 'PRODUCT' | 'FAMILY' | 'BRAND') ?? 'PRODUCT',
            productId: c.productId ?? undefined,
            familyId: c.familyId ?? undefined,
            brandId: c.brandId ?? undefined,
            name: c.productName ?? c.familyName ?? c.brandName ?? '',
            code: c.productCode ?? undefined,
            required: !!c.required,
            minQuantity: c.required ? (c.minQuantity ?? 1) : undefined,
            groupKey: c.groupNumber != null ? keyByBackendNumber.get(c.groupNumber) : undefined,
          })),
        );
      }
      // Umbral: de la columna que corresponde a measureType. Si por datos
      // viejos viene en la otra columna, queda vacío con el aviso de la
      // sección 7.2 (nunca se guarda así: el backend lo rechaza).
      const measureAmount = this.measureType() === 'AMOUNT';
      const loadedTiers: TierDraft[] = (p.tiers ?? []).map((t) => {
        const matching = measureAmount ? t.fromAmount : t.fromQuantity;
        const other = measureAmount ? t.fromQuantity : t.fromAmount;
        return {
          key: tierKeySeq++,
          tier: t.tier ?? 1,
          threshold: matching ?? null,
          thresholdMismatch: matching == null && other != null,
          benefitGroups: (t.benefitGroups ?? []).map((g) => ({
            key: groupKeySeq++,
            benefitGroup: g.benefitGroup ?? 1,
            selectionMode: (g.selectionMode as 'ALL' | 'CHOOSE') ?? 'ALL',
            chooseCount: g.chooseCount ?? 1,
            benefits: (g.benefits ?? []).map((b) => ({
              key: benefitKeySeq++,
              benefitType: (b.benefitType as BenefitDraft['benefitType']) ?? 'FREE_PRODUCT',
              catalog: !!b.productId,
              productId: b.productId ?? undefined,
              productCode: b.productCode ?? undefined,
              productName: b.productName ?? undefined,
              quantity: b.quantity ?? undefined,
              discountAmount: b.discountAmount ?? undefined,
              discountPercent: b.discountPercent ?? undefined,
              label: b.label ?? undefined,
            })),
          })),
        };
      });
      this.tiers.set(loadedTiers.length ? loadedTiers : [emptyTier(1)]);
      this.resortTiers();
      if (keepId) {
        this.draftId.set(id);
        this.audience.set([
          ...(p.segments ?? []).map((s) => ({
            kind: 'segment' as const,
            id: s.segmentId!,
            name: s.segmentName ?? '',
            mode: (s.mode as 'INCLUDE' | 'EXCLUDE') ?? 'INCLUDE',
          })),
          ...(p.customers ?? []).map((c) => ({
            kind: 'customer' as const,
            id: c.customerId!,
            name: c.customerName ?? '',
            mode: (c.mode as 'INCLUDE' | 'EXCLUDE') ?? 'INCLUDE',
            maxQuantity: c.maxQuantity ?? undefined,
          })),
        ]);
        // "Volver al asistente" desde Simular pedido (sección 9.3) regresa
        // directo al paso 5, ya visitado, sin repetir los pasos anteriores.
        if (jumpToSummary) {
          this.step.set(4);
          this.visited.update((v) => Array.from(new Set([...v, 0, 1, 2, 3, 4])));
        }
      }
      this.markClean();
    });
  }

  /** Foto de lo editable, para saber si hay cambios sin guardar (md 107 §5). */
  private formSnapshot(): string {
    return JSON.stringify([
      this.buildUpdateCommand(),
      this.buildTargetsCommand(),
      this.featured(),
      this.requiresPurchase(),
    ]);
  }

  private markClean() {
    this.cleanSnapshot = this.formSnapshot();
  }

  /**
   * Cancelar (md 107 §5): con cambios sin guardar pide confirmación; vuelve
   * al listado sin toast.
   */
  protected cancel() {
    if (this.closing()) return;
    if (this.formSnapshot() === this.cleanSnapshot) {
      this.router.navigate(['/promociones']);
      return;
    }
    this.dialog
      .confirm({
        title: '¿Salir sin guardar?',
        message: 'Se perderán los cambios de este paso.',
        confirmLabel: 'Salir',
        cancelLabel: 'Seguir editando',
      })
      .subscribe((confirmed) => {
        if (confirmed) this.router.navigate(['/promociones']);
      });
  }

  /**
   * Crea la promo la primera vez; de ahí en más actualiza con el estado
   * actual del formulario (no se queda con el primer guardado — sección
   * 8.2: cada "Continuar" guarda lo último).
   */
  /**
   * Motivo de un error de guardado y a qué paso lleva — doc 47, secciones
   * 8.4, 17.2 y 17.3. El `detail` del backend se muestra tal cual cuando ya
   * está en lenguaje de negocio; si trae un nombre técnico, se traduce.
   */
  private saveErrorMessage(err: { status?: number; error?: { detail?: string } }): {
    message: string;
    step: number;
  } {
    const detail: string = err?.error?.detail ?? '';
    if (err?.status === 409) {
      // Doc 90, sección 7: todos los errores de subgrupos se muestran en la
      // cabecera del paso 2 (índice 1), con el `detail` del backend tal
      // cual — antes de los genéricos de abajo, porque algunas frases
      // (p. ej. "lleva un solo tramo", "se mide en unidades") se parecen a
      // mensajes de tramos/medida que van al paso 3.
      if (/subgrupo/i.test(detail)) {
        return { message: detail, step: 1 };
      }
      if (
        /se mide en soles|se mide en unidades|está repetido|debe pedir más que el tramo|lleva un solo tramo/i.test(
          detail,
        )
      ) {
        return { message: detail, step: 2 };
      }
      if (/al menos un tramo con un grupo de beneficio no vacío/i.test(detail)) {
        return { message: 'Cada tramo necesita al menos un premio.', step: 2 };
      }
      const chooseOneOption = detail.match(/grupo \d+ del tramo (\d+) .*una sola opción/i);
      if (chooseOneOption) {
        return {
          message: `El premio a elegir del tramo ${chooseOneOption[1]} necesita al menos dos opciones.`,
          step: 2,
        };
      }
      const chooseTooMany = detail.match(/grupo \d+ del tramo (\d+) pide elegir más premios/i);
      if (chooseTooMany) {
        return {
          message: `En el tramo ${chooseTooMany[1]}, no puede pedir elegir más premios de los que ofrece.`,
          step: 2,
        };
      }
      if (/fecha de fin no puede ser anterior/i.test(detail)) return { message: detail, step: 0 };
      if (/ya se aplicó en pedidos/i.test(detail)) return { message: detail, step: 4 };
      if (/ya existe una promoci[oó]n con ese c[oó]digo/i.test(detail) || /code/i.test(detail)) {
        return { message: 'Ya existe una promoción con ese código.', step: 0 };
      }
      if (/ya existe una promoci[oó]n con (ese|este) nombre/i.test(detail)) {
        this.nameError.set('Ya existe una promoción con este nombre.');
        return { message: 'Ya existe una promoción con este nombre.', step: 0 };
      }
      return { message: detail || 'No se pudo completar la operación. Intenta de nuevo.', step: 2 };
    }
    if (err?.status === 400) {
      if (/subgrupo|groupNumber|conditionGroups/i.test(detail)) {
        return { message: detail || 'Revisa los subgrupos.', step: 1 };
      }
      if (/maxRepeatsPerOrder/i.test(detail) && /solo aplica cuando/i.test(detail)) {
        return { message: 'El tope por pedido solo se usa si la promoción se repite.', step: 2 };
      }
      if (/necesita un tope por pedido/i.test(detail)) {
        return { message: 'Indica el tope de veces por pedido.', step: 2 };
      }
      if (/CUSTOMER_LIST no se repite/i.test(detail)) {
        return { message: 'Una promoción por lista de clientes no se repite.', step: 2 };
      }
      if (/CUSTOMER_LIST no lleva condiciones/i.test(detail)) {
        return { message: 'Una promoción por lista de clientes no lleva productos.', step: 1 };
      }
      if (/TIERED necesita al menos una condición/i.test(detail)) {
        return { message: 'Elige qué productos cuentan.', step: 1 };
      }
      if (/fromQuantity o fromAmount/i.test(detail)) {
        return { message: 'Indica desde cuánto se gana este tramo.', step: 2 };
      }
      if (/selectionMode CHOOSE exige chooseCount/i.test(detail)) {
        return { message: 'Indica cuántos premios elige el cliente.', step: 2 };
      }
      if (/chooseCount no puede ser mayor/i.test(detail)) {
        return { message: 'No puede pedir elegir más premios de los que ofrece.', step: 2 };
      }
      if (/grupo CHOOSE necesita al menos dos opciones/i.test(detail)) {
        return { message: 'Un premio a elegir necesita al menos dos opciones.', step: 2 };
      }
      if (/FREE_PRODUCT exige quantity/i.test(detail)) {
        return { message: 'Elige el producto y la cantidad.', step: 2 };
      }
      if (/scope debe traer su referencia/i.test(detail)) {
        return { message: 'Elige el producto, la familia o la marca.', step: 1 };
      }
      if (/measureType debe ser/i.test(detail)) {
        return { message: 'Elige cómo se cuenta la compra.', step: 1 };
      }
    }
    if (err?.status === 404) return { message: 'La promoción ya no existe.', step: this.step() };
    return { message: 'No se pudo completar la operación. Intenta de nuevo.', step: this.step() };
  }

  /** Dos promociones no pueden llamarse igual — el backend no lo valida, así que se revisa acá antes de guardar. */
  private checkNameTaken(excludeId: number | null): Observable<boolean> {
    const name = this.name().trim().toLowerCase();
    if (!name) return of(false);
    return this.promoSvc.list({ name: this.name().trim(), size: 50 }).pipe(
      map((page) =>
        (page.content ?? []).some(
          (p) => p.promoId !== excludeId && (p.name ?? '').trim().toLowerCase() === name,
        ),
      ),
      catchError(() => of(false)), // si la verificación falla, no bloquear el guardado por eso
    );
  }

  private ensureSaved(): Observable<number> {
    this.savingDraft.set(true);
    this.saveError.set('');
    this.nameError.set('');
    const id = this.draftId() ?? this.editingId();
    return this.checkNameTaken(id).pipe(
      switchMap((taken) => {
        if (taken) {
          this.savingDraft.set(false);
          this.nameError.set('Ya existe una promoción con este nombre.');
          this.errorSteps.update((s) => Array.from(new Set([...s, 0])));
          this.step.set(0);
          return throwError(() => new Error('DUPLICATE_NAME'));
        }
        return id
          ? this.promoSvc.update(id, this.buildUpdateCommand()).pipe(map((p) => p.promoId!))
          : this.promoSvc.create(this.buildCreateCommand()).pipe(map((p) => p.promoId!));
      }),
      map((savedId) => {
        this.draftId.set(savedId);
        this.savedAt.set(new Date());
        this.savingDraft.set(false);
        this.markClean();
        return savedId;
      }),
      catchError((err) => {
        this.savingDraft.set(false);
        if (err instanceof Error && err.message === 'DUPLICATE_NAME') throw err;
        const { message, step } = this.saveErrorMessage(err);
        this.saveError.set(message);
        this.errorSteps.update((s) => Array.from(new Set([...s, step])));
        if (step !== this.step()) this.step.set(step);
        if (step === 2) {
          const badIndex = this.tiers().findIndex((t, i) => !!this.tierValidationError(t, i));
          if (badIndex >= 0) this.selectedTier.set(badIndex);
        }
        throw err;
      }),
    );
  }

  /**
   * Guardar apagada — md 107 §5. Al llegar al paso 5 la promo ya está
   * guardada (sección 8.2): solo se guarda si todavía no existe.
   */
  protected saveOff() {
    if (this.closing()) return;
    this.closing.set('off');
    this.saveError.set('');
    const id = this.draftId();
    (id ? of(id) : this.ensureSaved()).subscribe({
      next: (savedId) => this.closeWizard(savedId, this.editingId() ? this.loadedActive() : false),
      error: () => this.closing.set(null),
    });
  }

  protected activatePromo() {
    if (this.closing()) return;
    this.dialog
      .confirm({
        title: 'Activar promoción',
        message: 'La promoción empezará a aplicarse en los pedidos. ¿Activarla?',
        confirmLabel: 'Activar',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.closing.set('on');
        this.activating.set(true);
        this.saveError.set('');
        this.ensureSaved()
          .pipe(switchMap((id) => this.promoSvc.approve(id).pipe(map(() => id))))
          .subscribe({
            next: (id) => {
              this.activating.set(false);
              this.closeWizard(id, true);
            },
            error: (err) => {
              this.activating.set(false);
              this.closing.set(null);
              // Los errores de guardado ya los pinta ensureSaved; aquí, el de activar.
              if (!this.saveError() && !(err instanceof Error)) {
                this.saveError.set(this.saveErrorMessage(err).message);
              }
            },
          });
      });
  }

  /**
   * md 107 §5: toast de éxito y regreso al listado reemplazando la URL del
   * asistente; la vista y la fila a resaltar viajan en `history.state`.
   */
  private closeWizard(promoId: number, active: boolean) {
    const name = this.name().trim();
    this.toast.success(savedToastText(this.editingId() ? 'edit' : 'create', active, name));
    const saved: PromoSavedState = {
      promoId,
      view: landingView(active, this.startDate(), todayIso()),
    };
    this.router.navigate(['/promociones'], {
      replaceUrl: true,
      state: { [PROMO_SAVED_STATE_KEY]: saved },
    });
  }

  /** "Simular pedido" (paso 5) — sección 8.2: ya existe guardada apagada, se puede probar sin activarla. */
  protected goSimulate() {
    const id = this.draftId();
    if (!id) return;
    this.router.navigate(['/promociones/simular'], { queryParams: { promoId: id, fromWizard: 1 } });
  }
}
