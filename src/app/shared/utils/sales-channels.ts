/**
 * Canales de venta para filtros segmentados (md 103 §6.5, md 106 §6.2):
 * de `GET /api/lookup/sales-channels`, sin "Ninguno" (código 0).
 */
export interface SalesChannelOption {
  id: number;
  name: string;
}

/** Canales del lookup, sin "Ninguno" ni el código 0 (md 103 §6.5). */
export function salesChannelOptions(
  items: { id?: number; code?: string; name?: string }[],
): SalesChannelOption[] {
  return items
    .filter(
      (c) => c.id != null && c.name && c.code !== '0' && c.name.trim().toLowerCase() !== 'ninguno',
    )
    .map((c) => ({ id: c.id!, name: c.name! }));
}
