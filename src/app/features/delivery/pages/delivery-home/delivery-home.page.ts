import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/ui/toast';
import { formatSoles } from '../../../../shared/pipes/money';
import { UiButton } from '../../../../shared/ui/button/button';
import { UiDialogService } from '../../../../shared/ui/dialog/dialog';
import { UiEmpty } from '../../../../shared/ui/empty/empty';
import { UiField } from '../../../../shared/ui/field/field';
import { UiMetric } from '../../../../shared/ui/metric/metric';
import { UiPageHead } from '../../../../shared/ui/page-head/page-head';
import { UiSkeleton } from '../../../../shared/ui/skeleton/skeleton';
import { UiUpdatedStamp } from '../../../../shared/ui/updated-stamp/updated-stamp';
import { timeText, todayIso, weekdayDateText } from '../../../../shared/utils/date';
import { formatInt, formatPct } from '../../../../shared/utils/number-format';
import { DeliveryHomeStore } from '../../data-access/delivery-home.store';
import { loadedBatchesText } from '../../domain/delivery-day';
import { AssignTeamDialog } from '../../ui/assign-team-dialog';
import { DeliveryAttention } from '../../ui/delivery-attention';
import { DeliveryBatchesTable } from '../../ui/delivery-batches-table';
import { DeliveryLanes } from '../../ui/delivery-lanes';
import { DeliveryVouchers } from '../../ui/delivery-vouchers';

/**
 * Inicio de reparto v2, "Planillas en camino" (md 104). Se ve en
 * `/inicio-reparto` y dentro de la pestaña Reparto del Inicio
 * (`embedded`): cabecera, KPIs, carriles, atención, comprobantes y la
 * tabla de planillas. El mapa del día ya no se muestra aquí
 * (`RepartoDayMap` queda en el código para otro md).
 */
@Component({
  selector: 'app-delivery-home',
  host: { '[class.embedded]': 'embedded()' },
  imports: [
    RouterLink,
    DeliveryAttention,
    DeliveryBatchesTable,
    DeliveryLanes,
    DeliveryVouchers,
    UiButton,
    UiEmpty,
    UiField,
    UiMetric,
    UiPageHead,
    UiSkeleton,
    UiUpdatedStamp,
  ],
  templateUrl: './delivery-home.page.html',
  styleUrl: './delivery-home.page.scss',
  providers: [DeliveryHomeStore],
})
export class DeliveryHomePage {
  /** Se muestra dentro de otra página (pestaña Reparto del Inicio). */
  readonly embedded = input(false);
  /**
   * Sin eyebrow, título ni meta: solo la fila de herramientas a la derecha
   * (pestaña Reparto del Inicio, que ya tiene su cabecera; md 104 §7).
   */
  readonly toolsOnly = input(false);

  protected readonly store = inject(DeliveryHomeStore);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);
  private router = inject(Router);

  protected readonly today = todayIso();
  protected readonly formatSoles = formatSoles;
  protected readonly formatInt = formatInt;
  protected readonly skeletonKpis = [1, 2, 3, 4, 5, 6];
  protected readonly skeletonLanes = [1, 2, 3, 4];
  protected readonly skeletonRows = [1, 2, 3];
  protected readonly skeletonTable = [1, 2, 3, 4, 5, 6];

  protected readonly state = this.store.batches.state;
  protected readonly summary = this.store.summary;

  /** "sábado 19/12/2026 · 12 planillas cargadas por el ERP" (md 104 §3). */
  protected readonly metaLine = computed(() => {
    const day = weekdayDateText(this.store.date());
    const s = this.summary();
    return s ? `${day} · ${loadedBatchesText(s.batches)}` : day;
  });

  protected readonly updatedText = computed(() => {
    const at = this.store.updatedAt();
    return at ? timeText(at) : null;
  });

  protected readonly returnedText = computed(() => {
    const s = this.summary();
    return s
      ? `Devuelto ${formatSoles(s.returnedAmount)} · ${formatPct(s.returnedRatio * 100)}`
      : '';
  });

  protected readonly batches = computed(() => this.state().data ?? []);

  protected goToBatch(batchId: number): void {
    this.router.navigate(['/reparto', batchId]);
  }

  /** Reutiliza la acción de Planillas (md 104 §4.1); al asignar, refresca. */
  protected openAssignTeam(batchId: number): void {
    this.dialog
      .open(AssignTeamDialog, { data: { batchId }, width: '420px' })
      .afterClosed()
      .subscribe((assigned) => {
        if (assigned) {
          this.toast.success('Equipo asignado.');
          this.store.refresh();
        }
      });
  }
}
