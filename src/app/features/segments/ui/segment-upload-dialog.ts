import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { ToastService } from '../../../core/ui/toast';
import { UiAlert } from '../../../shared/ui/alert/alert';
import { UiButton } from '../../../shared/ui/button/button';
import { UI_DIALOG_DATA, UiDialogRef, UiDialogService } from '../../../shared/ui/dialog/dialog';
import { UiField } from '../../../shared/ui/field/field';
import { UiFileDrop } from '../../../shared/ui/file-drop/file-drop';
import { UiModal } from '../../../shared/ui/modal/modal';
import { UiOptionCard } from '../../../shared/ui/option-card/option-card';
import { UiResultTiles } from '../../../shared/ui/result-tiles/result-tiles';
import { UiLookupItem, UiTypeahead } from '../../../shared/ui/typeahead/typeahead';
import { downloadBlob } from '../../../shared/utils/export/download';
import { formatInt } from '../../../shared/utils/number-format';
import { LookupService, toUiLookup } from '../../promos/lookup';
import { SegmentAdminService } from '../segment-admin';
import { ImportMode, ImportResult, SegmentView } from '../segment.models';
import {
  MAX_MANUAL_CUSTOMERS,
  MAX_SEGMENT_NAME,
  SAMPLE_LIMIT,
  SegmentUploadHow,
  SegmentUploadMode,
  addedManualToast,
  codesCsv,
  createdFromFileToast,
  createdManualToast,
  fileSizeText,
  hasChanges,
  importedToast,
  manualPrimaryLabel,
  noChangesText,
  paddedCodesText,
  resultTiles,
  reviewPrimaryLabel,
  segmentFileError,
  templateCsv,
  uploadErrorText,
  uploadSubtitle,
  uploadTitle,
  wizardCreatedToast,
} from '../domain/segment-upload';

export interface SegmentUploadDialogData {
  mode: SegmentUploadMode;
  /** Solo en `existing`: el segmento al que se agregan clientes. */
  segment?: SegmentView;
}

export interface SegmentUploadDialogResult {
  /** El segmento creado (`new`, `wizard`); null al agregar a uno existente. */
  segment: SegmentView | null;
}

type Step = 'pick' | 'review';

/**
 * Modal único de carga de segmentos (md 108 §6.3–6.5): Nuevo segmento,
 * Agregar clientes y "Crear segmento desde archivo" del asistente. Paso
 * Elegir (archivo o a mano) y paso Revisar (solo archivo). El mismo `File`
 * se usa para revisar y guardar; cambiarlo, o cambiar el modo, vuelve a
 * Elegir. Con algo elegido, cerrar pide confirmación (§6.4).
 */
