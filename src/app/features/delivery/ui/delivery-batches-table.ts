import { Component, computed, input, output, signal } from '@angular/core';
import { BatchSummary } from '../../../shared/models/delivery.models';
import { formatSoles } from '../../../shared/pipes/money';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiSegmented } from '../../../shared/ui/segmented/segmented';
import { UiStatus, UiStatusTone } from '../../../shared/ui/status/status';
import { UiTable } from '../../../shared/ui/table/table';
import { batchStatusName } from '../delivery-format';
import {
  BATCH_STATUS_TONE,
  BATCH_TABLE_FILTERS,
  BatchTableFilter,
  attendedItems,
  batchLabel,
  hasTeam,
  tableBatches,
} from '../domain/delivery-day';

interface BatchRow {
  id: number;
  label: string;
  hasTeam: boolean;
  team: string;
  helpers: string;
  statusName: string;
  tone: UiStatusTone;
  attended: string;
  /** Anchos (%) de entregado, parcial y rechazado en la minibarra. */
  bar: { ok: number; warn: number; danger: number };
  total: string;
  returned: string;
  net: string;
}

function toRow(b: BatchSummary): BatchRow {
  const team = hasTeam(b);
  const pct = (n: number) => (b.totalItems > 0 ? (n / b.totalItems) * 100 : 0);
  return {
    id: b.batchId,
    label: batchLabel(b),
    hasTeam: team,
    team: [b.vehiclePlate, b.driverName].filter(Boolean).join(' · '),
    helpers: b.helperNames?.length ? `Ayudante: ${b.helperNames.join(', ')}` : 'Sin ayudante',
    statusName: team ? batchStatusName(b.statusCode) : 'Sin equipo',
    tone: team ? (BATCH_STATUS_TONE[b.statusCode] ?? 'info') : 'warn',
    attended: `${attendedItems(b)}/${b.totalItems}`,
    bar: {
      ok: pct(b.statusCounts.delivered),
      warn: pct(b.statusCounts.partial),
      danger: pct(b.statusCounts.rejected),
    },
    total: formatSoles(b.totalAmount),
    returned: b.returnedAmount > 0 ? formatSoles(b.returnedAmount) : '—',
    net: formatSoles(b.netAmount),
  };
}

/**
 * Planillas de hoy (md 104 §6.6): tabla con filtro por estado (en el
 * navegador, sin pedir nada). Clic en la fila abre el detalle; "Asignar
 * equipo" (sin equipo) reutiliza la acción de Planillas y no dispara el
 * clic de la fila.
 */
@Component({
  selector: 'app-delivery-batches-table',
  imports: [UiButton, UiCard, UiSegmented, UiStatus, UiTable],
  template: `
    <ui-card
      variant="block"
      title="Planillas de hoy"
      subtitle="Clic en una fila para ver el detalle"
    >
      <ui-segmented
        cardActions
        ariaLabel="Estado de la planilla"
        [options]="filters"
        [value]="filter()"
        (valueChange)="filter.set($event)"
      />
      <ui-table [empty]="!rows().length">
        <p empty class="dbt-empty">No hay planillas con este estado.</p>
        <div class="ui-table-scroll">
          <table class="ui-table-grid ui-table-v2">
            <thead>
              <tr>
                <th>Planilla</th>
                <th>Equipo</th>
                <th>Estado</th>
                <th>Comprobantes</th>
                <th class="num">Total</th>
                <th class="num">Devuelto</th>
                <th class="num">Neto</th>
                <th><span class="dbt-sr">Acción</span></th>
              </tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.id) {
                <tr
                  class="dbt-row"
                  tabindex="0"
                  (click)="open.emit(r.id)"
                  (keydown.enter)="open.emit(r.id)"
                >
                  <td>
                    <b class="dbt-label">{{ r.label }}</b>
                  </td>
                  <td class="dbt-team">
                    @if (r.hasTeam) {
                      {{ r.team }}
                      <div class="dbt-muted">{{ r.helpers }}</div>
                    } @else {
                      <span class="dbt-muted">— sin equipo —</span>
                    }
                  </td>
                  <td><ui-status [label]="r.statusName" [tone]="r.tone" /></td>
                  <td>
                    <span class="dbt-num">{{ r.attended }}</span>
                    <div class="dbt-bar" aria-hidden="true">
                      <span class="ok" [style.width.%]="r.bar.ok"></span>
                      <span class="warn" [style.width.%]="r.bar.warn"></span>
                      <span class="danger" [style.width.%]="r.bar.danger"></span>
                    </div>
                  </td>
                  <td class="num">{{ r.total }}</td>
                  <td class="num">{{ r.returned }}</td>
                  <td class="num">
                    <b>{{ r.net }}</b>
                  </td>
                  <td class="num">
                    @if (r.hasTeam) {
                      <span class="material-icons dbt-chevron" aria-hidden="true"
                        >chevron_right</span
                      >
                    } @else {
                      <button
                        uiButton
                        variant="primary"
                        size="sm"
                        type="button"
                        (click)="$event.stopPropagation(); assignTeam.emit(r.id)"
                        (keydown.enter)="$event.stopPropagation()"
                      >
                        Asignar equipo
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-table>
    </ui-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .dbt-row {
        cursor: pointer;
      }
      .dbt-label,
      .dbt-num {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      // La única columna que puede partirse en dos líneas cuando falta
      // ancho (1093 px), para que la tabla entre sin scroll (md 104 §7).
      .ui-table-v2 td.dbt-team {
        min-width: 170px;
        white-space: normal;
      }
      .dbt-muted {
        font-size: var(--fs-meta);
        color: var(--ink-muted);
      }
      .dbt-bar {
        display: flex;
        width: 90px;
        height: 6px;
        margin-top: var(--sp-1);
        border-radius: 3px;
        overflow: hidden;
        background: var(--faint);
      }
      .dbt-bar span {
        height: 100%;
      }
      .ok {
        background: var(--tone-ok);
      }
      .warn {
        background: var(--tone-warn);
      }
      .danger {
        background: var(--tone-danger);
      }
      .dbt-chevron {
        color: var(--ink-muted);
        vertical-align: middle;
      }
      .dbt-empty {
        margin: 0;
        padding: var(--sp-8) var(--sp-4);
        text-align: center;
        color: var(--ink-muted);
      }
      .dbt-sr {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
      }
    `,
  ],
})
export class DeliveryBatchesTable {
  readonly batches = input.required<BatchSummary[]>();
  readonly open = output<number>();
  readonly assignTeam = output<number>();

  protected readonly filters = BATCH_TABLE_FILTERS;
  /** Se conserva al refrescar: el componente sigue montado. */
  protected readonly filter = signal<BatchTableFilter>('all');

  protected readonly rows = computed(() => tableBatches(this.batches(), this.filter()).map(toRow));
}
