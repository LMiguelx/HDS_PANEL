import {
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, NavigationEnd, Params, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  Observable,
  catchError,
  debounceTime,
  filter,
  fromEvent,
  map,
  merge,
  of,
  shareReplay,
  switchMap,
  tap,
} from 'rxjs';
import { UiButton } from '../../shared/ui/button/button';
import { UiField } from '../../shared/ui/field/field';
import { UiSkeleton } from '../../shared/ui/skeleton/skeleton';
import { UiStatus, UiStatusTone } from '../../shared/ui/status/status';
import { UiEmpty } from '../../shared/ui/empty/empty';
import { UiMenu } from '../../shared/ui/menu/menu';
import { UiAlert } from '../../shared/ui/alert/alert';
import { UiCard } from '../../shared/ui/card/card';
import { UiPageHead } from '../../shared/ui/page-head/page-head';
import { UiQuickView, UiQuickViews } from '../../shared/ui/quick-views/quick-views';
import { UiToggle } from '../../shared/ui/toggle/toggle';
import { UiTag } from '../../shared/ui/tag/tag';
import { UiPaginator } from '../../shared/ui/paginator/paginator';
import { UiLookupItem, UiTypeahead } from '../../shared/ui/typeahead/typeahead';
import { matchesSearch } from '../../shared/utils/search-text';
import { HasPermissionDirective } from '../../shared/directives/has-permission';
import { UiDialogService } from '../../shared/ui/dialog/dialog';
import { ToastService } from '../../core/ui/toast';
import { PromoModuleTabs } from './ui/module-tabs';
import { PromoBenefitType, PromoService } from './promo';
import { PromoCounts, PromoSummary, SalespersonTarget } from './promo.types';
import { LookupService } from './lookup';
import { CatalogLookupService } from '../catalog/catalog-lookup';
import { todayIso } from '../../shared/utils/date';
import { PromoValidity, promoValidity } from './domain/promo-validity';
import { PromoBrandGroup, brandGroupKey, groupByBrand, reachChip } from './domain/promo-groups';
import { PromoGroupRow } from './ui/promo-group-row';
import { PromoValidityCell } from './ui/promo-validity-cell';
import { PROMO_SAVED_STATE_KEY, readPromoSavedState } from './domain/promo-saved';
import {
  BENEFIT_TYPE_OPTIONS,
  EMPTY_PROMO_FILTERS,
  PROMO_VIEWS,
  PromoFilterKey,
  PromoFilterState,
  PromoView,
  viewDef,
  emptyViewState,
  clearFilters,
  filterChips,
  filtersFromParams,
  filtersToParams,
  hasActiveFilters,
  removeFilter,
  toListFilters,
  viewFromLanding,
  viewLabel,
} from './domain/promo-list-filters';

/** Con grupos se piden todas las filas de la vista; sin grupos, de a 50 (md 107 §6.4). */
const GROUPED_SIZE = 500;
const PAGE_SIZE = 50;

/** Fila de la tabla: un grupo de marca o una promoción. */
interface PromoTableItem {
  id: string;
  group?: PromoBrandGroup;
  promo?: PromoSummary;
}

const STATUS_TONES: Record<string, UiStatusTone> = {
  Vigente: 'ok',
  Borrador: 'neutral',
  Programada: 'info',
  Vencida: 'muted',
  Apagada: 'neutral',
};

/** Cuánto dura el resaltado de la fila guardada (md 107 §5). */
const HIGHLIGHT_MS = 2000;

