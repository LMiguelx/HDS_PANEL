import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, map } from 'rxjs';
import { UiButton } from '../../shared/ui/button/button';
import { UiField, UiFieldOption } from '../../shared/ui/field/field';
import { UiTypeahead, UiLookupItem } from '../../shared/ui/typeahead/typeahead';
import { UiTable } from '../../shared/ui/table/table';
import { UiStatus } from '../../shared/ui/status/status';
import { UiEmpty } from '../../shared/ui/empty/empty';
import { UiBadge } from '../../shared/ui/badge/badge';
import { HasPermissionDirective } from '../../shared/directives/has-permission';
import { LookupService, toUiLookup } from '../promos/lookup';
import { CustomerService } from './customer';
import {
  AdminCustomerOrderThisMonthFilter,
  AdminCustomerRow,
  AdminCustomerStatusFilter,
  OrderPeriodView,
} from '../../shared/models/customer.models';
import { ratingText, lastOrderAtText } from './customer-format';
import { phoneView } from '../../shared/utils/phone-view';
import { dateText, dateTimeText } from '../assignments/assignment-format';

const NO_SALESPERSON: UiLookupItem = { id: -1, name: 'Sin vendedor' };

const STATUS_OPTIONS: UiFieldOption[] = [
  { value: 'ACTIVE', label: 'Activos' },
  { value: 'INACTIVE', label: 'Inactivos' },
  { value: 'ALL', label: 'Todos' },
];
const ORDER_THIS_MONTH_OPTIONS: UiFieldOption[] = [
  { value: '', label: 'Todos' },
  { value: 'WITH', label: 'Con pedido' },
  { value: 'WITHOUT', label: 'Sin pedido' },
];
const SIZE_OPTIONS: UiFieldOption[] = [
  { value: '20', label: '20 por página' },
  { value: '50', label: '50 por página' },
  { value: '100', label: '100 por página' },
];

interface FilterOverride {
  q?: string;
  status?: AdminCustomerStatusFilter;
  orderThisMonth?: AdminCustomerOrderThisMonthFilter | '';
  salespersonId?: string;
  salespersonName?: string;
  withoutSalesperson?: boolean;
  page?: number;
  size?: number;
}

/**
 * Buscador admin de clientes (GET /api/admin/customers) — doc 97, parte 2.
 * Filtros y página en la URL, mismo patrón que Cartera (doc 68). El mes
 * comercial en curso (doc 97, parte 1) se carga una sola vez, no depende de
 * los filtros.
 */
