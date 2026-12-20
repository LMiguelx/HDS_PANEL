import { Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../data-access/block-resource';
import { TopSalespersonView } from '../domain/dashboard.models';
import { DashboardBlock } from './dashboard-block';

/**
 * Mejores vendedores — md 103 §6.6 (Fase 5). Por ahora solo su marco y su esqueleto: el
 * contenido llega en su fase.
 */
@Component({
  selector: 'app-top-salespeople',
  imports: [DashboardBlock, UiSkeleton, NgTemplateOutlet],
  template: `
    <app-dashboard-block
      title="Mejores vendedores"
      subtitle="Venta neta del día"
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
export class TopSalespeople {
  readonly state = input.required<BlockState<TopSalespersonView[]>>();
  readonly retry = output<void>();
  protected readonly rows = [1, 2, 3, 4, 5];
}
