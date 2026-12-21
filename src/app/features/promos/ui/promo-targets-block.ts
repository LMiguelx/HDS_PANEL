import { Component, computed, input } from '@angular/core';
import { UiStatus } from '../../../shared/ui/status/status';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { quantityText } from '../../sales-reports/sales-report-format';
import { UiInfoTip } from '../../../shared/ui/info-tip/info-tip';
import { UiTag } from '../../../shared/ui/tag/tag';
import { SegmentTargetView, CustomerTargetView, SalespersonTarget } from '../promo.types';
import { salespeopleSummary } from '../domain/promo-salespeople';

/** "A quiénes llega" — doc 45, sección 1. Reusado por detalle y paso 5. */
@Component({
  selector: 'app-promo-targets-block',
  imports: [UiStatus, UiBadge, UiInfoTip, UiTag],
  template: `
    <div class="ptb-channels">
      <span class="ptb-channels-label">Llega a</span>
      <div class="ptb-channel-chips">
        @if (!salesChannelNames()?.length) {
          <ui-badge>Todos los canales</ui-badge>
        } @else {
          @for (name of salesChannelNames(); track name) {
            <ui-badge>{{ name }}</ui-badge>
          }
        }
      </div>
    </div>
    @if (salespeople(); as list) {
      <!-- md 107 §7.3 y §7.4: vendedores, antes de segmentos y clientes. -->
      @if (salespeopleView() === 'summary') {
        <p class="ptb-sellers">
          {{ sellersSummary().text }}
          @if (sellersSummary().full) {
            <span [uiInfoTip]="sellersSummary().full"></span>
          }
        </p>
      } @else if (!list.length) {
        <p class="ptb-sellers">Vendedores: todos los de sus canales</p>
      } @else {
        <div class="ptb-sellers-label">Vendedores</div>
        <ul class="ptb-sellers-list">
          @for (v of list; track v.userId) {
            <li>
              <span class="ptb-muted ptb-code">{{ v.code }}</span>
              <span class="ptb-seller-name">{{ v.name }}</span>
              @if (v.salesChannelName) {
                <ui-tag>{{ v.salesChannelName }}</ui-tag>
              }
              @if (!v.active) {
                <ui-status label="Inactivo" tone="muted" />
              }
            </li>
          }
        </ul>
      }
    }
    @if (!segments()?.length && !customers()?.length) {
      <p class="ptb-empty">Todos los clientes.</p>
    } @else {
      @if (segments()?.length) {
        <table class="ui-table-grid ptb-table">
          <thead>
            <tr>
              <th>Segmento</th>
              <th class="ptb-col-right">Clientes</th>
              <th>Modo</th>
            </tr>
          </thead>
          <tbody>
            @for (s of segments(); track s.segmentId) {
              <tr>
                <td>{{ s.segmentName }}</td>
                <td class="ptb-col-right ptb-muted">{{ s.customerCount ?? 0 }}</td>
                <td><ui-status [label]="s.mode === 'INCLUDE' ? 'Incluido' : 'Excluido'" /></td>
              </tr>
            }
          </tbody>
        </table>
      }
      @if (customers()?.length) {
        <table class="ui-table-grid ptb-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Cliente</th>
              <th>Modo</th>
              <th class="ptb-col-right">Tope</th>
            </tr>
          </thead>
          <tbody>
            @for (c of customers(); track c.customerId) {
              <tr>
                <td class="ptb-muted">{{ c.customerCode }}</td>
                <td>{{ c.customerName }}</td>
                <td><ui-status [label]="c.mode === 'INCLUDE' ? 'Incluido' : 'Excluido'" /></td>
                <td class="ptb-col-right ptb-muted">
                  {{ c.maxQuantity != null ? quantityText(c.maxQuantity) : '—' }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    }
  `,
  styles: [
    `
      .ptb-channels {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        flex-wrap: wrap;
        margin-bottom: var(--sp-3);
      }
      .ptb-channels-label {
        font-size: var(--fs-label);
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
        font-weight: 700;
      }
      .ptb-channel-chips {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
      }
      .ptb-sellers {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0 0 var(--sp-3);
        font-size: var(--fs-body);
        color: var(--ink);
      }
      .ptb-sellers-label {
        margin-bottom: var(--sp-1);
        font-size: var(--fs-label);
        letter-spacing: var(--ls-label);
        text-transform: uppercase;
        color: var(--ink-muted);
        font-weight: 700;
      }
      .ptb-sellers-list {
        margin: 0 0 var(--sp-3);
        padding: 0;
        list-style: none;
      }
      .ptb-sellers-list li {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        padding: 6px 0;
        border-bottom: 1px solid var(--hairline);
        font-size: var(--fs-dense);
      }
      .ptb-code {
        min-width: 40px;
        font-variant-numeric: var(--tnum);
      }
      .ptb-seller-name {
        flex: 1;
        min-width: 0;
      }
      .ptb-empty {
        margin: 0;
        font-size: var(--fs-body);
        color: var(--ink-muted);
      }
      .ptb-table {
        width: 100%;
        margin-bottom: var(--sp-3);
      }
      .ptb-table:last-child {
        margin-bottom: 0;
      }
      .ptb-muted {
        color: var(--ink-muted);
      }
      .ptb-col-right {
        text-align: right;
        font-variant-numeric: var(--tnum);
      }
    `,
  ],
})
export class PromoTargetsBlock {
  segments = input<SegmentTargetView[] | null | undefined>(null);
  customers = input<CustomerTargetView[] | null | undefined>(null);
  salesChannelNames = input<string[] | null | undefined>(null); // doc 98, parte 1.3 — [] = todos los canales
  /** md 107: vendedores elegidos ([] = todos los de sus canales); `null` = no se muestra la línea. */
  salespeople = input<SalespersonTarget[] | null | undefined>(null);
  /** `summary` = una línea (paso 5); `list` = código · nombre · canal (detalle). */
  salespeopleView = input<'summary' | 'list'>('list');

  protected sellersSummary = computed(() => salespeopleSummary(this.salespeople() ?? []));

  protected quantityText = quantityText;
}