@Component({
  selector: 'app-customer-search',
  imports: [
    UiButton,
    UiField,
    UiTypeahead,
    UiTable,
    UiStatus,
    UiEmpty,
    UiBadge,
    HasPermissionDirective,
  ],
  template: `
    <section class="cs-page">
      <div class="cs-head">
        <div>
          <h1>Clientes</h1>
          <div class="cs-sub-row">
            <p class="cs-sub">{{ countText() }}</p>
            @if (orderPeriod(); as p) {
              <span class="cs-period-chip" [title]="periodTooltip()">
                <span class="material-icons" aria-hidden="true">event</span>
                Pedidos de {{ p.label }} · {{ periodRangeText() }}
              </span>
            }
          </div>
        </div>
        <button
          uiButton
          variant="primary"
          *hasPermission="'customer.create'"
          (click)="goToNewCustomer()"
        >
          Nuevo cliente
        </button>
      </div>

      <div class="cs-filters">
        <ui-field
          label="Buscar"
          icon="search"
          placeholder="Nombre, código o documento"
          [(value)]="searchDraft"
        />
        <ui-field
          label="Estado"
          type="select"
          [value]="statusFilter()"
          [options]="statusOptions"
          (valueChange)="onStatusChange($event)"
        />
        <ui-field
          label="Este mes"
          type="select"
          [value]="orderThisMonthFilter()"
          [options]="orderThisMonthOptions"
          (valueChange)="onOrderThisMonthChange($event)"
        />
        <ui-typeahead
          label="Vendedor"
          [clearOnPick]="false"
          [search]="vendorSearch"
          [selected]="vendorFilter()"
          (selectedChange)="onVendorChange($event)"
        />
        @if (hasActiveFilters()) {
          <div class="cs-filters-info">
            <span class="cs-filters-count">{{ activeFilterCount() }} filtros</span>
            <button type="button" class="cs-clear" (click)="clearFilters()">Limpiar</button>
          </div>
        }
      </div>

      <ui-table
        [loading]="loading()"
        [error]="error()"
        errorMessage="No pudimos cargar los clientes."
        [empty]="!loading() && !error() && rows().length === 0"
        (retry)="load()"
      >
        <div empty>
          @if (hasActiveFilters()) {
            <ui-empty
              title="No hay clientes con estos filtros"
              actionLabel="Limpiar filtros"
              (action)="clearFilters()"
            />
          } @else {
            <ui-empty title="Aún no hay clientes" />
          }
        </div>

        <table class="ui-table-grid cs-table-desktop">
          <thead>
            <tr>
              <th class="cs-col-client">Cliente</th>
              <th class="cs-col-doc">Documento</th>
              <th class="cs-col-address">Dirección</th>
              <th class="cs-col-phone">Teléfono</th>
              <th class="cs-col-vendor">Vendedor</th>
              <th class="cs-col-month">Este mes</th>
              <th class="cs-col-last">Último pedido</th>
              <th class="cs-col-visit">Visita hoy</th>
              <th class="cs-col-rating">Calificación</th>
              <th class="cs-col-link"></th>
            </tr>
          </thead>
          <tbody>
            @for (c of rows(); track c.customerId) {
              <tr
                class="cs-row"
                [class.cs-row-inactive]="showInactiveDimmed(c)"
                tabindex="0"
                role="button"
                (click)="openCustomer(c)"
                (keydown.enter)="openCustomer(c)"
              >
                <td class="cs-col-client">
                  <div class="cs-name-row" [title]="c.businessName">
                    <span class="cs-name">{{ c.businessName }}</span>
                    @if (showInactiveDimmed(c)) {
                      <ui-badge>Inactivo</ui-badge>
                    }
                  </div>
                  <div class="cs-code">{{ c.code }}</div>
                </td>
                <td class="cs-col-doc cs-muted">{{ c.documentNumber }}</td>
                <td class="cs-col-address cs-muted cs-ellipsis" [title]="c.address || ''">
                  {{ c.address || '—' }}
                </td>
                <td class="cs-col-phone">
                  @let phone = phoneView(c.phone);
                  <div class="cs-phone-cell" [class.cs-phone-cell-centered]="phone.text === '—'">
                    @if (phone.text !== '—') {
                      <span class="cs-phone-number cs-muted">{{ phone.text }}</span>
                    }
                    @if (phone.needsReview) {
                      <ui-badge>Revisar teléfono</ui-badge>
                    }
                  </div>
                </td>
                <td class="cs-col-vendor cs-ellipsis">
                  @if (c.salespersonName) {
                    <span [title]="c.salespersonName">{{ c.salespersonName }}</span>
                  } @else {
                    <span class="cs-muted">Sin vendedor</span>
                  }
                </td>
                <td class="cs-col-month">
                  <ui-badge [tone]="c.hasOrderInCycle ? 'success' : 'neutral'">
                    {{ c.hasOrderInCycle ? 'Con pedido' : 'Sin pedido' }}
                  </ui-badge>
                </td>
                <td class="cs-col-last cs-muted" [title]="dateTimeText(c.lastOrderAt)">
                  {{ lastOrderAtText(c.lastOrderAt) }}
                </td>
                <td class="cs-col-visit">
                  @if (c.visitStatusName) {
                    <ui-status [label]="c.visitStatusName" />
                  } @else {
                    <span class="cs-muted">Sin visita hoy</span>
                  }
                </td>
                <td class="cs-col-rating cs-muted">{{ ratingText(c.rating) }}</td>
                <td class="cs-col-link">
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    (click)="$event.stopPropagation(); openCustomer(c)"
                  >
                    Ver ficha
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>

        <div class="cs-cards-mobile">
          @for (c of rows(); track c.customerId) {
            <div
              class="cs-card-mobile"
              [class.cs-row-inactive]="showInactiveDimmed(c)"
              tabindex="0"
              role="button"
              (click)="openCustomer(c)"
              (keydown.enter)="openCustomer(c)"
            >
              <div class="cs-name-row">
                <span class="cs-card-mobile-name">{{ c.businessName }}</span>
                @if (showInactiveDimmed(c)) {
                  <ui-badge>Inactivo</ui-badge>
                }
              </div>
              <div class="cs-muted">{{ c.code }} · {{ c.documentNumber }}</div>
              <div class="cs-muted">{{ c.address || 'Sin dirección' }}</div>
              <div class="cs-muted">{{ c.salespersonName || 'Sin vendedor' }}</div>
              <div class="cs-card-mobile-row">
                <ui-badge [tone]="c.hasOrderInCycle ? 'success' : 'neutral'">
                  {{ c.hasOrderInCycle ? 'Con pedido' : 'Sin pedido' }}
                </ui-badge>
                <span class="cs-muted">{{ lastOrderAtText(c.lastOrderAt) }}</span>
              </div>
              <div class="cs-muted">{{ ratingText(c.rating) }}</div>
            </div>
          }
        </div>
      </ui-table>

      @if (!loading() && !error() && rows().length > 0) {
        <div class="cs-pager">
          <span class="cs-pager-count">{{ countText() }}</span>
          <div class="cs-pager-nav">
            <button
              uiButton
              variant="secondary"
              size="sm"
              [disabled]="page() === 0"
              (click)="prevPage()"
            >
              Anterior
            </button>
            <span class="cs-pager-label"
              >Mostrando {{ pageFrom() }}–{{ pageTo() }} de {{ totalElements() }}</span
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
          </div>
          <ui-field
            label=""
            type="select"
            [value]="String(size())"
            [options]="sizeOptions"
            (valueChange)="onSizeChange($event)"
          />
        </div>
      }
    </section>
  `,
  styles: [
    `
      .cs-page {
        width: 100%;
        box-sizing: border-box;
        padding: var(--sp-8);
      }
      .cs-head {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 24px;
        flex-wrap: wrap;
      }
      h1 {
        font: var(--fw-display) var(--fs-display) / var(--lh-display) var(--font-sans);
        margin: 0 0 4px;
        color: var(--ink);
      }
      .cs-sub-row {
        display: flex;
        align-items: center;
        gap: var(--sp-4);
        flex-wrap: wrap;
      }
      .cs-sub {
        margin: 0;
        color: var(--ink-muted);
        font-size: 14px;
      }
      .cs-period-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: var(--fs-dense);
        font-weight: 700;
        color: var(--ink);
        background: var(--faint);
        border-radius: var(--radius-control, 0);
        padding: 4px 10px;
      }
      .cs-period-chip .material-icons {
        font-size: 15px;
        color: var(--ink-muted);
      }
      .cs-filters {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 12px;
        margin: 24px 0 0;
        padding-bottom: 20px;
        border-bottom: var(--border-hair);
      }
      .cs-filters > ui-field,
      .cs-filters > ui-typeahead {
        flex: 1 1 200px;
        min-width: 160px;
      }
      .cs-filters-info {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-left: auto;
        padding-bottom: 10px;
      }
      .cs-filters-count {
        font-size: 12px;
        color: var(--ink-muted);
      }
      .cs-clear {
        appearance: none;
        background: none;
        border: 0;
        cursor: pointer;
        font-family: var(--font-sans);
        font-size: 13px;
        font-weight: 700;
        color: var(--accent-ink);
        padding: 0;
      }
      .cs-table-desktop {
        width: 100%;
        table-layout: fixed;
      }
      .cs-table-desktop th,
      .cs-table-desktop td {
        vertical-align: middle;
      }
      .cs-table-desktop thead th {
        position: sticky;
        top: 0;
        background: var(--bg);
        z-index: 1;
      }
      .cs-col-client {
        width: 14%;
      }
      .cs-col-doc {
        width: 8%;
      }
      .cs-col-address {
        width: 18%;
      }
      .cs-col-phone {
        width: 10%;
      }
      .cs-col-vendor {
        width: 12%;
      }
      .cs-col-month {
        width: 8%;
      }
      .cs-col-last {
        width: 8%;
      }
      .cs-col-visit {
        width: 9%;
      }
      .cs-col-rating {
        width: 7%;
      }
      .cs-col-link {
        width: 7%;
        text-align: right;
      }
      .cs-ellipsis {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .cs-name-row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .cs-name {
        font-weight: 800;
        color: var(--ink);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .cs-code {
        font-size: 12px;
        color: var(--ink-muted);
        margin-top: 2px;
      }
      .cs-muted {
        color: var(--ink-muted);
        font-size: 13px;
      }
      .cs-phone-cell {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
      }
      /** Sin número guardado: solo el badge, centrado (sin el "—" de relleno). */
      .cs-phone-cell-centered {
        align-items: center;
      }
      .cs-phone-number {
        white-space: nowrap;
        font-variant-numeric: var(--tnum);
      }
      .cs-phone-cell ui-badge {
        white-space: nowrap;
      }
      .cs-row {
        cursor: pointer;
      }
      .cs-row:hover {
        background: var(--faint);
      }
      .cs-row:focus-visible {
        outline: var(--border-focus);
        outline-offset: -2px;
      }
      .cs-row-inactive {
        opacity: 0.6;
      }
      .cs-pager {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        margin-top: 24px;
        flex-wrap: wrap;
      }
      .cs-pager-count {
        font-size: 13px;
        color: var(--ink-muted);
      }
      .cs-pager-nav {
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .cs-pager-label {
        font-size: 13px;
        color: var(--ink-muted);
        font-variant-numeric: var(--tnum);
      }
      .cs-pager ui-field {
        width: 160px;
      }
      .cs-cards-mobile {
        display: none;
      }

      @media (max-width: 767px) {
        .cs-page {
          padding: var(--sp-4);
        }
        .cs-filters > ui-field,
        .cs-filters > ui-typeahead {
          flex: 1 1 100%;
        }
        .cs-filters-info {
          margin-left: 0;
        }
        .cs-table-desktop {
          display: none;
        }
        .cs-cards-mobile {
          display: grid;
          gap: 10px;
        }
        .cs-card-mobile {
          display: grid;
          gap: 4px;
          border: 1px solid var(--hairline);
          padding: 12px 14px;
          cursor: pointer;
        }
        .cs-card-mobile:hover {
          background: var(--faint);
        }
        .cs-card-mobile:focus-visible {
          outline: var(--border-focus);
          outline-offset: -2px;
        }
        .cs-card-mobile-name {
          font-weight: 800;
          font-size: 15px;
          color: var(--ink);
        }
        .cs-card-mobile-row {
          display: flex;
          align-items: center;
          gap: 8px;
        }
      }
    `,
  ],
})
export class CustomerSearchPage {
  private customerSvc = inject(CustomerService);
  private lookupSvc = inject(LookupService);
  private router = inject(Router);

