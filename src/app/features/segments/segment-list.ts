import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, filter } from 'rxjs';
import { format, parseISO } from 'date-fns';
import { UiAlert } from '../../shared/ui/alert/alert';
import { UiButton } from '../../shared/ui/button/button';
import { UiCard } from '../../shared/ui/card/card';
import { UiEmpty } from '../../shared/ui/empty/empty';
import { UiField } from '../../shared/ui/field/field';
import { UiMenu } from '../../shared/ui/menu/menu';
import { UiPageHead } from '../../shared/ui/page-head/page-head';
import { UiSegmented } from '../../shared/ui/segmented/segmented';
import { UiSkeleton } from '../../shared/ui/skeleton/skeleton';
import { UiStatus } from '../../shared/ui/status/status';
import { UiTag } from '../../shared/ui/tag/tag';
import { UiDialogService } from '../../shared/ui/dialog/dialog';
import { ToastService } from '../../core/ui/toast';
import { downloadBlob, fileNameFromDisposition } from '../../shared/utils/export/download';
import { formatInt } from '../../shared/utils/number-format';
import { SegmentAdminService } from './segment-admin';
import { SegmentView } from './segment.models';
import { NewSegmentDialog } from './ui/new-segment-dialog';
import { ImportMembersDialog, ImportMembersDialogResult } from './ui/import-members-dialog';
import { RenameSegmentDialog, RenameSegmentDialogData } from './ui/rename-segment-dialog';
import {
  DEFAULT_SEGMENT_FILTERS,
  STATE_OPTIONS,
  SegmentFilters,
  SegmentStateFilter,
  SegmentUseFilter,
  USE_OPTIONS,
  emptyDeletableCount,
  filterSegments,
  inactiveMembersText,
  lastLoadText,
  segmentFiltersFromParams,
  segmentFiltersToParams,
  segmentsMetaText,
  usageCell,
} from './domain/segment-list';

/**
 * Segmentos — listado (md 108 §5). Se pide todo (con archivados) y los
 * filtros se aplican en el panel; viven en la URL para volver del detalle.
 */
