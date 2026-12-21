import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ToastService } from '../../../../core/ui/toast';
import { blockResource } from '../../../../shared/data-access/block-resource';
import { UiCard } from '../../../../shared/ui/card/card';
import { UiEmpty } from '../../../../shared/ui/empty/empty';
import { UiMetric } from '../../../../shared/ui/metric/metric';
import { UiPageHead } from '../../../../shared/ui/page-head/page-head';
import { UiSkeleton } from '../../../../shared/ui/skeleton/skeleton';
import { UiLookupItem } from '../../../../shared/ui/typeahead/typeahead';
import { todayIso } from '../../../../shared/utils/date';
import { formatInt } from '../../../../shared/utils/number-format';
import { salesChannelOptions } from '../../../../shared/utils/sales-channels';
import { LookupService } from '../../../promos/lookup';
import { ReportTabMemory } from '../../data-access/report-tab-memory';
import {
  PerformanceQuery,
  SalespersonPerformanceApi,
} from '../../data-access/salesperson-performance.api';
import {
  DEFAULT_DETAIL_SORT,
  DetailGroup,
  DetailSort,
} from '../../domain/salesperson-detail.format';
import {
  PerformanceFilters,
  comparisonVs,
  filtersFromParams,
  filtersToParams,
  performanceKpis,
  performanceMetaLine,
  periodRange,
  rangeDays,
} from '../../domain/salesperson-performance.format';
import { PerformanceFiltersCard } from '../../ui/performance-filters';
import { SalesReportModuleTabs } from '../../ui/module-tabs';
import { SellerDetailTable } from '../../ui/seller-detail-table';
import { SellerTopCard } from '../../ui/seller-top-card';
import { VisitBar } from '../../ui/visit-bar';

/**
 * Reportes de ventas → Liquidación de vendedores v2, rendimiento (md 106).
 * Los filtros viven en la URL; se pide al entrar y al cambiar cualquiera.
 * Sin refresco automático: es un reporte.
 */
@Component({
  selector: 'app-salesperson-performance-page',
  imports: [
    PerformanceFiltersCard,
    SalesReportModuleTabs,
    SellerDetailTable,
    SellerTopCard,
    UiCard,
    UiEmpty,
    UiMetric,
    UiPageHead,
    UiSkeleton,
    VisitBar,
  ],
  templateUrl: './salesperson-performance.page.html',
  styleUrl: './salesperson-performance.page.scss',
})
export class SalespersonPerformancePage {
  private api = inject(SalespersonPerformanceApi);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private memory = inject(ReportTabMemory);
  private toast = inject(ToastService);
  private lookup = inject(LookupService);

  protected readonly today = todayIso();
  protected readonly skeletonKpis = [1, 2, 3, 4, 5];
  protected readonly formatInt = formatInt;

  private readonly params = toSignal(this.route.queryParams, { initialValue: {} });
  protected readonly filters = computed(() => filtersFromParams(this.params(), this.today));
  protected readonly range = computed(() => periodRange(this.filters(), this.today));
  protected readonly rangeError = computed(() => this.range().error ?? '');
  /** Rango válido (chip de 7 días y Este mes) o `null`. */
  protected readonly validRange = computed(() => {
    const r = this.range();
    return r.error === null ? { from: r.from, to: r.to } : null;
  });

