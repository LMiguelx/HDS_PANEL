# 103 · Panel admin — Inicio de supervisión v2 (dashboard por bloques)

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/inicio-supervision.html` de este zip (ábrelo en Chrome).
> - La barra negra de arriba (tema, ventana, datos, usuario) es **solo del prototipo**.
> - El prototipo usa datos de ejemplo; los reales vienen de los endpoints de §4.
>
> El prototipo manda en lo visual; este documento manda en datos, reglas, textos y fases.
> Prioridad: diseño profesional, consistente con el panel, responsive desde 1093 px de ventana, claro y oscuro.

## 1. Objetivo

Rehacer el **Inicio** para admin y supervisión. Que de un vistazo se vea:
- **qué hay que resolver** (Centro de gestión);
- **cómo va la venta del día** contra el mismo día de la semana pasada (KPIs y curva por hora);
- **cómo van los clientes y los vendedores**.

El bloque de **Reparto sale** de este Inicio: tendrá su propio Inicio (próximo módulo). El Inicio deja de usar `GET /today`, que trae todo en una sola respuesta, y pasa a **un endpoint por bloque**, pedidos en paralelo.

## 2. Alcance

- **Ruta:** la del Inicio actual. **Menú:** Inicio.
- **Quién lo ve:** usuarios con el permiso **`dashboard.sales`** (Inicio de supervisión).
- **Cambia:**
  - la pantalla Inicio completa;
  - el servicio de datos del dashboard;
  - componentes nuevos en `shared/ui` (§8).
- **Pestañas:**
  - si el usuario tiene `dashboard.sales` **y** `dashboard.delivery` (el admin), arriba van las pestañas **Supervisión | Reparto**;
  - con uno solo de los permisos, no se muestran pestañas.
  - **Reparto** muestra por ahora el estado "próximamente" del prototipo: ícono `local_shipping`, título "Inicio de reparto" y el texto "Lo que ve el jefe de reparto: planillas, avance de entregas, devoluciones y liquidación. Se diseña en el próximo módulo."
  - La pestaña elegida se recuerda en la URL (`?tab=reparto`).
- **Sin ningún permiso:** se muestra el vacío "No tienes un Inicio asignado" con el texto "Usa el menú para ir a tus módulos." (sin error).
- **No se toca:** el resto de pantallas. Los enlaces del Centro de gestión van a pantallas que ya existen (§6.1).

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar y qué revisar en claro, oscuro, 1093 y 1920;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Datos y estructura** | Modelos y servicio (§4), página con `.page`, cabecera, selector de fecha, pestañas por permiso, esqueletos por bloque. Quitar el uso de `/today` y el bloque Reparto | La página carga los 6 endpoints en paralelo (verlo en Network), cabecera y pestañas como el prototipo, cada bloque con su esqueleto | `feat(inicio): datos por bloque, cabecera y pestañas` |
| **2 · Centro de gestión** | §6.1 | Igual al prototipo con datos reales; ceros en "Al día"; enlaces funcionando | `feat(inicio): centro de gestión` |
| **3 · KPIs y ventas por hora** | §6.2, §6.3, componentes `ui-metric` y gráfico de tendencia | KPIs con delta correcto (hoy y día pasado); curva con "Ahora", tooltip y frase | `feat(inicio): kpis con comparación y ventas por hora` |
| **4 · Estados y clientes** | §6.4, §6.5, componentes `ui-stacked-bar` y `ui-segmented` | Barras apiladas y filtro por canal funcionando | `feat(inicio): pedidos por estado y clientes del día` |
| **5 · Rankings** | §6.6, §6.7, componente `ui-rank-list`, buscador de marcas | Top 3/5/7 y canal; productos con marca y Top 5/10 | `feat(inicio): mejores vendedores y productos en movimiento` |
| **6 · Pulido** | §7 (refresco, animaciones, vacíos, errores, responsive), checklist §10 | Checklist completo; "Mañana temprano" se ve tranquilo; nada cortado en 1093 | `feat(inicio): estados, refresco y responsive` |

## 3. Estructura (según el prototipo)

- **Plantilla:** Reporte y dashboard (`DESIGN.md` §10.5), dentro de `.page`.
- De arriba abajo:
  1. **Cabecera.** Eyebrow "INICIO", título "Resumen del día" y una línea meta (§6.2). A la derecha:
     - "● Actualizado HH:mm" (punto verde que late suave);
     - botón ghost "Actualizar" (ícono `refresh`);
     - campo de fecha;
     - botón secundario "Ver pedidos del día" (ícono `receipt_long`), que va a Pedidos filtrado por la fecha.
  2. **Pestañas** Supervisión | Reparto (solo con los dos permisos).
  3. **Centro de gestión** (tarjeta).
  4. **Fila de 4 KPIs:** grid `repeat(auto-fit, minmax(220px, 1fr))`.
  5. **Fila de dos tarjetas:** Ventas del día por hora (`1.7fr`) y Pedidos por estado (`1fr`).
  6. **Clientes del día**, a todo el ancho.
  7. **Fila de dos tarjetas iguales:** Mejores vendedores y Productos en movimiento.
- Separación entre bloques `--sp-5` (20 px). Tarjetas con padding 20/24.
- **Compacto (contenido < 1100 px):** las filas de dos pasan a una columna (con `@container content`).

## 4. Datos

Base: `/api/admin/dashboard`. Todos los `date` son `yyyy-MM-dd`; sin `date`, el backend usa hoy (hora de Lima).

### 4.1 Endpoints

| Método | Ruta | Bloque | Parámetros |
|---|---|---|---|
| GET | `/pending` | Centro de gestión | — (siempre a hoy) |
| GET | `/sales` | KPIs, Pedidos por estado, meta de la cabecera | `date` |
| GET | `/sales-by-hour` | Ventas por hora | `date` |
| GET | `/customers` | Clientes del día | `date`, `salesChannelId` (opcional) |
| GET | `/top-salespeople` | Mejores vendedores | `date`, `limit` (3, 5 o 7; por defecto 5), `salesChannelId` (opcional) |
| GET | `/top-products` | Productos en movimiento | `date`, `limit` (5 o 10), `brandId` (opcional) |
| GET | `/api/lookup/sales-channels` | Segmentados de canal | — (una vez) |
| GET | `/api/catalog/brands` | Buscador de marcas | — (una vez, al abrir el buscador) |

`GET /today` **ya no se usa** en el panel. No lo borres del servicio si otra pantalla lo usa; si nadie más lo usa, elimina su método y su modelo.

### 4.2 Modelos (TypeScript)

```ts
export interface RequestCounts { pending: number; readyToApprove: number; }
export interface StockAdvanceCounts {
  open: number;            // adelantos con saldo pendiente
  expiringToday: number;   // de ellos, vencen hoy (o ya debían)
  pendingQuantity: number; // unidades pendientes sumadas
}
export interface RoleActiveCount { roleCode: string; roleName: string; activeCount: number; } // mostrar roleName
export interface DashboardPendingView {
  creationRequests: RequestCounts;
  fieldChangeRequests: RequestCounts;  // cuenta GRUPOS de cambios
  closureRequests: RequestCounts;
  incompleteSchedules: number;         // asignaciones sin días o semanas
  orphanCustomers: number;             // clientes activos sin vendedor
  pendingStockBonusOrders: number;     // pedidos abiertos con bonificación sin stock
  negativeStockProducts: number;       // productos en negativo hoy
  stockAdvances: StockAdvanceCounts;
  onRouteToday: RoleActiveCount[];     // en jornada HOY, solo roles con al menos uno
}

