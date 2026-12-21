# 108 · Panel admin — Segmentos v2: listado con uso, detalle con pestañas y carga por CSV

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/segmentos.html` de este zip (ábrelo en Chrome).
> - La barra negra de arriba (tema, ventana, pantalla) es **solo del prototipo**.
> - Pantallas: **Segmentos** (listado, con el modal "Nuevo segmento") y **Detalle segmento** (con el modal "Agregar clientes").
> - Los íconos pueden verse como texto si no carga la fuente; en el panel son Material Symbols.
>
> El prototipo manda en lo visual; este documento manda en datos, reglas, textos y fases.
> El backend ya tiene todo lo de §4 (script 107 aplicado).
> Continúa el md 107 (promociones). Reemplaza las secciones 10, 11 y 12 del doc 28.

## 1. Objetivo

Un **segmento** es una lista de clientes con nombre (por ejemplo "RINTI PRIMERA COMPRA DIC") que se usa en el paso 4 de las promociones para decir a quién llega. Supervisión los arma subiendo un CSV con los códigos de cliente.

Hoy la pantalla es pobre:
- no se sabe qué segmentos se usan;
- quedan muchos vacíos o repetidos;
- no hay historial;
- subir un archivo con códigos sin ceros (`1004` en vez de `0000001004`) daba todos como "no encontrados".

Al terminar, supervisión podrá:
- ver de un vistazo **cuántos clientes** tiene cada segmento, **en qué promociones vigentes se usa**, cuándo se cargó por última vez y **quién lo creó**;
- **eliminar** los que nunca se usaron y **archivar** los demás;
- entrar al **detalle** con tres pestañas: Clientes, Promociones que lo usan e Historial de cargas;
- **crear o completar** un segmento desde un **CSV** (con o sin ceros a la izquierda) o **a mano**, revisando siempre el resultado antes de guardar;
- **exportar** los clientes a CSV y **cambiar el nombre**.

## 2. Alcance

- **Pantallas:** Segmentos (listado), detalle del segmento y modal "Nuevo segmento / Agregar clientes".
- **También usa el modal:** el botón "Crear segmento desde archivo" del **paso 4** del asistente de promociones (md 107).
- **Ruta y menú:** los de hoy (PROMOS → Segmentos). El detalle usa la ruta actual de miembros del segmento.
- **Permiso:** `segment.manage` en todo.
- **No se toca:** el resto del asistente de promociones.

**Solo CSV.** El panel **no** lee Excel. Si el usuario elige un `.xlsx` o `.xls`, se rechaza en el navegador, antes de llamar al backend (§6.3).

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar y qué revisar en claro, oscuro, 1093 y 1920;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Datos y listado** | §4, §5 (listado, filtros, aviso, menú de la fila: cambiar nombre, exportar, archivar, reactivar, eliminar) | El listado coincide con el prototipo con datos reales; las acciones del menú funcionan | `feat(segmentos): listado con uso y acciones` |
| **2 · Detalle** | §6.1 y §6.2 (cabecera, métricas y las 3 pestañas) | Clientes paginado con buscador, "Solo dados de baja" y Quitar; Promociones e Historial con datos reales | `feat(segmentos): detalle con pestañas` |
| **3 · Modal de carga** | §6.3 a §6.6 (archivo y a mano, nuevo y existente, plantilla, desde el paso 4) | Los 5 flujos de §6.3 funcionan con revisión previa | `feat(segmentos): carga por csv y a mano` |
| **4 · Estados y pulido** | §7 y §11 | Cargando, vacío y error; nada cortado en 1093; checklist completo | `feat(segmentos): estados y responsive` |

## 3. Estructura (según el prototipo)

### 3.1 Listado

Plantilla Listado (`DESIGN.md` §10). De arriba abajo:
1. **Cabecera:**
   - título "Segmentos";
   - meta "{a} activos · {r} archivados · listas de clientes para dirigir promociones";
   - botón primario **Nuevo segmento** (`add`).
2. **Aviso de vacíos** (solo si hay): `ui-alert` warning con [Ver vacíos] (§5.2).
3. **Tarjeta** con:
   - buscador, segmentado **Estado** y segmentado **Uso**;
   - debajo, la tabla.

### 3.2 Detalle

1. Enlace "← Segmentos".
2. **Cabecera:**
   - eyebrow con el código;
   - título con el nombre;
   - meta "Creado el dd/MM/yyyy por {nombre} · Activo";
   - acciones [Cambiar nombre] [Exportar] y el primario [Agregar clientes].
3. **Fila de 4 métricas:** Clientes, Activos, Dados de baja y Promociones vigentes.
4. **Tarjeta con `ui-tabs`:** Clientes · Promociones que lo usan · Historial de cargas.

### 3.3 Modal

Plantilla Modal (`DESIGN.md` §10.6–10.7): cabecera y pie fijos, y el cuerpo con scroll. Tiene **dos pasos**:
1. **Elegir:** archivo o a mano.
2. **Revisar:** solo para archivo.

## 4. Datos

### 4.1 Endpoints (`/api/segments`, permiso `segment.manage`)

| Método | Ruta | Para qué | Envía / recibe |
|---|---|---|---|
| GET | `/api/segments?includeArchived=true` | Listado (se pide **siempre con archivados** y se filtra en el panel) | → `SegmentView[]` |
| GET | `/api/segments/{id}` | **Nuevo.** Cabecera del detalle | → `SegmentView` |
| POST | `/api/segments` | Crear vacío o **a mano** | `{ name, customerIds }` → `SegmentView` (201) |
| POST | `/api/segments/preview-file` | **Nuevo.** Revisar un CSV para un segmento **nuevo** (no guarda) | multipart `file` → `ImportResult` |
| POST | `/api/segments/from-file` | **Nuevo.** Crear el segmento **y** cargar el CSV en una sola operación | multipart `name` + `file` → `CreateFromFileResult` (201) |
| PATCH | `/api/segments/{id}` | **Nuevo.** Cambiar el nombre | `{ name }` → `SegmentView` |
| DELETE | `/api/segments/{id}` | **Nuevo.** Eliminar (solo si `deletable`) | → 204 |
| POST | `/api/segments/{id}/archive` · `/activate` | Archivar / reactivar | → 204 |
| GET | `/api/segments/{id}/members` | Clientes paginados (cambia) | `q`, `inactiveOnly` (**nuevo**), `page`, `size` (≤ 200) → `PageResponse<MemberView>` |
| GET | `/api/segments/{id}/members/export` | **Nuevo.** CSV de todos los clientes | → archivo (`segmento-{codigo}.csv`) |
| POST | `/api/segments/{id}/members` | **Nuevo.** Agregar **varios** a mano (hasta 500) | `{ customerIds }` → `AddMembersResult` |
| POST / DELETE | `/api/segments/{id}/members/{customerId}` | Agregar / quitar uno | → 204 |
| POST | `/api/segments/{id}/members/import` | Revisar y aplicar un CSV en un segmento existente | multipart `file`; query `mode` (`ADD` \| `REPLACE`) y `dryRun` → `ImportResult` |
| GET | `/api/segments/{id}/promos` | **Nuevo.** Promociones que lo usan | → `SegmentPromo[]` |
| GET | `/api/segments/{id}/history` | **Nuevo.** Historial (últimas 200) | → `SegmentHistory[]` |

Notas:
- **`code` ya no se pide:** el backend lo genera (`SEG-7KQ2`). No mostrar un campo de código en ningún modal.
- **`dryRun` vale `true` por defecto** en `/members/import`. Para guardar hay que enviar `dryRun=false` explícitamente.
- **Multipart:** no fijes `Content-Type` a mano; el navegador arma el boundary.

### 4.2 DTOs (TypeScript)

```ts
export interface SegmentView {
  segmentId: number;
  code: string;                    // "SEG-7KQ2" o el código histórico
  name: string;
  active: boolean;                 // false = archivado
  memberCount: number;             // clientes (activos + dados de baja)
  createdAt: string;               // ISO
  inactiveMembers: number;         // de ellos, dados de baja
  currentPromoCount: number;       // promociones VIGENTES hoy que lo usan
  promoCount: number;              // todas las que lo usan (cualquier estado)
  lastLoadAt: string | null;       // último cambio de clientes; null = nunca
  lastLoadMethod: 'FILE' | 'MANUAL' | null;
  createdByName: string | null;    // null en segmentos anteriores al historial → "—"
  deletable: boolean;              // promoCount === 0
}

