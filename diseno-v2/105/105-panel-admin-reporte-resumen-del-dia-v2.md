# 105 · Panel admin — Reportes de ventas: Resumen del día v2

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/resumen-del-dia.html` de este zip (ábrelo en Chrome).
> - La barra negra de arriba (tema, ventana, datos) es **solo del prototipo**.
> - Los montos por marca del prototipo son reales del 19/12; los pedidos por marca y la semana pasada son de ejemplo.
>
> El prototipo manda en lo visual; este documento manda en datos, reglas, textos y fases.
> El backend ya tiene el endpoint nuevo (§4).

## 1. Objetivo

Rehacer la pestaña **Resumen del día** de *Reportes de ventas* para que:
- cuadre con el Inicio (los anulados van aparte);
- compare contra el mismo día de la semana pasada;
- muestre por marca **la venta y el alcance**: cuántos pedidos la compraron y cuántos ganaron una promoción **de esa marca**;
- tenga una tabla completa, ordenable y exportable.

Corrige un error del reporte actual: las **unidades bonificadas** se contaban por la marca del producto **regalado** (por eso Ajinomoto mostraba 68 u. sin tener promociones). Ahora el backend las cuenta por la **marca de la promoción**.

## 2. Alcance

- **Pantalla:** Reportes de ventas → pestaña **Resumen del día** (las demás pestañas no se tocan).
- **Quién la ve:** igual que hoy (`order.view_all` o `report.sales`).
- **Cambia:**
  - el endpoint que usa;
  - toda la pestaña: cabecera, KPIs, gráfico y tabla.
- **Deja de usarse:** `GET /api/orders/daily-summary`. Si ninguna otra pantalla lo usa, elimina su método del servicio y su modelo (`GlobalDailyOrderSummaryView` / `BrandSalesView` del panel) y anótalo en el resumen.

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar y qué revisar en claro, oscuro, 1093 y 1920;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Datos, cabecera y KPIs** | §4, §5, §6.1, §6.2. Quitar el uso de `/api/orders/daily-summary` | Cabecera y 5 KPIs con datos reales; "4 anulados aparte"; comparación correcta en hoy y en día pasado | `feat(resumen-dia): datos, cabecera y kpis` |
| **2 · Venta vs alcance** | §6.3 (gráfico de tres medidas, Top 10 + Otras, orden por venta o pedidos, 3 tarjetas de lectura) | Igual al prototipo con datos reales; clic en una marca lleva a Marcas y productos | `feat(resumen-dia): grafico venta vs alcance` |
| **3 · Detalle por marca** | §6.4 (tabla ordenable, totales, nota) | Orden por cualquier columna; fila de totales; nota visible | `feat(resumen-dia): detalle por marca` |
| **4 · Exportar y pulido** | §6.5, §7, checklist §9 | Excel correcto; vacío, cargando y error; nada cortado en 1093 | `feat(resumen-dia): exportar, estados y responsive` |

## 3. Estructura (según el prototipo)

- Las pestañas de Reportes de ventas quedan arriba como están; la activa es *Resumen del día*.
- **Plantilla:** Reporte (`DESIGN.md` §10.5), dentro de `.page`. De arriba abajo:
  1. **Cabecera:**
     - a la izquierda, eyebrow "REPORTES DE VENTAS", título "Resumen del día" y la línea meta (§6.1);
     - a la derecha, campo de fecha (máximo hoy), botón secundario **Exportar** (`download`) y botón secundario **Ver pedidos del día** (`receipt_long`), que lleva a Ventas → Pedidos filtrado por esa fecha.
  2. **5 KPIs** (§6.2).
  3. **Venta vs alcance por marca** (§6.3).
  4. **Detalle por marca** (§6.4).
- Separación entre bloques `--sp-5`. Tarjetas con padding 20/24.

## 4. Datos

### 4.1 Endpoint

| Método | Ruta | Parámetros | Permiso |
|---|---|---|---|
| GET | `/api/orders/reports/daily-summary` | `date` (yyyy-MM-dd; sin fecha = hoy, hora de Lima) | `order.view_all` o `report.sales` |

Se pide al entrar y al cambiar la fecha. Sin refresco automático (es un reporte).

### 4.2 Modelos (TypeScript)

```ts
export interface DailySalesTotals {
  orders: number;                  // sin anulados
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  averageTicket: number;           // netAmount / orders
  bonusOrders: number;             // pedidos con al menos una bonificación (cualquier promo)
  bonusOrdersPercentage: number;   // 1 decimal
  bonusLines: number;
  bonusUnits: number;
}