export interface SalesFigures {
  orders: number;                 // sin anulados
  grossAmount: number;
  netAmount: number;              // venta neta
  averageTicket: number;          // netAmount / orders
  bonusOrders: number;            // pedidos con al menos una bonificación
  bonusOrdersPercentage: number;  // 1 decimal
  bonusLines: number;
  bonusUnits: number;
}
export interface SalesComparison {
  date: string;                   // mismo día de la semana anterior
  comparedUntil: string | null;   // "HH:mm:ss" si la fecha es hoy; null = día completo
  figures: SalesFigures;
}
export interface OrderStatusCount { statusCode: string; statusName: string; count: number; netAmount: number; }
export interface OrderOriginCount { originCode: string; originName: string; count: number; netAmount: number; }
export interface DashboardSalesView {
  date: string;
  current: SalesFigures;
  comparison: SalesComparison;
  byStatus: OrderStatusCount[];   // todos los estados; CANCELLED no suma en current
  byOrigin: OrderOriginCount[];   // sin anulados
  erpUploadedCount: number;       // pedidos que el ERP ya facturó
  topBrandName: string | null;
  topBrandNetAmount: number | null;
  pendingStockBonusLines: number;
  pendingStockBonusUnits: number;
}

export interface HourlySalesPoint {
  hour: number;                                 // 0..23
  currentNetAmount: number | null;              // null = hora futura (hoy)
  currentCumulativeNetAmount: number | null;    // acumulado hasta el fin de esa hora
  comparisonNetAmount: number;
  comparisonCumulativeNetAmount: number;
}
export interface DashboardHourlySalesView {
  date: string;
  comparisonDate: string;
  currentHour: number | null;     // hora actual si la fecha es hoy; null en otra fecha
  hours: HourlySalesPoint[];      // siempre 24
}

