import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../../shared/models/api.models';
import {
  AssignTeamCommand,
  BatchCustomerView,
  BatchDetail,
  BatchListFilters,
  BatchReturnsReport,
  BatchSummary,
  PromoInsight,
  ReturnReasonView,
  ReturnView,
} from '../../shared/models/delivery.models';

/** Tope del backend para `size` en GET /deliveries/batches. */
const BATCHES_BY_DATE_PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class DeliveryAdminService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/deliveries`;

  /** Una página de las planillas de un día (doc 50 §5.2, md 104 §4.1). */
  batchesByDatePage(date: string, page: number, size = BATCHES_BY_DATE_PAGE_SIZE) {
    const params = new HttpParams().set('date', date).set('page', page).set('size', size);
    return this.http.get<PageResponse<BatchSummary>>(`${this.base}/batches`, { params });
  }

  /**
   * Todas las planillas de un día — inicio de reparto (md 104 §4.1). Pide
   * la primera página de 100 y, si hay más, el resto en paralelo; las une
   * antes de devolverlas.
   */
  batchesByDate(date: string): Observable<BatchSummary[]> {
    return this.batchesByDatePage(date, 0).pipe(
      switchMap((first) => {
        if (first.totalPages <= 1) return of(first.content);
        const rest = Array.from({ length: first.totalPages - 1 }, (_, i) =>
          this.batchesByDatePage(date, i + 1),
        );
        return forkJoin(rest).pipe(
          map((pages) => [first, ...pages].flatMap((p) => p.content)),
        );
      }),
    );
  }

  /** Todas las planillas del tenant, sin filtro de fecha — browse histórico completo. */
  batchesAll(filters: BatchListFilters = {}) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<PageResponse<BatchSummary>>(`${this.base}/batches/all`, { params });
  }

  batchDetail(batchId: number) {
    return this.http.get<BatchDetail>(`${this.base}/batches/${batchId}`);
  }

  batchCustomers(batchId: number) {
    return this.http.get<BatchCustomerView[]>(`${this.base}/batches/${batchId}/customers`);
  }

  /** Solo funciona con la planilla en OPEN — en IN_ROUTE o SETTLED el backend responde error. */
  assignTeam(batchId: number, cmd: AssignTeamCommand) {
    return this.http.patch<void>(`${this.base}/batches/${batchId}/team`, cmd);
  }

  /** Exige que ningún ítem quede en PENDING. */
  settle(batchId: number) {
    return this.http.post<void>(`${this.base}/batches/${batchId}/settle`, {});
  }

  /** delivery.manage — todo lo devuelto en la planilla, sin paginar (doc 36, sección 8.2). */
  batchReturns(batchId: number) {
    return this.http.get<BatchReturnsReport>(`${this.base}/batches/${batchId}/returns`);
  }

  returnsByInvoice(invoiceId: string) {
    return this.http.get<ReturnView[]>(
      `${this.base}/returns/by-invoice/${encodeURIComponent(invoiceId)}`,
    );
  }

  returnReasons() {
    return this.http.get<ReturnReasonView[]>(`${this.base}/return-reasons`);
  }

  /** Promociones del comprobante, con lo que conserva hoy — doc 53, sección 12.1. */
  promoInsights(invoiceId: string) {
    return this.http.get<PromoInsight[]>(
      `${this.base}/invoices/${encodeURIComponent(invoiceId)}/promo-insights`,
    );
  }
}
