# 107 · Panel admin — Promociones: listado con filtros, promociones para vendedores específicos y regreso al listado al guardar

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/promociones.html` de este zip (ábrelo en Chrome).
> - La barra negra de arriba (tema, ventana, pantalla) es **solo del prototipo**.
> - Pantallas que aplican a este md: **Promociones** (listado) y **Paso 4** (asistente).
> - Los datos del prototipo son de ejemplo. La barra de vigencia del prototipo es ilustrativa; la fórmula real está en §6.4.
>
> El prototipo manda en lo visual; este documento manda en datos, reglas, textos y fases.
> El backend ya tiene todo lo de §4.
> **Segmentos** (listado, detalle y subida por archivo) va en el md siguiente (108). Aquí no se toca.

## 1. Objetivo

Supervisión tiene muchas promociones a la vez y le cuesta encontrar la que busca. Además, hoy no puede hacer una promoción solo para algunos vendedores. Este md resuelve tres cosas:

1. **Listado de promociones** más fácil de recorrer:
   - vistas rápidas con contador (Vigentes, Vencen en 7 días, Borradores, Destacadas, Vencidas, Todas);
   - filtros por marca, canal, vendedor, segmento, tipo de premio y "se repite";
   - promociones **agrupadas por marca**, con los grupos cerrados por defecto.
2. **Promociones para vendedores específicos:** en el paso 4 del asistente ("A quiénes llega") se eligen los vendedores que pueden dar la promoción. Si no se elige ninguno, llega a todos los vendedores de sus canales.
3. **Al crear o editar** con el asistente, hoy no sale ningún mensaje y la pantalla se queda en el asistente. Ahora sale un **toast de éxito** y se **vuelve al listado** con la promoción resaltada.

## 2. Alcance

- **Pantallas:**
  - Promociones (listado);
  - asistente de promoción (paso 4, el resumen del paso 5 y el cierre);
  - detalle de la promoción (solo el bloque "A quiénes llega");
  - Simular pedido (un campo nuevo).
- **Ruta y menú:** los de hoy. **Permisos:** los de hoy (`promo.create` para gestionar).
- **No se toca:**
  - las pestañas Premios pendientes, Dotaciones y Alcance;
  - los pasos 1 a 3 del asistente;
  - el modal "Editar promoción" de md 100: ya tiene su toast. Solo verifica que siga funcionando con el listado nuevo.

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar y qué revisar en claro, oscuro, 1093 y 1920;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Modelos y cierre del asistente** | §4 (modelos y servicio) y §5 | Al activar o guardar desde el asistente (crear y editar) sale el toast, vuelve al listado y la fila queda resaltada | `feat(promos): toast y regreso al listado al guardar` |
| **2 · Vistas rápidas y filtros** | §6.1, §6.2, §6.3 | Contadores reales de `/counts`; cada filtro envía su parámetro; chips de filtros activos y "Limpiar filtros" | `feat(promos): vistas rapidas y filtros del listado` |
| **3 · Tabla agrupada por marca** | §6.4, §6.5, §6.6 | Grupos cerrados por defecto que se abren solos al filtrar; columnas nuevas; "Abrir todas / Cerrar todas"; interruptor "Agrupar por marca" | `feat(promos): listado agrupado por marca` |
| **4 · Vendedores en el asistente** | §7 (paso 4, paso 5, detalle y simulación) | Elegir vendedores, guardarlos, verlos en el resumen y en el detalle, simular con vendedor | `feat(promos): promociones para vendedores especificos` |
| **5 · Estados y pulido** | §8, §11 | Cargando, vacío y error resueltos; nada cortado en 1093; checklist completo | `feat(promos): estados y responsive` |

## 3. Estructura (según el prototipo)

### 3.1 Listado

Plantilla Listado (`DESIGN.md` §10), dentro de `.page`. De arriba abajo:

1. **Pestañas de la sección:** Promociones · Premios pendientes · Dotaciones · Alcance. Quedan igual.
2. **Cabecera:**
   - título "Promociones";
   - línea meta "{total} campañas · {current} vigentes · {drafts} borradores", con los números de `/counts`;
   - a la derecha: texto secundario "Actualizado hh:mm", botón secundario **Actualizar** (`refresh`) y botón primario **Nueva promoción** (`add`).
3. **Aviso de borradores vencidos** (solo si `overdueDrafts > 0`): `ui-alert` warning, §6.1.
4. **Vistas rápidas:** una fila de botones con ícono, nombre y contador (§6.2).
5. **Tarjeta de filtros** (§6.3): buscador y 5 filtros en una grilla; debajo, los interruptores y los chips de filtros activos.
6. **Tarjeta de la tabla** (§6.4):
   - fila de resumen "N de M promociones en K marcas" con [Abrir todas] [Cerrar todas];
   - tabla agrupada;
   - pie "Mostrando N".

Separación entre bloques `--sp-5`.

### 3.2 Paso 4 del asistente

- **Dos columnas:**
  - a la izquierda, las secciones "¿Qué vendedores la pueden dar?" y "¿A qué clientes llega?";
  - a la derecha, la tarjeta fija **Alcance**.
- **Barra inferior:** [Atrás] · texto de ayuda · [Continuar].
- Con contenido < 1100 px, la tarjeta Alcance baja debajo de las secciones.

## 4. Datos

### 4.1 Endpoints

| Método | Ruta | Para qué | Parámetros |
|---|---|---|---|
| GET | `/api/promos` | Listado (cambia) | `name`, `status`, `brandId`, `channelId` (como hoy) + **nuevos:** `salespersonId`, `segmentId`, `benefitType`, `repeats`, `featured`. `page`, `size` (**hasta 500**) |
| GET | `/api/promos/counts` | **Nuevo.** Contadores de las vistas rápidas | — |
| GET | `/api/promos/eligible-salespeople` | **Nuevo.** Vendedores que se pueden elegir | `salesChannelIds` (repetido: `?salesChannelIds=1&salesChannelIds=3`); sin él = todos los canales |
| PUT | `/api/promos/{promoId}/targets` | Guardar a quiénes llega (cambia) | cuerpo `TargetsCommand` con `salespersonIds` |
| POST | `/api/promos/targets/preview` | Alcance sin guardar (cambia) | cuerpo `TargetsCommand` |
| GET | `/api/promos/{promoId}` | Detalle (cambia) | trae `salespeople` |
| POST | `/api/promos/simulate-order` | Simular (cambia) | cuerpo con `salespersonId` opcional |

**Valores de `status`:**

| Valor | Qué trae |
|---|---|
| `CURRENT` | Vigentes hoy |
| `EXPIRING` | **Nuevo.** Vigentes que vencen en 7 días o menos (incluye hoy) |
| `DRAFT` | Apagadas |
| `SCHEDULED` | Encendidas que empiezan después de hoy |
| `EXPIRED` | Encendidas cuya fecha de fin ya pasó |
| sin `status` | Todas |

**Valores de `benefitType`:** `FREE_PRODUCT` (producto gratis), `DISCOUNT_PERCENT` (% descuento), `DISCOUNT_AMOUNT` (S/ descuento). Trae las promociones que tienen **algún** premio de ese tipo.

**`salespersonId`:** trae las promociones que le llegan a ese vendedor. Eso incluye:
- las de su canal o de todos los canales;
- si la promoción eligió vendedores, solo si él está entre los elegidos.

### 4.2 DTOs (TypeScript)

```ts
// GET /api/promos → PageResponse<PromoSummary>. Campos nuevos al final.
export interface PromoSummary {
  // … campos de hoy (promoId, code, name, promoType, scopeSummary, benefitSummary, repeats,
  //   startDate, endDate, active, statusLabel, featured, salesChannelIds, salesChannelNames…)
  brandId: number | null;        // la marca de lo que hay que comprar; null si son varias o ninguna
  brandName: string | null;      // "RINTI S.A.C." | "Varias marcas" | null (sin condiciones de marca)
  customerReachText: string;     // "Todos los clientes" | "Segmento X" | "3 segmentos" | "120 clientes" | "2 segmentos + 120 clientes"
  salespersonCount: number;      // vendedores elegidos; 0 = todos los de sus canales
}

