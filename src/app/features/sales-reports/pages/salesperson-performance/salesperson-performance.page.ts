import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ToastService } from '../../../../core/ui/toast';
import { blockResource } from '../../../../shared/data-access/block-resource';
import { UiButton } from '../../../../shared/ui/button/button';
import { UiCard } from '../../../../shared/ui/card/card';
import { UiEmpty } from '../../../../shared/ui/empty/empty';
import { UiMetric } from '../../../../shared/ui/metric/metric';
import { UiPageHead } from '../../../../shared/ui/page-head/page-head';
import { UiSkeleton } from '../../../../shared/ui/skeleton/skeleton';
import { UiLookupItem } from '../../../../shared/ui/typeahead/typeahead';
import { todayIso } from '../../../../shared/utils/date';
import { TableExporter } from '../../../../shared/utils/export/table-exporter.service';
import { formatInt } from '../../../../shared/utils/number-format';
import { salesChannelOptions } from '../../../../shared/utils/sales-channels';
import { LookupService } from '../../../promos/lookup';
import { ReportTabMemory } from '../../data-access/report-tab-memory';
import { SalespersonPerformanceReport } from '../../domain/salesperson-performance.models';
import {
  PerformanceQuery,
  SalespersonPerformanceApi,
  SellerBrandsQuery,
} from '../../data-access/salesperson-performance.api';
import { brandsExportTable } from '../../domain/salesperson-panel.format';
import {
  PerformanceExportContext,
  detailExportRows,
  performanceFileName,
  performanceSellersSheet,
  performanceSummarySheet,
} from '../../domain/salesperson-performance.export';
import {
  DEFAULT_DETAIL_SORT,
  DetailGroup,
  DetailSort,
} from '../../domain/salesperson-detail.format';
import {
  PERFORMANCE_ORIGINS,
  PerformanceFilters,
  comparisonText,
  comparisonVs,
  filtersFromParams,
  filtersToParams,
  performanceKpis,
  performanceMetaLine,
  periodLabel,
  periodRange,
  rangeDays,
} from '../../domain/salesperson-performance.format';
import { PerformanceFiltersCard } from '../../ui/performance-filters';
import { SalesReportModuleTabs } from '../../ui/module-tabs';
import { SellerDetailTable } from '../../ui/seller-detail-table';
import { SellerPanel } from '../../ui/seller-panel';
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
    SellerPanel,
    SellerTopCard,
    UiButton,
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
  private exporter = inject(TableExporter);

  protected readonly today = todayIso();
  protected readonly skeletonKpis = [1, 2, 3, 4, 5];
  protected readonly skeletonTop = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  protected readonly skeletonTable = [1, 2, 3, 4, 5, 6, 7, 8];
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

  /** Vendedor del panel lateral (§6.6); se abre desde el Top 10 y la tabla. */
  protected readonly selectedSellerId = signal<number | null>(null);
  /** Su fila del reporte por vendedor (KPIs, visitas y origen del panel). */
  protected readonly selectedRow = computed(() => {
    const id = this.selectedSellerId();
    return id === null ? null : (this.data()?.rows.find((r) => r.salespersonId === id) ?? null);
  });
  protected readonly periodText = computed(() => {
    const d = this.data();
    return d ? periodLabel(d.from, d.to, this.filters().period) : '';
  });

  /** `/brands` al abrir el panel, con los mismos `from`, `to` y `originCode` (§4.1). */
  private readonly brandsQuery = computed<SellerBrandsQuery | null>(() => {
    const row = this.selectedRow();
    const q = this.query();
    if (!row || !q) return null;
    return { salespersonId: row.salespersonId, from: q.from, to: q.to, originCode: q.originCode };
  });
  protected readonly brandsReport = blockResource(this.brandsQuery, (q) => this.api.brands(q));
  protected readonly brands = computed(() => {
    const s = this.brandsReport.state();
    const q = this.brandsQuery();
    if (!s.data || !q || s.status === 'loading') return null;
    const d = s.data;
    return d.salespersonId === q.salespersonId && d.from === q.from && d.to === q.to ? d : null;
  });
  private readonly brandsError = computed(() => {
    const s = this.brandsReport.state();
    return s.status === 'error' && s.error instanceof HttpErrorResponse ? s.error : null;
  });
  protected readonly brandsFailed = computed(
    () => this.brandsReport.state().status === 'error' && this.brandsError()?.status !== 404,
  );
  protected readonly exportingBrands = signal(false);
  protected readonly exporting = signal(false);

  /** Sin pedidos en el periodo: KPIs en 0 y la tarjeta de vacío (§7). */
  protected readonly empty = computed(() => {
    const d = this.data();
    return !!d && d.rows.length === 0;
  });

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
    // 404 del panel (vendedor que ya no existe): toast y se cierra.
    effect(() => {
      const e = this.brandsError();
      if (e?.status === 404) {
        untracked(() => {
          this.toast.error(e.error?.detail ?? 'No se encontró el vendedor.');
          this.selectedSellerId.set(null);
        });
      }
    });
  }

  protected openSeller(salespersonId: number): void {
    this.selectedSellerId.set(salespersonId);
  }

  protected closeSeller(): void {
    this.selectedSellerId.set(null);
  }

  protected async exportBrands(): Promise<void> {
    const b = this.brands();
    if (!b || this.exportingBrands()) return;
    this.exportingBrands.set(true);
    try {
      await this.exporter.export(brandsExportTable(b, this.periodText()), 'xlsx');
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'No se pudo generar el archivo.');
    } finally {
      this.exportingBrands.set(false);
    }
  }

  /** Textos de la pantalla para el encabezado del Excel. */
  private exportContext(d: SalespersonPerformanceReport): PerformanceExportContext {
    const f = this.filters();
    return {
      periodText: this.periodText(),
      comparisonText: comparisonText(d),
      vs: this.vs(),
      channel:
        f.channelId === null
          ? 'Todos'
          : (this.channels().find((c) => c.id === f.channelId)?.name ?? String(f.channelId)),
      origin: PERFORMANCE_ORIGINS.find((o) => o.value === f.origin)?.label ?? 'Todos',
      salesperson: d.salespersonName ?? 'Todos',
    };
  }

  /** Excel con hojas Resumen y Vendedores, en el orden y la vista actuales de la tabla (§6.7). */
  protected async exportExcel(): Promise<void> {
    const d = this.data();
    if (!d || this.exporting()) return;
    const view = this.multiDay() ? this.detailGroup() : 'seller';
    const dayRows = this.dayRows();
    if (view === 'day' && !dayRows) return;
    this.exporting.set(true);
    try {
      const ctx = this.exportContext(d);
      const rows = detailExportRows(
        d,
        dayRows,
        view,
        this.detailSort(),
        this.onlyAlerts(),
        this.multiDay(),
      );
      await this.exporter.exportWorkbook(
        [
          performanceSummarySheet(d, ctx),
          performanceSellersSheet(d, rows, view, this.multiDay(), ctx),
        ],
        performanceFileName(d),
      );
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'No se pudo generar el archivo.');
    } finally {
      this.exporting.set(false);
    }
  }

  protected setFilters(f: PerformanceFilters): void {
    this.router.navigate([], {
      queryParams: filtersToParams(f, this.today),
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
