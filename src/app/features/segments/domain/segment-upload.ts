import { formatInt } from '../../../shared/utils/number-format';
import { AddMembersResult, ImportMode, ImportResult } from '../segment.models';

/**
 * Reglas y textos del modal de carga de segmentos (md 108 §6.3–6.5).
 * Un solo modal para los 5 flujos:
 *  - `new`: Nuevo segmento (archivo o a mano), flujos 1 y 2;
 *  - `existing`: Agregar clientes a un segmento (archivo o a mano), flujos 3 y 4;
 *  - `wizard`: paso 4 del asistente, solo archivo, flujo 5.
 */
export type SegmentUploadMode = 'new' | 'existing' | 'wizard';
export type SegmentUploadHow = 'file' | 'manual';

export const MAX_SEGMENT_NAME = 100;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_MANUAL_CUSTOMERS = 500;
export const SAMPLE_LIMIT = 50;

export const FILE_TOO_BIG_TEXT = 'El archivo pesa más de 5 MB. Deja solo la columna de códigos.';
export const EXCEL_FILE_TEXT =
  'El archivo es de Excel: guárdalo como CSV (Archivo → Guardar como → CSV UTF-8) y vuelve a subirlo.';

const extension = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot).toLowerCase();
};

/** Validación en el navegador antes de llamar al backend (§6.3). */
export function segmentFileError(file: Pick<File, 'name' | 'size'>): string | null {
  const ext = extension(file.name);
  if (ext === '.xlsx' || ext === '.xls') return EXCEL_FILE_TEXT;
  if (ext !== '.csv' && ext !== '.txt') return 'El archivo debe ser .csv o .txt.';
  if (file.size > MAX_FILE_BYTES) return FILE_TOO_BIG_TEXT;
  return null;
}

/** "12 KB" / "1.4 MB", para la ficha del archivo. */
export function fileSizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---- Encabezado ----

export function uploadTitle(mode: SegmentUploadMode, segmentName = ''): string {
  return mode === 'existing' ? `Agregar clientes · ${segmentName}` : 'Nuevo segmento';
}

export function uploadSubtitle(mode: SegmentUploadMode, step: 'pick' | 'review'): string {
  if (step === 'review') return 'Revisa antes de guardar. Todavía no se guardó nada.';
  return mode === 'existing'
    ? 'Sube un archivo o elige clientes.'
    : 'Ponle nombre y carga sus clientes.';
}

// ---- Revisar ----

export type ResultTone = 'ok' | 'warn' | 'danger' | 'neutral';

export interface ResultTile {
  label: string;
  value: string;
  tone: ResultTone;
}

/** Tarjetas de la tabla de §6.3, en ese orden y con sus condiciones. */
export function resultTiles(
  r: ImportResult,
  ctx: { existing: boolean; importMode: ImportMode },
): ResultTile[] {
  const tiles: ResultTile[] = [{ label: 'Se agregan', value: formatInt(r.toAdd), tone: 'ok' }];
  if (ctx.existing) {
    tiles.push({ label: 'Ya estaban', value: formatInt(r.alreadyMembers), tone: 'neutral' });
    if (ctx.importMode === 'REPLACE') {
      tiles.push({ label: 'Se quitan', value: formatInt(r.toRemove), tone: 'danger' });
    }
  }
  tiles.push({
    label: 'Dados de baja',
    value: formatInt(r.inactive),
    tone: r.inactive > 0 ? 'warn' : 'neutral',
  });
  tiles.push({
    label: 'No encontrados',
    value: formatInt(r.notFound),
    tone: r.notFound > 0 ? 'danger' : 'neutral',
  });
  if (r.duplicatesInFile > 0) {
    tiles.push({ label: 'Repetidos', value: formatInt(r.duplicatesInFile), tone: 'warn' });
  }
  if (r.invalidRows > 0) {
    tiles.push({ label: 'Inválidos', value: formatInt(r.invalidRows), tone: 'warn' });
  }
  return tiles;
}

export function paddedCodesText(n: number): string {
  return `${formatInt(n)} códigos venían sin ceros a la izquierda y se reconocieron.`;
}

export function hasChanges(r: ImportResult): boolean {
  return r.toAdd > 0 || r.toRemove > 0;
}

/** Texto del botón primario del paso Revisar. */
export function reviewPrimaryLabel(
  r: ImportResult,
  mode: SegmentUploadMode,
  importMode: ImportMode,
): string {
  if (mode !== 'existing') return `Crear segmento con ${formatInt(r.toAdd)} clientes`;
  if (importMode === 'REPLACE') {
    return `Reemplazar: +${formatInt(r.toAdd)} / −${formatInt(r.toRemove)}`;
  }
  return `Agregar ${formatInt(r.toAdd)} clientes`;
}

/** Sin cambios: el primario se oculta y se muestra esto. */
export function noChangesText(mode: SegmentUploadMode): string {
  return mode === 'existing'
    ? 'No hay cambios para aplicar.'
    : 'No hay cambios para aplicar. El archivo no tiene clientes activos.';
}

/** Primario del paso Elegir con "A mano". */
export function manualPrimaryLabel(n: number, mode: SegmentUploadMode): string {
  return mode === 'existing'
    ? `Agregar ${formatInt(n)} clientes`
    : `Crear segmento (${formatInt(n)} clientes)`;
}

// ---- Toasts (§6.3 "Al guardar bien") ----

export function createdFromFileToast(name: string, r: ImportResult): string {
  return `Segmento «${name}» creado con ${formatInt(r.toAdd)} clientes.`;
}

export function createdManualToast(name: string, memberCount: number, picked: number): string {
  const base = `Segmento «${name}» creado con ${formatInt(memberCount)} clientes.`;
  return memberCount < picked ? `${base} Los dados de baja no se agregaron.` : base;
}

export function importedToast(r: ImportResult, importMode: ImportMode): string {
  return importMode === 'REPLACE'
    ? `Segmento actualizado: +${formatInt(r.toAdd)} / −${formatInt(r.toRemove)}.`
    : `Se agregaron ${formatInt(r.toAdd)} clientes.`;
}

export function addedManualToast(r: AddMembersResult): string {
  let text = `Se agregaron ${formatInt(r.added)} clientes.`;
  if (r.alreadyMembers > 0) text += ` ${formatInt(r.alreadyMembers)} ya estaban.`;
  if (r.inactive > 0) text += ` ${formatInt(r.inactive)} dados de baja no se agregaron.`;
  return text;
}

export function wizardCreatedToast(name: string): string {
  return `Segmento «${name}» creado y agregado a la promoción.`;
}

// ---- Archivos generados en el navegador (§6.5) ----

const BOM = '\uFEFF';

/** `plantilla-segmento.csv`: UTF-8 con BOM y `\r\n`. */
export function templateCsv(): string {
  return `${BOM}codigo\r\n0000012301\r\n12302\r\n`;
}

/** Lista de códigos (no encontrados o inválidos) para descargar. */
export function codesCsv(codes: string[]): string {
  return `${BOM}codigo\r\n${codes.map((c) => `${c}\r\n`).join('')}`;
}

/** Error del backend dentro del modal: el `detail` tal cual (413: texto del panel). */
export function uploadErrorText(err: { status?: number; error?: unknown } | null): string {
  if (err?.status === 413) return FILE_TOO_BIG_TEXT;
  const body = err?.error as { detail?: string; message?: string } | null | undefined;
  return body?.detail || body?.message || 'No se pudo completar la operación.';
}