@Component({
  selector: 'app-promo-list',
  imports: [
    RouterLink,
    UiButton,
    UiField,
    UiSkeleton,
    UiStatus,
    UiEmpty,
    UiMenu,
    UiAlert,
    UiCard,
    UiPageHead,
    UiQuickViews,
    UiToggle,
    UiTypeahead,
    UiTag,
    UiPaginator,
    PromoGroupRow,
    PromoValidityCell,
    HasPermissionDirective,
    PromoModuleTabs,
  ],
  template: `
    <app-promo-module-tabs />
    <section class="page promo-page">
      <ui-page-head title="Promociones" [meta]="metaLine()">
        @if (lastLoadedAt(); as u) {
          <span class="promo-updated-label">Actualizado {{ timeText(u) }}</span>
        }
        <button
          type="button"
          uiButton
          variant="secondary"
          [disabled]="refreshing()"
          (click)="refreshNow()"
        >
          <span class="material-icons" aria-hidden="true" [class.promo-spin]="refreshing()"
            >refresh</span
          >
          Actualizar
        </button>
        <button
          uiButton
          variant="primary"
          *hasPermission="'promo.create'"
          routerLink="/promociones/nueva"
        >
          <span class="material-icons" aria-hidden="true">add</span>
          Nueva promoción
        </button>
      </ui-page-head>

      <div class="promo-blocks">
        @if (overdueDrafts() > 0) {
          <ui-alert tone="warn">
            Hay {{ overdueDrafts() }} {{ overdueDrafts() === 1 ? 'borrador' : 'borradores' }} cuya
            fecha de inicio ya pasó y no se están aplicando.
            <button
              alertAction
              type="button"
              uiButton
              variant="secondary"
              size="sm"
              (click)="setView('borradores')"
            >
              Ver borradores
            </button>
          </ui-alert>
        }

        <ui-quick-views
          ariaLabel="Vistas de promociones"
          [views]="quickViews()"
          [value]="filters().view"
          (valueChange)="setView($event)"
        />

        <ui-card variant="block" class="promo-filters">
          <div class="promo-filters__grid">
            <ui-field
              class="promo-filters__search"
              label="Buscar"
              icon="search"
              placeholder="Nombre de la promoción"
              [value]="nameInput()"
              (valueChange)="nameInput.set($event)"
            />
            <ui-field
              label="Marca"
              type="select"
              [options]="brandOptions()"
              [value]="idText(filters().brandId)"
              (valueChange)="patch({ brandId: idOf($event) })"
            />
            <ui-field
              label="Canal"
              type="select"
              [options]="channelOptions()"
              [value]="idText(filters().channelId)"
              (valueChange)="patch({ channelId: idOf($event) })"
            />
            <ui-typeahead
              label="Vendedor"
              icon="search"
              placeholder="Todos"
              [search]="searchSalespeople"
              [selected]="salespersonItem()"
              (selectedChange)="patch({ salespersonId: $event?.id ?? null })"
            />
            <ui-typeahead
              label="Segmento"
              icon="search"
              placeholder="Todos"
              [search]="searchSegments"
              [selected]="segmentItem()"
              (selectedChange)="
                patch({ segmentId: $event?.id ?? null, segmentName: $event?.name ?? '' })
              "
            />
            <ui-field
              label="Tipo de premio"
              type="select"
              [options]="benefitOptions"
              [value]="filters().benefitType ?? ''"
              (valueChange)="patch({ benefitType: benefitOf($event) })"
            />
          </div>
          <div class="promo-filters__foot">
            <ui-toggle
              compact
              label="Solo las que se repiten"
              [checked]="filters().repeats"
              (checkedChange)="patch({ repeats: $event })"
            />
            <ui-toggle
              compact
              label="Agrupar por marca"
              [checked]="grouped()"
              (checkedChange)="setGrouped($event)"
            />
            <span class="promo-filters__spacer"></span>
            @for (c of chips(); track c.key) {
              <span class="promo-filters__chip">
                {{ c.label }}
                <button
                  type="button"
                  [attr.aria-label]="'Quitar ' + c.label"
                  (click)="removeChip(c.key)"
                >
                  <span class="material-icons" aria-hidden="true">close</span>
                </button>
              </span>
            }
            @if (chips().length) {
              <button type="button" uiButton variant="ghost" size="sm" (click)="clearAll()">
                Limpiar filtros
              </button>
            }
          </div>
        </ui-card>

        <ui-card variant="block" class="promo-table-card">
          @if (overLimit()) {
            <ui-alert tone="info" class="promo-table-card__alert">
              Hay más de 500 promociones con estos filtros: se muestran las primeras 500. Usa los
              filtros para acotar.
            </ui-alert>
          }
          @if (!loading() && !error() && promos().length) {
            <div class="promo-table-summary">
              <span class="promo-table-summary__text">
                @if (grouped()) {
                  <b>{{ shownCount() }}</b> de {{ ofCount() }} promociones en
                  <b>{{ groups().length }}</b> {{ groups().length === 1 ? 'marca' : 'marcas' }}
                } @else {
                  <b>{{ shownCount() }}</b> de {{ ofCount() }} promociones
                }
              </span>
              @if (grouped()) {
                <div class="promo-table-summary__tools">
                  <button type="button" uiButton variant="ghost" size="sm" (click)="openAll()">
                    <span class="material-icons" aria-hidden="true">unfold_more</span>
                    Abrir todas
                  </button>
                  <button type="button" uiButton variant="ghost" size="sm" (click)="closeAll()">
                    <span class="material-icons" aria-hidden="true">unfold_less</span>
                    Cerrar todas
                  </button>
                </div>
              }
            </div>
          }

          <!-- md 107 §8: cargando, error y vacíos dentro de la tarjeta de la tabla. -->
          @if (loading()) {
            <div class="promo-skeleton" role="status" aria-label="Cargando promociones">
              @if (grouped()) {
                @for (i of [1, 2, 3, 4]; track i) {
                  <div class="promo-skeleton__group">
                    <ui-skeleton width="28%" [height]="12" />
                    <ui-skeleton width="90px" [height]="12" />
                  </div>
                }
              } @else {
                @for (i of [1, 2, 3, 4, 5, 6]; track i) {
                  <div class="promo-skeleton__row">
                    <ui-skeleton width="26%" [height]="12" />
                    <ui-skeleton width="16%" [height]="12" />
                    <ui-skeleton width="14%" [height]="12" />
                    <ui-skeleton width="12%" [height]="12" />
                    <ui-skeleton width="10%" [height]="12" />
                  </div>
                }
              }
            </div>
          } @else if (error()) {
            <ui-empty
              variant="error"
              icon="error_outline"
              title="No se pudo cargar las promociones"
              actionLabel="Reintentar"
              (action)="reloadList()"
            />
          } @else if (!promos().length) {
            @if (filtersActive()) {
              <ui-empty
                variant="sin-resultados"
                icon="filter_alt_off"
                title="Ninguna promoción con estos filtros"
                actionLabel="Limpiar filtros"
                (action)="clearAll()"
              />
            } @else {
              <ui-empty
                variant="sin-resultados"
                [icon]="emptyView().icon"
                [title]="emptyView().title"
                [actionLabel]="emptyView().action ? 'Nueva promoción' : ''"
                (action)="goToWizard()"
              />
            }
          } @else {
            <div class="ui-table-scroll promo-table-desktop">
              <table class="ui-table-grid ui-table-v2 promo-table">
                <colgroup>
                  <col class="promo-col-name" />
                  <col class="promo-col-scope" data-priority="low" />
                  <col class="promo-col-benefit" />
                  <col class="promo-col-validity" />
                  <col class="promo-col-reach" />
                  <col class="promo-col-status" />
                  <col class="promo-col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Promoción</th>
                    <th data-priority="low">Qué debe comprar</th>
                    <th>Qué gana</th>
                    <th>Vigencia</th>
                    <th>Canal y alcance</th>
                    <th>Estado</th>
                    <th><span class="promo-sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of tableItems(); track item.id) {
                    @if (item.group; as g) {
                      <tr
                        promoGroupRow
                        [group]="g"
                        [open]="isOpen(g.key)"
                        [colspan]="7"
                        (toggle)="toggleGroup(g.key)"
                      ></tr>
                    } @else if (item.promo; as p) {
                      <tr
                        class="promo-row"
                        [attr.data-promo-id]="p.promoId"
                        [class.promo-row-saved]="highlightId() === p.promoId"
                        (click)="onRowClick($event, p)"
                      >
                        <td>
                          <div class="promo-name">
                            <a
                              [routerLink]="['/promociones', p.promoId]"
                              class="promo-name__link"
                              [title]="p.name"
                              >{{ p.name }}</a
                            >
                            @if (p.featured) {
                              <span class="promo-name__star">
                                <span class="material-icons" aria-hidden="true">star</span>
                                Destacada
                              </span>
                            }
                          </div>
                          <div class="promo-name__meta">{{ rowMeta(p) }}</div>
                        </td>
                        <td data-priority="low" class="promo-cell-scope" [title]="p.scopeSummary">
                          {{ p.scopeSummary }}
                        </td>
                        <td>
                          <div class="promo-benefit">
                            <span class="promo-benefit__chip" [title]="p.benefitSummary">{{
                              p.benefitSummary
                            }}</span>
                            @if (p.repeats) {
                              <span class="promo-benefit__repeats">Se repite</span>
                            }
                          </div>
                        </td>
                        <td><promo-validity-cell [validity]="validity(p)" /></td>
                        <td>
                          <div class="promo-reach">
                            @if (!p.salesChannelNames?.length) {
                              <ui-tag>Todos</ui-tag>
                            } @else {
                              @for (name of p.salesChannelNames; track name) {
                                <ui-tag>{{ name }}</ui-tag>
                              }
                            }
                          </div>
                          @if (reach(p); as r) {
                            <ui-tag
                              class="promo-reach__scope"
                              [icon]="r.icon"
                              [color]="reachColor(r.kind)"
                              [title]="r.text"
                              ><span class="promo-reach__text">{{ r.text }}</span></ui-tag
                            >
                          }
                        </td>
                        <td>
                          <ui-status [label]="p.statusLabel || ''" [tone]="statusTone(p)" />
                        </td>
                        <td class="promo-row-actions">
                          <div class="promo-actions-inner">
                            <button
                              type="button"
                              uiButton
                              variant="ghost"
                              size="sm"
                              *hasPermission="'promo.create'"
                              (click)="edit(p)"
                            >
                              Editar
                            </button>
                            <ui-menu label="Ver, editar, activar, duplicar">
                              <button type="button" (click)="goToDetail(p)">Ver</button>
                              <button
                                type="button"
                                *hasPermission="'order.manage'"
                                (click)="simulate(p)"
                              >
                                Simular
                              </button>
                              <button
                                type="button"
                                *hasPermission="'promo.create'"
                                (click)="duplicate(p)"
                              >
                                Duplicar
                              </button>
                              <button
                                type="button"
                                *hasPermission="'promo.create'"
                                (click)="edit(p)"
                              >
                                Editar
                              </button>
                              @if (p.active) {
                                <button
                                  type="button"
                                  *hasPermission="'promo.approve'"
                                  (click)="deactivate(p)"
                                >
                                  Desactivar
                                </button>
                              } @else {
                                <button
                                  type="button"
                                  *hasPermission="'promo.approve'"
                                  (click)="activate(p)"
                                >
                                  Activar
                                </button>
                              }
                              <button
                                type="button"
                                *hasPermission="'promo.create'"
                                (click)="remove(p)"
                              >
                                Borrar
                              </button>
                            </ui-menu>
                          </div>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>

            <div class="promo-table-mobile">
              @for (p of promos(); track p.promoId) {
                <a [routerLink]="['/promociones', p.promoId]" class="promo-card-mobile">
                  <div class="promo-card-mobile-head">
                    <span class="promo-card-mobile-name"
                      >{{ p.name }}
                      @if (p.featured) {
                        <span class="promo-name__star">
                          <span class="material-icons" aria-hidden="true">star</span>
                          Destacada
                        </span>
                      }
                    </span>
                    <ui-status [label]="p.statusLabel || ''" [tone]="statusTone(p)" />
                  </div>
                  <div class="promo-card-mobile-scope">{{ rowMeta(p) }}</div>
                  <div class="promo-card-mobile-benefit">
                    {{ p.benefitSummary }}
                    @if (p.repeats) {
                      <span class="promo-benefit__repeats">Se repite</span>
                    }
                  </div>
                  <div class="promo-card-mobile-vigencia">{{ validity(p).range }}</div>
                </a>
              }
            </div>
          }

          @if (!loading() && !error() && promos().length) {
            @if (grouped()) {
              <div class="promo-table-foot">Mostrando {{ shownCount() }}</div>
            } @else {
              <ui-paginator
                class="promo-table-foot"
                [page]="page()"
                (pageChange)="setPage($event)"
                [size]="pageSize"
                [total]="total()"
              />
            }
          }
        </ui-card>
      </div>
    </section>
  `,
  styles: [
    `
      .promo-updated-label {
        font-size: 12px;
        color: var(--ink-muted);
        white-space: nowrap;
      }
      .promo-spin {
        animation: promo-spin 0.9s linear infinite;
      }
      @keyframes promo-spin {
        to {
          transform: rotate(360deg);
        }
      }
      .promo-blocks {
        display: flex;
        flex-direction: column;
        gap: var(--sp-5);
      }
      .promo-filters__grid {
        display: grid;
        grid-template-columns: minmax(220px, 1.4fr) repeat(5, minmax(140px, 1fr));
        gap: 12px;
        align-items: end;
      }
      .promo-filters__foot {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 14px;
      }
      .promo-filters__spacer {
        flex: 1;
      }
      .promo-filters__chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 28px;
        padding: 0 4px 0 10px;
        border-radius: var(--radius-pill);
        background: var(--accent-wash);
        color: var(--accent-ink);
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
      }
      .promo-filters__chip button {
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
      .promo-filters__chip button:hover {
        background: color-mix(in srgb, var(--accent) 16%, transparent);
      }
      .promo-filters__chip button:focus-visible {
        outline: var(--border-focus);
        outline-offset: 1px;
      }
      .promo-filters__chip .material-icons {
        font-size: 14px;
      }
      @container content (max-width: 1250px) {
        .promo-filters__grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .promo-filters__search {
          grid-column: 1 / -1;
        }
      }
      @container content (max-width: 640px) {
        .promo-filters__grid {
          grid-template-columns: 1fr;
        }
      }
      .promo-skeleton__group,
      .promo-skeleton__row {
        display: flex;
        align-items: center;
        gap: var(--sp-4);
        padding: 0 var(--sp-3);
        border-bottom: 1px solid var(--hairline);
      }
      .promo-skeleton__group {
        height: 44px;
        background: var(--surface-sunk);
      }
      .promo-skeleton__row {
        height: 64px;
      }
      .promo-table-card__alert {
        display: block;
        margin-bottom: var(--sp-3);
      }
      .promo-table-summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--sp-3);
        margin-bottom: var(--sp-2);
        font-size: 13px;
        color: var(--ink-muted);
      }
      .promo-table-summary b {
        color: var(--ink);
        font-weight: 600;
      }
      .promo-table-summary__tools {
        display: flex;
        gap: 4px;
      }
      .promo-table-summary__tools .material-icons {
        font-size: 18px;
      }
      .promo-table {
        table-layout: fixed;
        min-width: 960px;
      }
      .promo-col-name {
        width: 24%;
      }
      .promo-col-scope {
        width: 17%;
      }
      .promo-col-benefit {
        width: 150px;
      }
      .promo-col-validity {
        width: 150px;
      }
      .promo-col-reach {
        width: 170px;
      }
      .promo-col-status {
        width: 112px;
      }
      .promo-col-actions {
        width: 124px;
      }
      .promo-row {
        cursor: pointer;
      }
      .promo-table td {
        border-bottom: 1px solid var(--hairline);
      }
      .promo-name {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .promo-name__link {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: 600;
        color: var(--ink);
        text-decoration: none;
      }
      .promo-name__link:hover {
        color: var(--accent-ink);
      }
      .promo-name__star {
        flex: none;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        height: 20px;
        padding: 0 7px;
        border-radius: 6px;
        background: var(--highlight-wash);
        color: var(--highlight);
        font-size: 11px;
        font-weight: 600;
      }
      .promo-name__star .material-icons {
        font-size: 13px;
      }
      .promo-name__meta {
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .promo-cell-scope {
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--ink);
      }
      .promo-benefit {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .promo-benefit__chip {
        display: inline-block;
        min-width: 0;
        max-width: 100%;
        height: 24px;
        padding: 0 9px;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 24px;
        border-radius: 7px;
        background: var(--accent-wash);
        color: var(--accent-ink);
        font-size: 12px;
        font-weight: 700;
      }
      .promo-benefit__repeats {
        flex: none;
        display: inline-flex;
        align-items: center;
        height: 20px;
        padding: 0 6px;
        border-radius: 5px;
        border: 1px solid var(--accent-ink);
        color: var(--accent-ink);
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .promo-reach {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .promo-reach__scope {
        max-width: 100%;
        margin-top: 4px;
      }
      .promo-reach__text {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .promo-row-actions {
        text-align: right;
      }
      .promo-actions-inner {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
      }
      .promo-table-foot {
        display: block;
        margin-top: 14px;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .promo-sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
      }
      @container content (max-width: 1100px) {
        /* Prioridad baja (DESIGN.md §12): la columna se colapsa entera. */
        .promo-table col[data-priority='low'] {
          width: 0;
          visibility: collapse;
        }
        .promo-table {
          min-width: 760px;
        }
        .promo-col-name {
          width: auto;
        }
      }
      .promo-table-mobile {
        display: none;
      }
      /* md 107 §5: fila guardada, "fila elegida" (DESIGN.md §11.3) que se desvanece. */
      .promo-row-saved > td {
        animation: promo-row-saved-fade 2000ms var(--ease-standard) both;
      }
      .promo-row-saved > td:first-child {
        box-shadow: inset 3px 0 0 var(--accent);
      }
      @keyframes promo-row-saved-fade {
        0%,
        60% {
          background: var(--accent-wash);
        }
        100% {
          background: transparent;
        }
      }

      @media (max-width: 767px) {
        .promo-table-desktop {
          display: none;
        }
        .promo-table-mobile {
          display: grid;
          gap: 10px;
        }
        .promo-card-mobile {
          display: block;
          border: 1px solid var(--hairline);
          padding: 12px 14px;
          text-decoration: none;
          color: var(--ink);
        }
        .promo-card-mobile-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .promo-card-mobile-name {
          font-weight: 800;
          font-size: 15px;
        }
        .promo-card-mobile-scope {
          font-size: 13px;
          margin-top: 6px;
        }
        .promo-card-mobile-benefit {
          font-size: 13px;
          font-weight: 800;
          color: var(--accent-ink);
        }
        .promo-card-mobile-vigencia {
          font-size: 12px;
          color: var(--ink-muted);
          margin-top: 4px;
        }
      }
    `,
  ],
})
export class PromoListPage implements OnInit, OnDestroy {
  private promoSvc = inject(PromoService);
  private lookupSvc = inject(LookupService);
  private catalogLookupSvc = inject(CatalogLookupService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);
  protected readonly benefitOptions = [
    { value: '', label: 'Todos' },
    ...BENEFIT_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
  ];
  protected brandOptions = signal<{ value: string; label: string }[]>([
    { value: '', label: 'Todas' },
  ]);
  protected channelOptions = signal<{ value: string; label: string }[]>([
    { value: '', label: 'Todos' },
  ]);