  protected String = String;
  protected ratingText = ratingText;
  protected lastOrderAtText = lastOrderAtText;
  protected dateTimeText = dateTimeText;
  protected phoneView = phoneView;
  protected statusOptions = STATUS_OPTIONS;
  protected orderThisMonthOptions = ORDER_THIS_MONTH_OPTIONS;
  protected sizeOptions = SIZE_OPTIONS;

  qParam = input('', { alias: 'q' });
  statusParam = input('', { alias: 'status' });
  orderThisMonthParam = input('', { alias: 'orderThisMonth' });
  salespersonIdParam = input('', { alias: 'salespersonId' });
  salespersonNameParam = input('', { alias: 'salespersonName' });
  withoutSalespersonParam = input('', { alias: 'withoutSalesperson' });
  pageParam = input('', { alias: 'page' });
  sizeParam = input('', { alias: 'size' });

  protected searchDraft = signal('');
  protected statusFilter = signal<AdminCustomerStatusFilter>('ACTIVE');
  protected orderThisMonthFilter = signal<AdminCustomerOrderThisMonthFilter | ''>('');
  protected vendorFilter = signal<UiLookupItem | null>(null);
  protected page = signal(0);
  protected size = signal(20);

  protected rows = signal<AdminCustomerRow[]>([]);
  protected totalElements = signal(0);
  protected totalPages = signal(0);
  protected loading = signal(true);
  protected error = signal(false);

