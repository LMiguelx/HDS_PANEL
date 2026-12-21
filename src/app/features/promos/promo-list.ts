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
import { UiTable } from '../../shared/ui/table/table';
import { UiStatus } from '../../shared/ui/status/status';
import { UiBadge } from '../../shared/ui/badge/badge';
import { UiEmpty } from '../../shared/ui/empty/empty';
import { UiMenu } from '../../shared/ui/menu/menu';
import { UiAlert } from '../../shared/ui/alert/alert';
import { UiCard } from '../../shared/ui/card/card';
import { UiPageHead } from '../../shared/ui/page-head/page-head';
import { UiQuickView, UiQuickViews } from '../../shared/ui/quick-views/quick-views';
import { UiToggle } from '../../shared/ui/toggle/toggle';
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
import { vigenciaHintText, vigenciaPercent, vigenciaText } from './promo-format';
import { PROMO_SAVED_STATE_KEY, readPromoSavedState } from './domain/promo-saved';
import {
  BENEFIT_TYPE_OPTIONS,
  EMPTY_PROMO_FILTERS,
  PROMO_VIEWS,
  PromoFilterKey,
  PromoFilterState,
  PromoView,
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

/** Cuánto dura el resaltado de la fila guardada (md 107 §5). */
const HIGHLIGHT_MS = 2000;

@Component({
  selector: 'app-promo-list',
  imports: [
    RouterLink,
    UiButton,
    UiField,
    UiTable,
    UiStatus,
    UiBadge,
    UiEmpty,
    UiMenu,
    UiAlert,
    UiCard,
    UiPageHead,
    UiQuickViews,
    UiToggle,
    UiTypeahead,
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

        <ui-table
          [columns]="columns"
          [loading]="loading()"
          [error]="error()"
          errorMessage="No pudimos cargar las promociones."
          [empty]="!loading() && !error() && promos().length === 0"
          (retry)="reloadList()"
        >
          <div empty>
            @if (filtersActive()) {
              <ui-empty
                title="Tus filtros no encontraron nada"
                body="Prueba con otro nombre o quita algún filtro."
                actionLabel="Limpiar filtros"
                (action)="clearAll()"
              />
            } @else {
              <ui-empty
                title="Todavía no hay promociones"
                body="Crea la primera campaña para empezar a premiar a tus clientes."
                actionLabel="Nueva promoción"
                (action)="goToWizard()"
              />
            }
          </div>

          <table class="ui-table-grid promo-table-desktop">
            <colgroup>
              <col style="width: 20%" />
              <col style="width: 16%" />
              <col style="width: 16%" />
              <col style="width: 13%" />
              <col style="width: 15%" />
              <col style="width: 10%" />
              <col style="width: 10%" />
            </colgroup>
            <thead>
              <tr>
                <th>Promoción</th>
                <th>Qué debe comprar</th>
                <th>Qué gana</th>
                <th>Vigencia</th>
                <th>Canal</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (p of promos(); track p.promoId) {
                <tr
                  [attr.data-promo-id]="p.promoId"
                  [class.promo-row-saved]="highlightId() === p.promoId"
                >
                  <td>
                    <a [routerLink]="['/promociones', p.promoId]" class="promo-name-link">{{
                      p.name
                    }}</a>
                    @if (p.featured) {
                      <ui-badge tone="accent" class="promo-featured-badge"
                        ><span class="material-icons" aria-hidden="true">star</span>
                        Destacada</ui-badge
                      >
                    }
                    <div class="promo-type-sub">{{ p.promoTypeName || p.promoType }}</div>
                  </td>
                  <td class="promo-cell-muted">{{ p.scopeSummary }}</td>
                  <td>
                    <span class="promo-reward-badge">{{ p.benefitSummary }}</span>
                    @if (p.repeats) {
                      <span class="promo-badge-repeats">Se repite</span>
                    }
                  </td>
                  <td class="promo-vigencia-cell">
                    <div>{{ vigencia(p) }}</div>
                    @if (vigenciaHint(p)) {
                      <div
                        class="promo-vigencia-hint"
                        [class.promo-vigencia-hint-alert]="!p.active"
                      >
                        {{ vigenciaHint(p) }}
                      </div>
                    }
                    @if (p.active && vigenciaPct(p) != null) {
                      <div class="promo-vigencia-track">
                        <div class="promo-vigencia-fill" [style.width.%]="vigenciaPct(p)"></div>
                      </div>
                    }
                  </td>
                  <td>
                    <div class="promo-channel-chips">
                      @if (!p.salesChannelNames?.length) {
                        <ui-badge>Todos</ui-badge>
                      } @else {
                        @for (name of p.salesChannelNames; track name) {
                          <ui-badge>{{ name }}</ui-badge>
                        }
                      }
                    </div>
                  </td>
                  <td><ui-status [label]="p.statusLabel || ''" /></td>
                  <td class="promo-row-actions">
                    <div class="promo-actions-inner">
                      @if (p.statusLabel === 'Borrador' || p.statusLabel === 'Apagada') {
                        <button
                          type="button"
                          uiButton
                          variant="secondary"
                          size="sm"
                          *hasPermission="'promo.approve'"
                          (click)="activate(p)"
                        >
                          Publicar
                        </button>
                      } @else {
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
                      }
                      <ui-menu label="Ver, editar, activar, duplicar">
                        <button type="button" (click)="goToDetail(p)">Ver</button>
                        <button type="button" *hasPermission="'order.manage'" (click)="simulate(p)">
                          Simular
                        </button>
                        <button
                          type="button"
                          *hasPermission="'promo.create'"
                          (click)="duplicate(p)"
                        >
                          Duplicar
                        </button>
                        <button type="button" *hasPermission="'promo.create'" (click)="edit(p)">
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
                        <button type="button" *hasPermission="'promo.create'" (click)="remove(p)">
                          Borrar
                        </button>
                      </ui-menu>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>

          <div class="promo-table-mobile">
            @for (p of promos(); track p.promoId) {
              <a [routerLink]="['/promociones', p.promoId]" class="promo-card-mobile">
                <div class="promo-card-mobile-head">
                  <span class="promo-card-mobile-name"
                    >{{ p.name }}
                    @if (p.featured) {
                      <ui-badge tone="accent" class="promo-featured-badge"
                        ><span class="material-icons" aria-hidden="true">star</span>
                        Destacada</ui-badge
                      >
                    }
                  </span>
                  <ui-status [label]="p.statusLabel || ''" />
                </div>
                <div class="promo-card-mobile-scope">{{ p.scopeSummary }}</div>
                <div class="promo-card-mobile-benefit">
                  {{ p.benefitSummary }}
                  @if (p.repeats) {
                    <span class="promo-badge-repeats">Se repite</span>
                  }
                </div>
                <div class="promo-card-mobile-vigencia">{{ vigencia(p) }}</div>
              </a>
            }
          </div>
        </ui-table>

        <div class="promo-menu-hint">
          <strong>Menú de fila</strong> — ver y duplicar siempre; editar solo si la promoción está
          apagada; activar o desactivar según el estado. Nunca más de un botón visible por fila.
        </div>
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
      .promo-name-link {
        font-weight: 800;
        text-decoration: none;
        color: var(--ink);
      }
      .promo-name-link:hover {
        color: var(--accent);
      }
      .promo-type-sub {
        margin-top: 2px;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .promo-featured-badge {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        margin-left: 8px;
        vertical-align: middle;
      }
      .promo-featured-badge .material-icons {
        font-size: 13px;
      }
      .promo-reward-badge {
        display: inline-block;
        padding: 3px 10px;
        font-weight: 800;
        font-size: 13px;
        color: var(--accent-ink);
        background: color-mix(in srgb, var(--accent) 12%, transparent);
        border-radius: var(--radius-pill);
      }
      .promo-badge-repeats {
        display: inline-block;
        margin-left: 8px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        border: 1px solid var(--accent);
        color: var(--accent-ink);
      }
      .promo-cell-muted {
        color: var(--ink-muted);
        font-variant-numeric: var(--tnum);
      }
      .promo-vigencia-cell {
        font-variant-numeric: var(--tnum);
        min-width: 150px;
      }
      .promo-vigencia-hint {
        margin-top: 2px;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .promo-vigencia-hint-alert {
        color: var(--accent-ink);
        font-weight: 700;
      }
      .promo-vigencia-track {
        margin-top: 6px;
        width: 100px;
        height: 4px;
        background: var(--faint);
      }
      .promo-vigencia-fill {
        height: 100%;
        background: var(--success);
      }
      .promo-channel-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
      }
      .promo-row-actions {
        white-space: nowrap;
      }
      .promo-actions-inner {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
      }
      .promo-table-desktop {
        table-layout: fixed;
        width: 100%;
      }
      .promo-table-desktop th,
      .promo-table-desktop td {
        vertical-align: middle;
      }
      .promo-table-desktop thead th {
        position: sticky;
        top: 0;
        background: var(--bg);
        z-index: 1;
      }
      .promo-menu-hint {
        margin-top: 28px;
        padding: 16px 18px;
        border: 1px solid var(--hairline);
        background: var(--faint);
        font-size: 13px;
        color: var(--ink-muted);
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
  protected columns = [
    'Promoción',
    'Qué debe comprar',
    'Qué gana',
    'Vigencia',
    'Canal',
    'Estado',
    '',
  ];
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
  protected filtersActive = computed(() => hasActiveFilters(this.filters()));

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
  protected loading = signal(true);
  protected error = signal(false);
  private countsLoading = signal(false);
  protected refreshing = computed(() => this.loading() || this.countsLoading());
  protected lastLoadedAt = signal<Date | null>(null);
  protected vigencia = (p: PromoSummary) => vigenciaText(p.startDate, p.endDate);
  protected vigenciaHint = (p: PromoSummary) => vigenciaHintText(p);
  protected vigenciaPct = (p: PromoSummary) => vigenciaPercent(p.startDate, p.endDate);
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
    toObservable(computed(() => ({ params: this.listParams(), tick: this.listTick() })))
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.error.set(false);
        }),
        switchMap(({ params }) =>
          this.promoSvc.list({ ...params, page: 0, size: 500 }).pipe(
            map((page) => ({ ok: true as const, rows: page.content ?? [] })),
            catchError(() => of({ ok: false as const, rows: [] as PromoSummary[] })),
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
        this.loadedPromos.set(r.rows);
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
    this.highlightId.set(id);
    if (this.highlightTimer) clearTimeout(this.highlightTimer);
    this.highlightTimer = setTimeout(() => this.highlightId.set(null), HIGHLIGHT_MS);
    requestAnimationFrame(() => {
      const row = document.querySelector(`tr[data-promo-id="${id}"]`);
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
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
    this.nameInput.set(f.name);
  }

  /** Cambiar de vista conserva los filtros. */
  protected setView(view: PromoView) {
    this.filters.update((f) => ({ ...f, view }));
  }

  protected patch(change: Partial<PromoFilterState>) {
    this.filters.update((f) => ({ ...f, ...change }));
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