  /**
   * Vista y filtros (md 107 §6.2–6.3). Van a la URL en cada cambio; un solo
   * `computed` arma los parámetros de GET /promos y la carga usa
   * `switchMap` (cancela la petición anterior).
   */
  protected filters = signal<PromoFilterState>(
    this.initialFilters(this.route.snapshot.queryParams),
  );
  /** Lo que se escribe en Buscar; pasa a `filters.name` con 300 ms de pausa. */
  protected nameInput = signal(this.filters().name);
  private listParams = computed(() => toListFilters(this.filters()));

  /** "Agrupar por marca" (md 107 §6.4): encendido por defecto, vive con la pantalla. */
  protected grouped = signal(true);
  /** Página (desde 0) cuando no se agrupa. */
  protected page = signal(0);
  protected readonly pageSize = PAGE_SIZE;
  protected total = signal(0);
  protected overLimit = computed(() => this.grouped() && this.total() > GROUPED_SIZE);
  protected filtersActive = computed(() => hasActiveFilters(this.filters()));
  /** Vacío de la vista sin filtros (md 107 §8). */
  protected emptyView = computed(() => emptyViewState(this.filters().view));

  /** `undefined` = cargando; `null` = falló (contadores en "—"). */
  protected counts = signal<PromoCounts | null | undefined>(undefined);
  protected overdueDrafts = computed(() => this.counts()?.overdueDrafts ?? 0);
  protected metaLine = computed(() => {
    const c = this.counts();
    if (!c) return '';
    return (
      `${c.total} ${c.total === 1 ? 'campaña' : 'campañas'} · ` +
      `${c.current} vigentes · ${c.drafts} borradores`
    );
  });
  protected quickViews = computed<UiQuickView<PromoView>[]>(() => {
    const c = this.counts();
    return PROMO_VIEWS.map((v) => {
      const count = c === undefined ? undefined : c === null ? null : c[v.count];
      return {
        value: v.value,
        label: viewLabel(v, c ?? null),
        icon: v.icon,
        count,
        tone: v.value === 'vencen' && typeof count === 'number' && count > 0 ? 'warn' : undefined,
      };
    });
  });

