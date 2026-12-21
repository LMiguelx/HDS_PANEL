import { Component, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, map, of, skip, switchMap } from 'rxjs';
import { format, parseISO } from 'date-fns';
import { ToastService } from '../../../core/ui/toast';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDialogService } from '../../../shared/ui/dialog/dialog';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiField } from '../../../shared/ui/field/field';
import { UiPaginator } from '../../../shared/ui/paginator/paginator';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiTag } from '../../../shared/ui/tag/tag';
import { UiToggle } from '../../../shared/ui/toggle/toggle';
import { PageResponse } from '../../../shared/models/api.models';
import { SegmentAdminService } from '../segment-admin';
import { MemberView } from '../segment.models';
import { memberSourceText } from '../domain/segment-detail';

const PAGE_SIZE = 50;

type MembersState =
  { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; page: PageResponse<MemberView> };

/**
 * Pestaña Clientes del detalle (md 108 §6.2): buscador con debounce,
 * "Solo dados de baja", tabla paginada de 50 y Quitar. `version` cambia
 * cuando el padre agrega clientes, para volver a pedir la página.
 */
@Component({
  selector: 'app-segment-members-tab',
  imports: [UiButton, UiEmpty, UiField, UiPaginator, UiSkeleton, UiTag, UiToggle],
  template: `
    <div class="seg-members__tools">
      <ui-field
        class="seg-members__search"
        label="Buscar"
        [hideLabel]="true"
        icon="search"
        placeholder="Buscar por código, nombre o documento"
        [value]="query()"
        (valueChange)="query.set($event)"
      />
      <ui-toggle
        compact
        label="Solo dados de baja"
        [checked]="inactiveOnly()"
        (checkedChange)="setInactiveOnly($event)"
      />
    </div>

    @switch (state().kind) {
      @case ('loading') {
        <div class="seg-members__skeleton" role="status" aria-label="Cargando clientes">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="seg-members__skeleton-row">
              <ui-skeleton width="14%" [height]="12" />
              <ui-skeleton width="30%" [height]="12" />
              <ui-skeleton width="14%" [height]="12" />
              <ui-skeleton width="12%" [height]="12" />
            </div>
          }
        </div>
      }
      @case ('error') {
        <ui-empty
          compact
          variant="error"
          icon="error_outline"
          title="No se pudieron cargar los clientes"
          actionLabel="Reintentar"
          (action)="retry()"
        />
      }
      @default {
        @if (!rows().length) {
          @if (filtered()) {
            <ui-empty
              compact
              variant="sin-resultados"
              icon="search_off"
              title="Ningún cliente con estos filtros"
              actionLabel="Limpiar filtros"
              (action)="clearFilters()"
            />
          } @else {
            <ui-empty
              compact
              variant="sin-resultados"
              icon="groups"
              title="Este segmento no tiene clientes"
              [actionLabel]="editable() ? 'Agregar clientes' : ''"
              (action)="add.emit()"
            />
          }
        } @else {
          <div class="ui-table-scroll">
            <table class="ui-table-grid ui-table-v2 seg-members__table">
              <colgroup>
                <col class="seg-members__col-code" />
                <col />
                <col class="seg-members__col-doc" />
                <col class="seg-members__col-source" data-priority="low" />
                <col class="seg-members__col-date" />
                <col class="seg-members__col-actions" />
              </colgroup>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Cliente</th>
                  <th>Documento</th>
                  <th data-priority="low">Cómo entró</th>
                  <th>Agregado</th>
                  <th><span class="seg-members__sr">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                @for (m of rows(); track m.customerId) {
                  <tr>
                    <td class="seg-members__code">{{ m.code }}</td>
                    <td>
                      <div class="seg-members__client">
                        <span class="seg-members__name" [title]="m.businessName">{{
                          m.businessName
                        }}</span>
                        @if (!m.customerActive) {
                          <ui-tag class="seg-members__tag">Dado de baja</ui-tag>
                        }
                      </div>
                    </td>
                    <td class="seg-members__muted">{{ m.documentNumber || '—' }}</td>
                    <td data-priority="low" class="seg-members__muted">
                      {{ sourceText(m.source) }}
                    </td>
                    <td class="seg-members__muted">{{ dateText(m.addedAt) }}</td>
                    <td class="seg-members__actions">
                      @if (editable()) {
                        <button
                          uiButton
                          variant="ghost"
                          size="sm"
                          class="seg-members__remove"
                          [disabled]="removingId() === m.customerId"
                          (click)="remove(m)"
                        >
                          Quitar
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <ui-paginator
            class="seg-members__pager"
            [page]="page()"
            (pageChange)="page.set($event)"
            [size]="pageSize"
            [total]="total()"
          />
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .seg-members__tools {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--sp-3) var(--sp-4);
        margin-bottom: var(--sp-3);
      }
      .seg-members__search {
        flex: 1 1 280px;
      }
      .seg-members__table {
        table-layout: fixed;
        min-width: 760px;
      }
      .seg-members__col-code {
        width: 120px;
      }
      .seg-members__col-doc {
        width: 130px;
      }
      .seg-members__col-source {
        width: 140px;
      }
      .seg-members__col-date {
        width: 110px;
      }
      .seg-members__col-actions {
        width: 96px;
      }
      .seg-members__code {
        font-variant-numeric: var(--tnum);
      }
      .seg-members__client {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        min-width: 0;
      }
      .seg-members__name {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 600;
        color: var(--ink);
      }
      .seg-members__tag {
        flex: none;
      }
      .seg-members__muted {
        color: var(--ink-muted);
      }
      .seg-members__actions {
        text-align: right;
      }
      .seg-members__remove {
        color: var(--tone-danger);
      }
      .seg-members__sr {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
      }
      .seg-members__pager {
        margin-top: 14px;
      }
      .seg-members__skeleton {
        display: flex;
        flex-direction: column;
      }
      .seg-members__skeleton-row {
        display: flex;
        align-items: center;
        gap: var(--sp-6);
        height: 52px;
        border-bottom: var(--border-hair);
      }
      @container content (max-width: 1100px) {
        .seg-members__table col[data-priority='low'] {
          width: 0;
          visibility: collapse;
        }
        .seg-members__table {
          min-width: 640px;
        }
      }
    `,
  ],
})
export class SegmentMembersTab {
  private api = inject(SegmentAdminService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);

