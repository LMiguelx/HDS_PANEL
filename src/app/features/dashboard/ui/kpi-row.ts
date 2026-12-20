import { Component, computed, input, output } from '@angular/core';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../data-access/block-resource';
import { DashboardSalesView } from '../domain/dashboard.models';

/**
 * Fila de 4 KPIs — md 103 §6.2 (Fase 3, con `ui-metric`). Por ahora solo
 * su esqueleto: etiqueta, valor y comparación de cada tarjeta.
 */
@Component({
  selector: 'app-kpi-row',
  imports: [UiCard, UiEmpty, UiSkeleton],
  template: `
    @if (state().status === 'error' && !state().data) {
      <ui-card variant="block">
        <ui-empty
          variant="error"
          title="No se pudo cargar"
          body="Intenta de nuevo en unos segundos."
          actionLabel="Reintentar"
          (action)="retry.emit()"
        />
      </ui-card>
    } @else {
      <div class="kpis" [attr.role]="waiting() ? 'status' : null" [attr.aria-label]="waiting() ? 'Cargando' : null">
        @for (i of four; track i) {
          <ui-card variant="block">
            <div class="kpi-sk">
              <ui-skeleton [height]="12" width="90px" />
              <ui-skeleton [height]="30" width="60%" />
              <ui-skeleton [height]="14" width="70%" />
            </div>
          </ui-card>
        }
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .kpis {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: var(--sp-4);
      }
      .kpi-sk {
        display: flex;
        flex-direction: column;
        gap: var(--sp-3);
      }
    `,
  ],
})
export class KpiRow {
  readonly state = input.required<BlockState<DashboardSalesView>>();
  readonly retry = output<void>();
  protected readonly four = [1, 2, 3, 4];
  protected readonly waiting = computed(() => !this.state().data);
}