  /** Vendedores elegibles (todos los canales): se piden una vez y se busca en local. */
  private salespeople$ = this.promoSvc.eligibleSalespeople().pipe(
    catchError(() => of([] as SalespersonTarget[])),
    shareReplay(1),
  );
  private salespeople = signal<SalespersonTarget[]>([]);
  protected searchSalespeople = (q: string): Observable<UiLookupItem[]> =>
    this.salespeople$.pipe(
      map((list) =>
        list
          .filter((v) => matchesSearch(`${v.code} ${v.name}`, q))
          .slice(0, 30)
          .map((v) => ({
            id: v.userId,
            name: `${v.code} · ${v.name}`,
            extraInfo: v.salesChannelName,
          })),
      ),
    );
  protected searchSegments = (q: string): Observable<UiLookupItem[]> =>
    this.lookupSvc.segments(q, { limit: 8 }).pipe(
      map((items) => items.map((i) => ({ id: i.id!, name: i.name ?? '' }))),
      catchError(() => of([])),
    );
  protected salespersonItem = computed<UiLookupItem | null>(() => {
    const id = this.filters().salespersonId;
    if (id === null) return null;
    const v = this.salespeople().find((x) => x.userId === id);
    return { id, name: v ? `${v.code} · ${v.name}` : '' };
  });
  protected segmentItem = computed<UiLookupItem | null>(() => {
    const f = this.filters();
    return f.segmentId === null ? null : { id: f.segmentId, name: f.segmentName };
  });
  protected chips = computed(() => {
    const f = this.filters();
    const v = this.salespeople().find((x) => x.userId === f.salespersonId);
    return filterChips(f, {
      brand: this.optionLabel(this.brandOptions(), f.brandId),
      channel: this.optionLabel(this.channelOptions(), f.channelId),
      salesperson: v ? `${v.code} ${v.name.split(' ').slice(0, 2).join(' ')}` : '',
    });
  });

