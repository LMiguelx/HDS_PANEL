import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { DailySalesReport } from '../domain/daily-summary.models';

/**
 * Resumen del día — md 105 §4.1. `order.view_all` o `report.sales`.
 * Reemplaza a GET /api/orders/daily-summary (ya no se usa).
 */
@Injectable({ providedIn: 'root' })
export class DailySummaryApi {
  private http = inject(HttpClient);

  report(date: string) {
    return this.http.get<DailySalesReport>(`${environment.apiUrl}/orders/reports/daily-summary`, {
      params: { date },
    });
  }
}
