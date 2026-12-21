# 104 · Panel admin — Inicio de reparto v2 ("Planillas en camino")

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/inicio-reparto.html` de este zip (ábrelo en Chrome).
> - La barra negra de arriba (tema, ventana, momento del día y "Simular actualización") es **solo del prototipo**.
> - "Simular actualización" muestra cómo deben avanzar los camiones cuando llegan datos nuevos.
>
> El prototipo manda en lo visual; este documento manda en datos, reglas, textos y fases.
> Es **solo panel**. El backend ya agregó `driverName` y `helperNames` a `BatchSummary` (§4).

## 1. Objetivo

Rehacer el **Inicio de reparto**, la pantalla que hoy está en `/inicio-reparto`, para que el jefe de reparto vea de un vistazo:
- cuántas planillas hay y en qué estado;
- **dónde va cada camión**, con un carril animado por planilla;
- qué necesita atención (sin equipo, devoluciones altas, rechazos);
- el avance de los comprobantes del día.

Es la misma pantalla que muestra la pestaña **Reparto** del Inicio de supervisión (md 103).

## 2. Alcance

- **Ruta:** `/inicio-reparto` (se mantiene). Los desvíos actuales a esta ruta no cambian.
- **Quién lo ve:** usuarios con **`dashboard.delivery`** (Jefe de reparto y Admin).
  - Los datos se piden con el permiso que ya usa la pantalla Planillas (`delivery.manage`).
  - Si el usuario tiene `dashboard.delivery` pero no `delivery.manage`, se muestra el vacío "No tienes acceso a las planillas del día" (no debería pasar con los roles actuales).
- **Pestaña Reparto del Inicio (md 103):** muestra este mismo componente, sin repetir la cabecera de página del Inicio. Si en el md 103 la pestaña quedó navegando a `/inicio-reparto`, déjala así.
- **No se toca:**
  - el detalle de planilla;
  - la acción "Asignar equipo" (se reutiliza);
  - Devoluciones por planilla;
  - la pantalla Planillas.
- **No hay endpoint nuevo:** todo sale de `GET /api/deliveries/batches?date=` y se calcula en el navegador.

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar y qué revisar en claro, oscuro, 1093 y 1920;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Datos, cabecera y KPIs** | §4 (modelo y carga de todas las páginas), §5, §6.1, §6.2 | Cabecera y 6 KPIs con datos reales en claro y oscuro; fecha pasada sin refresco automático | `feat(inicio-reparto): datos, cabecera y kpis` |
| **2 · Carriles** | §6.3 (carriles, camión SVG, animación) | Cada planilla con equipo en su carril; el camión llega a su posición al cargar y avanza al refrescar; liquidadas estacionadas en verde, abiertas esperando en gris | `feat(inicio-reparto): carriles con camiones` |
| **3 · Atención y comprobantes** | §6.4, §6.5, componente `ui-progress-ring` | Lista de atención con sus acciones; anillo con % atendido y leyenda | `feat(inicio-reparto): atención y comprobantes del día` |
| **4 · Tabla de planillas** | §6.6 | Tabla con filtro por estado, minibarra, conductor y ayudantes, "Asignar equipo" y clic al detalle | `feat(inicio-reparto): tabla de planillas de hoy` |
| **5 · Pulido** | §7, checklist §9; pestaña Reparto del Inicio | Refresco cada 2 min, estados, vacíos, `prefers-reduced-motion`, nada cortado en 1093 | `feat(inicio-reparto): estados, refresco y responsive` |

## 3. Estructura (según el prototipo)

- **Plantilla:** Reporte y dashboard (`DESIGN.md` §10.5), dentro de `.page`. De arriba abajo:
  1. **Cabecera:**
     - a la izquierda, eyebrow "INICIO", título "Reparto del día" y la línea meta "{día de la semana} {dd/MM/yyyy} · {n} planillas cargadas por el ERP";
     - a la derecha, "● Actualizado HH:mm", botón ghost "Actualizar" (`refresh`), campo de fecha (máximo hoy) y botón secundario "Ver planillas" (`list_alt`), que lleva a la pantalla Planillas con la fecha.
  2. **6 KPIs** (§6.2).
  3. **Planillas en camino:** los carriles (§6.3).
  4. **Fila de dos:** Necesitan atención (`1.7fr`) y Comprobantes del día (`1fr`). Pasa a una columna con contenido < 1100 px.
  5. **Planillas de hoy:** la tabla (§6.6).
- Separación entre bloques `--sp-5`. Tarjetas con padding 20/24.

## 4. Datos

### 4.1 Endpoint

| Método | Ruta | Parámetros | Uso |
|---|---|---|---|
| GET | `/api/deliveries/batches` | `date` (yyyy-MM-dd), `page`, `size` (máx. 100) | Todas las planillas del día con sus conteos |

- Pide `size=100`. Si `totalPages > 1`, pide las páginas restantes **en paralelo** y une los resultados. Un día normal tiene menos de 30 planillas.
- La acción **Asignar equipo** y su endpoint son los mismos de la pantalla Planillas: reutiliza ese diálogo o servicio, no lo copies.

### 4.2 Modelo (actualiza el existente)

```ts
export interface ItemStatusCounts { pending: number; delivered: number; partial: number; rejected: number; }

