import { Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockState } from '../../../shared/data-access/block-resource';
import { DashboardPendingView } from '../domain/dashboard.models';
import { PendingKey, pendingItems } from '../domain/dashboard.format';
import { formatInt } from '../../../shared/utils/number-format';
import { DashboardBlock } from './dashboard-block';

/**
 * Permisos de la pantalla destino de cada pendiente (los mismos de sus
 * guards en app.routes.ts). Sin permiso, la tarjeta se ve pero no es enlace.
 */
const DESTINATION_PERMISSIONS: Record<PendingKey, string[]> = {
  'incomplete-schedules': ['customer.assign'],
  'orphan-customers': ['customer.assign'],
  'negative-stock': ['order.view_all', 'report.view', 'order.send_to_billing', 'report.sales'],
  'pending-stock-bonus': ['order.manage'],
  'stock-advances': ['report.view', 'config.edit', 'stock.advance'],
  'creation-requests': ['customer.approve'],
  'field-change-requests': ['customer.approve'],
  'closure-requests': ['customer.approve'],
};

const TONE_VAR = { warn: '--tone-warn', danger: '--tone-danger', info: '--tone-info' } as const;

/**
 * Centro de gestión — md 103 §6.1: lo que requiere acción (solo > 0, como
 * enlaces), lo que está al día y quién está en jornada hoy.
 */
@Component({
  selector: 'app-management-center',
  imports: [DashboardBlock, UiSkeleton, RouterLink, NgTemplateOutlet],
  templateUrl: './management-center.html',
  styleUrl: './management-center.scss',
  host: { style: 'display: block; min-width: 0' },
})
export class ManagementCenter {
  private auth = inject(AuthService);

  readonly state = input.required<BlockState<DashboardPendingView>>();
  readonly retry = output<void>();

  protected readonly four = [1, 2, 3, 4];
  protected readonly formatInt = formatInt;

  private readonly items = computed(() => {
    const data = this.state().data;
    return data
      ? pendingItems(data).map((item) => ({
          ...item,
          toneVar: `var(${TONE_VAR[item.tone]})`,
          canOpen: this.auth.hasAny(...DESTINATION_PERMISSIONS[item.key]),
        }))
      : [];
  });
  protected readonly actions = computed(() => this.items().filter((i) => i.value > 0));
  protected readonly upToDate = computed(() => this.items().filter((i) => i.value === 0));

  /** Un color de serie por rol, en el orden en que llegan (§6.1 c). */
  protected readonly roles = computed(() =>
    (this.state().data?.onRouteToday ?? []).map((r, i) => ({
      ...r,
      color: `var(--chart-series-${(i % 6) + 1})`,
    })),
  );
  protected readonly canSeeUsers = computed(() => this.auth.hasAny('user.manage'));
}
