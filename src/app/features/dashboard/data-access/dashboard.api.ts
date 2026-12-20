import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import {
  DashboardCustomersView,
  DashboardHourlySalesView,
  DashboardPendingView,
  DashboardSalesView,
  TopProductSalesView,
  TopProductsLimit,
  TopSalespeopleLimit,
  TopSalespersonView,
} from '../domain/dashboard.models';

/**
 * Inicio de supervisión — md 103 §4.1. Un endpoint por bloque, todos con
 * `dashboard.sales`. Sin `date`, el backend usa hoy (hora de Lima).
 */
@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/admin/dashboard`;

  /** Centro de gestión. Siempre a hoy: no recibe fecha. */
  pending() {
    return this.http.get<DashboardPendingView>(`${this.base}/pending`);
  }

  sales(date: string) {
    return this.http.get<DashboardSalesView>(`${this.base}/sales`, { params: { date } });
  }

  salesByHour(date: string) {
    return this.http.get<DashboardHourlySalesView>(`${this.base}/sales-by-hour`, {
      params: { date },
    });
  }

  customers(date: string, salesChannelId: number | null) {
    let params = new HttpParams().set('date', date);
    if (salesChannelId != null) params = params.set('salesChannelId', salesChannelId);
    return this.http.get<DashboardCustomersView>(`${this.base}/customers`, { params });
  }

  topSalespeople(date: string, limit: TopSalespeopleLimit, salesChannelId: number | null) {
    let params = new HttpParams().set('date', date).set('limit', limit);
    if (salesChannelId != null) params = params.set('salesChannelId', salesChannelId);
    return this.http.get<TopSalespersonView[]>(`${this.base}/top-salespeople`, { params });
  }

  topProducts(date: string, limit: TopProductsLimit, brandId: number | null) {
    let params = new HttpParams().set('date', date).set('limit', limit);
    if (brandId != null) params = params.set('brandId', brandId);
    return this.http.get<TopProductSalesView[]>(`${this.base}/top-products`, { params });
  }
}
