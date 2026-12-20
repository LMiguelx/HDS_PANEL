import { Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../data-access/block-resource';
import { DashboardCustomersView } from '../domain/dashboard.models';
import { DashboardBlock } from './dashboard-block';

/**
 * Clientes del día — md 103 §6.5 (Fase 4). Por ahora solo su marco y su esqueleto: el
 * contenido llega en su fase.
 */
@Component({
  selector: 'app-customers-day',
  imports: [DashboardBlock, UiSkeleton, NgTemplateOutlet],
  template: `
    <app-dashboard-block
      title="Clientes del día"
      subtitle="Programados en la ruta de hoy, por canal del vendedor"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <ng-container blockSkeleton [ngTemplateOutlet]="shape" />
      <ng-container [ngTemplateOutlet]="shape" />
    </app-dashboard-block>
    <ng-template #shape>
      <div class="sk-cols"><ui-skeleton [height]="64" /><ui-skeleton [height]="28" /></div>
    </ng-template>
  `,
  styles: [
    `
      .sk-cols {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
        gap: var(--sp-6);
        align-items: center;
      }
      @container content (max-width: 720px) {
        .sk-cols {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    `,
  ],
  host: { style: 'display: block; min-width: 0' },
})
export class CustomersDay {
  readonly state = input.required<BlockState<DashboardCustomersView>>();
  readonly retry = output<void>();
}