  protected orderPeriod = signal<OrderPeriodView | null>(null);

  protected vendorSearch = (q: string) =>
    this.lookupSvc
      .users(q, { role: 'VENDEDOR' })
      .pipe(map((items) => [NO_SALESPERSON, ...toUiLookup(items)]));

  protected hasActiveFilters = computed(
    () =>
      !!this.qParam() ||
      (this.statusParam() || 'ACTIVE') !== 'ACTIVE' ||
      !!this.orderThisMonthParam() ||
      !!this.salespersonIdParam() ||
      this.withoutSalespersonParam() === 'true',
  );
  protected activeFilterCount = computed(() => {
    let n = 0;
    if (this.qParam()) n++;
    if ((this.statusParam() || 'ACTIVE') !== 'ACTIVE') n++;
    if (this.orderThisMonthParam()) n++;
    if (this.salespersonIdParam() || this.withoutSalespersonParam() === 'true') n++;
    return n;
  });

  protected pageFrom = computed(() =>
    this.totalElements() === 0 ? 0 : this.page() * this.size() + 1,
  );
  protected pageTo = computed(() =>
    Math.min(this.totalElements(), (this.page() + 1) * this.size()),
  );

  /** "dd/MM" si el período no cruza de año, "dd/MM/yyyy" si sí (p. ej. Diciembre). */
  protected periodRangeText = computed(() => {
    const p = this.orderPeriod();
    if (!p) return '';
    const sameYear = p.from.slice(0, 4) === p.to.slice(0, 4);
    const fmt = (iso: string) => (sameYear ? dateText(iso).slice(0, 5) : dateText(iso));
    return `${fmt(p.from)} – ${fmt(p.to)}`;
  });
  protected periodTooltip = computed(() => {
    const p = this.orderPeriod();
    return p ? `Del ${dateText(p.from)} al ${dateText(p.to)}` : '';
  });

