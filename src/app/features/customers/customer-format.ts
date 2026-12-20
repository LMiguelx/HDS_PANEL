import { format, isToday, isYesterday, parseISO } from 'date-fns';

const FULL_STAR = '★';
const EMPTY_STAR = '☆';

/** "CM" de "Calapuja Mamani Valentina" — iniciales de las dos primeras palabras. */
export function initials(businessName: string): string {
  const words = businessName.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/** "★★★★☆ (4/5)" · "Sin calificar" si es null. */
export function ratingText(rating: number | null | undefined): string {
  if (rating == null) return 'Sin calificar';
  const stars = FULL_STAR.repeat(rating) + EMPTY_STAR.repeat(5 - rating);
  return `${stars} (${rating}/5)`;
}

/**
 * "Hoy 10:32" · "Ayer 18:05" · "02/12/2026" · "Sin pedidos" si es null —
 * doc 97, parte 2.3 (columna "Último pedido"). La fecha llega en hora de
 * Lima sin zona (`LocalDateTime`): nunca se convierte.
 */
export function lastOrderAtText(iso: string | null): string {
  if (!iso) return 'Sin pedidos';
  const d = parseISO(iso);
  if (isToday(d)) return `Hoy ${format(d, 'HH:mm')}`;
  if (isYesterday(d)) return `Ayer ${format(d, 'HH:mm')}`;
  return format(d, 'dd/MM/yyyy');
}
