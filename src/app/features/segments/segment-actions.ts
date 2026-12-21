import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, catchError, filter, map, switchMap, tap } from 'rxjs';
import { ToastService } from '../../core/ui/toast';
import { UiDialogService } from '../../shared/ui/dialog/dialog';
import { downloadBlob, fileNameFromDisposition } from '../../shared/utils/export/download';
import { SegmentAdminService } from './segment-admin';
import { SegmentView } from './segment.models';
import { ImportMembersDialog, ImportMembersDialogResult } from './ui/import-members-dialog';
import { RenameSegmentDialog, RenameSegmentDialogData } from './ui/rename-segment-dialog';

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

  /** Hasta la Fase 3 abre el diálogo de importación de hoy. */
  addClients(s: SegmentView): Observable<ImportMembersDialogResult> {
    return this.dialog
      .open<ImportMembersDialog, { segmentId: number }, ImportMembersDialogResult>(
        ImportMembersDialog,
        { width: '560px', data: { segmentId: s.segmentId } },
      )
      .afterClosed()
      .pipe(filter((v): v is ImportMembersDialogResult => !!v));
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
