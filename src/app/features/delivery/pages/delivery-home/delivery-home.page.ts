import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/ui/toast';
import { BatchSummary } from '../../../../shared/models/delivery.models';
import { formatSoles } from '../../../../shared/pipes/money';
import { UiButton } from '../../../../shared/ui/button/button';
import { UiDialogService } from '../../../../shared/ui/dialog/dialog';
import { UiEmpty } from '../../../../shared/ui/empty/empty';
import { UiField } from '../../../../shared/ui/field/field';
import { UiMetric } from '../../../../shared/ui/metric/metric';
import { UiPageHead } from '../../../../shared/ui/page-head/page-head';
import { UiSkeleton } from '../../../../shared/ui/skeleton/skeleton';
import { UiStatus } from '../../../../shared/ui/status/status';
import { UiTable } from '../../../../shared/ui/table/table';
import { UiUpdatedStamp } from '../../../../shared/ui/updated-stamp/updated-stamp';
import { timeText, todayIso, weekdayDateText } from '../../../../shared/utils/date';
import { formatInt, formatPct } from '../../../../shared/utils/number-format';
import { DeliveryHomeStore } from '../../data-access/delivery-home.store';
import { batchStatusName } from '../../delivery-format';
import { attendedItems, batchLabel, hasTeam, loadedBatchesText } from '../../domain/delivery-day';
import { AssignTeamDialog } from '../../ui/assign-team-dialog';
import { DeliveryLanes } from '../../ui/delivery-lanes';

/** Orden de la tabla (md 104 §6.6): sin equipo, abiertas, en ruta y liquidadas; luego por número. */
const STATUS_RANK: Record<string, number> = { OPEN: 1, IN_ROUTE: 2, SETTLED: 3 };
function sortRank(b: BatchSummary): number {
  return hasTeam(b) ? (STATUS_RANK[b.statusCode] ?? 3) : 0;
}

/**
 * Inicio de reparto v2, "Planillas en camino" (md 104). Se ve en
 * `/inicio-reparto` y dentro de la pestaña Reparto del Inicio
 * (`embedded`). Fases 1–2: datos, cabecera, KPIs y carriles. Debajo siguen, de forma
 * provisional, la barra de comprobantes y la tabla anteriores, hasta que
 * las reemplacen las Fases 3 y 4. El mapa del día ya no se muestra aquí
 * (`RepartoDayMap` queda en el código para otro md).
 */
@Component({
  selector: 'app-delivery-home',
  host: { '[class.embedded]': 'embedded()' },
  imports: [
    RouterLink,
    DeliveryLanes,
    UiButton,
    UiEmpty,
    UiField,
    UiMetric,
    UiPageHead,
    UiSkeleton,
    UiStatus,
    UiTable,
    UiUpdatedStamp,
  ],
  templateUrl: './delivery-home.page.html',
  styleUrl: './delivery-home.page.scss',
  providers: [DeliveryHomeStore],
})
export class DeliveryHomePage {
  /** Se muestra dentro de otra página (pestaña Reparto del Inicio). */
  readonly embedded = input(false);

  protected readonly store = inject(DeliveryHomeStore);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);
  private router = inject(Router);

  protected readonly today = todayIso();
  protected readonly formatSoles = formatSoles;
  protected readonly formatInt = formatInt;
  protected readonly statusName = batchStatusName;
  protected readonly batchLabel = batchLabel;
  protected readonly attended = attendedItems;
  protected readonly hasTeam = hasTeam;
  protected readonly skeletonKpis = [1, 2, 3, 4, 5, 6];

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

  protected readonly sortedBatches = computed(() =>
    [...(this.state().data ?? [])].sort((a, b) => sortRank(a) - sortRank(b) || a.number - b.number),
  );

  /** Provisional (hasta la Fase 3): % entregado para la barra de comprobantes. */
  protected readonly deliveredPercent = computed(() => {
    const s = this.summary();
    return s && s.totalItems > 0 ? (s.items.delivered / s.totalItems) * 100 : 0;
  });

  protected goToBatch(batchId: number): void {
    this.router.navigate(['/reparto', batchId]);
  }

  /** Reutiliza la acción de Planillas (md 104 §4.1); al asignar, refresca. */
  protected openAssignTeam(ev: Event, b: BatchSummary): void {
    ev.stopPropagation();
    this.dialog
      .open(AssignTeamDialog, { data: { batchId: b.batchId }, width: '420px' })
      .afterClosed()
      .subscribe((assigned) => {
        if (assigned) {
          this.toast.success('Equipo asignado.');
          this.store.refresh();
        }
      });
  }
}