@Component({
  selector: 'app-segment-upload-dialog',
  imports: [
    UiAlert,
    UiButton,
    UiField,
    UiFileDrop,
    UiModal,
    UiOptionCard,
    UiResultTiles,
    UiTypeahead,
  ],
  template: `
    <ui-modal [title]="title" [subtitle]="subtitle()" maxWidth="720px" (close)="ref.requestClose()">
      <div class="seg-upload">
        @if (step() === 'pick') {
          @if (creating) {
            <ui-field
              label="Nombre del segmento"
              placeholder="Ej. Bodegas sin compra de Rinti (dic)"
              [value]="name()"
              (valueChange)="name.set($event)"
              [error]="nameTooLong() ? 'Máx. ' + maxName + ' caracteres.' : ''"
            />
          }

          <div class="seg-upload__group">
            <span class="seg-upload__label">¿Cómo agregas los clientes?</span>
            <div class="seg-upload__how">
              <ui-option-card [selected]="how() === 'file'" (pick)="how.set('file')">
                <span class="seg-upload__how-option">
                  <span class="material-icons" aria-hidden="true">upload_file</span>
                  <span>
                    <b>Subir archivo</b>
                    <span class="seg-upload__how-text"
                      >CSV con los códigos de cliente. Para muchos clientes.</span
                    >
                  </span>
                </span>
              </ui-option-card>
              @if (mode !== 'wizard') {
                <ui-option-card [selected]="how() === 'manual'" (pick)="how.set('manual')">
                  <span class="seg-upload__how-option">
                    <span class="material-icons" aria-hidden="true">person_search</span>
                    <span>
                      <b>Agregar a mano</b>
                      <span class="seg-upload__how-text">Buscar y elegir algunos clientes.</span>
                    </span>
                  </span>
                </ui-option-card>
              }
            </div>
          </div>

          @if (how() === 'file') {
            <ui-file-drop
              accept=".csv,.txt"
              help=".csv · una columna con el código de cliente · desde Excel: Guardar como → CSV UTF-8"
              [validate]="validateFile"
              [file]="file()"
              [detail]="fileDetail()"
              (picked)="setFile($event)"
              (invalid)="fileError.set($event)"
            />
            @if (fileError()) {
              <ui-alert tone="danger">{{ fileError() }}</ui-alert>
            }
            <div class="seg-upload__zero-row">
              <ui-alert tone="info" class="seg-upload__zero">
                El código puede venir con o sin ceros a la izquierda: 0000012301 y 12301 son el
                mismo cliente.
              </ui-alert>
              <button uiButton variant="ghost" size="sm" (click)="downloadTemplate()">
                <span class="material-icons" aria-hidden="true">download</span>
                Descargar plantilla
              </button>
            </div>

            @if (mode === 'existing') {
              <div class="seg-upload__modes" role="radiogroup" aria-label="Modo">
                <ui-option-card [selected]="importMode() === 'ADD'" (pick)="setImportMode('ADD')">
                  <b>Agregar</b>
                  <span class="seg-upload__how-text"
                    >Suma los clientes del archivo a los que ya tiene.</span
                  >
                </ui-option-card>
                <ui-option-card
                  [selected]="importMode() === 'REPLACE'"
                  (pick)="setImportMode('REPLACE')"
                >
                  <b>Reemplazar</b>
                  <span class="seg-upload__how-text"
                    >El segmento queda solo con los del archivo.</span
                  >
                </ui-option-card>
              </div>
            }
          } @else {
            <ui-typeahead
              label="Clientes"
              icon="search"
              placeholder="Buscar por código, nombre o documento"
              [clearOnPick]="true"
              [search]="customerSearch"
              [disabled]="picked().length >= maxManual"
              [hint]="picked().length >= maxManual ? 'Máximo ' + maxManual + ' clientes.' : ''"
              (picked)="addCustomer($event)"
            />
            @if (picked().length) {
              <div class="seg-upload__chips">
                @for (c of picked(); track c.id) {
                  <span class="seg-upload__chip">
                    @if (c.code) {
                      <span class="seg-upload__chip-code">{{ c.code }}</span>
                    }
                    {{ c.name }}
                    <button
                      type="button"
                      class="seg-upload__chip-x"
                      [attr.aria-label]="'Quitar ' + c.name"
                      (click)="removeCustomer(c.id)"
                    >
                      <span class="material-icons" aria-hidden="true">close</span>
                    </button>
                  </span>
                }
              </div>
            }
          }
        } @else {
          <ui-file-drop
            accept=".csv,.txt"
            [validate]="validateFile"
            [file]="file()"
            [detail]="reviewDetail()"
            [disabled]="saving()"
            (picked)="setFile($event)"
            (invalid)="onReviewInvalid($event)"
          />
          <ui-result-tiles [items]="tiles()" [loading]="!review()" [count]="4" />

          @if (review(); as r) {
            @if (r.paddedCodes > 0) {
              <ui-alert tone="ok">{{ padded(r.paddedCodes) }}</ui-alert>
            }
            @if (r.notFound > 0) {
              <div class="seg-upload__sample">
                <div class="seg-upload__sample-head">
                  <b>No encontrados ({{ formatInt(r.notFound) }})</b>
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    (click)="downloadCodes(r.notFoundSample, 'no-encontrados.csv')"
                  >
                    <span class="material-icons" aria-hidden="true">download</span>
                    Descargar lista
                  </button>
                </div>
                <p class="seg-upload__sample-codes">{{ r.notFoundSample.join(' · ') }}</p>
                @if (r.notFound > sampleLimit) {
                  <p class="seg-upload__sample-note">Se muestran los primeros 50.</p>
                }
              </div>
            }
            @if (r.invalidRows > 0) {
              <div class="seg-upload__sample">
                <div class="seg-upload__sample-head">
                  <b>Inválidos ({{ formatInt(r.invalidRows) }})</b>
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    (click)="downloadCodes(r.invalidSample, 'invalidos.csv')"
                  >
                    <span class="material-icons" aria-hidden="true">download</span>
                    Descargar lista
                  </button>
                </div>
                <p class="seg-upload__sample-note">
                  Estas filas no son un código de cliente (solo dígitos, hasta 10).
                </p>
                <p class="seg-upload__sample-codes">{{ r.invalidSample.join(' · ') }}</p>
                @if (r.invalidRows > sampleLimit) {
                  <p class="seg-upload__sample-note">Se muestran los primeros 50.</p>
                }
              </div>
            }
            @if (importMode() === 'REPLACE' && r.toRemove > 0) {
              <ui-alert tone="warn">
                Se quitarán {{ formatInt(r.toRemove) }} clientes que hoy están en el segmento y no
                vienen en el archivo.
              </ui-alert>
            }
            <p class="seg-upload__note">
              <span class="material-icons" aria-hidden="true">info</span>
              Los dados de baja y los no encontrados no se agregan. Los repetidos cuentan una vez.
            </p>
          }
        }

        @if (error()) {
          <ui-alert tone="danger">{{ error() }}</ui-alert>
        }
      </div>

      <ng-container modalFooter>
        @if (step() === 'review' && review() && !changes()) {
          <span class="seg-upload__no-changes">{{ noChanges }}</span>
        }
        <button uiButton variant="secondary" (click)="ref.requestClose()">Cancelar</button>
        @if (step() === 'pick') {
          @if (how() === 'file') {
            <button uiButton variant="primary" [disabled]="!canReview()" (click)="startReview()">
              Revisar archivo
            </button>
          } @else {
            <button
              uiButton
              variant="primary"
              [loading]="saving()"
              [disabled]="saving() || !canSaveManual()"
              (click)="saveManual()"
            >
              {{ saving() ? 'Guardando…' : manualLabel() }}
            </button>
          }
        } @else if (review() && changes()) {
          <button
            uiButton
            variant="primary"
            [loading]="saving()"
            [disabled]="saving()"
            (click)="saveFile()"
          >
            {{ saving() ? 'Guardando…' : reviewLabel() }}
          </button>
        }
      </ng-container>
    </ui-modal>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }
      .seg-upload {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
      }
      .seg-upload__group {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .seg-upload__label {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink);
      }
      .seg-upload__how,
      .seg-upload__modes {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 10px;
      }
      .seg-upload__how-option {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-3);
      }
      .seg-upload__how-option .material-icons {
        font-size: 22px;
        color: var(--accent-ink);
      }
      .seg-upload__how-option b,
      .seg-upload__modes b {
        display: block;
        color: var(--ink);
      }
      .seg-upload__how-text {
        display: block;
        font-size: 13px;
        font-weight: 400;
        color: var(--ink-muted);
      }
      .seg-upload__zero-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--sp-3);
      }
      .seg-upload__zero {
        flex: 1;
      }
      .seg-upload__zero-row button {
        flex: none;
      }
      .seg-upload__chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .seg-upload__chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 28px;
        padding: 0 4px 0 10px;
        border-radius: var(--radius-pill);
        background: var(--accent-wash);
        color: var(--ink);
        font-size: 13px;
        font-weight: 600;
      }
      .seg-upload__chip-code {
        font-variant-numeric: var(--tnum);
        color: var(--ink-muted);
      }
      .seg-upload__chip-x {
        appearance: none;
        display: grid;
        place-items: center;
        width: 22px;
        height: 22px;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: var(--ink-muted);
        cursor: pointer;
      }
      .seg-upload__chip-x:hover {
        color: var(--ink);
        background: var(--surface);
      }
      .seg-upload__chip-x .material-icons {
        font-size: 16px;
      }
      .seg-upload__sample-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--sp-3);
        font-size: 14px;
      }
      .seg-upload__sample-codes {
        margin: 6px 0 0;
        font-size: 13px;
        font-variant-numeric: var(--tnum);
        color: var(--ink-muted);
        overflow-wrap: anywhere;
      }
      .seg-upload__sample-note {
        margin: 4px 0 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .seg-upload__note {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-2);
        margin: 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .seg-upload__note .material-icons {
        font-size: 18px;
      }
      .seg-upload__no-changes {
        margin-right: auto;
        align-self: center;
        font-size: 13px;
        color: var(--ink-muted);
      }
      @media (max-width: 599px) {
        .seg-upload__zero-row {
          flex-direction: column;
          align-items: stretch;
        }
      }
    `,
  ],
})
export class SegmentUploadDialog {
  protected ref = inject(UiDialogRef<SegmentUploadDialogResult>);
  private data = inject<SegmentUploadDialogData>(UI_DIALOG_DATA);
  private api = inject(SegmentAdminService);
  private lookup = inject(LookupService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);