  protected readonly channels = toSignal(
    this.lookup.salesChannels().pipe(
      map(salesChannelOptions),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  /** `null` si el rango no es válido: no se pide (§6.2). */
  private readonly query = computed<PerformanceQuery | null>(() => {
    const r = this.range();
    if (r.error !== null) return null;
    const f = this.filters();
    return {
      from: r.from,
      to: r.to,
      originCode: f.origin || null,
      salesChannelId: f.channelId,
      salespersonId: f.salespersonId,
      groupBy: 'SALESPERSON',
    };
  });

  protected readonly report = blockResource(this.query, (q) => this.api.report(q));
  protected readonly state = this.report.state;

  /** Periodo de más de un día: habilita la vista Por día (§6.5). */
  protected readonly multiDay = computed(() => {
    const r = this.range();
    return r.error === null && rangeDays(r.from, r.to) > 1;
  });

  // Estado del Detalle por vendedor; la página lo guarda para el Excel (Fase 5).
  protected readonly detailSort = signal<DetailSort>(DEFAULT_DETAIL_SORT);
  protected readonly detailGroup = signal<DetailGroup>('seller');
  protected readonly onlyAlerts = signal(false);

  /**
   * Con Por día activo se hace un segundo pedido `groupBy=DAY`, solo para
   * la tabla; KPIs, Top 10 y medianas siguen del reporte por vendedor (§6.4).
   */
  private readonly dayQuery = computed<PerformanceQuery | null>(() => {
    const q = this.query();
    if (!q || !this.multiDay() || this.detailGroup() !== 'day') return null;
    return { ...q, groupBy: 'DAY' };
  });
  protected readonly dayReport = blockResource(this.dayQuery, (q) => this.api.report(q));
  protected readonly dayRows = computed(() => {
    const s = this.dayReport.state();
    const q = this.dayQuery();
    if (!s.data || !q || s.status === 'loading') return null;
    return s.data.from === q.from && s.data.to === q.to ? s.data.rows : null;
  });
  protected readonly dayFailed = computed(() => this.dayReport.state().status === 'error');

  /** El informe de los filtros actuales (no el anterior mientras carga). */
  protected readonly data = computed(() => {
    const d = this.state().data;
    const q = this.query();
    if (!d || !q || this.state().status === 'loading') return null;
    return d.from === q.from && d.to === q.to ? d : null;
  });

  private readonly httpError = computed(() => {
    const s = this.state();
    return s.status === 'error' && s.error instanceof HttpErrorResponse ? s.error : null;
  });

  /** 400 = filtro inválido: va en rojo bajo los filtros (§4.3). */
  protected readonly filterError = computed(() => {
    if (this.rangeError()) return this.rangeError();
    const e = this.httpError();
    return e?.status === 400 ? (e.error?.detail ?? 'Revisa los filtros.') : '';
  });
  /** Red / 5xx: error dentro de la pestaña con Reintentar. */
  protected readonly loadFailed = computed(() => {
    const s = this.state();
    if (s.status !== 'error') return false;
    const status = this.httpError()?.status;
    return status !== 400 && status !== 404;
  });

  protected readonly salesperson = computed<UiLookupItem | null>(() => {
    const id = this.filters().salespersonId;
    if (id === null) return null;
    const d = this.state().data;
    return { id, name: d?.salespersonId === id ? (d.salespersonName ?? '') : '' };
  });

  protected readonly metaLine = computed(() => {
    const d = this.data();
    return d ? performanceMetaLine(d, this.filters().period) : '';
  });
  protected readonly vs = computed(() => comparisonVs(this.filters().period));

  /**
   * Vendedor del panel lateral (§6.6). El evento queda listo aquí; el
   * panel se agrega en la Fase 4.
   */
  protected readonly selectedSellerId = signal<number | null>(null);

  protected readonly kpis = computed(() => {
    const d = this.data();
    return d ? performanceKpis(d) : [];
  });

  constructor() {
    effect(() => {
      const params = filtersToParams(this.filters(), this.today);
      untracked(() =>
        this.memory.settlementParams.set(
          Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null)),
        ),
      );
    });
    // 404 (vendedor que no existe): toast con el `detail` (§4.3).
    effect(() => {
      const e = this.httpError();
      if (e?.status === 404) {
        untracked(() => this.toast.error(e.error?.detail ?? 'No se encontró el vendedor.'));
      }
    });
  }

  protected openSeller(salespersonId: number): void {
    this.selectedSellerId.set(salespersonId);
  }

  protected setFilters(f: PerformanceFilters): void {
    this.router.navigate([], {
      queryParams: filtersToParams(f, this.today),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