export interface BrandDailySalesRow {
  brandId: number;                 // NO mostrar; sirve para navegar
  brandName: string;
  orders: number;                  // pedidos con al menos una línea de VENTA de la marca
  units: number;                   // unidades vendidas (sin bonificación)
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  share: number;                   // % de la venta neta del día, 1 decimal
  averageTicket: number;           // netAmount / orders
  bonusOrders: number;             // pedidos que ganaron una promoción DE ESTA MARCA
  bonusOrdersPercentage: number;   // bonusOrders / orders, 1 decimal
  bonusUnits: number;              // unidades regaladas por promociones de esta marca
  previousNetAmount: number;       // neto de la marca en el periodo comparado (0 si no vendió)
}

export interface DailySalesReport {
  date: string;
  comparisonDate: string;          // mismo día de la semana anterior
  comparedUntil: string | null;    // "HH:mm:ss" si date es hoy; null = día completo
  current: DailySalesTotals;
  comparison: DailySalesTotals;
  cancelledOrders: number;         // anulados del día, aparte de los totales
  unattributedBonusUnits: number;  // bonificación sin promoción o sin marca de condición
  brands: BrandDailySalesRow[];    // de mayor a menor neto; incluye marcas solo con bonificación
}
```

### 4.3 Errores

| Código | Cuándo | Cómo se muestra |
|---|---|---|
| 403 | Sin permiso | No debería pasar (la pestaña no se muestra) |
| Red / 5xx | Falla | Error dentro de la pestaña con "Reintentar" (§7) |

## 5. Reglas generales

- **Fecha:** por defecto hoy; máximo hoy. Se conserva al cambiar de pestaña y volver (en la URL: `?fecha=yyyy-MM-dd`).
- **Formato:** montos `S/ 1,234.50` con `tabular-nums`; porcentajes con 1 decimal y " %"; fechas `dd/MM/yyyy`; días de la semana en español.
- **Variación** (KPIs y tabla), igual que en el Inicio:
  - sube: flecha `arrow_upward` en `--tone-info`;
  - baja: `arrow_downward` en `--tone-danger`;
  - |variación| < 0.05: `remove` en neutro;
  - anterior = 0: "Sin comparación" en KPIs y "—" en la tabla.
  - Cálculo: `(actual − anterior) / anterior × 100`. En porcentajes (bonificación), la diferencia va en **puntos** ("+3.2 pts").
- **Ningún id en pantalla.**

## 6. Bloques

### 6.1 Cabecera (Fase 1)

Línea meta:
- con `comparedUntil`: "{día} {dd/MM/yyyy} · comparado con el {día} {dd/MM} hasta las {HH:mm} · sin anulados";
- sin él: "{día} {dd/MM/yyyy} · comparado con el {día} {dd/MM} · sin anulados".

### 6.2 KPIs (Fase 1)

Grid de 5 columnas iguales. Con contenido < 1100 px: grid de 6 columnas, los 3 primeros ocupan 2 y los 2 últimos ocupan 3.
- Cada tarjeta lleva: etiqueta, valor 26/700 sin cortar línea, chip de variación y "vs {anterior}".
- Usa `ui-metric` si ya existe del md 103.

| KPI | Valor | Variación | Debajo |
|---|---|---|---|
| Pedidos | `current.orders` | % vs `comparison.orders` | "vs 463". Si `cancelledOrders` > 0, otra línea: "{n} anulados aparte" (13, muted) |
| Venta bruta | `current.grossAmount` | % | "vs S/ …" |
| Descuento | `current.discountAmount` | — (sin chip) | "{%} % de la venta bruta" |
| Venta neta | `current.netAmount` | % | "vs S/ …" |
| Pedidos con bonificación | `current.bonusOrders` y al lado, en 15/600 muted, `bonusOrdersPercentage %` | pts vs `comparison.bonusOrdersPercentage` | "vs {comparison.bonusOrders} · {%} %" |

### 6.3 Venta vs alcance por marca (Fase 2)

Tarjeta con título "Venta vs alcance por marca" y subtítulo "Top 10 de {n} marcas · venta neta, pedidos que la compraron y pedidos que ganaron una promoción de la marca". A la derecha, el segmentado **Por venta | Por pedidos** (reordena el gráfico en el navegador, sin pedir nada).

**Filas:**
- **Top 10** según el orden elegido (`netAmount` u `orders`, descendente).
- Si hay más de 10 marcas, una fila final **"Otras {k} marcas"** (texto muted):
  - barra de venta en `--chart-other` con la suma del neto y su %;
  - en Pedidos, el texto "{suma de pedidos} pedidos en total" (sin barra: un pedido puede estar en varias marcas);
  - Con bonificación vacío.

**Columnas** (grid `minmax(150px, 220px) | 1fr | minmax(150px, 200px) | 150px`). La cabecera va en estilo label, con un borde inferior:

| Columna | Contenido |
|---|---|
| Marca | `brandName` en 600, con elipsis y `title` completo |
| Venta neta · % del día | Barra de 14 px redondeada en `--chart-series-1`, con ancho relativo a la mayor de las filas visibles. A la derecha, "**S/ {netAmount}** {share} %" (el % en 12 muted), mínimo 150 px y alineado a la derecha |
| Pedidos | Barra de 8 px en `--chart-series-3` (naranja), con ancho relativo al mayor `orders` de **todas** las marcas, y el número a la derecha |
| Con bonificación | Si `bonusOrders` > 0: mini gráfico circular de 22 px (`conic-gradient` de `--chart-series-2` al `bonusOrdersPercentage` sobre `--faint`) + "**{bonusOrders}** · {%} %". Si es 0: "Sin bonificación" en muted |

- **Hover** de fila: `--surface-sunk`.
- **Clic** en una fila (no en "Otras"): Marcas y productos con esa marca y la misma fecha como rango (desde = hasta).
- Las barras crecen una vez al cargar (700 ms, escalonadas 40 ms). Con `prefers-reduced-motion`, sin animación.

**Tres tarjetas de lectura** debajo, en un grid `auto-fit, minmax(240px, 1fr)`. Cada una es una caja `--surface-sunk` con ícono `--accent-ink`:

| Tarjeta | Marca | Texto |
|---|---|---|
| `payments` | La de mayor `netAmount` | "Más venta: S/ {neto} en {orders} pedidos (ticket S/ {averageTicket})" |
| `groups` | La de mayor `orders` | "Mayor alcance: en {orders} pedidos, {orders / current.orders × 100} % de los del día" |
| `redeem` | La de mayor `bonusOrdersPercentage` **entre las que tienen 20 pedidos o más** | "Promoción más activa: {%} % de sus pedidos ganaron bonificación". Si ninguna califica, esta tarjeta no se muestra |

**Responsive:** con contenido < 1000 px, cada fila pasa a una columna (marca, venta, pedidos y bonificación apilados) y se oculta la cabecera de columnas.

### 6.4 Detalle por marca (Fase 3)

Tarjeta con título "Detalle por marca" y subtítulo "{n} marcas · clic en una marca para ver sus productos".

Tabla (`ui-table`) con **todas** las marcas, cabecera fija y scroll propio: máximo 560 px de alto y scroll horizontal si no entra.

| Columna | Contenido | Alineación |
|---|---|---|
| Marca | `brandName` en 600 | izquierda |
| Pedidos | `orders` | derecha |
| Unid. vendidas | `units` | derecha |
| Bruto | `grossAmount` (muted) | derecha |
| Descuento | `discountAmount` (muted) o "—" si es 0 | derecha |
| Neto | `netAmount` en 600 | derecha |
| % venta | Minibarra de 46×6 (relativa a la marca con mayor `share`) + "{share} %" | derecha |
| Ticket | `averageTicket` | derecha |
| Pedidos c/ bonif. | "{bonusOrders} · {%} %" (el % muted) o "—" | derecha |
| Unid. bonif. | `bonusUnits` o "—" | derecha |
| vs sem. ant. | Variación de `netAmount` vs `previousNetAmount` (§5); "—" si el anterior es 0 | derecha |

- **Orden:** por defecto Neto descendente. Clic en una cabecera ordena por esa columna; otro clic invierte. La columna activa muestra la flecha `arrow_downward` / `arrow_upward` en `--accent-ink`. Marca ordena A→Z la primera vez; las numéricas, de mayor a menor.
- **Fila de totales** (`tfoot`, 700, fondo `--surface-sunk`):

  | Columna | Valor |
  |---|---|
  | Marca | "Total del día" |
  | Pedidos | `current.orders` (**no** la suma de las filas) |
  | Unid. vendidas, Bruto, Descuento, Neto, Unid. bonif. | Suma de las filas |
  | % venta | "100.0 %" |
  | Ticket | `current.averageTicket` |
  | Pedidos c/ bonif. | "{current.bonusOrders} · {current.bonusOrdersPercentage} %" |
  | vs sem. ant. | Variación del neto total |

- **Clic en una fila:** como en §6.3.
- **Nota** debajo (ícono `info`, 13 muted): "Un pedido con varias marcas cuenta en cada una, por eso la suma de "Pedidos" por marca es mayor que el total del día. La bonificación se cuenta en la marca de la **promoción** (los productos que había que comprar), no en la del producto regalado."
  - Si `unattributedBonusUnits` > 0, se agrega: " {n} u. bonificadas no tienen promoción asignada y no se reparten a ninguna marca."

### 6.5 Exportar (Fase 4)

Botón **Exportar** de la cabecera. Genera un Excel (con la utilidad de exportación que ya use el panel, por ejemplo `ui-export-menu`) llamado `resumen-del-dia-{yyyy-MM-dd}.xlsx`, con:
- **Hoja "Resumen":**
  - fecha;
  - fecha comparada (y "hasta las HH:mm" si aplica);
  - los 5 KPIs con su valor anterior;
  - anulados;
  - unidades sin promoción.
- **Hoja "Marcas":** todas las columnas de §6.4 (la variación como número) y la fila de totales, en el orden actual de la tabla.
- Montos como número con 2 decimales, no como texto.

## 7. Estados (Fase 4)

- **Cargando:** esqueletos (5 KPIs, 8 filas del gráfico y la tabla), como el estado "Cargando" del prototipo.
- **Sin ventas en la fecha:** los KPIs en 0 ("Sin comparación" donde corresponda) y una sola tarjeta con ícono `bar_chart`, "**Sin ventas en esta fecha**" y el texto "El resumen por marca aparece con el primer pedido del día."
- **Error:** ícono `error`, "No se pudo cargar el resumen" y "Reintentar".
- **Responsive:** probar en 1093 con el menú contraído (KPIs 3 + 2, gráfico en filas apiladas si hace falta, tabla con scroll horizontal) y en 1920.

## 8. Componentes

- **Usa:** `ui-metric`, `ui-segmented`, `ui-table`, `ui-empty`, `ui-skeleton`, `ui-export-menu` (o la utilidad de exportación existente).
- **Del módulo** (carpeta de Reportes de ventas): el gráfico "Venta vs alcance". Está pensado para reutilizarse en próximos reportes por marca: hazlo con entradas genéricas (filas con nombre, valor principal, %, valor secundario y bonificación) para moverlo a `shared/ui` después si se repite.

## 9. Checklist de aceptación

- [ ] Usa solo `GET /api/orders/reports/daily-summary`; el endpoint viejo ya no se llama.
- [ ] Pedidos del día = los del Inicio (sin anulados); "{n} anulados aparte" visible.
- [ ] Comparación correcta: hoy "hasta las HH:mm"; día pasado completo.
- [ ] Ajinomoto (19/12) ya no muestra unidades bonificadas de promociones de otras marcas.
- [ ] Gráfico: Top 10 + "Otras", orden por venta o por pedidos, mini gráfico de bonificación, 3 tarjetas de lectura.
- [ ] Tabla: todas las marcas, orden por cualquier columna, totales correctos (Pedidos = total del día), nota visible.
- [ ] Clic en marca → Marcas y productos con la fecha.
- [ ] Exportar: dos hojas, montos numéricos.
- [ ] Vacío, cargando y error resueltos.
- [ ] Probado en 1093 (menú contraído), 1280, 1536 y 1920, claro y oscuro.
- [ ] Pasa el checklist de `DESIGN.md` §19.
