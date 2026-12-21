import { Injectable, signal } from '@angular/core';
import { Params } from '@angular/router';

/**
 * Filtros de las pestañas de Reportes de ventas que se conservan al salir
 * a otra pestaña y volver (md 105 §5, md 106 §6.2): cada pestaña vuelve a
 * poner los suyos en la URL. Vive mientras dura la sesión de la app.
 */
@Injectable({ providedIn: 'root' })
export class ReportTabMemory {
  /** Resumen del día: `?fecha=`; `null` = hoy. */
  readonly dailySummaryDate = signal<string | null>(null);
  /** Liquidación de vendedores: sus query params (`periodo`, `fecha`, `canal`…). */
  readonly settlementParams = signal<Params>({});
}