  private seedEffect = effect(() => {
    const q = this.qParam() ?? '';
    const status = (this.statusParam() || 'ACTIVE') as AdminCustomerStatusFilter;
    const orderThisMonth = (this.orderThisMonthParam() ?? '') as
      AdminCustomerOrderThisMonthFilter | '';
    const salespersonId = this.salespersonIdParam() ?? '';
    const salespersonName = this.salespersonNameParam() ?? '';
    const withoutSalesperson = this.withoutSalespersonParam() === 'true';
    const page = this.pageParam() ?? '';
    const size = this.sizeParam() ?? '';
    untracked(() => {
      this.searchDraft.set(q);
      this.statusFilter.set(status);
      this.orderThisMonthFilter.set(orderThisMonth);
      this.vendorFilter.set(
        withoutSalesperson
          ? NO_SALESPERSON
          : salespersonId && salespersonName
            ? { id: Number(salespersonId), name: salespersonName }
            : null,
      );
      this.page.set(page ? Number(page) : 0);
      this.size.set(size && Number(size) > 0 ? Number(size) : 20);
      this.load();
    });
  });

  constructor() {
    this.customerSvc.orderPeriod().subscribe({
      next: (p) => this.orderPeriod.set(p),
      error: () => this.orderPeriod.set(null),
    });

    toObservable(this.searchDraft)
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe((text) => {
        const trimmed = text.trim();
        if (trimmed.length === 1) return;
        if (trimmed === (this.qParam() ?? '')) return;
        this.navigateWithFilters({ q: trimmed, page: 0 });
      });
  }