@Component({
  selector: 'app-segment-list',
  imports: [
    RouterLink,
    UiAlert,
    UiButton,
    UiCard,
    UiEmpty,
    UiField,
    UiMenu,
    UiPageHead,
    UiSegmented,
    UiSkeleton,
    UiStatus,
    UiTag,
  ],
  template: `
    <section class="page seg-list">
      <ui-page-head title="Segmentos" [meta]="meta()">
        <button uiButton variant="primary" (click)="openNew()">
          <span class="material-icons" aria-hidden="true">add</span>
          Nuevo segmento
        </button>
      </ui-page-head>

      <div class="seg-list__blocks">
        @if (emptyCount() > 0) {
          <ui-alert tone="warn">
            <b>{{ emptyCount() }} segmentos activos están vacíos</b> y no se usan en ninguna
            promoción. Puedes eliminarlos.
            <button
              alertAction
              type="button"
              uiButton
              variant="secondary"
              size="sm"
              (click)="showEmpty()"
            >
              Ver vacíos
            </button>
          </ui-alert>
        }

        <ui-card variant="block">
          <div class="seg-list__filters">
            <ui-field
              class="seg-list__search"
              label="Buscar"
              icon="search"
              placeholder="Nombre o código del segmento"
              [value]="query()"
              (valueChange)="query.set($event)"
            />
            <div class="seg-list__filter">
              <span class="seg-list__label">Estado</span>
              <ui-segmented
                ariaLabel="Estado"
                [options]="stateOptions"
                [value]="filters().state"
                (valueChange)="setState($event)"
              />
            </div>
            <div class="seg-list__filter">
              <span class="seg-list__label">Uso</span>
              <ui-segmented
                ariaLabel="Uso"
                [options]="useOptions"
                [value]="filters().use"
                (valueChange)="setUse($event)"
              />
            </div>
          </div>

          @if (loading()) {
            <div class="seg-list__skeleton" role="status" aria-label="Cargando segmentos">
              @for (i of [1, 2, 3, 4, 5, 6]; track i) {
                <div class="seg-list__skeleton-row">
                  <ui-skeleton width="28%" [height]="12" />
                  <ui-skeleton width="10%" [height]="12" />
                  <ui-skeleton width="14%" [height]="12" />
                  <ui-skeleton width="14%" [height]="12" />
                  <ui-skeleton width="10%" [height]="12" />
                </div>
              }
            </div>
          } @else if (error()) {
            <ui-empty
              variant="error"
              icon="error_outline"
              title="No se pudieron cargar los segmentos"
              actionLabel="Reintentar"
              (action)="load()"
            />
          } @else if (!segments().length) {
            <ui-empty
              variant="sin-resultados"
              icon="groups"
              title="Todavía no hay segmentos"
              actionLabel="Nuevo segmento"
              (action)="openNew()"
            />
          } @else if (!filtered().length) {
            <ui-empty
              variant="sin-resultados"
              icon="filter_alt_off"
              title="Ningún segmento con estos filtros"
              actionLabel="Limpiar filtros"
              (action)="clearFilters()"
            />
          } @else {
            <div class="ui-table-scroll">
              <table class="ui-table-grid ui-table-v2 seg-list__table">
                <colgroup>
                  <col class="seg-list__col-name" />
                  <col class="seg-list__col-count" />
                  <col class="seg-list__col-use" />
                  <col class="seg-list__col-load" data-priority="low" />
                  <col class="seg-list__col-created" />
                  <col class="seg-list__col-status" />
                  <col class="seg-list__col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Segmento</th>
                    <th class="num">Clientes</th>
                    <th>Usado en</th>
                    <th data-priority="low">Última carga</th>
                    <th>Creado</th>
                    <th>Estado</th>
                    <th><span class="seg-list__sr">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of filtered(); track s.segmentId) {
                    <tr class="seg-list__row" (click)="onRowClick($event, s)">
                      <td>
                        <a
                          class="seg-list__name"
                          [routerLink]="['/segmentos', s.segmentId]"
                          [title]="s.name"
                          >{{ s.name }}</a
                        >
                        <div class="seg-list__meta">{{ s.code }}</div>
                      </td>
                      <td class="num">
                        <b class="seg-list__count">{{ formatInt(s.memberCount) }}</b>
                        @if (inactiveText(s.inactiveMembers); as t) {
                          <div class="seg-list__meta">{{ t }}</div>
                        }
                        @if (s.memberCount === 0) {
                          <div>
                            <ui-tag color="var(--tone-warn)" [mix]="14">Vacío</ui-tag>
                          </div>
                        }
                      </td>
                      <td>
                        @if (usage(s); as u) {
                          @if (u.chip) {
                            <ui-tag color="var(--chart-series-5)" icon="sell">{{ u.chip }}</ui-tag>
                          } @else {
                            <span class="seg-list__meta">{{ u.meta }}</span>
                          }
                        }
                      </td>
                      <td data-priority="low" class="seg-list__muted">{{ lastLoad(s) }}</td>
                      <td class="seg-list__muted">
                        {{ dateText(s.createdAt) }}
                        <div class="seg-list__meta">{{ s.createdByName || '—' }}</div>
                      </td>
                      <td>
                        <ui-status
                          [label]="s.active ? 'Activo' : 'Archivado'"
                          [tone]="s.active ? 'ok' : 'muted'"
                        />
                      </td>
                      <td class="seg-list__actions">
                        <ui-menu [label]="'Acciones de ' + s.name">
                          <button type="button" class="seg-menu__item" (click)="open(s)">
                            <span class="material-icons" aria-hidden="true">visibility</span>
                            Ver clientes
                          </button>
                          <button type="button" class="seg-menu__item" (click)="rename(s)">
                            <span class="material-icons" aria-hidden="true">edit</span>
                            Cambiar nombre
                          </button>
                          @if (s.active) {
                            <button type="button" class="seg-menu__item" (click)="addClients(s)">
                              <span class="material-icons" aria-hidden="true">upload_file</span>
                              Agregar clientes
                            </button>
                          }
                          <button
                            type="button"
                            class="seg-menu__item"
                            [disabled]="s.memberCount === 0 || exportingId() === s.segmentId"
                            (click)="exportClients(s)"
                          >
                            <span class="material-icons" aria-hidden="true">download</span>
                            {{
                              exportingId() === s.segmentId ? 'Exportando…' : 'Exportar clientes'
                            }}
                          </button>
                          @if (s.active) {
                            <button type="button" class="seg-menu__item" (click)="archive(s)">
                              <span class="material-icons" aria-hidden="true">archive</span>
                              Archivar
                            </button>
                          } @else {
                            <button type="button" class="seg-menu__item" (click)="activate(s)">
                              <span class="material-icons" aria-hidden="true">unarchive</span>
                              Reactivar
                            </button>
                          }
                          <span class="seg-menu__sep" role="separator"></span>
                          <button
                            type="button"
                            class="seg-menu__item seg-menu__item--danger"
                            [attr.aria-disabled]="!s.deletable"
                            [class.seg-menu__item--off]="!s.deletable"
                            [title]="
                              s.deletable ? '' : 'Se usa en una promoción: solo se puede archivar'
                            "
                            (click)="remove(s, $event)"
                          >
                            <span class="material-icons" aria-hidden="true">delete</span>
                            Eliminar
                          </button>
                        </ui-menu>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </ui-card>
      </div>
    </section>
  `,
  styles: [
    `
      .seg-list__blocks {
        display: flex;
        flex-direction: column;
        gap: var(--sp-5);
      }
      .seg-list__filters {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 12px;
        margin-bottom: 12px;
      }
      .seg-list__search {
        flex: 1;
        min-width: 240px;
      }
      .seg-list__filter {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .seg-list__label {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink);
      }
      .seg-list__skeleton-row {
        display: flex;
        align-items: center;
        gap: var(--sp-4);
        height: 60px;
        padding: 0 var(--sp-3);
        border-bottom: 1px solid var(--hairline);
      }
      .seg-list__table {
        table-layout: fixed;
        min-width: 880px;
      }
      .seg-list__table td {
        border-bottom: 1px solid var(--hairline);
      }
      .seg-list__col-name {
        width: auto;
      }
      .seg-list__col-count {
        width: 140px;
      }
      .seg-list__col-use {
        width: 150px;
      }
      .seg-list__col-load {
        width: 160px;
      }
      .seg-list__col-created {
        width: 140px;
      }
      .seg-list__col-status {
        width: 120px;
      }
      .seg-list__col-actions {
        width: 64px;
      }
      .seg-list__row {
        cursor: pointer;
      }
      .seg-list__name {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: 600;
        color: var(--ink);
        text-decoration: none;
      }
      .seg-list__name:hover {
        color: var(--accent-ink);
      }
      .seg-list__meta {
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .seg-list__count {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .seg-list__muted {
        font-size: 13px;
        color: var(--ink-muted);
      }
      .seg-list__actions {
        text-align: right;
      }
      .seg-list__sr {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
      }
      /* Menú de la fila (§5.4): ícono, separador y Eliminar en tono danger. */
      .seg-menu__item {
        display: flex !important;
        align-items: center;
        gap: 10px;
      }
      .seg-menu__item .material-icons {
        font-size: 18px;
        color: var(--ink-muted);
      }
      .seg-menu__item--danger,
      .seg-menu__item--danger .material-icons {
        color: var(--tone-danger) !important;
      }
      .seg-menu__item--off {
        opacity: 0.45;
        cursor: not-allowed !important;
      }
      .seg-menu__sep {
        display: block;
        height: 1px;
        margin: 4px 0;
        background: var(--hairline);
      }
      @container content (max-width: 1100px) {
        .seg-list__table col[data-priority='low'] {
          width: 0;
          visibility: collapse;
        }
        .seg-list__table {
          min-width: 720px;
        }
      }
    `,
  ],
})
export class SegmentListPage {
  private segmentSvc = inject(SegmentAdminService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  protected readonly stateOptions = STATE_OPTIONS;
  protected readonly useOptions = USE_OPTIONS;
  protected formatInt = formatInt;
  protected usage = usageCell;
  protected lastLoad = lastLoadText;
  protected inactiveText = inactiveMembersText;
  protected dateText = (iso: string) => format(parseISO(iso), 'dd/MM/yyyy');

  protected segments = signal<SegmentView[]>([]);
  protected loading = signal(true);
  protected error = signal(false);
  protected exportingId = signal<number | null>(null);

  protected filters = signal<SegmentFilters>(
    segmentFiltersFromParams(this.route.snapshot.queryParams),
  );
  /** Lo escrito en Buscar; pasa a `filters.q` (y a la URL) con una pausa corta. */
  protected query = signal(this.filters().q);

  protected filtered = computed(() => filterSegments(this.segments(), this.filtersNow()));
  /** El buscador filtra al instante; solo la URL espera la pausa. */
  private filtersNow = computed(() => ({ ...this.filters(), q: this.query() }));
  protected emptyCount = computed(() => emptyDeletableCount(this.segments()));
  protected meta = computed(() =>
    this.loading() && !this.segments().length ? '' : segmentsMetaText(this.segments()),
  );

  constructor() {
    toObservable(this.query)
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe((q) => {
        if (q !== this.filters().q) this.filters.update((f) => ({ ...f, q }));
      });
    effect(() => {
      this.filters();
      untracked(() => this.writeUrl());
    });
    // La pantalla queda cacheada (ListRouteReuseStrategy): al volver del
    // detalle se recarga y la URL manda; sin parámetros se conservan los filtros.
    this.router.events
      .pipe(
        filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd),
        filter((ev) => ev.urlAfterRedirects.split('?')[0].endsWith('/segmentos')),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.onEnter());
    this.load();
  }

