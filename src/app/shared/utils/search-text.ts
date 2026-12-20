/**
 * Clave para buscar sin tildes ni mayúsculas: "Nestlé" y "nestle" dan lo
 * mismo. Recorta espacios de los extremos.
 */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** ¿`text` contiene `query`, ignorando tildes y mayúsculas? Vacío = sí. */
export function matchesSearch(text: string, query: string): boolean {
  const q = searchKey(query);
  return !q || searchKey(text).includes(q);
}