export interface BatchSummary {
  batchId: number;               // NO mostrar
  batchDate: string;
  series: number; number: number;  // mostrar con el formato de planilla que ya usa el panel (p. ej. F001-1246)
  deliveryTeamId: number | null; // null = sin equipo
  vehiclePlate: string | null;
  statusCode: 'OPEN' | 'IN_ROUTE' | 'SETTLED';
  totalAmount: number; totalWeight: number;
  returnedAmount: number; netAmount: number;
  returnedQuantity: number; returnedProductCount: number;
  totalItems: number;
  statusCounts: ItemStatusCounts;
  chargeAmount: number; amountToCollect: number;
  driverName: string | null;     // NUEVO: conductor; null sin equipo
  helperNames: string[];         // NUEVO: ayudantes; [] si no hay
}
```

Si el panel ya tiene este modelo, **agrega solo los dos campos nuevos**, sin renombrar los demás.

### 4.3 Cálculos (en el navegador, sobre todas las planillas del día)

| Dato | Cálculo |
|---|---|
| Sin equipo | `deliveryTeamId === null` (solo tiene sentido en `OPEN`) |
| Esperando salida | `statusCode === 'OPEN'` **con** equipo |
| En ruta | `statusCode === 'IN_ROUTE'` |
| Liquidadas | `statusCode === 'SETTLED'` |
| Atendidos de una planilla | `totalItems - statusCounts.pending` |
| Avance de una planilla | `atendidos / totalItems` (0 si `totalItems` = 0) |
| % devuelto de una planilla | `returnedAmount / totalAmount` (0 si total = 0) |
| Devolución alta | % devuelto **> 5 %** (constante `HIGH_RETURN_RATIO = 0.05`) |
| Totales del día | Suma de `totalAmount`, `returnedAmount`, `totalItems` y cada campo de `statusCounts` |

## 5. Reglas generales

- **Fecha:** por defecto hoy (hora de Lima); máximo hoy. Cambiarla vuelve a pedir el endpoint.
- **Refresco:** si la fecha es hoy, **cada 2 minutos**, solo con la ventana visible (`document.visibilityState`); al volver a ser visible, refresca si pasó el intervalo. En días pasados no hay refresco automático. "Actualizar" refresca siempre y actualiza "Actualizado HH:mm".
- **Al refrescar,** los camiones avanzan **desde su posición anterior** a la nueva; no vuelven al almacén (§6.3).
- **Formato:** montos `S/ 1,234.50`; cifras con `tabular-nums`; porcentajes con 1 decimal; fechas `dd/MM/yyyy`.
- **Nombres:** de `driverName` y `helperNames` tal como vienen. Ningún id en pantalla.

## 6. Bloques

### 6.1 Cabecera (Fase 1)
Como §3.1. La línea meta usa el número de planillas del día.

### 6.2 KPIs (Fase 1)
Grid: 5 columnas iguales + una de `1.6fr` para el monto; 3 columnas con contenido < 1100 px.

| KPI | Valor | Texto debajo |
|---|---|---|
| Planillas | total | "{totalItems} comprobantes" |
| Sin equipo | n.º sin equipo | > 0: "Asignar antes de la salida" (tarjeta en tono **warn**: borde y fondo suaves, número en `--tone-warn`). 0: "Todas con equipo" (normal) |
| Esperando salida | n.º | "Con equipo, sin salir" |
| En ruta | n.º | "Repartiendo ahora" |
| Liquidadas | n.º | "de {total} planillas" |
| En reparto | suma `totalAmount` en `S/` | "Devuelto S/ {suma returnedAmount} · {%} %" |

Los valores van en 26/700 sin cortar línea (`white-space: nowrap`).

### 6.3 Planillas en camino — carriles con camiones (Fase 2)

Tarjeta con título "Planillas en camino" y subtítulo "Cada camión avanza según los comprobantes atendidos". A la derecha, la leyenda: Entregado (`--tone-ok`), Parcial (`--tone-warn`), Rechazado (`--tone-danger`) y Pendiente (`--divider`).

**Qué planillas:** solo las que **tienen equipo**, ordenadas En ruta → Abiertas (esperando salida) → Liquidadas y, dentro de cada estado, por número de planilla. Las sin equipo no van aquí: van en "Necesitan atención" y en la tabla.

**Cada carril** es una fila clicable (abre el detalle de la planilla), con hover `--surface-sunk`, radio 12 y grid `minmax(190px, 240px) | 1fr | 150px`:

1. **Izquierda:**
   - número de planilla (600, tabular);
   - debajo, "{vehiclePlate} · {driverName}" (13, `--ink-muted`, con elipsis);
   - debajo, el chip de estado: Abierta `--tone-info`, En ruta `--tone-progress`, Liquidada `--tone-ok`. El chip es de ancho automático, no ocupa toda la columna.
2. **Centro, la ruta** (alto 44):
   - **almacén** a la izquierda: cuadro de 28 px, fondo `#3B3170` (índigo del logo), ícono `warehouse` blanco;
   - **meta** a la derecha: cuadro de 28 px con ícono `flag` en `--ink-muted`. En Liquidada, fondo y borde `--tone-ok` suaves con ícono `check`;
   - **camino:** línea punteada `--divider` de 4 px entre almacén y meta;
   - **rastro:** desde el almacén hasta el camión, barra de 6 px redondeada con tres tramos proporcionales a delivered, partial y rejected (`--tone-ok` / `--tone-warn` / `--tone-danger`). Largo = avance de la planilla;
   - **camión:** SVG de 46×30 (copiar `truckSvg()` del prototipo):
     - caja en `--accent`, cabina más oscura, ventana clara;
     - **franja con el degradado del logo** en la caja;
     - dos ruedas `#2B2933` con buje;
   - el camión se centra en la posición `inicio + (ancho útil × avance)`, con el inicio y el fin dejando libre el espacio del almacén y de la meta, como en el prototipo.
