import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { blockResource } from '../../../../shared/data-access/block-resource';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission';
import { ToastService } from '../../../../core/ui/toast';
import { UiButton } from '../../../../shared/ui/button/button';
import { UiCard } from '../../../../shared/ui/card/card';
import { UiEmpty } from '../../../../shared/ui/empty/empty';
import { UiField } from '../../../../shared/ui/field/field';
import { UiMetric } from '../../../../shared/ui/metric/metric';
import { UiPageHead } from '../../../../shared/ui/page-head/page-head';
import { UiSkeleton } from '../../../../shared/ui/skeleton/skeleton';
import { todayIso, weekdayDateText } from '../../../../shared/utils/date';
import { TableExporter } from '../../../../shared/utils/export/table-exporter.service';
import { DailySummaryApi } from '../../data-access/daily-summary.api';
import { ReportTabMemory } from '../../data-access/report-tab-memory';
import { brandsSheet, summaryFileName, summarySheet } from '../../domain/daily-summary.export';
import {
  BrandSort,
  DEFAULT_BRAND_SORT,
  summaryKpis,
  summaryMetaLine,
} from '../../domain/daily-summary.format';
import { BrandDetailTable } from '../../ui/brand-detail-table';
import { BrandReachCard } from '../../ui/brand-reach-card';
import { SalesReportModuleTabs } from '../../ui/module-tabs';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reportes de ventas → Resumen del día v2 (md 105). La fecha vive en la
 * URL (`?fecha=yyyy-MM-dd`; sin ella, hoy) y se pide al entrar y al
 * cambiarla. Sin refresco automático: es un reporte.
 */
@Component({
  selector: 'app-daily-summary-page',
  imports: [
    RouterLink,
    BrandDetailTable,
    BrandReachCard,
    HasPermissionDirective,
    SalesReportModuleTabs,
    UiButton,
    UiCard,
    UiEmpty,
    UiField,
    UiMetric,
    UiPageHead,
    UiSkeleton,
  ],
  templateUrl: './daily-summary.page.html',
  styleUrl: './daily-summary.page.scss',
})
export class DailySummaryPage {
  /** `?fecha=` de la URL. */
  readonly fechaParam = input<string | undefined>(undefined, { alias: 'fecha' });

  private api = inject(DailySummaryApi);
  private router = inject(Router);
  private memory = inject(ReportTabMemory);
  private exporter = inject(TableExporter);
  private toast = inject(ToastService);

  protected readonly today = todayIso();
  protected readonly skeletonKpis = [1, 2, 3, 4, 5];
  protected readonly skeletonChart = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly skeletonTable = [1, 2, 3, 4, 5];

  /** Orden de la tabla de marcas; el Excel sale en ese mismo orden. */
  protected readonly brandSort = signal<BrandSort>(DEFAULT_BRAND_SORT);
  protected readonly exporting = signal(false);

  /** Fecha válida de la URL (nunca futura); si no, hoy. */
  protected readonly date = computed(() => {
    const f = this.fechaParam();
    return f && ISO_DATE.test(f) && f <= this.today ? f : this.today;
  });

  protected readonly report = blockResource(
    () => this.date(),
    (date) => this.api.report(date),
  );
  protected readonly state = this.report.state;

  /** Solo el informe de la fecha elegida (no el de la anterior mientras carga). */
  protected readonly data = computed(() => {
    const d = this.state().data;
    return d && d.date === this.date() ? d : null;
  });

  protected readonly metaLine = computed(() => {
    const d = this.data();
    return d ? summaryMetaLine(d) : weekdayDateText(this.date());
  });

  protected readonly kpis = computed(() => {
    const d = this.data();
    return d ? summaryKpis(d) : [];
  });

  protected readonly dayParams = computed(() => ({ from: this.date(), to: this.date() }));

  constructor() {
    effect(() => this.memory.dailySummaryDate.set(this.date() === this.today ? null : this.date()));
  }

  /** Excel con hojas "Resumen" y "Marcas" (md 105 §6.5). */
  protected async exportExcel(): Promise<void> {
    const d = this.data();
    if (!d || this.exporting()) return;
    this.exporting.set(true);
    try {
      await this.exporter.exportWorkbook(
        [summarySheet(d), brandsSheet(d, this.brandSort())],
        summaryFileName(d.date),
      );
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'No se pudo generar el archivo.');
    } finally {
      this.exporting.set(false);
    }
  }

  /** Marcas y productos con esa marca y la fecha como rango (md 105 §6.3). */
  protected openBrand(brandId: number): void {
    this.router.navigate(['/reportes-ventas/marcas-productos'], {
      queryParams: { brandId, from: this.date(), to: this.date() },
    });
  }

  protected setDate(date: string): void {
    if (!date || date > this.today || date === this.date()) return;
    this.router.navigate([], {
      queryParams: { fecha: date === this.today ? null : date },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
