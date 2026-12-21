# 106 · Panel admin — Reportes de ventas: Liquidación de vendedores v2 (rendimiento)

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/rendimiento-vendedores.html` de este zip (ábrelo en Chrome).
> - La barra negra de arriba (tema, ventana, datos) es **solo del prototipo**.
> - Los datos del día 19/12 son reales. Los de 7 días, mes, visitas y marcas son de ejemplo.
>
> El prototipo manda en lo visual; este documento manda en datos, reglas, textos y fases.
> El backend ya tiene los endpoints nuevos (§4).

## 1. Objetivo

Rehacer la pestaña **Liquidación de vendedores** de *Reportes de ventas* para que supervisión vea **qué vendedores rinden mejor y cuáles necesitan atención**:
- filtros de periodo rápidos (Día · 7 días · Este mes · Personalizado);
- comparación con el periodo anterior, posición y su cambio;
- **visitas** a los clientes programados (con pedido, no compró, cerrado);
- jornada y pedidos por hora;
- **alertas** de vendedores bajo la mediana de su canal o con caída de venta;
- un **panel lateral** por vendedor con su venta por marca contra la de su canal.

El gráfico actual (todas las barras a la vez) se reemplaza por un **Top 10**. Las columnas de televentas y mostrador desaparecen: se suman en Pedidos y Venta, y el detalle por origen va en el panel lateral.

## 2. Alcance

- **Pantalla:** Reportes de ventas → pestaña **Liquidación de vendedores** (el nombre de la pestaña no cambia). Las demás pestañas no se tocan.
- **Quién la ve:** igual que hoy (`order.view_all` o `report.sales`).
- **Deja de usarse:** `GET /api/orders/reports/salesperson-settlement`. Si ninguna otra pantalla lo usa, elimina su método del servicio y sus modelos (`SalespersonSettlementReport`, `SalespersonSettlementRow`) y anótalo en el resumen.

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar y qué revisar en claro, oscuro, 1093 y 1920;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Datos, filtros y KPIs** | §4, §5, §6.1, §6.2, §6.3. Quitar el uso de `/salesperson-settlement` | Filtros funcionando con el endpoint nuevo; 5 KPIs con datos reales y comparación | `feat(liquidacion): datos, filtros y kpis` |
| **2 · Top 10** | §6.4 | Igual al prototipo; orden por venta o pedidos; clic abre el panel (aunque el panel llegue en la fase 4, deja el evento listo) | `feat(liquidacion): top 10 vendedores` |
| **3 · Detalle por vendedor** | §6.5 (tabla, alertas, solo alertas, medianas, vista por día) | Orden por cualquier columna; chips de alerta; vista Por día con 7 días o más | `feat(liquidacion): detalle por vendedor` |
| **4 · Panel del vendedor** | §6.6 (endpoint de marcas) | Abre desde el Top 10 y desde la tabla; marcas con su % vs el canal | `feat(liquidacion): panel del vendedor por marca` |
| **5 · Exportar y pulido** | §6.7, §7, checklist §9 | Excel correcto; vacío, cargando y error; nada cortado en 1093 | `feat(liquidacion): exportar, estados y responsive` |

## 3. Estructura (según el prototipo)

Plantilla Reporte (`DESIGN.md` §10.5), dentro de `.page`. De arriba abajo:
1. **Cabecera:** eyebrow "REPORTES DE VENTAS", título "Liquidación de vendedores", línea meta (§6.1) y, a la derecha, botón secundario **Exportar** (`download`).
2. **Tarjeta de filtros** (§6.2).
3. **5 KPIs** (§6.3).
4. **Top 10 vendedores** (§6.4).
5. **Detalle por vendedor** (§6.5).
6. **Panel lateral** del vendedor (§6.6), encima de todo.

Separación entre bloques `--sp-5`. Tarjetas con padding 20/24.

## 4. Datos

### 4.1 Endpoints

| Método | Ruta | Parámetros | Permiso |
|---|---|---|---|
| GET | `/api/orders/reports/salesperson-performance` | `from`, `to` (yyyy-MM-dd, obligatorios, máx. 31 días), `originCode`, `salesChannelId`, `salespersonId`, `groupBy` (`SALESPERSON` por defecto · `DAY`) | `order.view_all` o `report.sales` |
| GET | `/api/orders/reports/salesperson-performance/{salespersonId}/brands` | `from`, `to`, `originCode` | `order.view_all` o `report.sales` |

- Se pide al entrar y al cambiar cualquier filtro. Sin refresco automático.
- **El periodo de comparación lo decide el backend.** El panel solo manda `from` y `to` y muestra `comparisonFrom`, `comparisonTo` y `comparedUntil`.
- Al cambiar entre *Por vendedor* y *Por día* se vuelve a pedir con el `groupBy` que corresponda.
- El panel lateral pide `/brands` al abrirse, con los mismos `from`, `to` y `originCode` de la pantalla.

### 4.2 Modelos (TypeScript)

```ts
export type SettlementGroupBy = 'SALESPERSON' | 'DAY';
export type SalespersonAlert = 'BELOW_MEDIAN' | 'SALES_DROP';

