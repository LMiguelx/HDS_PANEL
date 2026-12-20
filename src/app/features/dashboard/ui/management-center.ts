import { Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../data-access/block-resource';
import { DashboardPendingView } from '../domain/dashboard.models';
import { DashboardBlock } from './dashboard-block';

/**
 * Centro de gestión — md 103 §6.1 (Fase 2). Por ahora solo su marco y su esqueleto: el
 * contenido llega en su fase.
 */
@Component({
  selector: 'app-management-center',
  imports: [DashboardBlock, UiSkeleton, NgTemplateOutlet],
  template: `
    <app-dashboard-block
      title="Centro de gestión"
      subtitle="Lo que requiere acción, a hoy"
      [status]="state().status"
      [hasData]="!!state().data"
      (retry)="retry.emit()"
    >
      <ng-container blockSkeleton [ngTemplateOutlet]="shape" />
      <ng-container [ngTemplateOutlet]="shape" />
    </app-dashboard-block>
    <ng-template #shape>
      <div class="sk-grid">@for (i of four; track i) {<ui-skeleton [height]="76" />}</div>
    </ng-template>
  `,
  styles: [
    `
      .sk-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: var(--sp-3);
      }
    `,
  ],
  host: { style: 'display: block; min-width: 0' },
})
export class ManagementCenter {
  readonly state = input.required<BlockState<DashboardPendingView>>();
  readonly retry = output<void>();
  protected readonly four = [1, 2, 3, 4];
}