  protected readonly mode = this.data.mode;
  protected readonly creating = this.mode !== 'existing';
  protected readonly title = uploadTitle(this.mode, this.data.segment?.name);
  protected readonly maxName = MAX_SEGMENT_NAME;
  protected readonly maxManual = MAX_MANUAL_CUSTOMERS;
  protected readonly sampleLimit = SAMPLE_LIMIT;
  protected readonly noChanges = noChangesText(this.mode);
  protected readonly formatInt = formatInt;
  protected readonly padded = paddedCodesText;
  protected readonly validateFile = (f: File) => segmentFileError(f);
  protected readonly customerSearch = (q: string) =>
    this.lookup.customers(q).pipe(map((items) => toUiLookup(items)));

  protected step = signal<Step>('pick');
  protected how = signal<SegmentUploadHow>('file');
  protected name = signal('');
  protected file = signal<File | null>(null);
  protected fileError = signal('');
  protected importMode = signal<ImportMode>('ADD');
  protected picked = signal<UiLookupItem[]>([]);
  protected review = signal<ImportResult | null>(null);
  protected saving = signal(false);
  protected error = signal('');

  protected subtitle = computed(() => uploadSubtitle(this.mode, this.step()));
  protected nameTooLong = computed(() => this.name().trim().length > MAX_SEGMENT_NAME);
  private nameOk = computed(() => !this.creating || (!!this.name().trim() && !this.nameTooLong()));
  protected canReview = computed(() => this.nameOk() && !!this.file());
  protected canSaveManual = computed(() => this.nameOk() && this.picked().length > 0);
  protected manualLabel = computed(() => manualPrimaryLabel(this.picked().length, this.mode));
  protected fileDetail = computed(() => {
    const f = this.file();
    return f ? fileSizeText(f.size) : '';
  });
  protected reviewDetail = computed(() => {
    const r = this.review();
    return r ? `${formatInt(r.totalRows)} filas` : this.fileDetail();
  });
  protected tiles = computed(() => {
    const r = this.review();
    return r ? resultTiles(r, { existing: !this.creating, importMode: this.importMode() }) : [];
  });
  protected changes = computed(() => {
    const r = this.review();
    return !!r && hasChanges(r);
  });
  protected reviewLabel = computed(() => {
    const r = this.review();
    return r ? reviewPrimaryLabel(r, this.mode, this.importMode()) : '';
  });