export interface SalespersonVisitStats {
  planned: number;            // clientes programados en su ruta
  visited: number;            // withOrder + noPurchase + closed
  withOrder: number;
  noPurchase: number;
  closed: number;
  visitedPercentage: number;  // visited / planned, 1 decimal
  effectiveness: number;      // withOrder / visited, 1 decimal
}

export interface SalespersonPerformanceRow {
  date: string | null;              // solo en groupBy=DAY
  salespersonId: number;            // NO mostrar; sirve para el panel
  salespersonCode: string;
  salespersonName: string;
  salesChannelId: number | null;
  salesChannelCode: string | null;  // RETAIL | WHOLESALE | TRAVEL | NONE
  salesChannelName: string | null;
  rank: number | null;              // null en filas por día
  previousRank: number | null;      // null si no vendió en el periodo anterior
  workedDays: number;
  orders: number;
  previousOrders: number | null;    // null en filas por día
  ordersChange: number | null;      // %; null = sin comparación
  netAmount: number;
  previousNetAmount: number | null;
  netChange: number | null;         // %
  averageTicket: number;
  visits: SalespersonVisitStats;
  workdayStart: string | null;      // "HH:mm:ss"; en el periodo, promedio de los días
  workdayEnd: string | null;
  workdayMinutes: number | null;    // suma de minutos de jornada
  ordersPerHour: number | null;
  weightKg: number;
  fieldOrders: number;
  telesalesOrders: number;
  counterOrders: number;
  alerts: SalespersonAlert[];       // vacío en filas por día
}

export interface ChannelMedian {
  salesChannelId: number | null;
  salesChannelCode: string | null;
  salesChannelName: string | null;
  salespeople: number;
  medianOrders: number;
  belowMedianThreshold: number;     // 70 % de la mediana
  alertsApply: boolean;             // false si el canal tiene menos de 3 vendedores
}

export interface SalespersonPerformanceTotals {
  salespeople: number;
  orders: number;
  previousOrders: number;
  ordersChange: number | null;
  netAmount: number;
  previousNetAmount: number;
  netChange: number | null;
  averageTicket: number;
  previousAverageTicket: number;
  visits: SalespersonVisitStats;
  weightKg: number;
  alertedSalespeople: number;
  belowMedian: number;
  salesDrop: number;
}

export interface SalespersonPerformanceReport {
  from: string;
  to: string;
  comparisonFrom: string;
  comparisonTo: string;
  comparedUntil: string | null;     // "HH:mm:ss" si el rango termina hoy
  originCode: string | null;
  salesChannelId: number | null;
  salespersonId: number | null;
  salespersonName: string | null;
  groupBy: SettlementGroupBy;
  totals: SalespersonPerformanceTotals;
  medians: ChannelMedian[];
  rows: SalespersonPerformanceRow[];  // por vendedor: por posición; por día: día más reciente primero
}

