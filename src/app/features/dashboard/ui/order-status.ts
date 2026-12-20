import { Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../data-access/block-resource';
import { DashboardSalesView } from '../domain/dashboard.models';
import { DashboardBlock } from './dashboard-block';

/**
 * Pedidos por estado — md 103 §6.4 (Fase 4). Por ahora solo su marco y su esqueleto: el
 * contenido llega en su fase.
 */
@Component({
  selector: 'app-order-status',
  imports: [DashboardBlock, UiSkeleton, NgTemplateOutlet],
  template: `
    <app-dashboard-block
      title="Pedidos por estado"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <ng-container blockSkeleton [ngTemplateOutlet]="shape" />
      <ng-container [ngTemplateOutlet]="shape" />
    </app-dashboard-block>
    <ng-template #shape>
      <ui-skeleton [height]="14" /><ui-skeleton [height]="120" />
    </ng-template>
  `,
  host: { style: 'display: block; min-width: 0' },
})
export class OrderStatus {
  readonly state = input.required<BlockState<DashboardSalesView>>();
  readonly retry = output<void>();
}