  private dirty = computed(() => !!this.name().trim() || !!this.file() || this.picked().length > 0);

  constructor() {
    this.ref.setCloseGuard(() => this.confirmClose());
  }

  private confirmClose(): Observable<boolean> | boolean {
    if (this.saving()) return false;
    if (!this.dirty()) return true;
    return this.dialog.confirm({
      title: '¿Cerrar sin guardar?',
      message: 'Se perderá lo que elegiste.',
      confirmLabel: 'Cerrar',
      cancelLabel: 'Seguir',
    });
  }

  // ---- Elegir ----

  protected setFile(f: File) {
    this.file.set(f);
    this.fileError.set('');
    this.error.set('');
    this.backToPick();
  }

  /** En Revisar, un archivo no válido vuelve a Elegir con el aviso. */
  protected onReviewInvalid(message: string) {
    this.backToPick();
    this.fileError.set(message);
  }

  protected setImportMode(m: ImportMode) {
    if (m === this.importMode()) return;
    this.importMode.set(m);
    this.backToPick();
  }

  private backToPick() {
    this.step.set('pick');
    this.review.set(null);
  }

  protected downloadTemplate() {
    downloadBlob(
      new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' }),
      'plantilla-segmento.csv',
    );
  }

  protected downloadCodes(codes: string[], fileName: string) {
    downloadBlob(new Blob([codesCsv(codes)], { type: 'text/csv;charset=utf-8' }), fileName);
  }