// GET /api/promos/counts
export interface PromoCounts {
  current: number;        // vigentes hoy
  expiringSoon: number;   // vigentes que vencen en expiringDays días o menos
  expiringDays: number;   // 7
  drafts: number;         // apagadas
  overdueDrafts: number;  // apagadas cuya fecha de inicio ya pasó
  featured: number;       // vigentes y destacadas
  scheduled: number;      // programadas
  expired: number;        // vencidas
  total: number;          // todas
}

// GET /api/promos/eligible-salespeople y PromoDetail.salespeople
export interface SalespersonTarget {
  userId: number;
  code: string;                    // "301"
  name: string;                    // "DAVILA MENDOZA EDWARD HERMES"
  salesChannelId: number | null;
  salesChannelName: string | null; // "Minorista"
  active: boolean;                 // en eligible-salespeople siempre true
}

// PUT /targets y POST /targets/preview
export interface TargetsCommand {
  segments: SegmentTargetCommand[];   // como hoy
  customers: CustomerTargetCommand[]; // como hoy
  salespersonIds: number[];           // NUEVO. [] = todos los vendedores de sus canales
}

// POST /targets/preview → campos nuevos al final
export interface TargetReach {
  // … reachedCustomers, fromSegments, fromDirectCustomers, excluded, openToAll (como hoy)
  salespeople: number;      // cuántos vendedores eligió
  allSalespeople: boolean;  // true = no eligió ninguno (llega a todos los de sus canales)
}