  private onListRoute(): boolean {
    return this.router.url.split('?')[0].endsWith('/segmentos');
  }

  private writeUrl() {
    if (!this.onListRoute()) return;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: segmentFiltersToParams(this.filters()),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private entered = false;

  private onEnter() {
    // La primera navegación es la que creó la pantalla: ya cargó.
    if (!this.entered) {
      this.entered = true;
      return;
    }
    const params = this.route.snapshot.queryParams;
    if (['q', 'estado', 'uso'].some((k) => params[k] != null)) {
      const f = segmentFiltersFromParams(params);
      this.filters.set(f);
      this.query.set(f.q);
    } else {
      this.writeUrl();
    }
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set(false);
    this.segmentSvc.list(true).subscribe({
      next: (list) => {
        this.segments.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set(true);
      },
    });
  }

  // ---- Filtros ----

  protected setState(state: SegmentStateFilter) {
    this.filters.update((f) => ({ ...f, state }));
  }

  protected setUse(use: SegmentUseFilter) {
    this.filters.update((f) => ({ ...f, use }));
  }

  /** [Ver vacíos] (§5.2): Estado = Activos y Uso = Vacíos. */
  protected showEmpty() {
    this.filters.update((f) => ({ ...f, state: 'active', use: 'empty' }));
  }

  protected clearFilters() {
    this.filters.set(DEFAULT_SEGMENT_FILTERS);
    this.query.set('');
  }

  // ---- Fila y menú (§5.4) ----

  protected onRowClick(ev: MouseEvent, s: SegmentView) {
    const target = ev.target as HTMLElement | null;
    if (target?.closest('a, button, ui-menu')) return;
    this.open(s);
  }

  protected open(s: SegmentView) {
    this.router.navigate(['/segmentos', s.segmentId]);
  }

  protected openNew() {
    this.dialog
      .open<NewSegmentDialog, unknown, SegmentView>(NewSegmentDialog, { width: '420px' })
      .afterClosed()
      .subscribe((segment) => {
        if (segment) this.router.navigate(['/segmentos', segment.segmentId]);
      });
  }

  protected rename(s: SegmentView) {
    this.dialog
      .open<RenameSegmentDialog, RenameSegmentDialogData, SegmentView | null>(RenameSegmentDialog, {
        width: '440px',
        data: { segmentId: s.segmentId, name: s.name },
      })
      .afterClosed()
      .subscribe((segment) => {
        if (!segment) return;
        this.toast.success('Nombre actualizado.');
        this.load();
      });
  }

  /** Hasta la Fase 3 abre el diálogo de importación de hoy. */
  protected addClients(s: SegmentView) {
    this.dialog
      .open<ImportMembersDialog, { segmentId: number }, ImportMembersDialogResult>(
        ImportMembersDialog,
        { width: '560px', data: { segmentId: s.segmentId } },
      )
      .afterClosed()
      .subscribe((res) => {
        if (res) this.load();
      });
  }

  protected exportClients(s: SegmentView) {
    if (s.memberCount === 0 || this.exportingId() !== null) return;
    this.exportingId.set(s.segmentId);
    this.segmentSvc.exportMembers(s.segmentId).subscribe({
      next: (res) => {
        this.exportingId.set(null);
        if (!res.body) return;
        const name = fileNameFromDisposition(
          res.headers.get('Content-Disposition'),
          `segmento-${s.code}.csv`,
        );
        downloadBlob(res.body, name);
      },
      error: () => {
        this.exportingId.set(null);
        this.toast.error('No se pudo exportar los clientes.');
      },
    });
  }

  protected archive(s: SegmentView) {
    this.dialog
      .confirm({
        title: `¿Archivar «${s.name}»?`,
        message:
          'Dejará de aparecer para promociones nuevas. Las promociones que ya lo usan no cambian. No podrás modificar sus clientes hasta reactivarlo.',
        confirmLabel: 'Archivar',
        cancelLabel: 'Cancelar',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.segmentSvc.archive(s.segmentId).subscribe(() => {
          this.toast.success('Segmento archivado.');
          this.load();
        });
      });
  }

  protected activate(s: SegmentView) {
    this.segmentSvc.activate(s.segmentId).subscribe(() => {
      this.toast.success('Segmento reactivado.');
      this.load();
    });
  }

  protected remove(s: SegmentView, ev: MouseEvent) {
    if (!s.deletable) {
      ev.stopPropagation(); // el menú queda abierto: la opción no hace nada
      return;
    }
    this.dialog
      .confirm({
        title: `¿Eliminar «${s.name}»?`,
        message: `Se borrará con sus ${formatInt(s.memberCount)} clientes y su historial. No se puede deshacer.`,
        confirmLabel: 'Eliminar',
        cancelLabel: 'Cancelar',
        destructive: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.segmentSvc.remove(s.segmentId).subscribe({
          next: () => {
            this.toast.success('Segmento eliminado.');
            this.load();
          },
          error: (err) => {
            this.toast.error(
              err?.error?.detail || err?.error?.message || 'No se pudo eliminar el segmento.',
            );
            this.load();
          },
        });
      });
  }
}