3. **Derecha** (alineado a la derecha, tabular):
   - "**{atendidos}/{totalItems}**";
   - debajo, "{%} % atendido", o "Esperando salida" si está abierta;
   - debajo, si hay devuelto, "Devuelto S/ …", en `--tone-warn` si es **devolución alta**. Si no hay devuelto, el total de la planilla.

**Estados del camión:**

| Estado | Camión | Movimiento |
|---|---|---|
| En ruta | Caja `--accent` | Mientras se desplaza: ruedas girando (500 ms por vuelta) y un humito detrás. Detenido: se mece 1.5 px en bucle lento (1.8 s) |
| Abierta (con equipo) | Caja `--chart-other` (gris), en el almacén | Quieto |
| Liquidada | Caja `--tone-ok`, junto a la meta | Quieto |

**Animación (la clave de la pantalla):**
- **Al cargar:** cada camión sale del almacén y **rueda hasta su posición** en 1.3 s (`--ease-standard`). El rastro crece a la par.
- **Al refrescar:** guarda el avance anterior de cada planilla (por `batchId`) y anima **desde ahí** hasta el nuevo. Si no cambió, no se mueve.
- **Al cambiar de tamaño** la ventana, se recoloca sin animar.
- Al pasar el mouse sobre el carril, aparece encima del camión una etiqueta grafito "{atendidos}/{total}".
- Usa solo `transform`/`left` y `width` con `transition`. El bucle de mecerse es CSS. Nada de `requestAnimationFrame` continuo.
- Con `prefers-reduced-motion`: sin movimiento, los camiones aparecen directamente en su posición.