  protected countText(): string {
    const n = this.totalElements();
    return n === 1 ? '1 cliente' : `${n.toLocaleString('es-PE')} clientes`;
  }

  /** Atenuado + badge "Inactivo" solo cuando el filtro deja ver inactivos junto a activos. */
  protected showInactiveDimmed(c: AdminCustomerRow): boolean {
    return this.statusFilter() !== 'ACTIVE' && !c.isActive;
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    const vendor = this.vendorFilter();
    this.customerSvc
      .adminSearch({
        q: this.searchDraft().trim().length >= 2 ? this.searchDraft().trim() : undefined,
        status: this.statusFilter(),
        orderThisMonth: this.orderThisMonthFilter() || undefined,
        salespersonId: vendor && vendor.id !== NO_SALESPERSON.id ? vendor.id : undefined,
        withoutSalesperson: vendor?.id === NO_SALESPERSON.id ? true : undefined,
        page: this.page(),
        size: this.size(),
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

  protected onStatusChange(value: string) {
    this.navigateWithFilters({ status: value as AdminCustomerStatusFilter, page: 0 });
  }

  protected onOrderThisMonthChange(value: string) {
    this.navigateWithFilters({
      orderThisMonth: (value || '') as AdminCustomerOrderThisMonthFilter | '',
      page: 0,
    });
  }

  protected onVendorChange(item: UiLookupItem | null) {
    this.navigateWithFilters({
      salespersonId: item && item.id !== NO_SALESPERSON.id ? String(item.id) : '',
      salespersonName: item && item.id !== NO_SALESPERSON.id ? item.name : '',
      withoutSalesperson: item?.id === NO_SALESPERSON.id,
      page: 0,
    });
  }

  protected onSizeChange(value: string) {
    this.navigateWithFilters({ size: Number(value) || 20, page: 0 });
  }

  protected clearFilters() {
    this.navigateWithFilters({
      q: '',
      status: 'ACTIVE',
      orderThisMonth: '',
      salespersonId: '',
      salespersonName: '',
      withoutSalesperson: false,
      page: 0,
    });
  }

  protected prevPage() {
    if (this.page() === 0) return;
    this.navigateWithFilters({ page: this.page() - 1 });
  }
  protected nextPage() {
    if (this.page() + 1 >= this.totalPages()) return;
    this.navigateWithFilters({ page: this.page() + 1 });
  }

  protected openCustomer(c: AdminCustomerRow) {
    this.router.navigate(['/clientes', c.customerId]);
  }

  protected goToNewCustomer() {
    this.router.navigateByUrl('/clientes/nuevo');
  }

  private navigateWithFilters(override: FilterOverride) {
    const vendor = this.vendorFilter();
    const next = {
      q: override.q ?? this.searchDraft(),
      status: override.status ?? this.statusFilter(),
      orderThisMonth: override.orderThisMonth ?? this.orderThisMonthFilter(),
      salespersonId:
        override.salespersonId ??
        (vendor && vendor.id !== NO_SALESPERSON.id ? String(vendor.id) : ''),
      salespersonName:
        override.salespersonName ?? (vendor && vendor.id !== NO_SALESPERSON.id ? vendor.name : ''),
      withoutSalesperson: override.withoutSalesperson ?? vendor?.id === NO_SALESPERSON.id,
      page: override.page ?? this.page(),
      size: override.size ?? this.size(),
    };
    this.router.navigate([], {
      queryParams: {
        q: next.q || null,
        status: next.status !== 'ACTIVE' ? next.status : null,
        orderThisMonth: next.orderThisMonth || null,
        salespersonId: next.salespersonId || null,
        salespersonName: next.salespersonId ? next.salespersonName || null : null,
        withoutSalesperson: next.withoutSalesperson ? 'true' : null,
        page: next.page || null,
        size: next.size !== 20 ? next.size : null,
      },
    });
  }
}
