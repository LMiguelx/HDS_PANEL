import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth';
import { UiButton } from '../../../../shared/ui/button/button';
import { UiEmpty } from '../../../../shared/ui/empty/empty';
import { UiField } from '../../../../shared/ui/field/field';
import { UiTabItem, UiTabs } from '../../../../shared/ui/tabs/tabs';
import { UiPageHead } from '../../../../shared/ui/page-head/page-head';
import { UiUpdatedStamp } from '../../../../shared/ui/updated-stamp/updated-stamp';
import {
  timeText,
  todayIso,
  weekdayDateText,
  weekdayShortDateText,
} from '../../../../shared/utils/date';
import { hhmm } from '../../domain/dashboard.format';
import { DeliveryHomePage } from '../../../delivery';
import { LogisticsHomePage } from '../../../logistics';
import { DashboardStore } from '../../data-access/dashboard.store';
import { CustomersDay } from '../../ui/customers-day';
import { HourlySales } from '../../ui/hourly-sales';
import { KpiRow } from '../../ui/kpi-row';
import { ManagementCenter } from '../../ui/management-center';
import { OrderStatus } from '../../ui/order-status';
import { TopProducts } from '../../ui/top-products';
import { TopSalespeople } from '../../ui/top-salespeople';

type HomeTab = 'supervision' | 'reparto';

const TABS: UiTabItem[] = [
  { value: 'supervision', label: 'Supervisión', icon: 'insights' },
  { value: 'reparto', label: 'Reparto', icon: 'local_shipping' },
];

/**
 * Inicio (md 103). Quién ve qué, por permisos:
 * - logística (picking/recepción/reporte sin `order.view_all`): su propio
 *   Inicio, como antes (doc 93). Repartidores ya los desvía
 *   `repartoHomeRouteGuard` a /inicio-reparto antes de llegar aquí;
 * - `dashboard.sales` + `dashboard.delivery`: pestañas Supervisión | Reparto
 *   (la elegida queda en la URL, `?tab=reparto`);
 * - solo uno de los dos: ese Inicio, sin pestañas;
 * - ninguno: vacío "No tienes un Inicio asignado".
 * Reparto reutiliza la pantalla de /inicio-reparto dentro de la pestaña.
 */
@Component({
  selector: 'app-home-page',
  imports: [
    RouterLink,
    UiButton,
    UiEmpty,
    UiField,
    UiTabs,
    UiPageHead,
    UiUpdatedStamp,
    DeliveryHomePage,
    LogisticsHomePage,
    ManagementCenter,
    KpiRow,
    HourlySales,
    OrderStatus,
    CustomersDay,
    TopSalespeople,
    TopProducts,
  ],
  providers: [DashboardStore],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  private auth = inject(AuthService);
  private router = inject(Router);
  protected readonly store = inject(DashboardStore);

  /** `?tab=reparto` (withComponentInputBinding). Ausente llega como `undefined`. */
  readonly tabParam = input<string | undefined>(undefined, { alias: 'tab' });

  protected readonly tabs = TABS;
  protected readonly today = todayIso();

  protected readonly isLogisticsHome = computed(
    () =>
      this.auth.hasAny('picking.store', 'goods_receipt.view', 'report.sales') &&
      !this.auth.hasAny('order.view_all'),
  );
  private readonly hasSales = computed(() => this.auth.has('dashboard.sales'));
  private readonly hasDelivery = computed(() => this.auth.has('dashboard.delivery'));

  protected readonly showTabs = computed(() => this.hasSales() && this.hasDelivery());
  protected readonly tab = computed<HomeTab>(() => {
    if (this.showTabs()) return this.tabParam() === 'reparto' ? 'reparto' : 'supervision';
    return this.hasSales() ? 'supervision' : 'reparto';
  });
  protected readonly showSupervision = computed(
    () => !this.isLogisticsHome() && this.hasSales() && this.tab() === 'supervision',
  );
  protected readonly showReparto = computed(
    () => !this.isLogisticsHome() && this.hasDelivery() && this.tab() === 'reparto',
  );
  protected readonly noHome = computed(
    () => !this.isLogisticsHome() && !this.hasSales() && !this.hasDelivery(),
  );
  /**
   * La cabecera "Resumen del día" es de Supervisión; con las pestañas se ve
   * en las dos, pero sus herramientas y su fecha son solo de Supervisión: en
   * Reparto las pone la pestaña (md 104 §7).
   */
  protected readonly showHeader = computed(
    () => this.showSupervision() || (this.showTabs() && this.showReparto()),
  );

  protected readonly canSeeOrders = computed(() =>
    this.auth.hasAny('order.view_all', 'order.create', 'order.manage'),
  );
  /** Mismo permiso que la guarda de /reportes-ventas (enlace de Productos en movimiento). */
  protected readonly canSeeSalesReports = computed(() =>
    this.auth.hasAny('order.view_all', 'report.view', 'order.send_to_billing', 'report.sales'),
  );
  /** "sábado 19/12/2026 · comparado con el sábado 12/12 hasta las 12:17" (md 103 §6.2). */
  protected readonly dateLine = computed(() => {
    const day = weekdayDateText(this.store.date());
    const sales = this.store.sales.state().data;
    if (!sales || sales.date !== this.store.date()) return day;
    const cmp = sales.comparison;
    const until = cmp.comparedUntil ? ` hasta las ${hhmm(cmp.comparedUntil)}` : '';
    return `${day} · comparado con el ${weekdayShortDateText(cmp.date)}${until}`;
  });
  protected readonly updatedText = computed(() => {
    const at = this.store.updatedAt();
    return at ? timeText(at) : null;
  });
  protected readonly dayParams = computed(() => ({
    from: this.store.date(),
    to: this.store.date(),
  }));

  constructor() {
    // Nada se pide hasta que Supervisión se muestra por primera vez.
    effect(() => {
      if (this.showSupervision()) untracked(() => this.store.activate());
    });
  }

  protected selectTab(value: string): void {
    void this.router.navigate([], {
      queryParams: { tab: value === 'reparto' ? 'reparto' : null },
      queryParamsHandling: 'merge',
    });
  }
}