**Vacío** (hay planillas, pero ninguna con equipo): ícono `local_shipping`, "Ninguna planilla tiene equipo todavía" y el texto "Asigna el equipo para que salgan a ruta."

**Responsive:** con contenido < 900 px, el carril pasa a una columna (datos arriba, ruta, números en una línea debajo).

### 6.4 Necesitan atención (Fase 3)

Tarjeta con título "Necesitan atención" y subtítulo "Lo que conviene resolver ahora". Lista de filas con tono (fondo del tono al 8 %, borde al 28 %, ícono en un cuadro de 34 px), en este orden:

| Caso | Tono | Ícono | Título | Detalle | Acción |
|---|---|---|---|---|---|
| Cada planilla sin equipo | warn | `group_off` | "{planilla} sin equipo" | "{totalItems} comprobantes · S/ {totalAmount}" | Botón primario pequeño "Asignar equipo" (abre la acción existente; al asignar, refresca) |
| Cada planilla con devolución alta | danger | `assignment_return` | "{planilla} con {%} % devuelto" | "S/ {returnedAmount} · {driverName}" | Botón secundario "Ver devoluciones" → Devoluciones de esa planilla |
| Rechazados del día (si la suma > 0) | danger | `block` | "{n} comprobantes rechazados" | "En {k} planillas" | Botón secundario "Revisar" → Planillas con la fecha |

Si no hay ninguno: caja `--tone-ok` suave con `task_alt`, "**Todo en orden**" y el texto "Todas las planillas tienen equipo y ninguna supera el 5 % de devolución."

### 6.5 Comprobantes del día (Fase 3)

Tarjeta con título "Comprobantes del día" y subtítulo "{totalItems} comprobantes en {n} planillas".
- **Anillo** (`ui-progress-ring`, 132 px, trazo de 14, fondo `--faint`): tres arcos consecutivos (entregados, parciales y rechazados, con sus tonos). En el centro, "**{%}%**" (28/700) del atendido y debajo "atendido".
  - Los arcos se dibujan una vez al cargar, escalonados 120 ms.
  - Al refrescar, crecen desde su valor anterior.
- **Leyenda** a la derecha, una fila por estado: cuadro de color, nombre, cantidad y % (Entregados, Parciales, Rechazados, Pendientes con `--divider`).
- Con contenido < 720 px, el anillo va arriba y la leyenda debajo.

### 6.6 Planillas de hoy (Fase 4)

Tarjeta con título "Planillas de hoy" y subtítulo "Clic en una fila para ver el detalle". A la derecha, el segmentado **Todas | Sin equipo | Abiertas | En ruta | Liquidadas** (filtra en el navegador, sin pedir nada).

Tabla (`ui-table`, con scroll horizontal propio):

