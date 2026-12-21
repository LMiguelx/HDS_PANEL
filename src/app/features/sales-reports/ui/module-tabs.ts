import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { HasPermissionDirective } from '../../../shared/directives/has-permission';
import { PERMISSIONS } from '../../../core/auth/permissions';
import { ReportTabMemory } from '../data-access/report-tab-memory';

/** Pestañas de Reportes de ventas, mismo patrón que los demás módulos. */
@Component({
  selector: 'app-sales-report-module-tabs',
  imports: [RouterLink, RouterLinkActive, HasPermissionDirective],
  template: `
    <nav class="srt-tabs">
      <a
        routerLink="/reportes-ventas/resumen-dia"
        [queryParams]="{ fecha: memory.dailySummaryDate() }"
        routerLinkActive="active"
        >Resumen del día</a
      >
      <a
        routerLink="/reportes-ventas/liquidacion-vendedores"
        [queryParams]="memory.settlementParams()"
        routerLinkActive="active"
        >Liquidación de vendedores</a
      >
      <a routerLink="/reportes-ventas/marcas-productos" routerLinkActive="active"
        >Marcas y productos</a
      >
      <a
        routerLink="/reportes-ventas/marcas-por-mes"
        routerLinkActive="active"
        *hasPermission="['order.view_all', 'report.sales']"
        >Marcas por mes</a
      >
      <a
        routerLink="/reportes-ventas/sugerido-compra"
        routerLinkActive="active"
        *hasPermission="[PERMISSIONS.PREDICTION_PURCHASE]"
        >Sugerido de compra</a
      >
      <a
        routerLink="/reportes-ventas/validacion-stock"
        routerLinkActive="active"
        *hasPermission="['order.view_all', 'order.send_to_billing', 'report.sales']"
        >Validación de stock</a
      >
    </nav>
  `,
  styles: [
    `
      .srt-tabs {
        display: flex;
        gap: 0;
        overflow-x: auto;
        border-bottom: var(--border-rule);
        padding: 0 var(--sp-8);
      }
      @media (max-width: 767px) {
        .srt-tabs {
          padding: 0 var(--sp-4);
        }
        .srt-tabs a {
          padding: 16px 12px;
          font-size: 13px;
        }
      }
      .srt-tabs a {
        font-family: var(--font-sans);
        font-weight: 800;
        font-size: 14px;
        padding: 16px 18px;
        min-height: var(--touch-min);
        display: flex;
        align-items: center;
        white-space: nowrap;
        color: var(--ink-muted);
        text-decoration: none;
        border-bottom: 3px solid transparent;
      }
      .srt-tabs a:hover {
        color: var(--ink);
      }
      .srt-tabs a.active {
        color: var(--ink);
        border-bottom-color: var(--accent);
      }
    `,
  ],
})
export class SalesReportModuleTabs {
  protected PERMISSIONS = PERMISSIONS;
  /** Resumen del día y Liquidación vuelven con sus últimos filtros (md 105 §5, md 106 §6.2). */
  protected memory = inject(ReportTabMemory);
}
