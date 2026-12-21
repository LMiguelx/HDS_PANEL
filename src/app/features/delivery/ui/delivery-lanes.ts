import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChildren,
} from '@angular/core';
import { BatchSummary } from '../../../shared/models/delivery.models';
import { formatSoles } from '../../../shared/pipes/money';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiStatus } from '../../../shared/ui/status/status';
import { formatPct } from '../../../shared/utils/number-format';
import { batchStatusName } from '../delivery-format';
import {
  BATCH_STATUS_TONE,
  attendedItems,
  batchLabel,
  batchProgress,
  isHighReturn,
  laneBatches,
  truckPosition,
} from '../domain/delivery-day';
import { DeliveryTruck, DeliveryTruckState } from './delivery-truck';

/** Lo que dura el viaje del camión y el crecimiento del rastro (md 104 §6.3). */
const TRAVEL_MS = 1300;
/** Medio camión + el cuadro del almacén: la ruta útil empieza y termina aquí. */
const ROAD_INSET = 50;
/** Donde arranca el rastro (borde derecho del almacén, menos su radio). */
const TRAIL_START = 28;

interface Lane {
  id: number;
  label: string;
  who: string;
  statusName: string;
  tone: 'info' | 'progress' | 'ok';
  truck: DeliveryTruckState;
  /** 0 (almacén) .. 1 (meta). */
  position: number;
  attended: number;
  total: number;
  secondLine: string;
  thirdLine: string;
  highReturn: boolean;
  delivered: number;
  partial: number;
  rejected: number;
}

function toLane(b: BatchSummary): Lane {
  const open = b.statusCode === 'OPEN';
  return {
    id: b.batchId,
    label: batchLabel(b),
    who: [b.vehiclePlate, b.driverName].filter(Boolean).join(' · '),
    statusName: batchStatusName(b.statusCode),
    tone: BATCH_STATUS_TONE[b.statusCode] ?? 'info',
    truck: open ? 'waiting' : b.statusCode === 'SETTLED' ? 'parked' : 'route',
    position: truckPosition(b),
    attended: attendedItems(b),
    total: b.totalItems,
    secondLine: open ? 'Esperando salida' : `${formatPct(batchProgress(b) * 100)} atendido`,
    thirdLine:
      b.returnedAmount > 0
        ? `Devuelto ${formatSoles(b.returnedAmount)}`
        : formatSoles(b.totalAmount),
    highReturn: isHighReturn(b),
    delivered: b.statusCounts.delivered,
    partial: b.statusCounts.partial,
    rejected: b.statusCounts.rejected,
  };
}

/**
 * "Planillas en camino" (md 104 §6.3): un carril por planilla con equipo,
 * con el camión ubicado según los comprobantes atendidos y, detrás, el
 * rastro dividido por estado.
 *
 * Animación: al aparecer, cada camión sale del almacén y rueda hasta su
 * posición; al refrescar, avanza desde la posición anterior (guardada por
 * planilla); si no cambió, no se mueve. Al cambiar de tamaño se recoloca
 * sin animar. Solo `left`/`width` con `transition`; sin bucles de JS.
 * Con movimiento reducido, todo aparece en su lugar.
 */
@Component({
  selector: 'app-delivery-lanes',
  imports: [UiCard, UiEmpty, UiStatus, DeliveryTruck],
  templateUrl: './delivery-lanes.html',
  styleUrl: './delivery-lanes.scss',
})
export class DeliveryLanes {
  readonly batches = input.required<BatchSummary[]>();
  /** Clic en un carril: abrir el detalle de esa planilla. */
  readonly open = output<number>();

  private injector = inject(Injector);
  private roads = viewChildren<ElementRef<HTMLElement>>('road');

  protected readonly lanes = computed(() => laneBatches(this.batches()).map(toLane));

  /** Ancho de la ruta (todas miden lo mismo). */
  private readonly roadWidth = signal(0);
  /** Posición que se pinta por planilla; la `transition` de CSS hace el viaje. */
  private readonly shown = signal<ReadonlyMap<number, number>>(new Map());
  /** Solo hay `transition` mientras viajan: así un cambio de tamaño no anima. */
  protected readonly traveling = signal(false);
  protected readonly moving = signal<ReadonlySet<number>>(new Set());

  /** Última posición conocida por planilla, para avanzar desde ahí al refrescar. */
  private readonly previous = new Map<number, number>();
  private travelTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly reducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    effect(() => {
      const lanes = this.lanes();
      untracked(() => this.travel(lanes));
    });

    // Recolocar sin animar cuando cambia el ancho de la ruta.
    const observer = new ResizeObserver(() => this.measure());
    effect(() => {
      observer.disconnect();
      const first = this.roads()[0];
      if (first) observer.observe(first.nativeElement);
    });
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      clearTimeout(this.travelTimer);
    });
  }

  protected truckLeft(id: number): number {
    return ROAD_INSET + this.usable() * (this.shown().get(id) ?? 0);
  }

  protected trailWidth(id: number): number {
    return TRAIL_START + this.usable() * (this.shown().get(id) ?? 0);
  }

  private usable(): number {
    return Math.max(0, this.roadWidth() - 2 * ROAD_INSET);
  }

  private measure(): void {
    const road = this.roads()[0]?.nativeElement;
    if (road) this.roadWidth.set(road.clientWidth);
  }

  private travel(lanes: Lane[]): void {
    const target = new Map(lanes.map((l) => [l.id, l.position]));
    const from = new Map(lanes.map((l) => [l.id, this.previous.get(l.id) ?? 0]));
    for (const l of lanes) this.previous.set(l.id, l.position);
    clearTimeout(this.travelTimer);

    if (this.reducedMotion) {
      this.traveling.set(false);
      this.shown.set(target);
      afterNextRender(() => this.measure(), { injector: this.injector });
      return;
    }

    // 1) Pintar en la posición de partida, sin transición.
    this.traveling.set(false);
    this.moving.set(new Set());
    this.shown.set(from);
    // 2) Ya medido y pintado, activar la transición y mover a la nueva posición.
    afterNextRender(
      () => {
        this.measure();
        requestAnimationFrame(() => {
          const moving = new Set(
            lanes
              .filter((l) => Math.abs(l.position - (from.get(l.id) ?? 0)) > 0.001)
              .map((l) => l.id),
          );
          this.traveling.set(true);
          this.moving.set(moving);
          this.shown.set(target);
          this.travelTimer = setTimeout(() => {
            this.moving.set(new Set());
            this.traveling.set(false);
          }, TRAVEL_MS + 50);
        });
      },
      { injector: this.injector },
    );
  }

  protected onKey(event: KeyboardEvent, id: number): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.open.emit(id);
    }
  }
}