  protected loadedPromos = signal<PromoSummary[]>([]);
  /** Orden del backend (md 107 §6.4). */
  protected promos = computed(() => this.loadedPromos());
  private today = signal(todayIso());
  protected groups = computed(() =>
    this.grouped() ? groupByBrand(this.loadedPromos(), this.today()) : [],
  );

  /**
   * Grupos abiertos — md 107 §6.4: cerrados por defecto; con algún filtro
   * activo se abren todos solos y, al quitarlos, vuelven al estado manual.
   * Mientras se filtra, lo que el usuario cierre se guarda aparte.
   */
  private openGroups = signal<ReadonlySet<string>>(new Set());
  private closedWhileFiltering = signal<ReadonlySet<string>>(new Set());
  protected isOpen = (key: string) =>
    this.filtersActive() ? !this.closedWhileFiltering().has(key) : this.openGroups().has(key);

  protected tableItems = computed<PromoTableItem[]>(() => {
    if (!this.grouped()) {
      return this.loadedPromos().map((p) => ({ id: `p${p.promoId}`, promo: p }));
    }
    const items: PromoTableItem[] = [];
    for (const g of this.groups()) {
      items.push({ id: `g${g.key}`, group: g });
      if (this.isOpen(g.key)) {
        for (const p of g.rows) items.push({ id: `p${p.promoId}`, promo: p });
      }
    }
    return items;
  });

