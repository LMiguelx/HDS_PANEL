import { Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../data-access/block-resource';
import { TopProductSalesView } from '../domain/dashboard.models';
import { DashboardBlock } from './dashboard-block';

/**
 * Productos en movimiento — md 103 §6.7 (Fase 5). Por ahora solo su marco y su esqueleto: el
 * contenido llega en su fase.
 */
@Component({
  selector: 'app-top-products',
  imports: [DashboardBlock, UiSkeleton, NgTemplateOutlet],
  template: `
    <app-dashboard-block
      title="Productos en movimiento"
      subtitle="Unidades vendidas en el día (sin bonificación)"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <ng-container blockSkeleton [ngTemplateOutlet]="shape" />
      <ng-container [ngTemplateOutlet]="shape" />
    </app-dashboard-block>
    <ng-template #shape>
      @for (i of rows; track i) {<ui-skeleton [height]="32" />}
    </ng-template>
  `,
  host: { style: 'display: block; min-width: 0' },
})
export class TopProducts {
  readonly state = input.required<BlockState<TopProductSalesView[]>>();
  readonly retry = output<void>();
  protected readonly rows = [1, 2, 3, 4, 5];
}
