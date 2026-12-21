import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, combineLatest, finalize, map, of, switchMap } from 'rxjs';
import { UiAlert } from '../../shared/ui/alert/alert';
import { UiBackLink } from '../../shared/ui/back-link/back-link';
import { UiButton } from '../../shared/ui/button/button';
import { UiCard } from '../../shared/ui/card/card';
import { UiEmpty } from '../../shared/ui/empty/empty';
import { UiMiniStats } from '../../shared/ui/mini-stats/mini-stats';
import { UiPageHead } from '../../shared/ui/page-head/page-head';
import { UiSkeleton } from '../../shared/ui/skeleton/skeleton';
import { UiTabItem, UiTabs } from '../../shared/ui/tabs/tabs';
import { SegmentAdminService } from './segment-admin';
import { EMPTY_EXPORT_REASON, SegmentActions } from './segment-actions';
import { SegmentView } from './segment.models';
import { segmentDetailMeta, segmentStats } from './domain/segment-detail';
import { SegmentMembersTab } from './ui/segment-members-tab';
import { SegmentPromosTab } from './ui/segment-promos-tab';
import { SegmentHistoryTab } from './ui/segment-history-tab';

type DetailState =
  | { kind: 'loading' }
  | { kind: 'not-found' }
  | { kind: 'error' }
  | { kind: 'ok'; segment: SegmentView };

type DetailTab = 'members' | 'promos' | 'history';

const TABS: UiTabItem[] = [
  { value: 'members', label: 'Clientes', icon: 'groups' },
  { value: 'promos', label: 'Promociones que lo usan', icon: 'sell' },
  { value: 'history', label: 'Historial de cargas', icon: 'history' },
];

/**
 * Detalle de un segmento (md 108 §3.2, §6.1–6.2): cabecera con acciones,
 * 4 métricas y la tarjeta con las pestañas Clientes, Promociones e Historial.
 * Cada pestaña pide sus datos y maneja su propio cargando y error.
 */
@Component({
  selector: 'app-segment-detail',
  imports: [
    RouterLink,
    UiAlert,
    UiBackLink,
    UiButton,
    UiCard,
    UiEmpty,
    UiMiniStats,
    UiPageHead,
    UiSkeleton,
    UiTabs,
    SegmentMembersTab,
    SegmentPromosTab,
    SegmentHistoryTab,
  ],
  template: `
    <section class="page seg-detail">
      <a uiBackLink routerLink="/segmentos">Segmentos</a>

      @switch (state().kind) {
        @case ('not-found') {
          <ui-card variant="block">
            <ui-empty
              compact
              variant="sin-resultados"
              icon="search_off"
              title="Este segmento no existe o fue eliminado"
              actionLabel="Volver a Segmentos"
              (action)="backToList()"
            />
          </ui-card>
        }
        @case ('error') {
          <ui-card variant="block">
            <ui-empty
              compact
              variant="error"
              icon="error_outline"
              title="No se pudo cargar el segmento"
              actionLabel="Reintentar"
              (action)="reload()"
            />
          </ui-card>
        }
        @default {
          @if (segment(); as s) {
            <ui-page-head [eyebrow]="s.code" [title]="s.name" [meta]="meta()">
              <button uiButton variant="secondary" (click)="rename(s)">
                <span class="material-icons" aria-hidden="true">edit</span>
                Cambiar nombre
              </button>
              <button
                uiButton
                variant="secondary"
                [disabled]="s.memberCount === 0 || exporting()"
                [attr.title]="s.memberCount === 0 ? emptyExportReason : null"
                (click)="exportMembers(s)"
              >
                <span class="material-icons" aria-hidden="true">download</span>
                {{ exporting() ? 'Exportando…' : 'Exportar' }}
              </button>
              @if (s.active) {
                <button uiButton variant="primary" (click)="addClients(s)">
                  <span class="material-icons" aria-hidden="true">person_add</span>
                  Agregar clientes
                </button>
              }
            </ui-page-head>
          } @else {
            <div class="seg-detail__head-skeleton" role="status" aria-label="Cargando segmento">
              <ui-skeleton width="90px" [height]="12" />
              <ui-skeleton width="320px" [height]="28" />
              <ui-skeleton width="260px" [height]="14" />
            </div>
          }

          <div class="seg-detail__blocks">
            @if (segment(); as s) {
              @if (!s.active) {
                <ui-alert tone="info">
                  Segmento archivado: reactívalo para modificar sus clientes.
                  <button
                    alertAction
                    type="button"
                    uiButton
                    variant="secondary"
                    size="sm"
                    [disabled]="activating()"
                    (click)="activate(s)"
                  >
                    Reactivar
                  </button>
                </ui-alert>
              }
            }

            <ui-mini-stats [items]="stats()" [loading]="!segment()" />

            <ui-card variant="block">
              <ui-tabs class="seg-detail__tabs" [items]="tabs" [(value)]="tab" />
              @switch (tab()) {
                @case ('members') {
                  <app-segment-members-tab
                    [segmentId]="segmentId()"
                    [editable]="editable()"
                    [version]="membersVersion()"
                    (changed)="onMemberRemoved()"
                    (add)="addFromEmpty()"
                  />
                }
                @case ('promos') {
                  <app-segment-promos-tab [segmentId]="segmentId()" />
                }
                @case ('history') {
                  <app-segment-history-tab [segmentId]="segmentId()" [version]="historyVersion()" />
                }
              }
            </ui-card>
          </div>
        }
      }
    </section>
  `,
  styles: [
    `
      .seg-detail {
        display: block;
      }
      .seg-detail__head-skeleton {
        display: flex;
        flex-direction: column;
        gap: var(--sp-2);
        margin-bottom: var(--sp-5);
      }
      .seg-detail__blocks {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }
      .seg-detail__tabs {
        display: block;
        margin-bottom: var(--sp-4);
      }
    `,
  ],
})
export class SegmentDetailPage {
  private api = inject(SegmentAdminService);
  private actions = inject(SegmentActions);
  private router = inject(Router);