export interface DashboardCustomersView {
  date: string;
  scheduled: number; visited: number; ordered: number;
  noOrder: number; closed: number; pending: number;
  visitPercentage: number; orderPercentage: number;   // 1 decimal
}

export interface TopSalespersonView {
  userId: number;            // NO mostrar
  fullName: string;
  branchName: string | null;
  salesChannelName: string;
  netAmount: number;
}
export interface TopProductSalesView {
  productId: number;         // NO mostrar
  productCode: string;
  productName: string;
  brandName: string;
  quantity: number;          // unidades VENDIDAS (sin bonificación)
  netAmount: number;
}
```

### 4.3 Errores esperados

| Código | Cuándo | Cómo se muestra |
|---|---|---|
| 403 | Sin `dashboard.sales` | No debería pasar (la pestaña no se muestra); si pasa, vacío "No tienes acceso a este Inicio" |
| 409 | `limit` fuera de rango | No debería pasar (los selectores solo ofrecen valores válidos) |
| Red / 5xx | Falla un endpoint | **Solo ese bloque** muestra error con "Reintentar"; los demás siguen visibles |

## 5. Reglas generales

- **Carga:** al entrar se piden en paralelo `/pending`, `/sales`, `/sales-by-hour`, `/customers`, `/top-salespeople` y `/top-products`. Cada bloque tiene su propio estado (cargando, error, datos): nunca uno bloquea a otro.
- **Cambiar la fecha:** vuelve a pedir todo **menos `/pending`** (que es siempre a hoy). No se permiten fechas futuras (máximo hoy en el selector).
- **Filtros de un bloque** (canal, top, marca): piden **solo** el endpoint de ese bloque.
- Los filtros se conservan al cambiar la fecha y al refrescar.
- Montos con `S/ 1,234.50`, cifras con `tabular-nums`, porcentajes con 1 decimal y " %". Fechas `dd/MM/yyyy` en pantalla y días de la semana en español ("sábado 19/12/2026").
- Ningún id en pantalla.

## 6. Bloques

### 6.1 Centro de gestión (Fase 2)

Tarjeta con título "Centro de gestión" y subtítulo "Lo que requiere acción, a hoy". Tiene tres partes:

**a) Requieren acción:** grid `repeat(auto-fit, minmax(220px, 1fr))`. Solo aparecen los pendientes **con valor > 0**, en este orden:

| Pendiente | Valor | Tono | Ícono | Título | Detalle | Lleva a |
|---|---|---|---|---|---|---|
| Horario incompleto | `incompleteSchedules` | warn | `event_busy` | Horario incompleto | "Asignaciones sin días o semanas" | Asignaciones con horario incompleto |
| Sin vendedor | `orphanCustomers` | warn | `person_off` | Clientes sin vendedor | "Clientes activos sin asignación" | Clientes sin vendedor |
| Negativos | `negativeStockProducts` | danger | `trending_down` | Negativos hoy | "Productos vendidos sin stock en el ERP" | Validación de pedidos → Negativos |
| Bonificaciones sin stock | `pendingStockBonusOrders` | warn | `redeem` | Bonificaciones sin stock | "Pedidos abiertos con premio sin stock" | Bonificaciones pendientes |
| Adelantos | `stockAdvances.open` | info; **warn** si `expiringToday > 0` | `inventory` | Adelantos activos | "{expiringToday} vencen hoy · {pendingQuantity} u. pendientes". Si `expiringToday` = 0: "{pendingQuantity} u. pendientes" | Inventario → Adelantos (filtro Abiertos) |
| Creación de clientes | `creationRequests.pending` | info | `person_add` | Creación de clientes | "{readyToApprove} lista(s) para aprobar"; si es 0, "Esperando registro en el ERP" | Solicitudes → Creación |
| Edición de clientes | `fieldChangeRequests.pending` | info | `edit_note` | Edición de clientes | Igual que creación | Solicitudes → Edición |
| Cierre de clientes | `closureRequests.pending` | info | `store` | Cierre de clientes | Igual que creación | Solicitudes → Cierre |

- Aspecto de cada tarjeta:
  - fondo del tono al 9 % sobre `--surface` y borde del tono al 28 %;
  - ícono en un cuadro de 36 px;
  - número 24/700 en el color del tono;
  - título 14/600 y detalle 13 `--ink-muted`;
  - chevron a la derecha.
  - Al pasar el mouse sube 1 px con `--elev-menu`.
  - Es un enlace: se puede abrir con teclado.
- Usa las rutas que ya existen en el panel para cada destino. Si alguna pantalla no admite el filtro indicado, ve a la pantalla sin filtro y anótalo en el resumen.
- Si **ningún** pendiente es > 0, la parte a) muestra un solo bloque tranquilo: ícono `task_alt` en `--tone-ok`, "Todo al día" y el texto "No hay nada pendiente por resolver."

**b) Al día:** línea separada por un borde `--hairline`, con la etiqueta "AL DÍA" y un chip por cada pendiente que está en 0 (ícono `check_circle` en `--tone-ok`, con el nombre del pendiente). No se muestra si no hay ninguno en 0.

**c) En jornada:** línea con la etiqueta "EN JORNADA".
- Un chip por rol de `onRouteToday` ("Vendedor **25**") con un punto de color fijo por rol (series de gráficos en orden), y el enlace "Ver usuarios ›", que va a Usuarios filtrado por "en jornada hoy".
- Si la lista viene vacía: el texto "Nadie abrió jornada todavía" (`--ink-muted`).

Refresco del bloque: al entrar, con "Actualizar" y **cada 5 minutos** mientras la ventana esté visible.

### 6.2 Cabecera y KPIs (Fase 3)

**Línea meta de la cabecera** (de `/sales`):
- Si `comparison.comparedUntil` existe: "{día de la semana} {dd/MM/yyyy} · comparado con el {día de la semana} {dd/MM} hasta las {HH:mm}".
- Si es null: "{día} {dd/MM/yyyy} · comparado con el {día} {dd/MM}".

**4 KPIs** (componente `ui-metric`). Cada uno lleva: etiqueta en estilo label, valor 28/700, chip de variación y el texto "vs {valor anterior}".

| KPI | Valor | Variación | "vs" |
|---|---|---|---|
| Pedidos | `current.orders` | % sobre `comparison.figures.orders` | `vs 463` |
| Venta neta | `current.netAmount` | % | `vs S/ 112,410.00` |
| Ticket promedio | `current.averageTicket` | % | `vs S/ 242.79` |
| Pedidos con bonificación | `current.bonusOrders` y al lado, en 16/600 `--ink-muted`, `current.bonusOrdersPercentage %` | **puntos**: `current.bonusOrdersPercentage - comparison.figures.bonusOrdersPercentage` ("+3.2 pts") | `vs 196 · 42.3 %` |

Debajo del cuarto KPI va una línea extra: "{bonusLines} líneas bonificadas · {bonusUnits} u.".

**Chip de variación** (dentro de `ui-metric`):

| Caso | Aspecto |
|---|---|
| Sube | Ícono `arrow_upward` + "8.2 %", en `--tone-info` sobre su lavado |
| Baja | Ícono `arrow_downward` + "3.1 %", en `--tone-danger` sobre su lavado |
| Sin cambio (\|variación\| < 0.05) | Ícono `remove` en `--tone-neutral` |
| Valor anterior 0 | Ícono `remove` + "Sin comparación" en `--tone-neutral` (nunca "∞ %") |

El cálculo es `(actual - anterior) / anterior × 100`, con 1 decimal y signo implícito en la flecha.

### 6.3 Ventas del día por hora (Fase 3)

Tarjeta con el título "Ventas del día por hora", el subtítulo "Venta neta acumulada" y la leyenda a la derecha: línea índigo "Hoy" y línea punteada gris "{día} {dd/MM}".

**Gráfico SVG** (componente de tendencia, §8), alto 260 px, **dibujado al ancho real** (no con `preserveAspectRatio="none"`: el texto no debe estirarse). Se redibuja al cambiar el tamaño.
- **Eje X:** horas de **7:00 a 20:00**. Si hay ventas fuera de ese rango (en hoy o en la comparación), se amplía para incluirlas. Etiqueta cada 2 horas ("7:00", "9:00"…).
- **Eje Y:** 4 líneas de grilla `--chart-grid` con etiquetas "S/ 30 k" (miles) a la izquierda y techo al 108 % del máximo.
- **Comparación:** `comparisonCumulativeNetAmount`, línea de 2 px en `--chart-other` punteada (5/5), completa.
- **Hoy:** `currentCumulativeNetAmount`, línea de 3 px en `--chart-series-1`. Se corta en la última hora no nula, con un punto de 5 px y relleno degradado del mismo color (22 % → 0 %).
- **"Ahora":** si `currentHour` no es null, una línea vertical punteada `--divider` en esa hora con el texto "Ahora".
- **Tooltip** al pasar el mouse (snap a la hora más cercana): fondo grafito con "12:00", "Hoy S/ …" ("—" si es futura) y "{día} {dd/MM} S/ …", más una línea vertical guía.
- **Frase debajo** (caja `--surface-sunk`, radio 10). Usa la última hora con dato de hoy (H) y `comparisonCumulativeNetAmount` en esa misma hora:
  - ventas > 0, diferencia ≥ 0: ícono `trending_up` (info) + "A las {HH:mm del Actualizado} van **S/ X**, S/ D arriba del {día} {dd/MM} a la misma hora."
  - ventas > 0, diferencia < 0: ícono `trending_down` (danger), mismo texto con "abajo".
  - sin ventas hoy: ícono `schedule` + "Aún no hay ventas hoy. El {día} {dd/MM} a esta hora iban **S/ X**."
  - día pasado (`currentHour` null): "El día cerró en **S/ X**, S/ D {arriba/abajo} del {día} {dd/MM}."

### 6.4 Pedidos por estado (Fase 4)

Tarjeta con el título "Pedidos por estado" y el subtítulo "{current.orders} pedidos del día", más " · {n} anulados aparte" si hay anulados.
- **Barra apilada** (`ui-stacked-bar`, alto 14): estados de `byStatus` **sin CANCELLED** y con count > 0, ancho proporcional a count, color por tono del estado (`DESIGN.md` §5.3: Abierto info, Enviado a facturación ok, Entregado en mostrador progress).
- **Leyenda:** una fila por cada estado de `byStatus` (todos, también en 0) con cuadro de color, nombre (`statusName`), cantidad y monto. Anulado va con monto "no suma".
- **Facturados por el ERP:** "{erpUploadedCount} de {enviados} enviados", donde enviados = count del estado "Enviado a facturación". Debajo, barra de progreso en `--tone-ok`. Si enviados = 0: "Sin pedidos enviados" y la barra vacía.
- **Origen:** "Campo **501** · Televentas **0** · Mostrador **0**" (de `byOrigin`, con `originName`).
- **Marca más vendida:** "**{topBrandName}** S/ …", o "—" si es null.

### 6.5 Clientes del día (Fase 4)

Tarjeta con el título "Clientes del día" y el subtítulo "Programados en la ruta de hoy, por canal del vendedor". A la derecha, un **segmentado** "Todos | {canales de `/api/lookup/sales-channels`}", excluyendo el canal "Ninguno" o código 0 si existe. Al elegir, se pide `/customers?salesChannelId=`.

Contenido en dos columnas (una columna si el contenido mide < 720 px):
- **Izquierda:** número `scheduled` en 36/700 y debajo "programados · **{visitPercentage} %** visitados".
- **Derecha:** barra apilada de 28 px con:
  - Con pedido (`ordered`, `--tone-ok`);
  - Sin compra (`noOrder`, `--tone-warn`);
  - Cerrados (`closed`, `--tone-neutral`);
  - Pendientes (el resto, fondo `--faint`).
  
  Dentro de cada tramo de más de 6 % va su porcentaje en blanco 12/600. Debajo, la leyenda en grid "Con pedido **500** · 14.4 %", etc.
- **Si `scheduled` = 0:** vacío compacto "No hay clientes programados para esta fecha".

### 6.6 Mejores vendedores (Fase 5)

Tarjeta con el título "Mejores vendedores" y el subtítulo "Venta neta del día". Controles: segmentado **Top 3 | Top 5 | Top 7** (por defecto 5) y segmentado **Todas | {canales}**.

Lista `ui-rank-list`, una fila por vendedor:
- posición en un cuadro de 24 px (el 1.º en `--accent` con texto blanco);
- `fullName` en 600 con elipsis; con "Todas", al lado un chip con `salesChannelName`;
- a la derecha, monto `netAmount` y debajo "{%} % del día" (sobre `current.netAmount` de `/sales`);
- debajo, barra de 8 px en `--chart-series-1`, con ancho relativo al primero.

Pie: "El top {n} suma **S/ …**" a la izquierda y "**{%} % de la venta del día**" a la derecha.

Vacío: ícono `leaderboard`, "Sin ventas todavía" (o "Sin ventas en {canal} todavía") y el texto "El ranking aparece con el primer pedido del día."

### 6.7 Productos en movimiento (Fase 5)

Tarjeta con el título "Productos en movimiento" y el subtítulo "Unidades vendidas en el día (sin bonificación)". Controles:
- **Buscador de marca:** botón con ícono `sell` + "Todas las marcas" o el nombre de la marca + `expand_more`. Abre un desplegable (`--surface-raise`, `--elev-menu`) con:
  - campo "Buscar marca…" (sin tildes ni mayúsculas);
  - la lista de `/api/catalog/brands` ordenada por nombre, con "Todas las marcas" primero y la elegida marcada.
  - `Esc` cierra, las flechas navegan y `Enter` elige.
- **Segmentado Top 5 | Top 10.**

Lista `ui-rank-list`, una fila por producto:
- posición;
- `productName` en 600 con elipsis (completo en `title`); con "Todas las marcas", un chip con `brandName`;
- a la derecha, "{quantity} u." y debajo el monto;
- barra de 8 px en `--chart-series-3` (naranja).

Pie: el nombre de la marca (o "Todas las marcas") y el enlace "Ver reporte de movimiento ›". Por ahora lleva a Reportes de ventas → Marcas y productos (con la marca si hay una elegida). Se cambiará cuando exista el reporte nuevo.

Vacío: ícono `inventory_2`, "Sin movimiento todavía" (o "de {marca}") y el texto "Los productos aparecen con el primer pedido del día."

## 7. Refresco, animación y estados (Fase 6)

**Refresco:**
- si la fecha es **hoy**, cada **2 minutos** se piden `/sales`, `/sales-by-hour`, `/customers` y los dos rankings con sus filtros actuales;
- `/pending`, cada 5 minutos;
- solo con la ventana visible (`document.visibilityState`); al volver a ser visible, refresca si pasó el intervalo;
- en días pasados no hay refresco automático;
- "Actualizar" refresca todo y actualiza "Actualizado HH:mm".

**Animación** (limitada, `DESIGN.md` §15):
- las barras crecen desde 0 una sola vez al cargar (`--dur-slow`, escalonadas 60–80 ms);
- la línea de hoy se dibuja una vez (900 ms) y el relleno aparece con fundido;
- al refrescar, las tarjetas de KPIs cuyo valor cambió hacen un destello `--accent-wash` (900 ms);
- **nada en bucle**, salvo el punto "en vivo" y el brillo de los esqueletos;
- con `prefers-reduced-motion`, nada se anima.

**Cargando:** esqueletos con la forma de cada bloque (como el estado "Cargando" del prototipo): 4 tarjetas en gestión, 4 KPIs, gráfico de 220 px y barras.

**Error por bloque:** dentro de la tarjeta, ícono `error` en `--tone-danger`, "No se pudo cargar" y el botón "Reintentar" (solo ese endpoint).

**Día sin ventas:** los KPIs en 0 con "Sin comparación" donde corresponda, la curva de comparación sola con la frase de §6.3, y vacíos tranquilos en los rankings. Nunca barras llenas en S/ 0.00.

**Responsive:**
- con contenido < 1100 px, las filas de dos van a una columna;
- con < 720 px, Clientes pasa a una columna y los controles de los rankings bajan debajo del título;
- probar en 1093 con el menú contraído.

## 8. Componentes (`shared/ui`)

- **Usa:** `ui-card` (si encaja con el padding 20/24), `ui-tabs`, `ui-empty`, `ui-skeleton` (si existe; si no, créalo según `DESIGN.md` §11).
- **Crea** (si no existen; fichas en `DESIGN.md` §11):
  - `ui-metric`:
    - entradas `label`, `value`, `secondaryValue?`, `delta: { value: number | null, unit: '%' | 'pts' }`, `previousText`, `extra?`;
    - variante `flash` al cambiar el valor.
  - `ui-segmented`:
    - opciones `{ value, label }[]`, modelo con signal;
    - navegable con flechas;
    - `role="radiogroup"`.
  - `ui-stacked-bar`:
    - tramos `{ value, color, label }[]`, alto configurable;
    - texto interno opcional sobre un umbral;
    - animación de crecimiento.
  - `ui-rank-list`:
    - filas `{ title, tag?, value, subValue?, ratio }[]` + color de barra;
    - la posición la numera el componente.
  - Gráfico de tendencia:
    - amplía `ui-line-chart` para soportar dos series (una punteada), marca "Ahora", relleno degradado y tooltip;
    - si no encaja sin romper sus usos actuales, crea `ui-trend-chart`.
- **No** crees variantes locales dentro de la carpeta del Inicio.

## 9. Archivos esperados

- `features/home/…` (o donde esté hoy el Inicio): página, una sección por bloque (componentes hijos), servicio `dashboard-api.service.ts` y `dashboard.models.ts`.
- `shared/ui/metric/`, `shared/ui/segmented/`, `shared/ui/stacked-bar/`, `shared/ui/rank-list/` y el gráfico de tendencia.
- Utilidad de formato de día de la semana en español, si no existe (`sábado 19/12/2026`).

## 10. Checklist de aceptación

- [ ] Coincide con el prototipo en claro y oscuro, con datos reales.
- [ ] Los 6 endpoints se piden en paralelo; un bloque que falla no rompe los demás.
- [ ] Pestañas solo con `dashboard.sales` + `dashboard.delivery`; Reparto en "próximamente".
- [ ] Centro de gestión: solo los > 0 como tarjetas, ceros en "Al día", enlaces funcionando, "Todo al día" cuando corresponde.
- [ ] KPIs: variación correcta (%, pts), "Sin comparación" con anterior 0, línea meta con "hasta las HH:mm" solo en hoy.
- [ ] Curva: corte en "Ahora", tooltip, frase correcta en hoy, sin ventas y día pasado; el texto no se estira.
- [ ] Clientes y rankings: filtros que piden solo su endpoint y se conservan al refrescar.
- [ ] Buscador de marcas con teclado y búsqueda sin tildes.
- [ ] Refresco cada 2 min (hoy) y 5 min (gestión), pausado con la ventana oculta.
- [ ] Ya no se usa `GET /today` ni se muestra Reparto en esta pestaña.
- [ ] Probado en 1093 (menú contraído), 1280, 1536 y 1920.
- [ ] Sin ids en pantalla; montos, fechas y porcentajes según §5.
- [ ] Pasa el checklist de `DESIGN.md` §19.