  readonly segmentId = input.required<number>();
  /** false si está archivado: sin Quitar ni Agregar. */
  readonly editable = input(true);
  /** Cambia cuando el padre agregó clientes. */
  readonly version = input(0);

  /** Se quitó un cliente: el padre recarga las métricas. */
  readonly changed = output<void>();
  readonly add = output<void>();

  protected readonly pageSize = PAGE_SIZE;
  protected sourceText = memberSourceText;
  protected dateText = (iso: string) => format(parseISO(iso), 'dd/MM/yyyy');

  protected query = signal('');
  private appliedQuery = signal('');
  protected inactiveOnly = signal(false);
  protected page = signal(0);
  private reloads = signal(0);
  protected removingId = signal<number | null>(null);

  private request = computed(() => ({
    id: this.segmentId(),
    q: this.appliedQuery(),
    inactiveOnly: this.inactiveOnly(),
    page: this.page(),
    version: this.version(),
    reloads: this.reloads(),
  }));

  protected state = signal<MembersState>({ kind: 'loading' });
  protected rows = computed(() => {
    const s = this.state();
    return s.kind === 'ok' ? (s.page.content ?? []) : [];
  });
  protected total = computed(() => {
    const s = this.state();
    return s.kind === 'ok' ? (s.page.totalElements ?? 0) : 0;
  });
  protected filtered = computed(() => !!this.appliedQuery().trim() || this.inactiveOnly());

  constructor() {
    toObservable(this.query)
      .pipe(skip(1), debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => {
        this.page.set(0);
        this.appliedQuery.set(q);
      });

    toObservable(this.request)
      .pipe(
        switchMap((r) => {
          this.state.set({ kind: 'loading' });
          return this.api.members(r.id, r.q.trim(), r.page, PAGE_SIZE, r.inactiveOnly).pipe(
            map((page): MembersState => ({ kind: 'ok', page })),
            catchError(() => of<MembersState>({ kind: 'error' })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((s) => this.state.set(s));
  }

  protected setInactiveOnly(on: boolean) {
    this.page.set(0);
    this.inactiveOnly.set(on);
  }

  protected clearFilters() {
    this.query.set('');
    this.appliedQuery.set('');
    this.inactiveOnly.set(false);
    this.page.set(0);
  }

  protected retry() {
    this.reloads.update((n) => n + 1);
  }

  protected remove(m: MemberView) {
    this.dialog
      .confirm({
        title: `¿Quitar a ${m.businessName} del segmento?`,
        message: '',
        confirmLabel: 'Quitar',
        cancelLabel: 'Cancelar',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.removingId.set(m.customerId);
        this.api.removeMember(this.segmentId(), m.customerId).subscribe({
          next: () => {
            this.removingId.set(null);
            this.toast.success('Cliente quitado del segmento.');
            // Si era el último de la página, vuelve a la anterior.
            if (this.rows().length === 1 && this.page() > 0) this.page.update((p) => p - 1);
            else this.retry();
            this.changed.emit();
          },
          error: (err) => {
            this.removingId.set(null);
            this.toast.error(
              err?.error?.detail || err?.error?.message || 'No se pudo quitar el cliente.',
            );
          },
        });
      });
  }
}