  /** `:id` de la ruta. */
  readonly id = input('');

  protected readonly tabs = TABS;
  protected readonly emptyExportReason = EMPTY_EXPORT_REASON;
  protected tab = signal<DetailTab>('members');

  protected segmentId = computed(() => Number(this.id()));
  protected state = signal<DetailState>({ kind: 'loading' });
  /** Se conserva mientras se recarga, para no parpadear la cabecera. */
  protected segment = signal<SegmentView | null>(null);
  protected meta = computed(() => {
    const s = this.segment();
    return s ? segmentDetailMeta(s) : '';
  });
  protected stats = computed(() => {
    const s = this.segment();
    return s ? segmentStats(s) : [];
  });
  protected editable = computed(() => this.segment()?.active ?? false);

  /** Suben cuando cambian los clientes, para que esas pestañas vuelvan a pedir. */
  protected membersVersion = signal(0);
  protected historyVersion = signal(0);
  protected exporting = signal(false);
  protected activating = signal(false);
  private reloads = signal(0);

  constructor() {
    combineLatest([toObservable(this.segmentId), toObservable(this.reloads)])
      .pipe(
        switchMap(([id]) => {
          if (!this.segment() || this.segment()!.segmentId !== id) {
            this.segment.set(null);
            this.state.set({ kind: 'loading' });
          }
          return this.api.detail(id).pipe(
            map((segment): DetailState => ({ kind: 'ok', segment })),
            catchError((err: HttpErrorResponse) =>
              of<DetailState>({ kind: err?.status === 404 ? 'not-found' : 'error' }),
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((s) => {
        this.state.set(s);
        this.segment.set(s.kind === 'ok' ? s.segment : null);
      });
  }

  protected reload() {
    this.reloads.update((n) => n + 1);
  }

  protected backToList() {
    this.router.navigate(['/segmentos']);
  }

  protected rename(s: SegmentView) {
    this.actions.rename(s).subscribe(() => this.reload());
  }

  protected exportMembers(s: SegmentView) {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.actions
      .exportMembers(s)
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe();
  }

  protected addClients(s: SegmentView) {
    this.actions.addClients(s).subscribe(() => {
      this.membersVersion.update((n) => n + 1);
      this.historyVersion.update((n) => n + 1);
      this.reload();
    });
  }

  protected addFromEmpty() {
    const s = this.segment();
    if (s?.active) this.addClients(s);
  }

  protected activate(s: SegmentView) {
    this.activating.set(true);
    this.actions
      .activate(s)
      .pipe(finalize(() => this.activating.set(false)))
      .subscribe(() => this.reload());
  }

  /** La pestaña Clientes ya recargó su página: faltan métricas e historial. */
  protected onMemberRemoved() {
    this.historyVersion.update((n) => n + 1);
    this.reload();
  }
}
