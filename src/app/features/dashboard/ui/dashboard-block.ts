import { Component, computed, input, output } from '@angular/core';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmpty } from '../../../shared/ui/empty/empty';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { BlockStatus } from '../../../shared/data-access/block-resource';

/**
 * Marco de un bloque del Inicio (md 103 §3): tarjeta 20/24 con título,
 * subtítulo y controles (`[blockActions]`). Mientras no hay datos muestra el
 * esqueleto que proyecta el bloque (`[blockSkeleton]`); si falla, el error
 * con "Reintentar" solo de ese bloque. Con datos, el contenido.
 */
@Component({
  selector: 'app-dashboard-block',
  imports: [UiCard, UiEmpty, UiSkeleton],
  template: `
    <ui-card
      variant="block"
      [title]="waiting() ? '' : title()"
      [subtitle]="waiting() ? '' : subtitle()"
    >
      <ng-container ngProjectAs="[cardActions]">
        <ng-content select="[blockActions]" />
      </ng-container>
      @if (waiting()) {
        <div class="block-wait" role="status" aria-label="Cargando">
          <ui-skeleton [height]="18" width="180px" />
          <ng-content select="[blockSkeleton]" />
        </div>
      } @else if (status() === 'error' && !hasData()) {
        <ui-empty
          compact
          variant="error"
          icon="error"
          title="No se pudo cargar"
          body="Intenta de nuevo en unos segundos."
          actionLabel="Reintentar"
          (action)="retry.emit()"
        />
      } @else {
        <ng-content />
      }
    </ui-card>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .block-wait {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
    `,
  ],
})
export class DashboardBlock {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly status = input.required<BlockStatus>();
  /** Ya hay un dato anterior: al refrescar no se vuelve al esqueleto. */
  readonly hasData = input(false);
  readonly retry = output<void>();

  protected readonly waiting = computed(
    () => !this.hasData() && (this.status() === 'idle' || this.status() === 'loading'),
  );
}