export interface SalespersonBrandRow {
  brandId: number;
  brandName: string;
  orders: number;              // 0 = no la vendió (aparece porque pesa ≥ 1 % en su canal)
  units: number;
  netAmount: number;
  share: number;               // % de su venta
  teamShare: number;           // % de la venta de su canal
  shareDifference: number;     // puntos (share - teamShare)
  previousNetAmount: number;
  netChange: number | null;
}

export interface SalespersonBrandReport {
  salespersonId: number;
  salespersonCode: string;
  salespersonName: string;
  salesChannelId: number | null;
  salesChannelName: string | null;
  from: string;
  to: string;
  comparisonFrom: string;
  comparisonTo: string;
  comparedUntil: string | null;
  originCode: string | null;
  orders: number;
  netAmount: number;
  teamNetAmount: number;
  brands: SalespersonBrandRow[];   // de mayor a menor venta
}
```

### 4.3 Errores

| Código | Cuándo | Cómo se muestra |
|---|---|---|
| 400 | Rango inválido o mayor a 31 días, origen inválido | Mensaje de `detail` bajo los filtros, en rojo |
| 404 | Vendedor no existe (filtro o panel) | Toast con `detail` |
| Red / 5xx | Falla | Error dentro de la pestaña con "Reintentar" (§7) |

## 5. Reglas generales

- **Formato:** montos `S/ 1,234.50` con `tabular-nums`; porcentajes con 1 decimal y " %"; fechas `dd/MM/yyyy`; horas `HH:mm`; días de la semana en español; peso `325.6 kg`.
- **Variación** (igual que Resumen del día e Inicio):
  - sube: `arrow_upward` en `--tone-info`; baja: `arrow_downward` en `--tone-danger`;
  - |variación| < 0.05: `remove` en neutro;
  - `null`: "Sin comparación" en KPIs y "—" en la tabla.
- **Posición:** número en 700 y, a la derecha, el cambio contra `previousRank` en 11/700:
  - subió (`previousRank > rank`): `arrow_drop_up` + diferencia en `--tone-info`;
  - bajó: `arrow_drop_down` + diferencia en `--tone-danger`;
  - igual o `previousRank` null: `remove` en neutro, sin número.
- **Canal** (chip 11/600, radio 6, alto 20; solo cuando el filtro Canal es *Todos*):

  | `salesChannelCode` | Texto | Color |
  |---|---|---|
  | `RETAIL` | Minorista | `--chart-series-1` sobre su 12 % |
  | `WHOLESALE` | Mayorista | `--chart-series-2` sobre su 12 % |
  | `TRAVEL` | Zona de viaje | `--chart-series-5` sobre su 14 % |
  | `NONE` o null | (sin chip) | — |

- **Alertas** (chip 11/600 en `--tone-warn` sobre su 14 %, con ícono 14 px):

  | `alert` | Texto | Ícono | `title` (tooltip) |
  |---|---|---|---|
  | `BELOW_MEDIAN` | Bajo la mediana | `trending_down` | "{orders} pedidos · mediana {canal} {medianOrders}" |
  | `SALES_DROP` | Cayó {−netChange} % | `south_east` | "Venta {vs periodo}" |

- **Texto de comparación** ("vs …") según el periodo elegido: Día → "vs sem. ant."; 7 días → "vs 7 días ant."; Este mes → "vs mes ant."; Personalizado → "vs periodo ant.".
- **Visitas, barra apilada** (alto 6, radio 3, fondo `--faint`), en este orden y proporcional a `planned`:
  - con pedido `--chart-series-4` (verde);
  - no compró `--chart-series-3` (naranja);
  - cerrado `--chart-other` (gris);
  - el resto vacío = sin visitar.
- **Ningún id en pantalla.**

## 6. Bloques

### 6.1 Cabecera (Fase 1)

Línea meta: "{rango} · comparado con {comparación} · sin anulados".
- Día: "sábado 19/12/2026 · comparado con el sábado 12/12" (+ " hasta las {HH:mm}" si `comparedUntil`).
- Rango: "13/12 – 19/12/2026 · 7 días · comparado con 06/12 – 12/12" (o "· este mes", "· {n} días").

### 6.2 Filtros (Fase 1)

Tarjeta con los filtros en una fila que se parte en dos si no entra (`flex-wrap`, separación 12/16). Cada filtro con su etiqueta 12/600 muted arriba.

| Filtro | Control | Valores | Envía |
|---|---|---|---|
| Periodo | `ui-segmented` | **Día** (por defecto) · 7 días · Este mes · Personalizado | — |
| Fecha / Rango | Ver abajo | — | `from`, `to` |
| Canal | `ui-segmented` | Todos · Minorista · Mayorista · Zona de viaje (de `GET /api/lookup/sales-channels`, sin *Ninguno*) | `salesChannelId` (Todos = no enviar) |
| Origen | Select | Todos · Campo · Televentas · Mostrador | `originCode` (Todos = no enviar) |
| Vendedor | Autocompletado de vendedores (el que ya existe) | — | `salespersonId` |

- **Día:** un campo de fecha (máximo hoy, por defecto hoy) → `from = to = fecha`.
- **7 días:** chip de solo lectura con el rango → `from = hoy − 6`, `to = hoy`.
- **Este mes:** chip de solo lectura → `from = 1 del mes`, `to = hoy`.
- **Personalizado:** Desde y Hasta (máximo hoy) y la ayuda "Máximo 31 días" debajo. Si el rango pasa de 31 días o Desde > Hasta, no se pide y se muestra el error en rojo bajo los campos.
- Los filtros viven en la URL (`?periodo=dia&fecha=…&canal=…&origen=…&vendedor=…`) y se conservan al cambiar de pestaña y volver.

### 6.3 KPIs (Fase 1)

Grid de 5 columnas iguales; con contenido < 1100 px: 6 columnas, los 3 primeros ocupan 2 y los 2 últimos 3 (como en Resumen del día).

| KPI | Valor | Variación | Debajo |
|---|---|---|---|
| Venta del equipo | `totals.netAmount` | `netChange` | "vs S/ {previousNetAmount}" |
| Pedidos | `totals.orders` | `ordersChange` | "vs {previousOrders}" y otra línea "{salespeople} vendedores" |
| Ticket promedio | `totals.averageTicket` | calcular contra `previousAverageTicket` | "vs S/ {previousAverageTicket}" |
| Visitas | `visits.visited` y al lado, 15/600 muted, "/ {planned} · {visitedPercentage} %" | — | "clientes programados visitados", la barra apilada (alto 8) y la leyenda "● {withOrder} con pedido · ● {noPurchase} no compró · ● {closed} cerrado" con los colores de §5 |
| Vendedores en alerta | `alertedSalespeople` y "de {salespeople}" en 15/600 muted | — | "{belowMedian} bajo la mediana · {salesDrop} con caída". Si `alertedSalespeople` > 0: valor en `--tone-warn` y borde de la tarjeta con su 35 % |

### 6.4 Top 10 vendedores (Fase 2)

Tarjeta con título "Top 10 vendedores" y subtítulo "De {n} vendedores · venta neta, pedidos y variación {vs …}". A la derecha el segmentado **Por venta | Por pedidos** (reordena en el navegador).

- Usa siempre el reporte por vendedor (`groupBy=SALESPERSON`). Con *Por día* activo en la tabla (§6.5), la pantalla hace **dos** pedidos: `SALESPERSON` para KPIs, Top 10 y medianas, y `DAY` solo para la tabla.
- **Top 10** según el orden elegido + fila final **"Otros {k} vendedores"** (muted) con la suma de venta (barra `--chart-other`) y "{suma} pedidos" sin barra.
- Grid de columnas `minmax(190px,260px) | 1fr | minmax(140px,190px) | 112px`; cabecera en estilo label con borde inferior: *Vendedor · Venta neta · % del equipo · Pedidos · {vs …}*.

| Columna | Contenido |
|---|---|
| Vendedor | Nombre en 600 con elipsis y `title`; chip de canal (§5); ícono `warning` 16 px `--tone-warn` si tiene alertas |
| Venta | Barra de 12 px en `--chart-series-1`, ancho relativo a la mayor visible; a la derecha "**S/ {neto}** {% del equipo}" (el % 12 muted), mínimo 140 px |
| Pedidos | Barra de 8 px en `--chart-series-3`, relativa al mayor `orders` de todos; número a la derecha |
| Variación | `netChange` (§5), alineado a la derecha |

- **Hover** `--surface-sunk`; **clic** en una fila (no en "Otros") abre el panel (§6.6).
- Barras con animación de crecimiento (700 ms, escalonado 40 ms); sin animación con `prefers-reduced-motion`.
- **Tarjetas de lectura** debajo (grid `auto-fit, minmax(240px,1fr)`, caja `--surface-sunk`, ícono `--accent-ink`):

  | Ícono | Vendedor | Texto |
  |---|---|---|
  | `payments` | Mayor `netAmount` | "Más venta: S/ {neto} en {orders} pedidos" |
  | `receipt_long` | Mayor `orders` | "Más pedidos: {orders} · ticket S/ {averageTicket}" |
  | `task_alt` | Mayor `visits.visitedPercentage` (empate: mayor `effectiveness`; solo con `planned` > 0) | "Más visitas: {visited} de {planned} programados ({%} %)" |
  | `trending_down` (ícono `--tone-warn`) | Menor `netChange` **si es negativo** | "Mayor caída: {−netChange} % de venta {vs …}". Si nadie cayó, no se muestra |

- **Responsive:** contenido < 1000 px → cada fila en dos líneas (nombre y variación arriba, barras abajo) y sin cabecera.

### 6.5 Detalle por vendedor (Fase 3)

Tarjeta con título "Detalle por vendedor" y subtítulo "{n} vendedores · clic en un vendedor para ver sus marcas". A la derecha:
- con periodo de más de un día: segmentado **Por vendedor | Por día** (cambia `groupBy`);
- interruptor **Solo alertas ({alertedSalespeople})**, en `--tone-warn` cuando está activo (filtra en el navegador; deshabilitado en *Por día*).

Debajo del título, línea 13 muted con ícono `insights`: "Mediana de pedidos por vendedor: Minorista **20.5** · Mayorista **11.5** · Zona de viaje **12.0**" (de `medians`, solo los canales presentes). Si un canal tiene `alertsApply = false`, agregar " (sin alertas)" tras su valor.

**Tabla** (`ui-table`) con cabecera fija, scroll propio (máx. 620 px) y scroll horizontal si no entra.

| Columna | Contenido | Alineación |
|---|---|---|
| # | Posición (§5). En *Por día*: vacío | derecha |
| Vendedor | Nombre 600 + chip de canal; debajo, los chips de alerta | izquierda |
| Días trab. | `workedDays` — **solo** si el periodo tiene más de un día y vista *Por vendedor* | derecha |
| Pedidos | `orders` en 600 y debajo `ordersChange` (§5) | derecha |
| Venta | `netAmount` en 700 y debajo `netChange` | derecha |
| Ticket | `averageTicket` | derecha |
| Visitas | Barra apilada de 64 px + "**{visited}**/{planned} · {visitedPercentage} %". `title`: "Con pedido {withOrder} · No compró {noPurchase} · Cerrado {closed} · Sin visitar {planned − visited}". Si `planned` = 0: "—" | derecha |
| Jornada | "{workdayStart} – {workdayEnd}" y debajo, 12 muted, "{h} h {mm}" de `workdayMinutes`. En periodo de más de un día el título es "Jornada prom." y debajo va el promedio por día trabajado. Sin datos: "—" | derecha |
| Ped. / hora | `ordersPerHour` o "—" | derecha |
| Peso | `weightKg` kg (muted) | derecha |

- **Fila con alertas:** borde izquierdo de 3 px en `--tone-warn` (sombra interna en la primera celda).
- **Orden:** por defecto # (posición). Clic en cabecera ordena; otro clic invierte; flecha `arrow_downward`/`arrow_upward` en `--accent-ink`. Vendedor ordena A→Z la primera vez; las numéricas de mayor a menor.
- **Vista *Por día*:** filas agrupadas por fecha (más reciente primero). Cada grupo empieza con una fila de cabecera `--surface-sunk` 13/700: "{día} {dd/MM} · {pedidos} pedidos · S/ {venta}". En esta vista no hay variación, posición ni alertas (el backend las manda en null / vacío): muestra "—" donde corresponda.
- **Fila de totales** (`tfoot`, 700, `--surface-sunk`): "Equipo · {salespeople} vendedores", `totals.orders` con su variación, `totals.netAmount` con su variación, `totals.averageTicket`, visitas del total y `totals.weightKg`.
- **Clic en una fila:** abre el panel (§6.6) del vendedor.
- **Nota** debajo (ícono `info`, 13 muted): "**Alertas:** "Bajo la mediana" = menos del 70 % de los pedidos de la mediana de su canal (canales con 3 o más vendedores). "Cayó" = su venta bajó 20 % o más {vs …}. **Visitas:** clientes programados en su ruta que visitó (con pedido, no compró o cerrado). Pedidos de campo, televentas y mostrador se suman; el detalle por origen está en el vendedor."

### 6.6 Panel del vendedor (Fase 4)

Panel lateral derecho (ancho `min(640px, 96vw)`, entra deslizando 280 ms) con fondo oscurecido detrás. Se cierra con la ✕, clic en el fondo o `Esc`. Pide `/brands` al abrir.

- **Cabecera:** nombre 18/700; debajo chip de canal, el periodo y los chips de alerta.
- **4 mini KPIs** (cajas `--surface-sunk`, radio 12): Pedidos (+ variación), Venta (+ variación), Ticket, Visitas "{visited} / {planned}" con "{visitedPercentage} % de su ruta". Salen de la fila de la tabla, no de `/brands`.
- **Resultado de las visitas:** barra apilada de 10 px a todo el ancho y chips "● Con pedido {n}", "● No compró {n}", "● Cerrado {n}", "Sin visitar {n}" (muted) y "Efectividad {effectiveness} %". Si `planned` = 0: "Sin clientes programados en el periodo".
- **Pedidos por origen:** chips "Campo {fieldOrders}", "Televentas {telesalesOrders}", "Mostrador {counterOrders}"; solo los que son mayores que 0.
- **Venta por marca** — título y subtítulo "Peso de cada marca en su venta, comparado con el equipo {canal en minúscula}. Una diferencia negativa grande es una marca que puede empujar." Filas en grid `1fr | 44px | 92px | 132px | 64px`:

  | Columna | Contenido |
  |---|---|
  | Marca | `brandName` 600 con elipsis |
  | Ped. | `orders` |
  | Venta | `netAmount` |
  | Su % · equipo | Barra de 10 px con su `share` en `--chart-series-1` y una marca vertical de 2 px en `--ink` en la posición de `teamShare` (misma escala: la mayor de ambas); debajo, 12 muted, "{share} % · {teamShare} %" |
  | Dif. | `shareDifference` con signo y " pts": > 0.5 en `--tone-info`, < −0.5 en `--tone-danger`, si no neutro |

  - Una marca con `orders` = 0 se muestra con su nombre en muted.
  - Leyenda debajo: "▬ Su % de venta · │ % del equipo {canal}".
- **Acciones** al pie: **Ver sus pedidos** (Ventas → Pedidos con el vendedor y el rango) y **Exportar marcas** (Excel de la tabla de marcas).
- **Cargando:** esqueletos en la sección de marcas (las otras secciones ya tienen datos de la fila).

### 6.7 Exportar (Fase 5)

Botón **Exportar** de la cabecera → `liquidacion-vendedores-{from}_{to}.xlsx` (con la utilidad de exportación del panel):
- **Hoja "Resumen":** rango, comparación (y "hasta las HH:mm"), filtros aplicados, los 5 KPIs con su valor anterior y las medianas por canal.
- **Hoja "Vendedores":** todas las columnas de §6.5 más canal, código, pedidos por origen, visitas desglosadas (programados, con pedido, no compró, cerrado), efectividad y alertas en texto; con la fila de totales; en el orden actual de la tabla. Con *Por día* activo, una columna Fecha.
- Montos y porcentajes como números, no texto.

## 7. Estados (Fase 5)

- **Cargando:** esqueletos (5 KPIs, 10 filas del Top y la tabla), como el estado "Cargando" del prototipo.
- **Sin pedidos en el periodo:** KPIs en 0 y una tarjeta con ícono `badge`, "**Sin pedidos en este periodo**" y "La liquidación aparece con el primer pedido de los vendedores."
- **Error:** ícono `error`, "No se pudo cargar la liquidación" y "Reintentar".
- **Responsive:** probar en 1093 con el menú contraído (filtros en dos filas, KPIs 3 + 2, Top 10 en dos líneas, tabla con scroll horizontal) y en 1920.

## 8. Componentes

- **Usa:** `ui-metric`, `ui-segmented`, `ui-table`, `ui-empty`, `ui-skeleton`, el autocompletado de vendedores, la utilidad de exportación.
- **Reutiliza** del md 105 el gráfico de barras por filas (Top 10) si quedó genérico; si no, hazlo genérico ahora y úsalo en los dos reportes.
- **Nuevos del módulo** (carpeta de Reportes de ventas):
  - barra apilada de visitas (entradas: planned, withOrder, noPurchase, closed; tamaño);
  - chip de canal y chip de alerta;
  - panel lateral del vendedor.
  - Si ya existe un `ui-drawer` en `shared/ui`, úsalo para el panel.

## 9. Checklist de aceptación

- [ ] Usa solo `/salesperson-performance` y `/salesperson-performance/{id}/brands`; `/salesperson-settlement` ya no se llama.
- [ ] Periodo Día / 7 días / Este mes / Personalizado arma bien `from` y `to`; Personalizado valida 31 días.
- [ ] La línea meta muestra la comparación que devuelve el backend (con "hasta las HH:mm" si es hoy).
- [ ] Canal filtra; con un canal elegido desaparecen los chips de canal.
- [ ] KPIs con comparación, visitas con barra y vendedores en alerta.
- [ ] Top 10 + Otros, por venta o pedidos, tarjetas de lectura.
- [ ] Tabla: posición con cambio, alertas con borde, solo alertas, medianas por canal, vista por día con cabeceras.
- [ ] Sin columnas de televentas ni mostrador en la tabla.
- [ ] Panel del vendedor: visitas, origen y marcas con su % vs el canal; marcas no vendidas en muted.
- [ ] Exportar: dos hojas, números como números.
- [ ] Vacío, cargando y error resueltos.
- [ ] Probado en 1093 (menú contraído), 1280, 1536 y 1920, claro y oscuro.
- [ ] Pasa el checklist de `DESIGN.md` §19.
