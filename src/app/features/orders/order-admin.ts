import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { SKIP_ERROR_TOAST } from '../../core/http/error-interceptor';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../../shared/models/api.models';
import {
  AdminOrderSummary,
  OrderDetail,
  OrderListFilters,
  OrderSummary,
  UpdateOrderCommand,
} from '../../shared/models/order.models';
import { BonusProductOptionView } from '../../shared/models/order-adjustment.models';

/**
 * OrderController, /api/orders. Consulta, edición y las acciones del
 * supervisor sobre un pedido (editar · entregar en mostrador · enviar a
 * facturación · anular) — ver doc 30, sección 8. El registro del pedido de
 * mostrador vive en CounterOrderAdminService (POST /orders/counter).
 */
@Injectable({ providedIn: 'root' })
export class OrderAdminService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/orders`;

  private paramsFrom(filters: OrderListFilters): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }

  /**
   * Búsqueda global — todo filtro (fecha, cliente, vendedor, estado) se
   * resuelve en el servidor antes de paginar. Sin from/to, el backend
   * devuelve solo los pedidos de hoy.
   */
  list(filters: OrderListFilters = {}) {
    return this.http.get<PageResponse<AdminOrderSummary>>(this.base, {
      params: this.paramsFrom(filters),
    });
  }

  byCustomer(customerId: number, filters: OrderListFilters = {}) {
    return this.http.get<PageResponse<OrderSummary>>(`${this.base}/customer/${customerId}`, {
      params: this.paramsFrom(filters),
    });
  }

  detail(orderId: number) {
    return this.http.get<OrderDetail>(`${this.base}/${orderId}`);
  }

  /**
   * Códigos de bonificación (precio 0) por nombre o código — md 109, sección
   * 4.1. `order.adjust`; `limit` máx. 50. El error lo muestra el buscador.
   */
  bonusProducts(q: string, limit = 30) {
    return this.http.get<BonusProductOptionView[]>(`${this.base}/adjustments/bonus-products`, {
      params: { q, limit },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  /**
   * Solo pedidos OPEN. Se envían solo los productos que cambian y, si aplica,
   * `adjustments` (puede ir solo) y `expectedUpdatedAt` — md 109, sección 4.1.
   * `quiet`: quien llama muestra el error en su zona, sin el toast genérico.
   */
  updateItems(orderId: number, cmd: UpdateOrderCommand, quiet = false) {
    return this.http.patch<OrderDetail>(`${this.base}/${orderId}/items`, cmd, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, quiet),
    });
  }

  /** Pasa un pedido de mostrador de OPEN a COUNTER_DELIVERED. No se puede deshacer. */
  deliverAtCounter(orderId: number) {
    return this.http.post<void>(`${this.base}/${orderId}/deliver-at-counter`, {});
  }

  /** Solo pedidos OPEN. Devuelve el stock y revierte las promociones. */
  cancel(orderId: number) {
    return this.http.post<void>(`${this.base}/${orderId}/cancel`, {});
  }

  /**
   * Recalcula las promociones de un pedido abierto con las vigentes hoy —
   * doc 59, sección 3. Sin body; no cambia precios, cantidades, productos,
   * cliente, vendedor ni condición de pago. Distinto del recálculo en lote
   * de Validación de pedidos (doc 55): este siempre recalcula.
   */
  recalculatePromos(orderId: number) {
    return this.http.post<OrderDetail>(`${this.base}/${orderId}/recalculate-promos`, {});
  }
}