// GET /api/promos/{id} → campo nuevo
export interface PromoDetail {
  // … como hoy
  salespeople: SalespersonTarget[];  // vacío = todos los vendedores de sus canales
}

// POST /api/promos/simulate-order → campo nuevo opcional
export interface SimulateOrderCommand {
  // … como hoy
  salespersonId?: number | null;  // simular como ese vendedor
}
```

**Importante:** `PUT /targets` **reemplaza todo** lo que define a quiénes llega. Envía **siempre** las tres listas. Si no envías `salespersonIds`, se borran los vendedores elegidos.

### 4.3 Errores esperados

Todos se muestran con el `detail` del ProblemDetail **tal cual**, en un `ui-alert` danger **dentro** del paso o modal. No se pierde lo elegido.

| Código | Cuándo | Ejemplo de `detail` |
|---|---|---|
| 409 | Paso 4: un vendedor ya no está activo | "El vendedor 304 SALCEDO VASQUEZ ALEJANDRA está inactivo" |
| 409 | Paso 4: un vendedor no es del canal de la promoción | "El vendedor 316 CERVANTES MAQUITO ROSA es del canal Mayorista, que no está en la promoción" |
| 409 | Paso 4: el usuario no es vendedor | "100 SUPERVISOR no tiene el rol de vendedor" |
| 409 | Paso 3 (editar): se quita un canal que tiene vendedores elegidos | "La promoción tiene vendedores de un canal que se quita (301 DAVILA): quítelos en "A quiénes llega" antes de cambiar los canales" |
| 409 | Paso 4 en una promoción con historia | El mensaje de siempre (`editBlockReason`) |

## 5. Al guardar desde el asistente: toast y regreso al listado (Fase 1)

**Hoy:** al pulsar **Activar promoción** o **Guardar apagada** en el paso 5, la promoción se guarda, pero no aparece ningún mensaje y la pantalla se queda en el asistente.

**Ahora:** al terminar bien la llamada (crear, editar o duplicar):

1. Se muestra un **toast de éxito** (`core/ui/toast.ts`) con el texto de §10.
2. Se **navega al listado** de promociones, reemplazando la URL del asistente en el historial (`replaceUrl: true`). Así, "Atrás" del navegador no vuelve al asistente ya cerrado.
3. El listado abre en la vista donde quedó la promoción:
   - **Vigentes** si se activó y ya empezó;
   - **Todas** si se activó pero empieza después;
   - **Borradores** si se guardó apagada.

   Los filtros se limpian y el grupo de su marca se abre.
4. La fila de esa promoción se **resalta** unos 2 s (fila elegida de `DESIGN.md` §11.3, que se desvanece) y se hace scroll hasta ella si no está a la vista.
   - Pasa el id por estado de navegación (`history.state`), **no** por la URL.
   - Si el usuario recarga, no se resalta nada.

Además:
- Mientras guarda, los dos botones quedan deshabilitados y el pulsado muestra "Guardando…". No hay doble envío.
- **Si falla:** no se navega. El `detail` aparece en un `ui-alert` danger arriba de la barra del paso 5, y lo elegido se conserva.
- **"Cancelar" o la ✕ del asistente:** si hay cambios sin guardar, pide confirmación ("¿Salir sin guardar? Se perderán los cambios de este paso." · [Seguir editando] [Salir]) y vuelve al listado **sin** toast.
- **Modal "Editar promoción"** (md 100), que se abre desde el detalle: queda igual (toast y refresco). Si se abrió desde el menú "…" del listado, al guardar se cierra, sale el toast y **solo se refresca esa fila y los contadores**, sin perder filtros ni grupos abiertos.

## 6. Listado

### 6.1 Cabecera y aviso

- Los números de la línea meta salen **solo** de `/counts`, nunca de la página cargada. Así se corrige lo de "19 vigentes" contra "15" del md 98.
- **Actualizar:**
  - vuelve a pedir `/counts` y el listado con los filtros actuales, en paralelo;
  - mientras carga, el ícono gira y el botón queda deshabilitado;
  - al terminar, actualiza "Actualizado hh:mm".
- **Recarga automática** (como md 98):
  - al volver del asistente;
  - después de encender, apagar o eliminar desde "…";
  - al recuperar el foco de la ventana si pasaron más de 2 minutos.
- **Aviso** (`ui-alert` warning, solo si `overdueDrafts > 0`):
  - texto: "Hay {n} borrador(es) cuya fecha de inicio ya pasó y no se están aplicando.";
  - acción [Ver borradores], que selecciona la vista Borradores.

### 6.2 Vistas rápidas

Fila de botones (como en el prototipo), una sola activa:

| Vista | Ícono | Contador | Envía |
|---|---|---|---|
| Vigentes (**por defecto**) | `check_circle` | `current` | `status=CURRENT` |
| Vencen en 7 días | `schedule` | `expiringSoon` | `status=EXPIRING` |
| Borradores | `edit_note` | `drafts` | `status=DRAFT` |
| Destacadas | `star` | `featured` | `status=CURRENT&featured=true` |
| Vencidas | `history` | `expired` | `status=EXPIRED` |
| Todas | `apps` | `total` | sin `status` |

- La activa usa `--accent-wash`, borde `--accent` y el contador en pill `--accent`.
- "Vencen en 7 días" lleva el contador en tono warning mientras **no** está activa y su número es > 0, para que llame la atención.
- Los contadores **no** cambian con los filtros: son totales del tenant.
- Cambiar de vista vuelve a la página 1 y conserva los demás filtros.

### 6.3 Filtros

**Grilla de una fila** en escritorio (baja a dos con contenido < 1100 px):

| Filtro | Control | Opciones / fuente | Envía |
|---|---|---|---|
| Buscar | campo con ícono `search` | Placeholder "Nombre de la promoción". Debounce 300 ms | `name` |
| Marca | `ui-field` select | El catálogo de marcas de hoy + "Todas" | `brandId` |
| Canal | select | Canales de venta sin "Ninguno" + "Todos" (md 98) | `channelId` |
| Vendedor | `ui-typeahead` | `GET /api/promos/eligible-salespeople` sin canales (se pide una vez y se busca en local por código o nombre). Opción: "301 · DAVILA MENDOZA EDWARD HERMES" + chip de canal | `salespersonId` |
| Segmento | `ui-typeahead` | El mismo buscador de segmentos del paso 4 | `segmentId` |
| Tipo de premio | select | Todos · Producto gratis · % descuento · S/ descuento | `benefitType` |

**Debajo de la grilla, a la izquierda:**
- interruptor **"Solo las que se repiten"**, que envía `repeats=true` (apagado = sin filtro);
- interruptor **"Agrupar por marca"**: encendido por defecto, no se envía, §6.4.

**A la derecha:**
- un **chip por filtro activo**, con su texto y ✕ (por ejemplo "Marca: RINTI S.A.C.", "Vendedor: 301 DAVILA MENDOZA", "Premio: Producto gratis", "Se repite");
- [Limpiar filtros], que quita todos los filtros, pero **no** la vista ni el agrupar.

**Reglas:**
- Un solo `computed` arma los parámetros desde los signals de vista y filtros. La carga usa `switchMap`, que cancela la petición anterior.
- Cualquier cambio vuelve a la página 1.
- Los filtros y la vista se guardan en los query params de la URL. Así, al volver del detalle se recuperan.

### 6.4 Tabla agrupada por marca

**Carga:** el agrupado se hace en el panel. Por eso se piden **todas** las filas de la vista: `page=0&size=500`.
- Si `totalElements > 500`, arriba de la tabla va un `ui-alert` info: "Hay más de 500 promociones con estos filtros: se muestran las primeras 500. Usa los filtros para acotar."
- Sin agrupar, se usa la paginación normal (`size=50`) con `ui-paginator`.

**Grupos:**
- Clave: `brandName`. `null` va a **"Sin marca"** ("Varias marcas" ya viene como texto).
- Orden: alfabético, con "Varias marcas" y luego "Sin marca" al final. Dentro del grupo, el orden que trae el backend.
- **Fila de grupo** (toda la fila es el botón, `aria-expanded`):
  - ícono `expand_more`, que rota cerrado;
  - nombre de la marca en 600;
  - pills: "{n} promociones", "{k} vencen esta semana" (warning, solo si k > 0) y "{d} destacadas" (solo si d > 0).
- **Cerrados por defecto.**
- **Se abren todos solos** cuando hay algún filtro activo (buscar, marca, canal, vendedor, segmento, premio o se repite). Al quitar los filtros, vuelven al estado manual que tenían.
- [Abrir todas] / [Cerrar todas] en la fila de resumen. Solo se ven con el agrupar encendido.
- Los grupos abiertos se recuerdan mientras la pantalla está viva; no hace falta guardarlos.

**Resumen arriba de la tabla:** "**{n}** de {contador de la vista} promociones en **{k}** marcas". Sin agrupar: "**{n}** de {m} promociones".

### 6.5 Columnas

`table-layout: fixed`, un solo borde por fila y una sola columna de acciones (reglas de md 98 §3.5).

| Columna | Contenido |
|---|---|
| **Promoción** (flexible) | Nombre en 600 + chip "★ Destacada" (`--highlight-wash`) si `featured`. Debajo, en meta: `promoTypeName`; **sin agrupar**, antepone la marca: "RINTI S.A.C. · Por tramos" |
| **Qué debe comprar** (flexible) | `scopeSummary` |
| **Qué gana** | `benefitSummary` en chip + chip "SE REPITE" si `repeats` |
| **Vigencia** | "dd/MM/yy – dd/MM/yy", texto de días y barra fina (§6.6) |
| **Canal y alcance** | Chips de canal (md 98) y, debajo, **un** chip de alcance: ícono `badge` + "{n} vendedor(es)" si `salespersonCount > 0`; si no, `customerReachText` (con ícono `groups` cuando empieza con "Segmento" o dice "segmentos") |
| **Estado** | `ui-status`: Vigente (success), Borrador (neutral), Programada (info), Vencida (muted). Desde `statusLabel` como hoy |
| (acciones) | [Editar] ghost `sm` + [⋯] (menú de hoy) |

- Clic en la fila (fuera de los botones) abre el detalle, como hoy.
- Con contenido < 1100 px, "Qué debe comprar" pasa a prioridad baja y se oculta (`DESIGN.md` §12).

### 6.6 Vigencia: texto y barra

Con `hoy` en America/Lima:

| Caso | Texto | Barra |
|---|---|---|
| Vigente, faltan `d` días (`d = endDate − hoy`) | "Vence en d días" / "Vence en 1 día" / "Vence hoy" (d = 0) | Avance `(hoy − startDate) / (endDate − startDate)` entre 0 y 100 %, mínimo 6 % para que se vea |
| Vigente con `d ≤ 7` | Igual, en `--tone-warning` | Relleno warning |
| Sin `endDate` | "Sin fecha de fin" | Sin barra |
| Programada o borrador con inicio futuro | "Empieza en d días" (`d = startDate − hoy`) | Barra vacía |
| Vencida | "Venció el dd/MM/yyyy" | Sin barra |

- La barra mide 4 px de alto y ocupa el ancho del texto de fechas, con fondo `--faint` y relleno `--accent` (o warning).
- **Nombres de clase propios del componente** (por ejemplo `promo-validity__bar`, `promo-validity--near`). En el prototipo, la clase `.soon` chocó con una del sistema de diseño y la barra salió gigante: nunca uses nombres genéricos como `.soon`, `.near` o `.bar` sin prefijo.

## 7. Vendedores (Fase 4)

### 7.1 Regla de negocio (para los textos)

- Una promoción puede ser **solo para algunos vendedores**. La reciben únicamente los pedidos de esos vendedores.
- Solo se eligen vendedores **activos** de los **canales de la promoción** (paso 1). Si la promoción es para todos los canales, se puede elegir cualquier vendedor.
- Si no se elige ninguno, llega a **todos los vendedores de sus canales**, también a los que entren después.
- **Mostrador:** aplica si la venta se le da a uno de los vendedores elegidos. Si la venta queda a nombre del supervisor, no aplica.

### 7.2 Paso 4: sección "¿Qué vendedores la pueden dar?"

Va **antes** de la sección de clientes (como en el prototipo).

**Contenido:**
- Título con ícono `badge`.
- Subtítulo:
  - "Canal de la promoción: **Minorista · Zona de Viaje**. Solo se pueden elegir vendedores de esos canales.";
  - para todos los canales: "La promoción es para todos los canales: puedes elegir cualquier vendedor."
- Dos `ui-option-card` excluyentes:
  - **"Todos los vendedores del canal"**: "{n} vendedores hoy. Los que entren al canal después también la tendrán." (por defecto);
  - **"Solo algunos vendedores"**: "La promoción se aplica solo en los pedidos de los vendedores elegidos."

**Con "Solo algunos":**
- buscador local "Buscar por código o nombre" (sin tildes, sin mayúsculas);
- fila "**{k}** elegidos de {n}" con [Elegir todos] y [Quitar todos] (ghost `sm`; actúan sobre la lista filtrada);
- lista con scroll propio (alto máximo de unas 8 filas), cada fila con casilla, código (`--tnum`), nombre y chip de canal;
- al final, si hay vendedores de otros canales, una fila deshabilitada: "{m} vendedores de otros canales ({nombres}) no se pueden elegir". Para obtener *m*, se pide una vez la lista sin canales y se resta;
- si k = 0, `ui-alert` warning: "Elige al menos un vendedor, o cambia a "Todos los vendedores del canal"." y [Continuar] queda deshabilitado;
- nota info con ícono `storefront`: "En mostrador se aplica si la venta se le da a uno de estos vendedores. Una venta a nombre del supervisor no la recibe."

**Datos:**
- La lista sale de `GET /api/promos/eligible-salespeople?salesChannelIds=…`, con los canales del paso 1 (vacío = sin parámetro). Se vuelve a pedir si cambian los canales.
- Al **editar o duplicar**, se precarga desde `PromoDetail.salespeople`:
  - si la lista trae vendedores, la opción es "Solo algunos" con esos marcados;
  - si alguno ya no está en la lista de elegibles (inactivo o de otro canal), **se desmarca solo** y sale un `ui-alert` info: "{nombres} ya no se pueden elegir (inactivos o de otro canal) y se quitaron."
- Si en el paso 1 se cambian los canales y algún vendedor marcado queda fuera, también se desmarca solo, con el mismo aviso.

**Tarjeta Alcance (derecha):**
- número grande de clientes (como hoy);
- filas "Vendedores" ("Todos ({n})" o "{k}"), "Canales" y "Segmentos";
- con "Solo algunos", los primeros 6 elegidos como chips con ✕ ("301 DAVILA") y "+N";
- nota "Se recalcula al agregar o quitar.";
- el preview (`POST /targets/preview`) se llama con debounce de 400 ms al cambiar vendedores, segmentos o clientes.

**Continuar:** `PUT /targets` con `segments`, `customers` y `salespersonIds`:
- `[]` si "Todos";
- los ids marcados si "Solo algunos".

Si da 409, se muestra el `detail` en la sección (§4.3) y no se avanza.

### 7.3 Paso 5 (Resumen)

En el bloque "A quiénes llega", una línea nueva:
- "Vendedores: todos los del canal"; o
- "Vendedores: 301 DAVILA, 303 PACO, 307 ZEVALLOS". Si son más de 5: "… y {n} más", con la lista completa en un `ui-info-tip`.

### 7.4 Detalle de la promoción

En "A quiénes llega", **antes** de segmentos y clientes:
- si `salespeople` está vacío: "Vendedores: todos los de sus canales";
- si no: la lista "código · nombre · chip de canal". A los inactivos se les agrega `ui-status` muted "Inactivo", porque ya no reciben pedidos.

### 7.5 Simular pedido

- Campo nuevo **"Vendedor (opcional)"** (`ui-typeahead`, misma fuente que el filtro de §6.3), junto al canal. Envía `salespersonId`.
- Ayuda: "Para probar una promoción de vendedores específicos, elige uno de ellos."
- Al elegir un vendedor, el **canal** se completa con el suyo (se puede cambiar).
- Si la promoción en prueba no le llega al vendedor, el backend responde en `notEligibleReason`: "La promoción es solo para algunos vendedores (301 DAVILA, …): simula eligiendo a uno de ellos como vendedor". Se muestra tal cual, como los demás motivos.
- Al venir desde el asistente (paso 5 → Simular pedido) con una promoción que tiene vendedores, el campo se precarga con el primero.

## 8. Estados

- **Cargando:**
  - vistas rápidas con contador en esqueleto;
  - tabla con 6 filas de esqueleto (con grupos: 4 filas de grupo).
- **Vacío por filtros:** dentro de la tabla, ícono `filter_alt_off`, "**Ninguna promoción con estos filtros**" y [Limpiar filtros].
- **Vacío de la vista sin filtros:**
  - Vigentes: "No hay promociones vigentes hoy" + [Nueva promoción];
  - Vencen en 7 días: "Ninguna promoción vence esta semana";
  - Borradores: "No hay borradores".
- **Error del listado:** `ui-empty` error, "No se pudo cargar las promociones" + [Reintentar].
- **Error de `/counts`:** los contadores muestran "—" y el listado sigue funcionando.
- **Paso 4:**
  - lista de vendedores cargando con 5 filas de esqueleto;
  - error con [Reintentar] dentro de la sección;
  - vacía: "No hay vendedores activos en estos canales." En ese caso solo se puede elegir "Todos".

## 9. Componentes

- **Usa:** `ui-tabs`, `ui-alert`, `ui-field`, `ui-typeahead`, `ui-toggle`, `ui-chip`, `ui-filter-bar`, `ui-table`, `ui-status`, `ui-option-card`, `ui-empty`, `ui-skeleton`, `ui-paginator`, `ui-info-tip`, `ui-menu`, toast de `core/ui/toast.ts`, `UiDialogService.confirm()`.
- **Crea en `shared/ui`** (si no existen):
  - `ui-quick-views`:
    - fila de vistas excluyentes con ícono, texto y contador;
    - entradas `views: { value, label, icon, count, tone? }[]` y modelo con signal;
    - navegable con flechas, `role="tablist"`;
    - el contador acepta `null` y muestra "—".
  - `ui-progress-line`: barra fina con `value` (0–100) y `tone` (accent | warning).
- **Del módulo de promociones** (no en `shared/ui`):
  - fila de grupo de marca;
  - celda de vigencia (texto + `ui-progress-line`);
  - selector de vendedores del paso 4.

## 10. Textos exactos

| Lugar | Texto |
|---|---|
| Toast: crear y activar | "Promoción «{nombre}» creada y activada." |
| Toast: crear apagada | "Promoción «{nombre}» guardada apagada. Puedes activarla desde Borradores." |
| Toast: editar y activar | "Cambios guardados. «{nombre}» está activa." |
| Toast: editar apagada | "Cambios guardados en «{nombre}». Sigue apagada." |
| Toast: duplicar | Los mismos de crear |
| Confirmar salir del asistente | "¿Salir sin guardar?" / "Se perderán los cambios de este paso." · [Seguir editando] [Salir] |
| Aviso de borradores | "Hay {n} borrador(es) cuya fecha de inicio ya pasó y no se están aplicando." · [Ver borradores] |
| Buscar | Placeholder "Nombre de la promoción" |
| Interruptores | "Solo las que se repiten" · "Agrupar por marca" |
| Botones de grupos | "Abrir todas" · "Cerrar todas" |
| Más de 500 | "Hay más de 500 promociones con estos filtros: se muestran las primeras 500. Usa los filtros para acotar." |
| Paso 4: opción 1 | "Todos los vendedores del canal" / "{n} vendedores hoy. Los que entren al canal después también la tendrán." |
| Paso 4: opción 2 | "Solo algunos vendedores" / "La promoción se aplica solo en los pedidos de los vendedores elegidos." |
| Paso 4: sin elegidos | "Elige al menos un vendedor, o cambia a "Todos los vendedores del canal"." |
| Paso 4: mostrador | "En mostrador se aplica si la venta se le da a uno de estos vendedores. Una venta a nombre del supervisor no la recibe." |
| Paso 4: otros canales | "{m} vendedores de otros canales ({nombres}) no se pueden elegir" |
| Paso 4: quitados | "{nombres} ya no se pueden elegir (inactivos o de otro canal) y se quitaron." |
| Detalle | "Vendedores: todos los de sus canales" |
| Simular: ayuda | "Para probar una promoción de vendedores específicos, elige uno de ellos." |

## 11. Archivos esperados

- `features/promos/data/promos.models.ts`: `PromoSummary`, `PromoCounts`, `SalespersonTarget`, `TargetsCommand`, `TargetReach`, `PromoDetail` y `SimulateOrderCommand` actualizados.
- `features/promos/data/promos-api.service.ts` (o el servicio actual): `counts()`, `eligibleSalespeople(channelIds)` y `list(filter)` con los parámetros nuevos.
- Página del listado: vistas, filtros, tabla agrupada y celda de vigencia.
- Asistente:
  - paso 4 con el selector de vendedores;
  - paso 5 con el resumen, el cierre con toast y la navegación.
- Detalle de la promoción: bloque "A quiénes llega".
- Simular pedido: campo Vendedor.
- `shared/ui/quick-views/` y `shared/ui/progress-line/`.

## 12. Checklist de aceptación

- [ ] **Crear** y activar desde el asistente → toast, vuelve al listado en Vigentes, grupo abierto y fila resaltada.
- [ ] **Crear** apagada → toast y listado en Borradores con la fila resaltada.
- [ ] **Editar** con el asistente → toast de cambios y regreso al listado; "Atrás" del navegador no vuelve al asistente.
- [ ] Error al guardar → no navega, muestra el `detail` y conserva lo elegido.
- [ ] Contadores de las vistas iguales a los de la línea meta (los dos de `/counts`).
- [ ] Cada vista envía su `status` (Destacadas = `CURRENT` + `featured=true`).
- [ ] Cada filtro envía su parámetro; los chips activos se quitan uno a uno; "Limpiar filtros" no cambia la vista.
- [ ] Filtros y vista se conservan al ir al detalle y volver (query params).
- [ ] Grupos cerrados al entrar; se abren solos al filtrar; "Abrir/Cerrar todas" funciona; sin agrupar hay paginación.
- [ ] Vigencia: "Vence hoy", "Vence en 1 día", warning con ≤ 7 días, "Sin fecha de fin", "Empieza en", "Venció el".
- [ ] La barra de vigencia mide 4 px en todas las filas (sin choque de clases).
- [ ] Chip de alcance: "3 vendedores" cuando hay vendedores; si no, `customerReachText`.
- [ ] Paso 4: solo vendedores de los canales de la promoción; "Todos" envía `[]`; "Solo algunos" exige al menos uno.
- [ ] Editar una promoción con vendedores precarga los elegidos; un vendedor inactivo se quita con aviso.
- [ ] Cambiar canales en el paso 1 quita los vendedores que quedan fuera, con aviso.
- [ ] `PUT /targets` siempre envía `segments`, `customers` y `salespersonIds`.
- [ ] Resumen y detalle muestran los vendedores.
- [ ] Simular con un vendedor elegido gana la promoción; con otro muestra el motivo del backend.
- [ ] Cargando, vacío y error resueltos (§8).
- [ ] Probado en 1093 (menú contraído), 1280, 1536 y 1920, claro y oscuro, y en el `.exe`.
- [ ] Solo tokens y componentes de `shared/ui`; clases con prefijo del componente.
- [ ] Pasa el checklist de `DESIGN.md` §19.
