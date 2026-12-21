import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import {
  SalespersonBrandReport,
  SalespersonPerformanceReport,
  SettlementGroupBy,
} from '../domain/salesperson-performance.models';

/** Filtros del reporte (md 106 §4.1). `null` = no se envía. */
export interface PerformanceQuery {
  from: string;
  to: string;
  originCode: string | null;
  salesChannelId: number | null;
  salespersonId: number | null;
  groupBy: SettlementGroupBy;
}

/** Marcas de un vendedor (md 106 §4.1): mismos `from`, `to` y `originCode` de la pantalla. */
export interface SellerBrandsQuery {
  salespersonId: number;
  from: string;
  to: string;
  originCode: string | null;
}

/**
 * Rendimiento de vendedores — md 106 §4.1. `order.view_all` o `report.sales`.
 * Reemplaza a GET /api/orders/reports/salesperson-settlement (ya no se usa).
 */
@Injectable({ providedIn: 'root' })
export class SalespersonPerformanceApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/orders/reports/salesperson-performance`;

  report(q: PerformanceQuery) {
    let params = new HttpParams().set('from', q.from).set('to', q.to).set('groupBy', q.groupBy);
    if (q.originCode) params = params.set('originCode', q.originCode);
    if (q.salesChannelId != null) params = params.set('salesChannelId', q.salesChannelId);
    if (q.salespersonId != null) params = params.set('salespersonId', q.salespersonId);
    return this.http.get<SalespersonPerformanceReport>(this.base, { params });
  }

  /** Venta por marca del vendedor, contra su canal (panel lateral, §6.6). */
  brands(q: SellerBrandsQuery) {
    let params = new HttpParams().set('from', q.from).set('to', q.to);
    if (q.originCode) params = params.set('originCode', q.originCode);
    return this.http.get<SalespersonBrandReport>(`${this.base}/${q.salespersonId}/brands`, {
      params,
    });
  }
}
