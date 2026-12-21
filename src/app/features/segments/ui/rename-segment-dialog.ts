import { Component, inject, signal } from '@angular/core';
import { UiAlert } from '../../../shared/ui/alert/alert';
import { UiButton } from '../../../shared/ui/button/button';
import { UiField } from '../../../shared/ui/field/field';
import { UiModal } from '../../../shared/ui/modal/modal';
import { UI_DIALOG_DATA, UiDialogRef } from '../../../shared/ui/dialog/dialog';
import { SegmentAdminService } from '../segment-admin';
import { SegmentView } from '../segment.models';

export interface RenameSegmentDialogData {
  segmentId: number;
  name: string;
}

const MAX_NAME = 100;

/** Cambiar nombre — md 108 §5.4: `PATCH /api/segments/{id}`. Cierra con el segmento. */
@Component({
  selector: 'app-rename-segment-dialog',
  imports: [UiAlert, UiButton, UiField, UiModal],
  template: `
    <ui-modal title="Cambiar nombre" (close)="ref.close(null)">
      <div class="seg-rename">
        <ui-field
          label="Nombre"
          [value]="name()"
          (valueChange)="name.set($event)"
          [hint]="'Máx. ' + max + ' caracteres'"
          [error]="tooLong() ? 'Máx. ' + max + ' caracteres.' : ''"
        />
        @if (error()) {
          <ui-alert tone="danger">{{ error() }}</ui-alert>
        }
      </div>
      <ng-container modalFooter>
        <button uiButton variant="secondary" (click)="ref.close(null)">Cancelar</button>
        <button
          uiButton
          variant="primary"
          [loading]="saving()"
          [disabled]="saving() || !canSave()"
          (click)="submit()"
        >
          {{ saving() ? 'Guardando…' : 'Guardar' }}
        </button>
      </ng-container>
    </ui-modal>
  `,
  styles: [
    `
      .seg-rename {
        display: grid;
        gap: 12px;
      }
    `,
  ],
})
export class RenameSegmentDialog {
  protected ref = inject(UiDialogRef<SegmentView | null>);
  protected data = inject<RenameSegmentDialogData>(UI_DIALOG_DATA);
  private segmentSvc = inject(SegmentAdminService);

  protected readonly max = MAX_NAME;
  protected name = signal(this.data.name);
  protected saving = signal(false);
  protected error = signal('');

  protected tooLong = () => this.name().trim().length > MAX_NAME;
  protected canSave = () =>
    !!this.name().trim() && !this.tooLong() && this.name().trim() !== this.data.name;

  protected submit() {
    if (this.saving() || !this.canSave()) return;
    this.saving.set(true);
    this.error.set('');
    this.segmentSvc.rename(this.data.segmentId, this.name().trim()).subscribe({
      next: (segment) => {
        this.saving.set(false);
        this.ref.close(segment);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(
          err?.error?.detail || err?.error?.message || 'No se pudo cambiar el nombre.',
        );
      },
    });
  }
}