export interface MemberView {
  customerId: number;
  code: string;
  businessName: string;
  documentNumber: string | null;
  customerActive: boolean;         // false = "Dado de baja"
  source: 'MANUAL' | 'RULE_ENGINE';
  addedAt: string;
}

export interface ImportResult {
  totalRows: number;          // filas leídas (sin encabezado)
  invalidRows: number;        // no son un código (letras, más de 10 dígitos)
  duplicatesInFile: number;   // repetidos (1004 y 0000001004 son el mismo)
  matched: number;            // clientes activos encontrados
  inactive: number;           // dados de baja (no se agregan)
  notFound: number;           // no existen
  alreadyMembers: number;     // ya estaban (0 en un segmento nuevo)
  toAdd: number;              // se agregan
  toRemove: number;           // se quitan (solo REPLACE)
  applied: boolean;           // false = solo revisión
  notFoundSample: string[];   // hasta 50, ya con 10 dígitos
  invalidSample: string[];    // hasta 50, tal como vinieron
  paddedCodes: number;        // códigos que venían sin ceros y se completaron
  fileName: string | null;
}

export interface CreateFromFileResult { segment: SegmentView; result: ImportResult; }

export interface AddMembersResult {
  requested: number; added: number; alreadyMembers: number; inactive: number; notFound: number;
}