  protected addCustomer(item: UiLookupItem) {
    this.picked.update((list) =>
      list.some((c) => c.id === item.id) || list.length >= MAX_MANUAL_CUSTOMERS
        ? list
        : [...list, item],
    );
  }

  protected removeCustomer(id: number) {
    this.picked.update((list) => list.filter((c) => c.id !== id));
  }

  // ---- Revisar ----

  protected startReview() {
    const file = this.file();
    if (!file || !this.canReview()) return;
    this.error.set('');
    this.review.set(null);
    this.step.set('review');
    const request$ = this.creating
      ? this.api.previewFile(file)
      : this.api.importMembers(this.data.segment!.segmentId, file, this.importMode(), true);
    request$.subscribe({
      next: (r) => {
        if (this.step() === 'review' && this.file() === file) this.review.set(r);
      },
      error: (err: HttpErrorResponse) => {
        this.step.set('pick');
        this.error.set(uploadErrorText(err));
      },
    });
  }

  // ---- Guardar ----

  protected saveFile() {
    const file = this.file();
    if (!file || this.saving()) return;
    this.error.set('');
    this.saving.set(true);
    const name = this.name().trim();

    if (this.creating) {
      this.api.createFromFile(name, file).subscribe({
        next: (res) => {
          this.toast.success(
            this.mode === 'wizard'
              ? wizardCreatedToast(res.segment.name)
              : createdFromFileToast(res.segment.name, res.result),
          );
          this.finish(res.segment);
        },
        error: (err) => this.fail(err),
      });
      return;
    }

    const mode = this.importMode();
    this.api.importMembers(this.data.segment!.segmentId, file, mode, false).subscribe({
      next: (r) => {
        this.toast.success(importedToast(r, mode));
        this.finish(null);
      },
      error: (err) => this.fail(err),
    });
  }

  protected saveManual() {
    if (!this.canSaveManual() || this.saving()) return;
    this.error.set('');
    this.saving.set(true);
    const ids = this.picked().map((c) => c.id);

    if (this.creating) {
      this.api.create({ name: this.name().trim(), customerIds: ids }).subscribe({
        next: (segment) => {
          this.toast.success(createdManualToast(segment.name, segment.memberCount, ids.length));
          this.finish(segment);
        },
        error: (err) => this.fail(err),
      });
      return;
    }

    this.api.addMembers(this.data.segment!.segmentId, ids).subscribe({
      next: (r) => {
        this.toast.success(addedManualToast(r));
        this.finish(null);
      },
      error: (err) => this.fail(err),
    });
  }

  private finish(segment: SegmentView | null) {
    this.saving.set(false);
    this.ref.setCloseGuard(null);
    this.ref.close({ segment });
  }

  private fail(err: HttpErrorResponse) {
    this.saving.set(false);
    this.error.set(uploadErrorText(err));
  }
}

/** Atajo para abrir el modal desde cualquier pantalla. */
export function openSegmentUpload(
  dialog: UiDialogService,
  data: SegmentUploadDialogData,
): Observable<SegmentUploadDialogResult | undefined> {
  return dialog
    .open<SegmentUploadDialog, SegmentUploadDialogData, SegmentUploadDialogResult>(
      SegmentUploadDialog,
      { width: '720px', data },
    )
    .afterClosed();
}
