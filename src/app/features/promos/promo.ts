import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../../shared/models/api.models';
import {
  ApplicationView,
  CreatePromoCommand,
  PendingChoiceView,
  PendingCountView,
  PromoCounts,
  PromoDetail,
  PromoPageResponse,
  PromoSummary,
  ResolveChoiceCommand,
  SalespersonTarget,
  TargetReachView,
  TargetsCommand,
  UpdatePromoBasicsCommand,
  UpdatePromoCommand,
} from './promo.types';
import {
  PromoReachComparison,
  PromoReachOrderRow,
  PromoReachView,
  ReachChoiceStatus,
} from './promo-reach.models';

export interface CurrentPromoFilters {
  allChannels?: boolean;
}

export interface ReachFilters {
  from?: string;
  to?: string;
  salespersonId?: number;
}

export interface ReachOrdersFilters extends ReachFilters {
  choiceStatus?: ReachChoiceStatus;
  page?: number;
  size?: number;
}

export interface ReachSummaryFilters {
  from?: string;
  to?: string;
  brandId?: number;
  name?: string;
}

/** `status` de GET /promos — md 107 §4.1. Sin `status` = todas. */
export type PromoListStatus = 'CURRENT' | 'EXPIRING' | 'DRAFT' | 'SCHEDULED' | 'EXPIRED';
export type PromoBenefitType = 'FREE_PRODUCT' | 'DISCOUNT_PERCENT' | 'DISCOUNT_AMOUNT';

export interface PromoListFilters {
  name?: string;
  status?: PromoListStatus;
  brandId?: number;
  channelId?: number;
  // md 107 §4.1 — nuevos
  salespersonId?: number; // las que le llegan a ese vendedor
  segmentId?: number;
  benefitType?: PromoBenefitType; // con algún premio de ese tipo
  repeats?: boolean; // solo true; apagado = sin filtro
  featured?: boolean; // solo true (vista Destacadas)
  page?: number;
  size?: number; // hasta 500
}

@Injectable({ providedIn: 'root' })
export class PromoService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/promos`;

  /**
   * Promociones vigentes — la lista liviana para quien toma pedidos o
   * crea promociones (doc 51, sección 11.1). `order.create` o `promo.create`.
   */
  current(filters: CurrentPromoFilters = {}) {
    let params = new HttpParams();
    if (filters.allChannels) params = params.set('allChannels', 'true');
    return this.http.get<PromoSummary[]>(`${this.base}/current`, { params });
  }

  list(filters: PromoListFilters = {}) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return this.http.get<PromoPageResponse>(this.base, { params });
  }

  /** Contadores de las vistas rápidas — md 107 §4.1. No cambian con los filtros. */
  counts() {
    return this.http.get<PromoCounts>(`${this.base}/counts`);
  }

  /**
   * Vendedores que se pueden elegir — md 107 §4.1. `salesChannelIds`
   * repetido (`?salesChannelIds=1&salesChannelIds=3`); vacío = todos los canales.
   */
  eligibleSalespeople(salesChannelIds: number[] = []) {
    let params = new HttpParams();
    for (const id of salesChannelIds) params = params.append('salesChannelIds', id);
    return this.http.get<SalespersonTarget[]>(`${this.base}/eligible-salespeople`, { params });
  }

  detail(id: number) {
    return this.http.get<PromoDetail>(`${this.base}/${id}`);
  }

  update(id: number, cmd: UpdatePromoCommand) {
    return this.http.put<PromoDetail>(`${this.base}/${id}`, cmd);
  }

  /** Edición básica (nombre, fecha de fin, prioridad) — doc 44, sección 7.3. Siempre permitida. */
  updateBasics(id: number, cmd: UpdatePromoBasicsCommand) {
    return this.http.patch<PromoDetail>(`${this.base}/${id}/basics`, cmd);
  }

  remove(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  /** Activa una promoción creada apagada. */
  approve(id: number) {
    return this.http.post<void>(`${this.base}/${id}/approve`, {});
  }

  deactivate(id: number) {
    return this.http.post<void>(`${this.base}/${id}/deactivate`, {});
  }

  /** Apunta la promo a segmentos/clientes. */
  setTargets(id: number, targets: TargetsCommand) {
    return this.http.put<void>(`${this.base}/${id}/targets`, targets);
  }

  /** Cuántos clientes alcanza un targeting antes de guardarlo. */
  previewTargets(targets: TargetsCommand) {
    return this.http.post<TargetReachView>(`${this.base}/targets/preview`, targets);
  }

  /** Crea la promo (nace apagada). */
  create(cmd: CreatePromoCommand) {
    return this.http.post<PromoDetail>(this.base, cmd);
  }

  pendingChoices() {
    return this.http.get<PendingChoiceView[]>(`${this.base}/pending-choices`);
  }

  pendingCount() {
    return this.http.get<PendingCountView>(`${this.base}/pending-choices/count`);
  }

  resolveChoice(promoApplicationId: number, cmd: ResolveChoiceCommand) {
    return this.http.post<void>(`${this.base}/pending-choices/${promoApplicationId}/resolve`, cmd);
  }

  /** No otorgar un premio pendiente — doc 47, sección 9.4. `promo.resolve_choice`. */
  declineChoice(promoApplicationId: number) {
    return this.http.post<void>(`${this.base}/pending-choices/${promoApplicationId}/decline`, {});
  }

  /** Qué promociones se aplicaron a un pedido — doc 30, sección 9.2. `order.view_all`. */
  applicationsByOrder(orderId: number) {
    return this.http.get<ApplicationView[]>(`${this.base}/applications/by-order/${orderId}`);
  }

  /** Resumen de alcance de una promoción — doc 47, sección 10.1. `promo.create`. */
  reach(promoId: number, filters: ReachFilters = {}) {
    return this.http.get<PromoReachView>(`${this.base}/${promoId}/reach`, {
      params: this.toParams(filters),
    });
  }

  /** Pedidos del alcance, paginados — doc 47, sección 10.2. `promo.create`. */
  reachOrders(promoId: number, filters: ReachOrdersFilters = {}) {
    return this.http.get<PageResponse<PromoReachOrderRow>>(`${this.base}/${promoId}/reach/orders`, {
      params: this.toParams(filters),
    });
  }

  /** Comparar promociones en un rango — doc 47, sección 11.1. `promo.create`. */
  reachSummary(filters: ReachSummaryFilters = {}) {
    return this.http.get<PromoReachComparison>(`${this.base}/reach-summary`, {
      params: this.toParams(filters),
    });
  }

  private toParams(filters: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters as Record<string, unknown>)) {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }
}