export interface SegmentPromo {
  promoId: number; code: string; name: string;
  mode: 'INCLUDE' | 'EXCLUDE';
  startDate: string | null; endDate: string | null; active: boolean;
  status: 'CURRENT' | 'SCHEDULED' | 'DRAFT' | 'EXPIRED';
  statusLabel: string;        // "Vigente" | "Programada" | "Borrador" | "Vencida"
}

export interface SegmentHistory {
  historyId: number; createdAt: string;
  method: 'CREATED' | 'FILE' | 'MANUAL';
  mode: 'ADD' | 'REPLACE' | null;  // solo FILE
  fileName: string | null;
  userName: string;
  added: number; removed: number; notFound: number; inactive: number;
  invalid: number; duplicates: number; padded: number;
}
```

### 4.3 Errores esperados

Todos se muestran con el `detail` del ProblemDetail **tal cual**. Dentro de un modal, el error va en un `ui-alert` danger **sin cerrarlo** y conservando el archivo elegido.

| Código | Cuándo | `detail` (ejemplo) |
|---|---|---|
| 409 | Eliminar un segmento en uso | "El segmento X se usa en 2 promociones: no se puede eliminar. Puedes archivarlo" |
| 409 | Crear desde archivo sin clientes activos | "El archivo no tiene clientes activos para agregar: revisa los códigos (no encontrados: 3, dados de baja: 1)" |
| 409 | Reemplazar con un archivo sin clientes activos | "El archivo no tiene clientes activos: reemplazar dejaría el segmento vacío. Revisa el archivo" |
| 409 | Cambiar clientes de un archivado | "El segmento está archivado: reactívalo para modificar sus miembros" |
| 409 | Más de 50,000 filas | "El archivo supera el máximo de 50000 filas" |
| 400 | Archivo vacío, de Excel o que no es .csv/.txt | "El archivo es de Excel: guárdalo como CSV (Archivo → Guardar como → CSV UTF-8) y vuelve a subirlo" |
| 413 / 400 | Archivo de más de 5 MB | Texto del panel: "El archivo pesa más de 5 MB. Deja solo la columna de códigos." |

## 5. Listado (Fase 1)

### 5.1 Filtros (en el panel, sin volver a pedir)

| Filtro | Control | Regla |
|---|---|---|
| Buscar | campo con `search`, placeholder "Nombre o código del segmento" | `name` o `code` contiene el texto, sin tildes ni mayúsculas |
| Estado | `ui-segmented`: **Activos** (por defecto) · Archivados · Todos | `active` |
| Uso | `ui-segmented`: **Todos** (por defecto) · En promociones vigentes · Sin usar · Vacíos | `currentPromoCount > 0` · `promoCount === 0` · `memberCount === 0` |

Los filtros se guardan en los query params, para no perderlos al volver del detalle.

### 5.2 Aviso de vacíos

- **Cuándo aparece:** si hay segmentos **activos**, con `memberCount === 0` y `deletable`.
- **Texto:** "**{n} segmentos activos están vacíos** y no se usan en ninguna promoción. Puedes eliminarlos."
- **Acción:** [Ver vacíos], que pone Estado = Activos y Uso = Vacíos.

### 5.3 Columnas

| Columna | Contenido |
|---|---|
| **Segmento** | `name` en 600; debajo, `code` en meta |
| **Clientes** (derecha, `--tnum`) | `memberCount` con separador de miles. Debajo, en meta: "{inactiveMembers} dados de baja" si es > 0. Si es 0, chip warning "Vacío" |
| **Usado en** | Si `currentPromoCount > 0`: chip con `sell` y "{n} vigente(s)". Si no, y `promoCount > 0`: meta "{promoCount} no vigente(s)". Si no: meta "Sin promociones" |
| **Última carga** | "dd/MM/yyyy · archivo" o "dd/MM/yyyy · a mano"; "—" si `lastLoadAt` es null |
| **Creado** | `createdAt` (dd/MM/yyyy); debajo, `createdByName` o "—" |
| **Estado** | `ui-status`: Activo (success) / Archivado (muted) |
| (acciones) | botón icono `more_horiz` → menú §5.4 |

- Clic en la fila (fuera del menú) abre el detalle.
- Orden: el del backend (activos primero, luego por nombre).

### 5.4 Menú de la fila (`ui-menu`)

| Opción | Ícono | Qué hace |
|---|---|---|
| Ver clientes | `visibility` | Abre el detalle |
| Cambiar nombre | `edit` | Modal chico con "Nombre" (máx. 100), prellenado, que llama a `PATCH`. Toast "Nombre actualizado." |
| Agregar clientes | `upload_file` | Modal §6.3 en modo "existente". **Oculta** si está archivado |
| Exportar clientes | `download` | `GET …/members/export` y descarga con `download.ts`. Deshabilitada si `memberCount === 0` |
| Archivar / Reactivar | `archive` / `unarchive` | Archivar pide confirmación (§10); reactivar va directo. Toast y refresco de la fila |
| Eliminar | `delete` (destructivo, al final, separado) | Solo habilitada si `deletable`. Si no, deshabilitada con `title` "Se usa en una promoción: solo se puede archivar". Confirmación (§10). Toast "Segmento eliminado." |

Después de cualquier acción se vuelve a pedir el listado y se conservan los filtros.

## 6. Detalle y carga (Fases 2 y 3)

### 6.1 Cabecera y métricas

- Datos de `GET /api/segments/{id}`.
- **Meta:**
  - "Creado el dd/MM/yyyy por {createdByName}"; sin creador: "Creado el dd/MM/yyyy";
  - luego " · Activo" o " · Archivado".
- **Métricas:**
  - Clientes = `memberCount`;
  - Activos = `memberCount − inactiveMembers`;
  - Dados de baja = `inactiveMembers`;
  - Promociones vigentes = `currentPromoCount`.
- **Si está archivado:**
  - `ui-alert` info: "Segmento archivado: reactívalo para modificar sus clientes." con [Reactivar];
  - se ocultan [Agregar clientes] y los botones Quitar.

### 6.2 Pestañas

**Clientes**
- Buscador "Buscar por código, nombre o documento" (`q`, debounce 300 ms, vuelve a la página 0).
- Interruptor **"Solo dados de baja"** (`inactiveOnly`).
- Columnas:
  - Código (`--tnum`);
  - Cliente, en 600 y con chip muted "Dado de baja" si `!customerActive`;
  - Documento ("—" si null);
  - Cómo entró ("Archivo o a mano" para `MANUAL`; "Regla" para `RULE_ENGINE`);
  - Agregado (dd/MM/yyyy);
  - [Quitar], ghost en tono danger.
- **Quitar:** confirmación corta (§10), `DELETE …/members/{customerId}`, toast, y se recargan la página y las métricas.
- Paginación con `ui-paginator` (50 por página): "1–50 de 5,267".
- **Vacío:** "Este segmento no tiene clientes" + [Agregar clientes].

**Promociones que lo usan** (`GET …/promos`)
- Columnas:
  - Promoción, en 600, con `code` en meta;
  - Vigencia ("dd/MM/yy – dd/MM/yy", o "Sin fecha de fin");
  - Cómo lo usa (chip "Incluir" o "Excluir");
  - Estado (`ui-status` con `statusLabel`; Vigente success, Programada info, Borrador neutral, Vencida muted).
- Clic en la fila abre el detalle de la promoción.
- Debajo de la tabla, nota info: "Si agregas o quitas clientes, el cambio se aplica a estas promociones desde el siguiente pedido."
- **Vacío:** ícono `sell`, "Ninguna promoción usa este segmento".

**Historial de cargas** (`GET …/history`)
- Columnas:
  - Fecha ("dd/MM/yyyy HH:mm");
  - Cómo;
  - Usuario;
  - Agregados, Quitados y No encontrados, a la derecha.
- Texto de "Cómo":

| `method` | Texto |
|---|---|
| `CREATED` | "Creado" (los números en "—") |
| `FILE` | "Archivo · {fileName} · Agregar" o "· Reemplazar"; sin nombre: "Archivo · Agregar" |
| `MANUAL` | "A mano" |

- "No encontrados" muestra "—" si no es `FILE`.
- En `FILE`, un `ui-info-tip` junto a la fila muestra el detalle: dados de baja, repetidos, inválidos y "{padded} sin ceros reconocidos".
- **Vacío** (segmentos antiguos): "Sin historial: este segmento se creó antes de que se registraran las cargas."

### 6.3 Modal "Nuevo segmento" / "Agregar clientes": los 5 flujos

| # | Desde | Título | Qué pide | Revisar | Guardar |
|---|---|---|---|---|---|
| 1 | Listado → Nuevo segmento, **archivo** | "Nuevo segmento" | Nombre + archivo | `POST /preview-file` | `POST /from-file` (`name`, `file`) |
| 2 | Listado → Nuevo segmento, **a mano** | "Nuevo segmento" | Nombre + clientes | — | `POST /api/segments` `{ name, customerIds }` |
| 3 | Detalle o menú → Agregar clientes, **archivo** | "Agregar clientes · {nombre}" | Archivo + modo | `POST …/members/import?mode=X&dryRun=true` | La misma llamada con `dryRun=false` |
| 4 | Detalle o menú → Agregar clientes, **a mano** | "Agregar clientes · {nombre}" | Clientes | — | `POST …/members` `{ customerIds }` |
| 5 | Paso 4 del asistente → "Crear segmento desde archivo" | "Nuevo segmento" | Igual que el flujo 1, **solo archivo** | `POST /preview-file` | `POST /from-file`. Al terminar, el segmento se agrega al paso 4 como **Incluir** y se recalcula el alcance |

**Paso "Elegir"** (prototipo):
- **Nombre del segmento** (solo al crear): obligatorio, máx. 100, placeholder "Ej. Bodegas sin compra de Rinti (dic)". **No hay campo de código ni de descripción.**
- **"¿Cómo agregas los clientes?"**: dos `ui-option-card`. En el flujo 5 solo se muestra Archivo.
  - **Subir archivo:** "CSV con los códigos de cliente. Para muchos clientes."
  - **Agregar a mano:** "Buscar y elegir algunos clientes."
- **Con Archivo:**
  - Zona de arrastre o clic, que acepta `.csv` y `.txt`. Texto: "Arrastra el archivo aquí o haz clic para elegirlo" y debajo ".csv · una columna con el código de cliente · desde Excel: Guardar como → CSV UTF-8".
  - Al elegir, la zona se reemplaza por la ficha del archivo (ícono `description`, nombre y tamaño) con [Cambiar archivo].
  - **Validación en el navegador**, antes de llamar:
    - extensión `.xlsx` o `.xls` → aviso danger "El archivo es de Excel: guárdalo como CSV (Archivo → Guardar como → CSV UTF-8) y vuelve a subirlo.";
    - otra extensión → "El archivo debe ser .csv o .txt.";
    - más de 5 MB → "El archivo pesa más de 5 MB. Deja solo la columna de códigos.".
  - Nota info: "El código puede venir con o sin ceros a la izquierda: 0000012301 y 12301 son el mismo cliente." y a la derecha [Descargar plantilla] (§6.5).
  - **Modo** (solo en el flujo 3), dos radios con tarjeta:
    - **Agregar** (por defecto): "Suma los clientes del archivo a los que ya tiene.";
    - **Reemplazar**: "El segmento queda solo con los del archivo."
  - Pie: [Cancelar] [**Revisar archivo**], deshabilitado sin nombre (al crear) o sin archivo.
- **Con A mano:**
  - `ui-typeahead` de clientes: el mismo de `/api/lookup/customers` que ya usa el panel; muestra código y nombre.
  - Cada elegido es un chip con ✕; no se repiten; hasta 500.
  - Pie: [Cancelar] [**Crear segmento ({n} clientes)**] o [**Agregar {n} clientes**], deshabilitado con 0.

**Paso "Revisar"** (solo archivo; subtítulo "Revisa antes de guardar. Todavía no se guardó nada."):
- Ficha del archivo: nombre, "{totalRows} filas" y [Cambiar archivo], que vuelve al paso Elegir y conserva el nombre.
- **Tarjetas de resultado:**

| Tarjeta | Campo | Tono | Cuándo |
|---|---|---|---|
| Se agregan | `toAdd` | success | siempre |
| Ya estaban | `alreadyMembers` | neutral | solo en el flujo 3 |
| Se quitan | `toRemove` | danger | solo en el flujo 3 con Reemplazar |
| Dados de baja | `inactive` | warning si es > 0 | siempre |
| No encontrados | `notFound` | danger si es > 0 | siempre |
| Repetidos | `duplicatesInFile` | warning | solo si es > 0 |
| Inválidos | `invalidRows` | warning | solo si es > 0 |

- **Avisos debajo de las tarjetas:**
  - si `paddedCodes > 0`: nota success con `check_circle`, "{paddedCodes} códigos venían sin ceros a la izquierda y se reconocieron.";
  - si `notFound > 0`: bloque "No encontrados ({notFound})" con los primeros `notFoundSample` separados por " · " y [Descargar lista], que genera en el navegador `no-encontrados.csv` con `notFoundSample`. Si `notFound > 50`, la nota dice "Se muestran los primeros 50.";
  - si `invalidRows > 0`: lo mismo con `invalidSample` y el texto "Estas filas no son un código de cliente (solo dígitos, hasta 10).";
  - en Reemplazar con `toRemove > 0`: `ui-alert` warning "Se quitarán {toRemove} clientes que hoy están en el segmento y no vienen en el archivo.";
  - siempre, nota info: "Los dados de baja y los no encontrados no se agregan. Los repetidos cuentan una vez."
- **Pie:**
  - [Cancelar] y el primario:
    - "**Crear segmento con {toAdd} clientes**" (flujos 1 y 5);
    - "**Agregar {toAdd} clientes**" (flujo 3, Agregar);
    - "**Reemplazar: +{toAdd} / −{toRemove}**" (flujo 3, Reemplazar).
  - Si `toAdd === 0 && toRemove === 0`: el primario se oculta y aparece "No hay cambios para aplicar." En los flujos 1 y 5 dice además "El archivo no tiene clientes activos."
- **El mismo `File`** se guarda en memoria entre revisar y guardar; nunca se pide elegirlo otra vez. Cambiar el archivo o el modo vuelve al paso Elegir.

**Al guardar bien:**

| Flujo | Toast | Después |
|---|---|---|
| 1 | "Segmento «{nombre}» creado con {toAdd} clientes." | Cierra y navega al detalle del segmento nuevo |
| 2 | "Segmento «{nombre}» creado con {memberCount} clientes." (si eligió alguno dado de baja: "… Los dados de baja no se agregaron.") | Cierra y navega al detalle |
| 3 | "Se agregaron {toAdd} clientes." o, en Reemplazar, "Segmento actualizado: +{toAdd} / −{toRemove}." | Cierra; recarga cabecera, métricas, pestaña Clientes e Historial |
| 4 | "Se agregaron {added} clientes." + " {alreadyMembers} ya estaban." / " {inactive} dados de baja no se agregaron." si son > 0 | Igual que el flujo 3 |
| 5 | "Segmento «{nombre}» creado y agregado a la promoción." | Cierra y vuelve al paso 4 con el segmento como **Incluir** |

**Mientras guarda:** el primario muestra "Guardando…" y no hay doble envío. **Si falla:** `ui-alert` danger con el `detail` dentro del modal, sin cerrarlo.

### 6.4 Cerrar el modal

- Con nombre, archivo o clientes elegidos, la ✕, Cancelar y `Esc` piden confirmación: "¿Cerrar sin guardar?" / "Se perderá lo que elegiste." · [Seguir] [Cerrar].
- En el paso Revisar no se guardó nada todavía: cerrar no deja rastro.

### 6.5 Plantilla

[Descargar plantilla] genera en el navegador `plantilla-segmento.csv`, sin endpoint, con `download.ts`. El contenido va en UTF-8 con BOM y `\r\n`:

```
codigo
0000012301
12302
```

Las dos filas de ejemplo muestran que se aceptan con o sin ceros.

### 6.6 Exportar

- [Exportar] (cabecera del detalle) y "Exportar clientes" (menú del listado) llaman a `GET …/members/export` como `Blob` y descargan con `download.ts`.
- El nombre del archivo sale de `Content-Disposition`; si no viene, se usa `segmento-{code}.csv`.
- Mientras descarga: "Exportando…" y el botón deshabilitado. Si falla, toast de error.
- El CSV que devuelve el backend **se puede volver a subir tal cual**.

## 7. Estados

- **Listado:**
  - cargando: 6 filas de esqueleto;
  - error: `ui-empty` error, "No se pudieron cargar los segmentos" + [Reintentar];
  - sin segmentos: ícono `groups`, "Todavía no hay segmentos" + [Nuevo segmento];
  - sin resultados por filtros: "Ningún segmento con estos filtros" + [Limpiar filtros].
- **Detalle:**
  - las métricas en esqueleto mientras carga;
  - cada pestaña con su propio cargando y error (con [Reintentar] solo de esa pestaña);
  - id inexistente (404): "Este segmento no existe o fue eliminado" + [Volver a Segmentos].
- **Modal:** el paso Revisar muestra esqueletos de las tarjetas mientras llega la revisión.

## 8. Componentes

- **Usa:** `ui-alert`, `ui-segmented`, `ui-table`, `ui-status`, `ui-chip`, `ui-menu`, `ui-tabs`, `ui-metric` (o `ui-key-value`), `ui-paginator`, `ui-option-card`, `ui-typeahead`, `ui-toggle`, `ui-modal` + `UiDialogService`, `ui-empty`, `ui-skeleton`, `ui-info-tip`, el toast de `core/ui/toast.ts` y `shared/utils/export/download.ts`.
- **Crea en `shared/ui`** (si no existen):
  - `ui-file-drop`:
    - zona de arrastre o clic con `accept`, `maxBytes` y texto de ayuda;
    - emite el `File` o un error de validación;
    - cuando tiene archivo, muestra la ficha con [Cambiar archivo];
    - accesible con teclado (Enter o espacio abren el selector).
  - `ui-result-tiles`:
    - fila de tarjetas `{ label, value, tone }`, con wrap en pantallas angostas;
    - sirve para este modal y para otras importaciones (cobertura por archivo).
- **Del módulo de segmentos:** el modal de carga (un solo componente para los 5 flujos, con un `input` de modo: `new` | `existing` | `wizard`).
- **Nombres de clase con prefijo del componente** (por ejemplo `seg-upload__tiles`). Nunca nombres genéricos como `.soon`, `.near` o `.bar` (ver md 107 §6.6).

## 9. Archivos esperados

- `features/segments/data/segments.models.ts` y `segments-api.service.ts`: todos los endpoints de §4, multipart con `FormData` y export como `Blob`.
- Página del listado, página del detalle y sus tres pestañas como componentes hijos.
- Modal de carga y modal de cambiar nombre.
- `shared/ui/file-drop/` y `shared/ui/result-tiles/`.
- Paso 4 del asistente: abrir el modal en modo `wizard` y agregar el segmento creado como Incluir.

## 10. Textos exactos

| Lugar | Texto |
|---|---|
| Meta del listado | "{a} activos · {r} archivados · listas de clientes para dirigir promociones" |
| Aviso de vacíos | "**{n} segmentos activos están vacíos** y no se usan en ninguna promoción. Puedes eliminarlos." · [Ver vacíos] |
| Confirmar archivar | "¿Archivar «{nombre}»?" / "Dejará de aparecer para promociones nuevas. Las promociones que ya lo usan no cambian. No podrás modificar sus clientes hasta reactivarlo." · [Cancelar] [Archivar] |
| Confirmar eliminar | "¿Eliminar «{nombre}»?" / "Se borrará con sus {memberCount} clientes y su historial. No se puede deshacer." · [Cancelar] [Eliminar] (danger) |
| Confirmar quitar cliente | "¿Quitar a {cliente} del segmento?" · [Cancelar] [Quitar] |
| Eliminar deshabilitado | "Se usa en una promoción: solo se puede archivar" |
| Toasts | "Nombre actualizado." · "Segmento archivado." · "Segmento reactivado." · "Segmento eliminado." · "Cliente quitado del segmento." |
| Zona de archivo | "Arrastra el archivo aquí o haz clic para elegirlo" / ".csv · una columna con el código de cliente · desde Excel: Guardar como → CSV UTF-8" |
| Nota de ceros | "El código puede venir con o sin ceros a la izquierda: 0000012301 y 12301 son el mismo cliente." |
| Ceros reconocidos | "{n} códigos venían sin ceros a la izquierda y se reconocieron." |
| Nota de revisión | "Los dados de baja y los no encontrados no se agregan. Los repetidos cuentan una vez." |
| Excel elegido | "El archivo es de Excel: guárdalo como CSV (Archivo → Guardar como → CSV UTF-8) y vuelve a subirlo." |
| Archivado (detalle) | "Segmento archivado: reactívalo para modificar sus clientes." |

## 11. Checklist de aceptación

- [ ] El listado muestra clientes, dados de baja, "Usado en", última carga, creador y estado con datos reales.
- [ ] Los filtros Estado y Uso y el buscador funcionan sin volver a pedir, y se conservan al volver del detalle.
- [ ] El aviso de vacíos aparece solo con vacíos eliminables; [Ver vacíos] los filtra.
- [ ] Eliminar está deshabilitado si `deletable` es false; con 409 muestra el `detail`.
- [ ] Cambiar nombre, exportar, archivar y reactivar funcionan desde el menú y desde el detalle.
- [ ] Detalle: métricas, 3 pestañas, buscador, "Solo dados de baja", paginación y Quitar.
- [ ] **Flujo 1** con `data_rinti_1.csv` (códigos sin ceros): la revisión muestra "5,356 códigos venían sin ceros…" y crea el segmento.
- [ ] Flujos 2, 3 (Agregar y Reemplazar), 4 y 5 según §6.3, con sus toasts y su navegación.
- [ ] Elegir un `.xlsx` se rechaza en el navegador sin llamar al backend.
- [ ] El archivo se elige una sola vez entre revisar y guardar.
- [ ] La plantilla descargada se puede subir sin errores.
- [ ] El CSV exportado se vuelve a subir y da "Ya estaban" = todos.
- [ ] Ningún campo de código ni descripción al crear.
- [ ] Cargando, vacío y error resueltos (§7).
- [ ] Probado en 1093 (menú contraído), 1280, 1536 y 1920, claro y oscuro, y en el `.exe` (subir y descargar archivos en Electron).
- [ ] Solo tokens y componentes de `shared/ui`; clases con prefijo del componente.
- [ ] Pasa el checklist de `DESIGN.md` §19.
