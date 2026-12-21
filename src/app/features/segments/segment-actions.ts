import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, catchError, filter, map, switchMap, tap } from 'rxjs';
import { ToastService } from '../../core/ui/toast';
import { UiDialogService } from '../../shared/ui/dialog/dialog';
import { downloadBlob, fileNameFromDisposition } from '../../shared/utils/export/download';
import { SegmentAdminService } from './segment-admin';
import { SegmentView } from './segment.models';
import { SegmentUploadDialogResult, openSegmentUpload } from './ui/segment-upload-dialog';
import { RenameSegmentDialog, RenameSegmentDialogData } from './ui/rename-segment-dialog';

/** Motivo de Exportar deshabilitado (DESIGN.md §19). */
export const EMPTY_EXPORT_REASON = 'El segmento no tiene clientes';

/**
 * Acciones de un segmento que comparten el listado (menú de la fila) y el
 * detalle (cabecera): confirmaciones y toasts de md 108 §10. Cada una emite
 * una vez cuando el cambio se guardó (para recargar) y no emite si se canceló.
 */
@Injectable({ providedIn: 'root' })
export class SegmentActions {
  private api = inject(SegmentAdminService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);

  rename(s: SegmentView): Observable<SegmentView> {
    return this.dialog
      .open<RenameSegmentDialog, RenameSegmentDialogData, SegmentView | null>(RenameSegmentDialog, {
        width: '440px',
        data: { segmentId: s.segmentId, name: s.name },
      })
      .afterClosed()
      .pipe(
        filter((v): v is SegmentView => !!v),
        tap(() => this.toast.success('Nombre actualizado.')),
      );
  }

  /** Modal de carga en modo `existing` (flujos 3 y 4); emite al guardar. */
  addClients(s: SegmentView): Observable<SegmentUploadDialogResult> {
    return openSegmentUpload(this.dialog, { mode: 'existing', segment: s }).pipe(
      filter((v): v is SegmentUploadDialogResult => !!v),
    );
  }

  /** Modal de carga en modo `new` (flujos 1 y 2); emite el segmento creado. */
  create(): Observable<SegmentView> {
    return openSegmentUpload(this.dialog, { mode: 'new' }).pipe(
      map((v) => v?.segment ?? null),
      filter((v): v is SegmentView => !!v),
    );
  }

  /** Descarga el CSV (§6.6). Completa al terminar, con o sin error. */
  exportMembers(s: SegmentView): Observable<void> {
    return this.api.exportMembers(s.segmentId).pipe(
      map((res) => {
        if (!res.body) return;
        const name = fileNameFromDisposition(
          res.headers.get('Content-Disposition'),
          `segmento-${s.code}.csv`,
        );
        downloadBlob(res.body, name);
      }),
      catchError(() => {
        this.toast.error('No se pudo exportar los clientes.');
        return EMPTY;
      }),
    );
  }

  archive(s: SegmentView): Observable<void> {
    return this.dialog
      .confirm({
        title: `¿Archivar «${s.name}»?`,
        message:
          'Dejará de aparecer para promociones nuevas. Las promociones que ya lo usan no cambian. No podrás modificar sus clientes hasta reactivarlo.',
        confirmLabel: 'Archivar',
        cancelLabel: 'Cancelar',
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.api.archive(s.segmentId)),
        tap(() => this.toast.success('Segmento archivado.')),
        map(() => undefined),
      );
  }

  activate(s: SegmentView): Observable<void> {
    return this.api.activate(s.segmentId).pipe(
      tap(() => this.toast.success('Segmento reactivado.')),
      map(() => undefined),
    );
  }
}