  protected shownCount = computed(() => this.loadedPromos().length);
  /** Con grupos: el contador de la vista (de `/counts`); sin grupos, el total de la consulta. */
  protected ofCount = computed(() => {
    const c = this.counts();
    if (!this.grouped() || !c) return this.total();
    return c[viewDef(this.filters().view).count];
  });
  protected loading = signal(true);
  protected error = signal(false);
  private countsLoading = signal(false);
  protected refreshing = computed(() => this.loading() || this.countsLoading());
  protected lastLoadedAt = signal<Date | null>(null);
  protected validity = (p: PromoSummary): PromoValidity => promoValidity(p, this.today());
  protected reach = reachChip;
  protected statusTone = (p: PromoSummary): UiStatusTone =>
    STATUS_TONES[p.statusLabel ?? ''] ?? 'neutral';
  protected timeText = (d: Date) =>
    d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });

  /** Fila recién guardada desde el asistente, resaltada ~2 s (md 107 §5). */
  protected highlightId = signal<number | null>(null);
  /** Id que espera la próxima carga para resaltarse. */
  private pendingHighlight: number | null = null;
  private highlightTimer: ReturnType<typeof setTimeout> | null = null;

  /** Sube para volver a pedir el listado con los mismos filtros. */
  private listTick = signal(0);
  // Esta pantalla queda cacheada (no destruida) al entrar a un detalle o al
  // asistente — ListRouteReuseStrategy — así que el regreso de foco de la
  // ventana solo debe disparar la carga mientras el usuario sigue aquí.
  private onListRoute = true;

  constructor() {
    // Buscar: 300 ms de pausa antes de pedir.
    toObservable(this.nameInput)
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe((name) => {
        if (name !== this.filters().name) this.patch({ name });
      });
    // Un solo origen de parámetros; switchMap cancela la petición anterior.
    toObservable(
      computed(() => ({
        params: this.listParams(),
        grouped: this.grouped(),
        page: this.page(),
        tick: this.listTick(),
      })),
    )
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(false);
        }),
        switchMap(({ params, grouped, page }) =>
          this.promoSvc
            .list({ ...params, page: grouped ? 0 : page, size: grouped ? GROUPED_SIZE : PAGE_SIZE })
            .pipe(
              map((res) => ({
                ok: true as const,
                rows: res.content ?? [],
                total: res.totalElements ?? res.content?.length ?? 0,
              })),
              catchError(() => of({ ok: false as const, rows: [] as PromoSummary[], total: 0 })),
            ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((r) => {
        this.loading.set(false);
        if (!r.ok) {
          this.error.set(true);
          return;
        }
        this.today.set(todayIso());
        this.loadedPromos.set(r.rows);
        this.total.set(r.total);
        this.lastLoadedAt.set(new Date());
        this.applyHighlight();
      });
    // La URL sigue a la vista y los filtros (al volver del detalle se recuperan).
    effect(() => {
      const params = filtersToParams(this.filters());
      untracked(() => {
        if (!this.onListRoute) return;
        this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { ...params, channelId: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      });
    });
  }

  ngOnInit() {
    this.loadLookups();
    this.loadCounts();
    this.salespeople$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((l) => this.salespeople.set(l));
    /**
     * Refresco automático — doc 98, parte 3.4 y md 107 §6.1: al volver del
     * asistente (crear/editar/duplicar), al recuperar el foco de la ventana
     * si pasaron más de 2 min, y por el botón Actualizar. Encender, apagar y
     * borrar recargan por su cuenta (ver cada acción más abajo).
     */
    const routeEntered$ = this.router.events.pipe(
      filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd),
      tap((ev) => {
        this.onListRoute = ev.urlAfterRedirects.split('?')[0].endsWith('/promociones');
      }),
      filter(() => this.onListRoute),
    );
    const focusRegained$ = fromEvent(window, 'focus').pipe(
      filter(() => this.onListRoute && this.shouldAutoRefresh()),
    );
    // md 107 §5: al volver del asistente, abrir la vista donde quedó la
    // promoción (sin filtros) y resaltar su fila. Se consume una sola vez:
    // así, al recargar la página no se resalta nada.
    routeEntered$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.onEnter());
    this.consumeSavedState();
    merge(routeEntered$, focusRegained$)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reloadAll());
  }

  ngOnDestroy() {
    if (this.highlightTimer) clearTimeout(this.highlightTimer);
  }

  private initialFilters(params: Params): PromoFilterState {
    const f = filtersFromParams(params);
    // Enlace "Ver promociones vigentes" del modal de edición — doc 100, parte 1.2.
    const legacyChannel = Number(params['channelId']);
    return Number.isInteger(legacyChannel) && legacyChannel > 0
      ? { ...f, channelId: legacyChannel }
      : f;
  }

  /** De vuelta a la pantalla (cacheada): el estado del asistente o la URL mandan. */
  private onEnter() {
    if (this.consumeSavedState()) return;
    const params = this.route.snapshot.queryParams;
    const hasOwn = [
      'vista',
      'q',
      'marca',
      'canal',
      'vendedor',
      'segmento',
      'premio',
      'repite',
      'channelId',
    ].some((k) => params[k] != null);
    if (hasOwn) {
      this.setFilters(this.initialFilters(params));
    } else {
      // Sin parámetros (p. ej. Cancelar del asistente): se conservan los de la pantalla.
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: filtersToParams(this.filters()),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  private consumeSavedState(): boolean {
    const saved = readPromoSavedState(history.state);
    if (!saved) return false;
    history.replaceState({ ...history.state, [PROMO_SAVED_STATE_KEY]: null }, '');
    this.setFilters({ ...EMPTY_PROMO_FILTERS, view: viewFromLanding(saved.view) });
    this.pendingHighlight = saved.promoId;
    return true;
  }

  /** Tras la carga: resalta la fila guardada y la trae a la vista si no se ve. */
  private applyHighlight() {
    const id = this.pendingHighlight;
    if (id === null) return;
    this.pendingHighlight = null;
    // Con grupos, se abre el de la marca de la promoción guardada.
    const promo = this.loadedPromos().find((p) => p.promoId === id);
    if (promo && this.grouped() && !this.filtersActive()) {
      const key = brandGroupKey(promo);
      this.openGroups.update((set) => new Set(set).add(key));
    }
    this.highlightId.set(id);
    if (this.highlightTimer) clearTimeout(this.highlightTimer);
    this.highlightTimer = setTimeout(() => this.highlightId.set(null), HIGHLIGHT_MS);
    // Tras pintar el grupo recién abierto.
    setTimeout(() =>
      requestAnimationFrame(() => {
        const row = document.querySelector(`tr[data-promo-id="${id}"]`);
        row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }),
    );
  }

  /** Puerta del regreso de foco — doc 98, parte 3.4: solo si ya pasaron 2 min desde la última carga. */
  private shouldAutoRefresh(): boolean {
    if (this.refreshing()) return false;
    const last = this.lastLoadedAt();
    return !last || Date.now() - last.getTime() >= 120_000;
  }

  /** Actualizar (md 107 §6.1): `/counts` y el listado, en paralelo. */
  protected refreshNow() {
    if (this.refreshing()) return;
    this.reloadAll();
  }

  private reloadAll() {
    this.loadCounts();
    this.reloadList();
  }

  protected reloadList() {
    this.listTick.update((n) => n + 1);
  }

  private loadCounts() {
    this.countsLoading.set(true);
    this.promoSvc.counts().subscribe({
      next: (c) => {
        this.counts.set(c);
        this.countsLoading.set(false);
      },
      error: () => {
        this.counts.set(null);
        this.countsLoading.set(false);
      },
    });
  }

  // ---- Vista y filtros ----

  private setFilters(f: PromoFilterState) {
    this.filters.set(f);
    this.page.set(0);
    this.closedWhileFiltering.set(new Set());
    this.nameInput.set(f.name);
  }

  /** Cambiar de vista conserva los filtros. */
  protected setView(view: PromoView) {
    this.filters.update((f) => ({ ...f, view }));
    this.page.set(0);
  }

  protected patch(change: Partial<PromoFilterState>) {
    this.filters.update((f) => ({ ...f, ...change }));
    this.page.set(0);
    // Un filtro nuevo vuelve a abrir todos los grupos.
    this.closedWhileFiltering.set(new Set());
  }

  // ---- Tabla: grupos y páginas ----

  protected setGrouped(on: boolean) {
    this.grouped.set(on);
    this.page.set(0);
  }

  protected setPage(page: number) {
    this.page.set(page);
    document.querySelector('.promo-table-card')?.scrollIntoView({ block: 'start' });
  }

  protected toggleGroup(key: string) {
    const target = this.filtersActive() ? this.closedWhileFiltering : this.openGroups;
    target.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected openAll() {
    if (this.filtersActive()) this.closedWhileFiltering.set(new Set());
    else this.openGroups.set(new Set(this.groups().map((g) => g.key)));
  }

  protected closeAll() {
    const all = new Set(this.groups().map((g) => g.key));
    if (this.filtersActive()) this.closedWhileFiltering.set(all);
    else this.openGroups.set(new Set());
  }

  /** "Una línea meta": con grupos el tipo; sin grupos, antepone la marca. */
  protected rowMeta(p: PromoSummary): string {
    const type = p.promoTypeName || p.promoType || '';
    return !this.grouped() && p.brandName ? `${p.brandName} · ${type}` : type;
  }

  protected reachColor(kind: 'salespeople' | 'segment' | 'customers'): string {
    return kind === 'salespeople'
      ? 'var(--chart-series-2)'
      : kind === 'segment'
        ? 'var(--chart-series-5)'
        : 'var(--ink-muted)';
  }

  /** Clic en la fila (fuera de enlaces, botones y menú) abre el detalle. */
  protected onRowClick(ev: MouseEvent, p: PromoSummary) {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('a, button, ui-menu, [role="menu"]')) return;
    this.goToDetail(p);
  }

  protected removeChip(key: PromoFilterKey) {
    this.setFilters(removeFilter(this.filters(), key));
  }

  /** Quita todos los filtros, pero no la vista. */
  protected clearAll() {
    this.setFilters(clearFilters(this.filters()));
  }

  protected idText(id: number | null): string {
    return id === null ? '' : String(id);
  }

  protected idOf(value: string): number | null {
    const n = Number(value);
    return value && Number.isInteger(n) && n > 0 ? n : null;
  }

  protected benefitOf(value: string): PromoBenefitType | null {
    return BENEFIT_TYPE_OPTIONS.some((o) => o.value === value) ? (value as PromoBenefitType) : null;
  }

  private optionLabel(options: { value: string; label: string }[], id: number | null): string {
    return options.find((o) => o.value === String(id))?.label ?? '';
  }

  private loadLookups() {
    this.catalogLookupSvc.brands().subscribe((items) => {
      this.brandOptions.set([
        { value: '', label: 'Todas' },
        ...items.map((b) => ({ value: String(b.brandId), label: b.name })),
      ]);
    });
    this.lookupSvc.salesChannels().subscribe((items) => {
      this.channelOptions.set([
        { value: '', label: 'Todos' },
        // "Ninguno" (id 0) nunca se ofrece en promociones — doc 98, parte 1.4.
        ...items
          .filter((i) => i.id !== 0)
          .map((i) => ({ value: String(i.id), label: i.name ?? '' })),
      ]);
    });
  }

  protected goToDetail(p: PromoSummary) {
    this.router.navigate(['/promociones', p.promoId]);
  }

  protected goToWizard() {
    this.router.navigate(['/promociones/nueva']);
  }

  protected duplicate(p: PromoSummary) {
    this.router.navigate(['/promociones/nueva'], { queryParams: { duplicateFrom: p.promoId } });
  }

  protected edit(p: PromoSummary) {
    // Con definitionEditable = false el propio asistente redirige al
    // detalle (sección 7.1): no hace falta duplicar ese chequeo aquí.
    this.router.navigate(['/promociones', p.promoId, 'editar']);
  }

  protected simulate(p: PromoSummary) {
    this.router.navigate(['/promociones/simular'], { queryParams: { promoId: p.promoId } });
  }

  protected activate(p: PromoSummary) {
    this.promoSvc.approve(p.promoId!).subscribe(() => this.reloadAll());
  }

  protected remove(p: PromoSummary) {
    this.dialog
      .confirm({
        title: 'Borrar promoción',
        message: '¿Borrar esta promoción? Esta acción no se puede deshacer.',
        confirmLabel: 'Borrar',
        destructive: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.promoSvc.remove(p.promoId!).subscribe({
          next: () => this.reloadAll(),
          error: (err) => {
            const detalle = err?.error?.detail ?? err?.error?.message;
            this.toast.error(
              detalle || 'No pudimos borrar la promoción: ya se aplicó en algún pedido.',
            );
          },
        });
      });
  }

  protected deactivate(p: PromoSummary) {
    this.promoSvc.deactivate(p.promoId!).subscribe(() => this.reloadAll());
  }
}
