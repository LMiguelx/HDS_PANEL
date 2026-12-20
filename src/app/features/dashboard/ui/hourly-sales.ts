import { Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../data-access/block-resource';
import { DashboardHourlySalesView } from '../domain/dashboard.models';
import { DashboardBlock } from './dashboard-block';

/**
 * Ventas del día por hora — md 103 §6.3 (Fase 3). Por ahora solo su marco y su esqueleto: el
 * contenido llega en su fase.
 */
@Component({
  selector: 'app-hourly-sales',
  imports: [DashboardBlock, UiSkeleton, NgTemplateOutlet],
  template: `
    <app-dashboard-block
      title="Ventas del día por hora"
      subtitle="Venta neta acumulada"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <ng-container blockSkeleton [ngTemplateOutlet]="shape" />
      <ng-container [ngTemplateOutlet]="shape" />
    </app-dashboard-block>
    <ng-template #shape>
      <ui-skeleton [height]="220" />
    </ng-template>
  `,
  host: { style: 'display: block; min-width: 0' },
})
export class HourlySales {
  readonly state = input.required<BlockState<DashboardHourlySalesView>>();
  readonly retry = output<void>();
}