| Columna | Contenido |
|---|---|
| Planilla | Número (600) |
| Equipo | "{vehiclePlate} · {driverName}" y debajo (13, muted) "Ayudante: {helperNames unidos con ', '}" o "Sin ayudante". Sin equipo: "— sin equipo —" en muted |
| Estado | Chip: Sin equipo (warn), Abierta, En ruta, Liquidada |
| Comprobantes | "{atendidos}/{totalItems}" y debajo una minibarra de 90×6 con los tres tramos |
| Total | `totalAmount` (derecha) |
| Devuelto | `returnedAmount` o "—" |
| Neto | `netAmount` en 600 |
| Acción | Sin equipo: botón primario pequeño "Asignar equipo". Con equipo: chevron |

- **Orden:** sin equipo primero, luego abiertas, en ruta y liquidadas; dentro de cada grupo, por número.
- **Clic en la fila:** detalle de la planilla. El botón "Asignar equipo" no dispara el clic de la fila.
- **Filtro sin filas:** "No hay planillas con este estado."

## 7. Estados y pulido (Fase 5)

- **Cargando:** esqueletos con la forma de los bloques (6 KPIs, 4 carriles, dos tarjetas y la tabla).
- **Error:** dentro de la página, ícono `error`, "No se pudieron cargar las planillas" y "Reintentar". Si un refresco automático falla, se conservan los datos anteriores y "Actualizado" muestra la hora del último éxito, con un aviso pequeño "No se pudo actualizar".
- **Día sin planillas:** una sola tarjeta con ícono `local_shipping`, "**Hoy no hay planillas todavía**" y el texto "Aparecerán cuando el ERP las cargue. La página se actualiza sola cada 2 minutos." En fecha pasada: "No hubo planillas ese día." sin la frase del refresco.
- **Pestaña Reparto del Inicio (md 103):** reutiliza este componente sin su cabecera de página, o navega a `/inicio-reparto`, según lo que quedó en el md 103.
- **Responsive:** probar en 1093 con el menú contraído; los KPIs en 3 columnas; los carriles legibles.

## 8. Componentes

- **Usa:** `ui-card`, `ui-segmented` y `ui-metric` (si su forma encaja; si no, el KPI simple del prototipo), `ui-table`, `ui-empty`, `ui-skeleton`.
- **Crea en `shared/ui`:** `ui-progress-ring`:
  - entradas `segments: { value, color }[]`, `total`, `label`, `size`, `stroke`;
  - anima los arcos al cambiar.
- **Del módulo** (son propios de reparto): `delivery-lanes` (los carriles) y `delivery-truck` (el SVG del camión con sus estados). Van en la carpeta del Inicio de reparto. No los pongas en `shared/ui`.

## 9. Checklist de aceptación

- [ ] Coincide con el prototipo en claro y oscuro, con datos reales.
- [ ] Carga todas las páginas del endpoint; los KPIs y los totales cuadran con la pantalla Planillas.
- [ ] Carriles: solo planillas con equipo, en el orden indicado; el camión se ubica según el avance; el rastro se divide por estado.
- [ ] Animación: al cargar ruedan desde el almacén; al refrescar avanzan desde su posición anterior; sin cambio, no se mueven; con movimiento reducido, quietos.
- [ ] Liquidadas estacionadas en verde con ✓; abiertas en gris en el almacén.
- [ ] Atención: sin equipo con "Asignar equipo" funcionando; devolución > 5 % con "Ver devoluciones"; "Todo en orden" cuando corresponde.
- [ ] Anillo y leyenda correctos; tabla con filtro, ayudantes y acciones.
- [ ] Refresco cada 2 min solo hoy y con la ventana visible; "Actualizar" siempre.
- [ ] Probado en 1093 (menú contraído), 1280, 1536 y 1920.
- [ ] Sin ids en pantalla; montos, fechas y porcentajes con el formato del panel.
- [ ] Pasa el checklist de `DESIGN.md` §19.
