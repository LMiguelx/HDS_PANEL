import { Component, computed, input } from '@angular/core';
import { UiCard } from '../../../shared/ui/card/card';
import { UiProgressRing, UiRingSegment } from '../../../shared/ui/progress-ring/progress-ring';
import { formatInt, formatPct } from '../../../shared/utils/number-format';
import { DeliveryDaySummary } from '../domain/delivery-day';

/**
 * Comprobantes del día (md 104 §6.5): anillo con el % atendido (entregados,
 * parciales y rechazados) y la leyenda por estado. Con contenido < 720 px,
 * el anillo arriba y la leyenda debajo.
 */
@Component({
  selector: 'app-delivery-vouchers',
  imports: [UiCard, UiProgressRing],
  template: `
    <ui-card variant="block" title="Comprobantes del día" [subtitle]="subtitle()">
      <div class="dv">
        <ui-progress-ring [segments]="segments()" [total]="summary().totalItems" label="atendido" />
        <div class="dv-legend">
          @for (r of rows(); track r.label) {
            <div class="dv-row">
              <i [style.background]="r.color"></i>
              <span>{{ r.label }}</span>
              <span class="dv-count">{{ r.count }}</span>
              <span class="dv-pct">{{ r.pct }}</span>
            </div>
          }
        </div>
      </div>
    </ui-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .dv {
        display: flex;
        align-items: center;
        gap: var(--sp-6);
      }
      @container content (max-width: 720px) {
        .dv {
          flex-direction: column;
          align-items: flex-start;
        }
      }
      .dv-legend {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: var(--sp-2);
        min-width: 0;
        width: 100%;
      }
      .dv-row {
        display: grid;
        grid-template-columns: 10px 1fr auto auto;
        align-items: center;
        gap: 10px;
      }
      .dv-row i {
        width: 10px;
        height: 10px;
        border-radius: 3px;
      }
      .dv-count {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        text-align: right;
      }
      .dv-pct {
        min-width: 52px;
        font-size: var(--fs-meta);
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
        text-align: right;
      }
    `,
  ],
})
export class DeliveryVouchers {
  readonly summary = input.required<DeliveryDaySummary>();

  protected readonly subtitle = computed(() => {
    const s = this.summary();
    return `${formatInt(s.totalItems)} comprobantes en ${formatInt(s.batches)} planillas`;
  });

  protected readonly segments = computed<UiRingSegment[]>(() => {
    const { items } = this.summary();
    return [
      { value: items.delivered, color: 'var(--tone-ok)' },
      { value: items.partial, color: 'var(--tone-warn)' },
      { value: items.rejected, color: 'var(--tone-danger)' },
    ];
  });

  protected readonly rows = computed(() => {
    const { items, totalItems } = this.summary();
    const row = (label: string, count: number, color: string) => ({
      label,
      color,
      count: formatInt(count),
      pct: formatPct(totalItems > 0 ? (count / totalItems) * 100 : 0),
    });
    return [
      row('Entregados', items.delivered, 'var(--tone-ok)'),
      row('Parciales', items.partial, 'var(--tone-warn)'),
      row('Rechazados', items.rejected, 'var(--tone-danger)'),
      row('Pendientes', items.pending, 'var(--divider)'),
    ];
  });
}
