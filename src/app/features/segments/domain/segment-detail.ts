import { format, parseISO } from 'date-fns';
import { UiStatusTone } from '../../../shared/ui/status/status';
import { formatInt } from '../../../shared/utils/number-format';
import { MemberView, SegmentHistory, SegmentPromo, SegmentView } from '../segment.models';

/**
 * Textos y cálculos del detalle de un segmento (md 108 §6.1–6.2).
 */

// ---- Cabecera y métricas (§6.1) ----

/** "Creado el dd/MM/yyyy por {nombre} · Activo" (sin creador, sin "por"). */
export function segmentDetailMeta(s: SegmentView): string {
  const created = `Creado el ${format(parseISO(s.createdAt), 'dd/MM/yyyy')}`;
  const by = s.createdByName ? ` por ${s.createdByName}` : '';
  return `${created}${by} · ${s.active ? 'Activo' : 'Archivado'}`;
}

export interface SegmentStat {
  label: string;
  value: string;
}

export function segmentStats(s: SegmentView): SegmentStat[] {
  return [
    { label: 'Clientes', value: formatInt(s.memberCount) },
    { label: 'Activos', value: formatInt(s.memberCount - s.inactiveMembers) },
    { label: 'Dados de baja', value: formatInt(s.inactiveMembers) },
    { label: 'Promociones vigentes', value: formatInt(s.currentPromoCount) },
  ];
}

// ---- Pestaña Clientes ----

export function memberSourceText(source: MemberView['source']): string {
  return source === 'RULE_ENGINE' ? 'Regla' : 'Archivo o a mano';
}

// ---- Pestaña Promociones ----

const shortDate = (iso: string) => format(parseISO(iso), 'dd/MM/yy');

/** "dd/MM/yy – dd/MM/yy"; sin fecha de fin, "Sin fecha de fin". */
export function promoRangeText(p: Pick<SegmentPromo, 'startDate' | 'endDate'>): string {
  if (!p.endDate) return 'Sin fecha de fin';
  return `${p.startDate ? shortDate(p.startDate) : '—'} – ${shortDate(p.endDate)}`;
}

const PROMO_TONES: Record<SegmentPromo['status'], UiStatusTone> = {
  CURRENT: 'ok',
  SCHEDULED: 'info',
  DRAFT: 'neutral',
  EXPIRED: 'muted',
};

export function promoStatusTone(status: SegmentPromo['status']): UiStatusTone {
  return PROMO_TONES[status] ?? 'neutral';
}

export function promoModeText(mode: SegmentPromo['mode']): string {
  return mode === 'EXCLUDE' ? 'Excluir' : 'Incluir';
}

// ---- Pestaña Historial ----

export function historyDateText(iso: string): string {
  return format(parseISO(iso), 'dd/MM/yyyy HH:mm');
}

/** Texto de "Cómo" (tabla de §6.2). */
export function historyMethodText(h: SegmentHistory): string {
  if (h.method === 'CREATED') return 'Creado';
  if (h.method === 'MANUAL') return 'A mano';
  const mode = h.mode === 'REPLACE' ? 'Reemplazar' : 'Agregar';
  return h.fileName ? `Archivo · ${h.fileName} · ${mode}` : `Archivo · ${mode}`;
}

export interface HistoryNumbers {
  added: string;
  removed: string;
  notFound: string;
}

/** Los números van en "—" en CREATED; "No encontrados" solo en FILE. */
export function historyNumbers(h: SegmentHistory): HistoryNumbers {
  if (h.method === 'CREATED') return { added: '—', removed: '—', notFound: '—' };
  return {
    added: formatInt(h.added),
    removed: formatInt(h.removed),
    notFound: h.method === 'FILE' ? formatInt(h.notFound) : '—',
  };
}

/** Detalle de una carga por archivo, para el ⓘ de la fila. */
export function historyFileTip(h: SegmentHistory): string {
  if (h.method !== 'FILE') return '';
  return [
    `${formatInt(h.inactive)} dados de baja`,
    `${formatInt(h.duplicates)} repetidos`,
    `${formatInt(h.invalid)} inválidos`,
    `${formatInt(h.padded)} sin ceros reconocidos`,
  ].join(' · ');
}
