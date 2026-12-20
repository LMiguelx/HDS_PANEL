import { Component, input } from '@angular/core';
import { UiStatus } from '../../../shared/ui/status/status';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { quantityText } from '../../sales-reports/sales-report-format';
import { SegmentTargetView, CustomerTargetView } from '../promo.types';

/** "A quiénes llega" — doc 45, sección 1. Reusado por detalle y paso 5. */
@Component({
  selector: 'app-promo-targets-block',
  imports: [UiStatus, UiBadge],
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

  protected quantityText = quantityText;
}
