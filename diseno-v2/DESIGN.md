# DESIGN.md — Sistema de diseño v2 del panel HDSAPP

> Guía visual y de experiencia del panel `hds_panel` (paquete `hdsapp-frontend`) de **Hispánica Distribuciones**.
> Para agentes (Claude Code) y para quien programe o revise pantallas. Complementa a `ARCHITECTURE_PANEL.md` (estructura del código): en lo visual manda este documento; en estructura, el de arquitectura.
> **Versión 2 · 2026-12-20.** Paleta G (Índigo + Magenta + Grafito), tipografía Inter, responsive por ancho de contenido.
> Fuente de verdad de los valores: `src/styles/_tokens.scss`. Si este documento y el archivo difieren, manda el archivo y se corrige aquí.
> Referencia visual: el lienzo **"Hispánica · Opciones de paleta del panel"** (tableros *Componentes*, *Clientes* y *Reporte*, opción G). Ante una duda de cómo se ve algo, se mira ahí.

Marcas del documento:
- **(nuevo)**: componente o regla que todavía no existe en el código; se crea la primera vez que una pantalla lo necesite.
- **(a verificar)**: deducido sin leer el archivo; si el código dice otra cosa, manda el código y se corrige aquí.

---

## Índice

0. [Reglas de oro](#0-reglas-de-oro)
1. [Marca y logo](#1-marca-y-logo)
2. [Plataformas y resolución](#2-plataformas-y-resolución)
3. [Layout y scroll](#3-layout-y-scroll)
4. [Tokens](#4-tokens)
5. [Color](#5-color)
6. [Tipografía](#6-tipografía)
7. [Espaciado y densidad](#7-espaciado-y-densidad)
8. [Cómo mostrar datos](#8-cómo-mostrar-datos)
9. [Estados de una zona](#9-estados-de-una-zona)
10. [Plantillas de página](#10-plantillas-de-página)
11. [Componentes](#11-componentes)
12. [Tablas](#12-tablas)
13. [Formularios](#13-formularios)
14. [Acciones y avisos](#14-acciones-y-avisos)
15. [Movimiento](#15-movimiento)
16. [Gráficos y reportes](#16-gráficos-y-reportes)
17. [Responsive](#17-responsive)
18. [Cómo llevar una pantalla al sistema v2](#18-cómo-llevar-una-pantalla-al-sistema-v2)
19. [Checklist visual](#19-checklist-visual)
20. [Defectos visuales conocidos](#20-defectos-visuales-conocidos)

---

## 0. Reglas de oro

1. **Profesional e igual en todo el panel.** Lo mismo se ve y se comporta igual en cualquier módulo. Cada módulo adapta su contenido, nunca su estilo.
2. **Tres colores con un trabajo cada uno.** Índigo = actuar y seleccionar. Magenta = destacar. Grafito = barra superior. Los colores del logo son de la marca y los gráficos, nunca de los controles (§5).
3. **Los estados usan seis tonos**, siempre con su nombre escrito (§5.3).
4. **Funciona en 1366×768 al 125 %.** Es la pantalla más chica real. Nada se corta, nada se encima, nada desborda (§17).
5. **Nada de huecos ni alturas fijas** con espacio muerto (§7).
6. **Nunca ids internos en pantalla** (§8).
7. **Toda zona que carga datos resuelve sus cuatro estados:** cargando, error, vacío y con datos (§9).
8. **Solo tokens y solo `shared/ui`.** Ningún color, tamaño, espacio ni radio escrito a mano. Si falta un componente, se crea en `shared/ui` con la ficha de §11.
9. **Claro y oscuro valen lo mismo.** Una pantalla que se ve mal en uno no está terminada.
10. **Toda pantalla nueva o rediseñada parte de un prototipo aprobado.** El md de implementación lo adjunta; el prototipo manda en lo visual.

---

## 1. Marca y logo

### 1.1 Archivos

En `src/assets/brand/` (copiados del paquete `logo-hispanica.zip`):

| Archivo | Uso |
|---|---|
| `hispanica-logo-blanco.svg` | **Barra superior** (fondo grafito) y splash |
| `hispanica-logo-negro.svg` | Fondos claros: login claro, exportaciones a PDF, impresión |
| `hispanica-logo.svg` | Texto en `currentColor`; donde el fondo cambia con el tema |
| `hispanica-marca.svg` | Solo el símbolo: menú contraído, favicon, estados vacíos de marca |
| `icon.ico` / `icon-256.png` | Ejecutable (Electron `build/icon.ico`) e instalador |

### 1.2 Reglas

- El logo **nunca** se recolorea, se estira, se gira ni lleva sombra. Alto en la barra: 28–30 px. Área libre a su alrededor: al menos la mitad de su alto.
- Sobre grafito el logo va completo con sus colores: por eso la barra es grafito en los dos temas.
- **Franja de marca:** 3 px con `--brand-stripe`, inmediatamente debajo de la barra superior. Es el único lugar fijo donde aparecen todos los colores del logo en el panel.
- Login y splash usan `--brand-gradient` y el logo blanco.
- `productName` del ejecutable: **"Panel de Supervisión · Hispánica"**; `appId`: `pe.hispanica.panel` (hoy dice `com.tuempresa.panel`).

---

## 2. Plataformas y resolución

### 2.1 Dónde corre

| Plataforma | Cómo | Uso |
|---|---|---|
| **Escritorio Windows (.exe)** | Electron (`npm run electron`, `npm run dist`, con `--base-href ./`) | Principal: oficina y supervisión |
| Web | Navegador | Acceso desde cualquier equipo |
| PWA | Service worker en `production` | Equipos y tablets |

### 2.2 El problema real: el escalado de Windows

Windows al 125 % achica el espacio útil. Estas son las **medidas de prueba obligatorias** (ancho de la ventana en px CSS):

| Equipo | Ventana | Contenido (sin menú de 240 px) |
|---|---|---|
| Laptop 1366×768 al 125 % | **1093** | ~853 (o ~1021 con el menú contraído) |
| Laptop 1366×768 al 100 % | 1366 | ~1126 |
| Monitor 1920×1080 al 125 % | **1536** | ~1296 |
| Monitor 1920×1080 al 100 % | 1920 | ~1680 |

**Toda pantalla se revisa en 1093, 1280, 1536 y 1920**, en claro y oscuro, antes de darse por terminada. Lo que solo entra en 1920 está roto.

### 2.3 Electron

- `BrowserWindow`: `minWidth: 1024`, `minHeight: 640`; abre maximizada.
- `Ctrl +` / `Ctrl −` / `Ctrl 0` cambian el zoom y se recuerdan entre sesiones (a verificar en `electron/main.js`; si no existe, se crea).
- Todo local: fuentes con `@fontsource/inter`, iconos Material Symbols empaquetados, ningún recurso por CDN.
- Enlaces externos se abren en el navegador del sistema. Descargas con nombre útil (`pedidos-2026-12-20.xlsx`).
- Sin "recargar la página": todo error de red muestra su estado con **Reintentar**.

### 2.4 Teclado y entrada

`Enter` confirma, `Esc` cierra, `Tab` sigue el orden visual y el foco siempre se ve (`--halo-focus`). Nada solo con hover. Códigos, comprobantes y montos son seleccionables.

---

## 3. Layout y scroll

```
┌──────────────────────── barra superior 56 px · grafito ────────────────────────┐
├──────────────────────── franja de marca 3 px ──────────────────────────────────┤
│ menú 240 px │ contenido (único scroll)                                          │
│ (72 px      │   max-width: --content-max, padding --sp-8 (--sp-6 en compacto)   │
│  contraído) │                                                                   │
└─────────────┴───────────────────────────────────────────────────────────────────┘
```

- `.shell`: `height: 100dvh; overflow: hidden; display: grid; grid-template-rows: var(--topbar-h) 3px 1fr`.
- `.sidebar`: scroll propio; **se contrae a `--sidebar-w-collapsed` cuando la ventana mide menos de 1280 px**, mostrando solo iconos y `hispanica-marca.svg` arriba. El usuario puede fijarlo abierto o cerrado (se recuerda).
- `.content`: **el único que scrollea**, y declara `container-type: inline-size; container-name: content`. Todo lo responsive de las páginas se decide con `@container content (…)`, nunca con `@media` del viewport (§17).
- Una columna fija al scrollear usa `position: sticky; top: var(--sp-6)`.
- **Prohibido** `100vh` dentro de una página, alturas fijas en contenedores con datos y un segundo scroll vertical que no sea una lista acotada (`max-height`).

---

## 4. Tokens

Todos en `_tokens.scss`, con `light-dark()`. Resumen:

| Grupo | Tokens principales |
|---|---|
| Superficies | `--bg`, `--surface`, `--surface-sunk`, `--surface-raise`, `--faint`, `--scrim` |
| Tinta y bordes | `--ink`, `--ink-muted`, `--divider`, `--hairline` |
| Acción (índigo) | `--accent`, `--accent-hover`, `--accent-press`, `--accent-ink`, `--accent-wash`, `--accent-soft`, `--on-accent`, `--halo-focus` |
| Destaque (magenta) | `--highlight`, `--highlight-wash` |
| Barra y menú | `--topbar-*`, `--brand-stripe`, `--sidebar-*` |
| Marca | `--brand-magenta/orange/peach/indigo/green`, `--brand-gradient` |
| Tonos | `--tone-{neutral,info,progress,ok,warn,danger}` y su `-wash`, `--danger-solid` |
| Estados | `--status-*`, `--st-*` (apuntan a un tono) |
| Gráficos | `--chart-series-1…6`, `--chart-other`, `--chart-grid`, `--chart-axis` |
| Tipografía | `--font-sans`, `--fs-*`, `--lh-*`, `--fw-*`, `--ls-*`, `--tnum` |
| Espacio y forma | `--sp-*`, `--control-h`, `--control-sm`, `--chip-h`, `--radius-*` |
| Layout | `--topbar-h`, `--sidebar-w(-collapsed)`, `--content-max`, `--aside-w`, `--card-w-*`, `--modal-w-*` |
| Elevación y movimiento | `--shadow-card`, `--elev-menu`, `--elev-dialog`, `--dur-*`, `--ease-*` |

Los nombres de la v1 se conservan: las pantallas existentes toman la paleta nueva sin tocarse. Lo que cambia es su valor.

---

## 5. Color

### 5.1 Quién hace qué

| Color | Token | Se usa en | Nunca en |
|---|---|---|---|
| **Índigo** | `--accent` y familia | Botón principal, selección (chips, segmentado, fila elegida), foco, pestaña activa, menú activo, página actual, enlaces (`--accent-ink`), barras de un solo dato en gráficos | Avisos ni estados |
| **Magenta** | `--highlight`, `--highlight-wash` | Chip "Destacada" / "Nuevo", el KPI que pide atención (borde izquierdo de 3 px), punto de la campana, serie 2 de gráficos | Botones, selección, errores |
| **Grafito** | `--topbar-*` | Barra superior, toast, tooltip | Fondos de tarjeta |
| **Logo** | `--brand-*` | Logo, franja de marca, login, splash | Cualquier control |

### 5.2 Reglas

- **Un color nunca es el único portador de información:** todo estado lleva su nombre escrito; los avisos, su icono.
- **El acento no es un estado** y los estados no son el acento.
- **Ningún color fijo**, tampoco como respaldo de `var()`. Si falta un token, se crea en `_tokens.scss`.
- **Transparencias con `color-mix` sobre tokens**, nunca `rgba` fijo.
- **Texto de acento con `--accent-ink`**, no `--accent`.
- **Nunca texto blanco sobre un tono**; el tono va como texto o borde, o como lavado.

### 5.3 Tonos y estados de negocio

Seis tonos. Cada estado del negocio apunta a uno (en `_tokens.scss`):

| Tono | Significa | Estados que lo usan |
|---|---|---|
| `neutral` | Sin acción pendiente, histórico | Anulado, Pendiente (comprobante), Sin conciliar, Cerrado, Vencida, Apagada |
| `info` | En curso normal, informativo | Abierto, Televentas, Conciliada manual, Pendiente de visitar, Programada |
| `progress` | En movimiento | En ruta, Entregado en mostrador |
| `ok` | Correcto, terminado | Enviado a facturación, Liquidada, Entregado, Conciliada auto, Atendido, Vigente |
| `warn` | Atención, algo por resolver | Parcial, No compró, Pendiente (promoción), Sin stock, Pedidos cerrados |
| `danger` | Error, rechazo, bloqueo | Rechazado, Diferencia, negativos, errores |

Un estado se muestra con `ui-status` (§11): punto + nombre, texto en el tono, fondo en su lavado.

### 5.4 Tema claro y oscuro

Cada token trae su valor oscuro; un componente que solo usa tokens cambia de tema sin código. Además:
- Superficies por capas: `--bg` → `--surface` → `--surface-sunk` / `--surface-raise`.
- Toda tarjeta, tabla o diálogo lleva borde `--hairline` (en oscuro las sombras casi no se ven).
- Contraste mínimo 4.5:1 en texto normal y 3:1 en texto grande, iconos y bordes de controles, en los dos temas.
- Controles nativos (`select`, fecha, scroll) toman el tema por `color-scheme`; no se les fuerza color.
- Impresión y PDF siempre en claro.

---

## 6. Tipografía

**Inter** (`@fontsource/inter`, pesos 400/500/600/700) en todo el panel. DM Sans y Archivo se retiran del `package.json` cuando ninguna pantalla las use.

| Nivel | Tokens | Uso |
|---|---|---|
| Display | `--fs-display` 28 / 700 | Título de la página (`h1`). **Uno por página** |
| H1 | `--fs-h1` 22 / 700 | Título de diálogo grande o sección mayor |
| H2 | `--fs-h2` 16 / 700 | Título de tarjeta (`ui-card title`) |
| Body | `--fs-body` 14 | Texto y valores |
| Dense | `--fs-dense` 14 | Tablas, listas, formularios |
| Meta | `--fs-meta` 13 | Dato secundario, ayuda, código bajo un nombre |
| Label | `--fs-label` 12 + `--ls-label`, mayúsculas, `--ink-muted` | Etiqueta de dato, cabecera de tabla, *eyebrow* |
| Metric | `--fs-metric` 28 / 700 | KPI |

Reglas:
- **12 px es el mínimo absoluto.** Nada más chico, tampoco ayudas ni notas.
- Cifras, montos, cantidades y fechas con `font-variant-numeric: var(--tnum)`.
- No se fuerzan mayúsculas sobre datos (los nombres del ERP ya vienen en mayúsculas). Mayúsculas solo en `label`.
- Pesos: 400 texto, 500 menú, 600 énfasis y botones, 700 títulos y métricas.

---

## 7. Espaciado y densidad

| Dónde | Token |
|---|---|
| Padding de página | `--sp-8`; `--sp-6` si el contenido < 1100 px; `--sp-4` si < 720 px |
| Cabecera de página → contenido | `--sp-6` |
| Entre tarjetas o secciones | `--sp-6` |
| Padding de tarjeta | `--sp-6` (`--sp-5` en compacto) |
| Entre campos apilados | `--sp-4` |
| Entre elementos en línea | `--sp-2` / `--sp-3` |
| Celda de tabla | `--sp-3` vertical, `--sp-4` horizontal |

**Prohibido:** bloques vacíos con alto fijo, columnas vacías, `margin` sueltos para acomodar, alturas fijas en contenedores con datos, saltos de layout al cargar.

Grupos clave-valor (fichas): `display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--sp-4) var(--sp-6)`; etiqueta `label` arriba, valor abajo, `—` si falta.

---

## 8. Cómo mostrar datos

- **Nunca ids internos** (`customerId`, `productId`…), ni como respaldo (`#12`, `Producto #1881`). Respaldo: `—`.
- Se muestra el nombre y, si ayuda, el **código de negocio** (cliente, producto, vendedor, comprobante, número de pedido).
- Nunca pedir un id en un formulario: catálogos con `select` o `typeahead`.

| Dato | Formato |
|---|---|
| Monto | `S/ 1,234.50` (`formatSoles`), alineado a la derecha, `--tnum` |
| Fecha | `20/12/2026` · fecha y hora `20/12/2026 14:54` · hora `14:54`. **Nunca ISO** (`2026-12-20`) en pantalla |
| Cantidad de venta | Entero; con empaque `3 cj + 4 und` |
| Porcentaje | `12.5 %` |
| Sí / No | `Sí` / `No`, o `ui-status` si es un estado |
| Estado de catálogo | `ui-status` con su nombre, nunca el código (`OPEN`) |
| Vacío | `—` |

Fechas siempre en hora de Lima; nunca `toISOString()` para "hoy". Texto largo: una línea con elipsis y `title` (completo en el detalle).

---

## 9. Estados de una zona

| Estado | Cómo se ve | Componente |
|---|---|---|
| Cargando | Esqueleto con la forma del contenido (5 filas en tablas) | `ui-skeleton` |
| Error | Mensaje claro + **Reintentar** | `ui-empty variant="error"` |
| Vacío | Por qué no hay nada + la acción que lo resuelve, a todo el ancho de su zona | `ui-empty` |
| Con datos | El contenido | — |
| Solo lectura | Sin acciones de edición y con el motivo visible | aviso en línea |
| Sin permiso | La acción no se muestra; la página la protege el guard | — |

- Una sección secundaria que falla no rompe la página.
- El vacío **ocupa el ancho de su zona**, no una tarjeta chica a la izquierda.
- Las acciones en curso se marcan en su botón (`[loading]`), no bloqueando la pantalla.

---

## 10. Plantillas de página

Toda pantalla es una de estas plantillas. El md de implementación dice cuál.

### 10.1 Cabecera (todas)

```
[EYEBROW: módulo]                                       [secundaria] [primaria]
Título display
línea meta: dato · dato · dato
```
`ui-page-header` (nuevo). Acciones arriba a la derecha; si no caben, bajan debajo del título (wrap), nunca se encogen. Máximo tres visibles; el resto en `ui-menu` ("Más").

### 10.2 Listado (Pedidos, Clientes, Promociones, Planillas)

```
Cabecera
Fila de KPIs (opcional)                    grid auto-fit, minmax(200px, 1fr)
┌ tarjeta ────────────────────────────────────────────────────────────────┐
│ Barra de filtros (ui-filter-bar)                                         │
│ Tabla (ui-table) con scroll horizontal propio                            │
│ Paginador                                                                │
└──────────────────────────────────────────────────────────────────────────┘
```
Filtros, tabla y paginador van **dentro de la misma tarjeta**. La fila lleva al detalle; la acción de fila va al final.

### 10.3 Detalle (Pedido, Cliente, Producto, Promoción)

```
Cabecera con acciones válidas para el estado
Avisos de lo que requiere atención
Grid 1fr / var(--aside-w):   izquierda contenido · derecha resumen (sticky)
```
Bajo 1100 px de contenido el grid pasa a una columna y el resumen sube arriba del contenido.

### 10.4 Formulario de página (Nuevo pedido)

Como el detalle; a la derecha, el resumen con la acción principal. Stepper solo si hay pasos reales.

### 10.5 Reporte y dashboard

```
Cabecera + selector de período + "Actualizado hh:mm" + Actualizar
Fila de KPIs
Gráficos en grid: flex-wrap, cada uno con flex-basis mínimo 340–520 px
Tabla de detalle
```
Cada KPI dice de qué período es. Ver §16.

### 10.6 Modal

```
┌ Título · subtítulo (sobre qué)                       ✕ ┐  cabecera fija
│ aviso (si aplica)                                      │
│ campos …                                               │  cuerpo con scroll
├────────────────────────────────────────────────────────┤
│                               [Cancelar] [Principal]    │  pie fijo
└────────────────────────────────────────────────────────┘
```
- Ancho `min(var(--modal-w-md), 100% - 32px)`; **alto máximo `calc(100dvh - 48px)`**; solo el cuerpo scrollea.
- Velo `--scrim`, radio `--radius-card`, `--elev-dialog`, borde `--hairline`.
- `Esc` cierra; si hay cambios sin guardar, confirma antes.
- Los errores del backend se muestran **dentro** del modal, sin cerrarlo ni perder lo escrito.

### 10.7 Importación de archivo

Modal de dos pasos: elegir archivo (zona de arrastre + "Descargar plantilla" + reglas del archivo) → resultado de la simulación (tarjetas de conteo, muestras de errores) → confirmar.

---

## 11. Componentes

Todos en `shared/ui/`. Si una pantalla necesita algo que no está, **se crea aquí** con esta ficha; nunca una variante local. Las medidas son las del tablero *Componentes* del prototipo.

### 11.1 Inventario

| Componente | Estado | Nota |
|---|---|---|
| `uiButton` (button) | Existe → **ajustar** | Variantes y tamaños de §11.2 |
| `ui-card` | Existe | Título con `--fs-h2` |
| `ui-field`, `ui-typeahead` | Existen → **ajustar** | Alto `--control-h`, foco con halo, error en `--tone-danger` (V12) |
| `ui-checkbox`, `ui-toggle` | Existen → **ajustar** | `accent-color: var(--accent)`; interruptor 40×24 |
| `ui-tabs` | Existe → **ajustar** | Subrayado índigo de 2 px que se desliza |
| `ui-option-card` | Existe | Seleccionada: borde `--accent` + `--accent-wash` |
| `ui-status` | Existe → **ajustar** | Recibe `tone` (§5.3); punto + texto + lavado |
| `ui-badge` | Existe → **ajustar** | Contador: `--accent` sólido; destaque: `--highlight-wash` |
| `ui-table` | Existe → **ajustar** | §12 |
| `ui-empty` | Existe → **ajustar** | Ocupa el ancho de su zona; icono, título, texto, acción |
| `ui-modal` + `UiDialogService` | Existen → **ajustar** | §10.6 (alto máximo, pie fijo, velo) |
| `ui-menu`, `ui-export-menu` | Existen | `--surface-raise`, `--elev-menu`, destructivo separado al final |
| `ui-info-tip` | Existe | Tooltip grafito |
| `ui-stepper`, `ui-status-steps` | Existen | — |
| `ui-line-chart` | Existe → **ajustar** | Series de §16 |
| `ui-segmented` | **(nuevo)** | Elección excluyente de 2–4 opciones en filtros (Activos / Inactivos / Todos) |
| `ui-chip` | **(nuevo)** | Chip de filtro, uno o varios; seleccionado con ✓ + `--accent-wash` + borde `--accent` |
| `ui-filter-bar` | **(nuevo)** | Contenedor de filtros con wrap y "Limpiar" (§13.3) |
| `ui-page-header` | **(nuevo)** | §10.1 |
| `ui-metric` | **(nuevo)** | KPI: label, valor `--fs-metric`, contexto; variante `highlight` (borde magenta) |
| `ui-alert` | **(nuevo)** | Aviso en línea por tono, con icono y acción |
| `ui-skeleton` | **(nuevo)** | Bloques `--faint` con brillo suave |
| `ui-paginator` | **(nuevo)** | "1–50 de 11,383" + Anterior / páginas / Siguiente |
| `ui-key-value` | **(nuevo)** | Grid clave-valor de §7 |
| `ui-toast` | Existe en `core/ui/toast.ts` | Grafito, con acción opcional ("Deshacer") |

### 11.2 Botón

| Variante | Fondo | Texto | Uso |
|---|---|---|---|
| `primary` | `--accent` (hover `--accent-hover`, presión `--accent-press`) | `--on-accent` | **Una** por pantalla o diálogo |
| `secondary` | `--surface` + borde `--divider` | `--ink` | Alternativas, cabecera |
| `ghost` | transparente (hover `--accent-wash`) | `--accent-ink` | Terciarias, "Ver detalle", "Limpiar" |
| `danger` | `--danger-solid` | blanco | Anular, eliminar, desactivar; **siempre con confirmación** |
| `icon` | como `secondary` o `ghost` | — | Acción de fila; `aria-label` y `title` obligatorios |

- Alto `--control-h` (40), padding 0 16 px, radio `--radius-control`, texto 14/600. Tamaño `sm`: `--control-sm` (32), padding 0 12, radio `--radius-sm-control`, texto 13.
- Estados: hover, presión (baja 1 px), foco (`--halo-focus`), deshabilitado (opacidad 0.45 + motivo en `title` o texto cercano), cargando (spinner + texto "Guardando…", sin doble envío).

### 11.3 Selección

| Pieza | Aspecto |
|---|---|
| Segmentado | Contenedor `--surface-sunk` con borde, opciones `sm`; la elegida en `--surface` con sombra leve |
| Chip de filtro | Pill `sm`; elegido: ✓ + `--accent-wash` + borde `--accent` + texto `--accent-ink` |
| Pestañas | Texto `--ink-muted`; activa `--ink` con subrayado `--accent` de 2 px |
| Casilla / radio | 18 px, `accent-color: var(--accent)` |
| Interruptor | Pista 40×24, `--accent` encendido / `--divider` apagado; botón blanco 18 px |
| Fila elegida | `--accent-wash` + barra izquierda `--accent` de 3 px |

### 11.4 Estados, avisos y destaque

- `ui-status`: alto `--chip-h`, punto de 6 px + nombre, texto en el tono, fondo en su lavado.
- `ui-alert`: radio `--radius-control`, fondo lavado del tono, borde del tono al 30 %, icono + título + texto + acción a la derecha.
- Destaque: chip `--highlight-wash` con texto `--highlight` ("★ Destacada", "Nuevo").
- Contador: pill `--accent` con texto `--on-accent`, `--tnum`.

---

## 12. Tablas

`ui-table`:
- Cabecera `label` (12 px, mayúsculas, `--ink-muted`), borde inferior `--divider`, **fija** (`position: sticky`) dentro del scroll.
- Cuerpo `--fs-dense`; **un solo borde inferior por fila** (`--hairline`), `vertical-align: middle`, altura pareja; hover `--surface-sunk`.
- Primera columna: nombre en 600 + línea meta debajo (código · dato).

| Columna | Alineación | Formato |
|---|---|---|
| Texto | Izquierda | Una línea con elipsis y `title` |
| Código o documento | Izquierda | `--tnum`, sin cortar |
| Monto, cantidad | **Derecha** | `--tnum` |
| Fecha | Izquierda | `dd/MM/yyyy`, sin cortar |
| Estado | Izquierda | `ui-status` |
| Acciones | Derecha, última | Una columna con todas las acciones de la fila |

**Responsive de tablas** (§17): la tabla vive en un contenedor con `overflow-x: auto`; la primera columna queda fija al desplazarse; cada columna declara su prioridad y las de prioridad baja se ocultan cuando el contenido es angosto (`data-priority="low"` → oculta bajo 1100 px de contenido). Nunca se aplastan las columnas hasta partir palabras.

Totales en `tfoot`, en negrita, con la alineación de su columna. Nunca columnas de ids.

---

## 13. Formularios

### 13.1 Campos

- Siempre `ui-field` / `ui-typeahead`. Etiqueta visible arriba (13/600); el placeholder es un ejemplo, nunca la etiqueta.
- Opcionales: "(opcional)". Ayuda debajo en `meta`. Error debajo en `--tone-danger`, con borde y halo rojos.
- Foco: borde `--accent` + `--halo-focus`. Solo lectura: fondo `--surface-sunk`, texto `--ink-muted`.
- Catálogos: `select` (chicos) o `typeahead` (grandes). La lista sugerida: `--surface-raise`, `--elev-menu`, opción activa en `--accent-wash`.

### 13.2 Envío

Una acción principal al final (o en el resumen fijo). Deshabilitada con su motivo si el formulario no es válido. `[loading]` al guardar. **Si el backend rechaza, se conserva todo lo escrito** y el error va junto al campo o en un aviso del formulario.

### 13.3 Barra de filtros (`ui-filter-bar`)

```
[Buscar ──────────────] [Estado: segmentado] [Este mes ▾] [Vendedor ──────] Limpiar
```
- `display: flex; flex-wrap: wrap; gap: var(--sp-3); align-items: flex-end`.
- Cada filtro con `flex: <peso> 1 <mínimo>`: búsqueda `2 1 260px`, selects `1 1 170px`, typeahead `1 1 200px`, fechas `0 1 160px`, segmentado `0 0 auto`.
- Si no caben, **bajan de línea completos**; nunca se encogen por debajo de su mínimo ni se encima uno sobre otro (defecto de Recepción, V16).
- "Limpiar" (ghost) aparece solo con filtros activos.
- Todos los controles con el mismo alto (`--control-h`).

---

## 14. Acciones y avisos

| Tipo | Cuándo | Cómo |
|---|---|---|
| Toast | Resultado de una acción que ya pasó | `ToastService`; grafito, abajo a la derecha, 4 s, acción opcional |
| Aviso en línea | Condición vigente que requiere atención | `ui-alert`, arriba del contenido afectado, con su acción |
| Ayuda | Explicar sin ocupar espacio | `ui-info-tip` |
| Confirmación | Antes de algo irreversible | `UiDialogService.confirm()` con `destructive: true` |

- Solo se muestran las acciones válidas para el estado actual.
- Los textos dicen qué pasó y qué hacer, sin jerga del backend. Los errores del backend se muestran con su `detail` tal cual, sin agregarle frases.
- Después de guardar, la pantalla muestra el dato actualizado.

---

## 15. Movimiento

Corto, funcional y siempre con tokens. Nada se anima por adorno.

| Qué | Cómo | Duración |
|---|---|---|
| Hover, presión, foco de controles | `transition` de color, borde y sombra | `--dur-fast` |
| Modal, menú, desplegable | Entra: opacidad 0→1 + `translateY(8px)`→0; sale: al revés | `--dur-base` / `--ease-standard`, salida `--ease-exit` |
| Toast | Entra desde abajo; sale con fundido | `--dur-base` |
| Interruptor, subrayado de pestañas | Se desliza | `--dur-base` |
| Barras de gráficos y de avance | Crecen desde 0 al cargar | `--dur-slow` |
| Dato que cambió al refrescar | Fondo `--accent-wash` que se desvanece | 600 ms |
| Esqueleto | Brillo suave | 1.4 s en bucle |
| Cambio de ruta | View Transitions (`withViewTransitions()`), fundido | 150 ms |

- Angular 22: entradas y salidas con `animate.enter` / `animate.leave` y clases CSS; no se usa `@angular/animations`.
- `prefers-reduced-motion`: las duraciones van a 0 (ya en `_tokens.scss`) y se detienen esqueleto y spinner.

---

## 16. Gráficos y reportes

- Series en orden fijo `--chart-series-1…6`; **el color sigue a la entidad** (Quimpac siempre es la serie que le tocó en ese reporte), no a la posición. "Otros", "Semana anterior" y referencias: `--chart-other`.
- Un solo dato por barra (ranking de vendedores): `--accent`.
- Distribución por estado: los tonos de §5.3, con leyenda que repite nombre y cifra.
- Cuadrícula `--chart-grid`, ejes `--chart-axis`, textos 12 px, cifras `--tnum`.
- Barras horizontales para nombres largos (marcas, vendedores, productos). Un gráfico por pregunta; no repetir la tabla de abajo.
- **Gráfico sin datos:** `ui-empty` compacto ("Sin ventas en el período"), nunca una barra llena en S/ 0.00 ni una dona vacía.
- Cada reporte dice su período y su hora de actualización.
- Exportaciones a Excel/PDF: siempre en claro, con el logo negro y el período en el encabezado.

---

## 17. Responsive

### 17.1 Por qué se rompía

El escalado de Windows (§2.2) deja entre 850 y 1300 px de contenido, y las pantallas se armaban para 1920 al 100 %. Además, las reglas usaban el ancho de la **ventana**, que no cambia cuando el menú se abre o se contrae.

### 17.2 La regla

Las páginas responden al **ancho del contenido** con container queries sobre `.content`:

```scss
.content { container-type: inline-size; container-name: content; }

@container content (max-width: 1100px) { /* compacto */ }
@container content (max-width: 720px)  { /* una columna */ }
```

| Ancho de contenido | Qué pasa |
|---|---|
| ≥ 1100 px | Layout completo: detalle `1fr / --aside-w`, KPIs en una fila, todas las columnas |
| 720–1099 px | **Compacto:** padding `--sp-6`; detalle y formulario a una columna con el resumen arriba; columnas de prioridad baja ocultas; filtros en dos líneas |
| < 720 px | **Una columna:** padding `--sp-4`; tablas pasan a tarjetas; acciones de cabecera bajo el título |

`@media` del viewport solo para el shell: el menú se contrae bajo 1280 px de ventana.

### 17.3 Reglas por pieza

| Pieza | Regla |
|---|---|
| Grids de tarjetas y KPIs | `repeat(auto-fit, minmax(200px, 1fr))`: llenan el ancho, nunca anchos fijos |
| Filas de bloques | `flex-wrap: wrap` con `flex-basis` mínimo; nada de `grid-template-columns` con px fijos |
| Barra de filtros | §13.3 |
| Tablas | Contenedor con `overflow-x: auto`, primera columna fija, prioridades (§12) |
| Modales | Alto máximo `calc(100dvh - 48px)`, ancho `min(…, 100% - 32px)`, cuerpo con scroll |
| Cabecera de página | Acciones con wrap; el título no se encoge |
| Textos | `min-width: 0` en hijos de flex/grid para que la elipsis funcione |
| Alturas | Nunca fijas en contenedores con datos; `vh` solo en el shell (`dvh`) |

### 17.4 Cómo se prueba

Ventana en **1093, 1280, 1536 y 1920** (y el menú abierto y contraído), en claro y oscuro. En DevTools de Electron: modo responsive con esos anchos. Nada cortado, nada encimado, ningún scroll horizontal de página.

---

## 18. Cómo llevar una pantalla al sistema v2

Al tocar una pantalla, queda entera en v2:

1. Elegir su plantilla (§10) y usar `ui-page-header`.
2. Cada bloque en `ui-card`; filtros en `ui-filter-bar`; tabla en `ui-table`; KPIs en `ui-metric`.
3. Estados con `ui-status` y su tono; avisos con `ui-alert`.
4. Los cuatro estados de carga (§9).
5. Solo tokens: buscar en el CSS de la pantalla `#`, `rgb`, `px` sueltos en `font-size`/`gap`/`padding`, y reemplazarlos.
6. Responsive con `@container content` (§17).
7. Revisar en las cuatro medidas y en los dos temas.
8. Pasar el checklist (§19).

**Orden sugerido de migración:** 1) shell (barra, franja, menú, `.content`), tokens e Inter; 2) componentes base nuevos y ajustados; 3) Inicio, Pedidos, Clientes; 4) Reportes de ventas; 5) Promociones; 6) Reparto, Inventario y el resto.

---

## 19. Checklist visual

**Datos**
- [ ] ¿Ningún id interno, ni como respaldo?
- [ ] ¿Estados con `ui-status` y su tono, nunca el código crudo?
- [ ] ¿Montos, fechas (`dd/MM/yyyy`), cantidades y `—` según §8?

**Color y tipo**
- [ ] ¿Índigo solo para actuar/seleccionar, magenta solo para destacar?
- [ ] ¿Ningún color fijo ni `rgba` fijo; transparencias con `color-mix`?
- [ ] ¿Nada de texto bajo 12 px; cifras con `--tnum`; un solo título display?

**Espacio y layout**
- [ ] ¿Sin huecos, sin alturas fijas, sin doble scroll?
- [ ] ¿Vacíos a todo el ancho de su zona?
- [ ] ¿Responsive con `@container content`?

**Estados**
- [ ] ¿Cargando, error con Reintentar, vacío con acción y con datos?
- [ ] ¿Solo lectura y sin permiso resueltos?

**Acciones y formularios**
- [ ] ¿Una sola primaria; destructivas con confirmación; deshabilitadas con motivo?
- [ ] ¿Errores del backend con su `detail` tal cual, sin perder lo escrito?
- [ ] ¿Filtros con `ui-filter-bar`, mismo alto, sin encimarse?

**Temas y plataformas**
- [ ] ¿Revisada en claro y oscuro?
- [ ] ¿Revisada en 1093, 1280, 1536 y 1920, con menú abierto y contraído?
- [ ] ¿Modales con alto máximo y pie fijo?
- [ ] ¿Teclado (`Enter`, `Esc`, `Tab`) y foco visible?
- [ ] ¿Nada por CDN; funciona igual en el `.exe`?

---

## 20. Defectos visuales conocidos

Se corrigen al tocar la pantalla; al corregirse, se borra la fila.

| ID | Defecto | Dónde | Regla |
|---|---|---|---|
| V1 | Rectángulo gris sin texto en "Escala de precios" sin precios | Catálogo → producto | §9 |
| V2 | "Tipo de cliente (id)" como campo de texto | Catálogo → Agregar precio | §8, §13 |
| V3 | Activar y Desactivar a la vez | Catálogo → producto | §14 |
| V4 | Diálogo sin velo y radio 0 | `shared/ui/modal` | §10.6 |
| V5 | Respaldo con id (`#${id}`, `Producto #${productId}`) | `orders/order-detail.ts` | §8 |
| V6 | Color fijo de respaldo `var(--st-vencida, #d13b3b)` | `orders/order-detail.ts` | §5.2 |
| V7 | Avisos y esqueletos a mano (`od-alert`, `cof-skeleton`…) | `orders` y otros | §11: `ui-alert`, `ui-skeleton` |
| V8 | Títulos de sección de 15 y 16 px escritos a mano | `orders` | §6 |
| V9 | Avisos generales con `--st-no-purchase` | `orders` | §5.3: `--status-warn` |
| V11 | Dos familias de iconos (`material-icons` y Material Symbols) | Nuevo pedido, menú | Solo Material Symbols |
| V12 | Borde de error de `ui-field` con `--st-vencida` y texto con `--accent-ink` | `shared/ui/field` | §13.1 |
| V16 | Desplegable de Almacén encimado sobre el filtro ERP | Recepción de mercadería | §13.3 |
| V17 | Chips de "Mostrar" que saltan de línea solos ("Todos" abajo) | Inventario → Adelantos | §11.3: `ui-segmented` |
| V18 | Vacío en tarjeta chica a la izquierda ("AL DÍA", "No hay entregas…") | Adelantos, Recepción | §9 |
| V19 | KPIs de ancho fijo que no llenan la fila | Inicio → Pendientes de gestión | §17.3 |
| V20 | Fecha ISO "2026-12-20" en pantalla | Inicio → Pedidos del día | §8 |
| V21 | Gráfico lleno con S/ 0.00 y dona vacía | Inicio → Reparto | §16 |
| V22 | Textos de ayuda bajo 12 px | Varias pantallas | §6 |
| V23 | Filas de tabla descuadradas (bordes escalonados en las columnas de acciones) | Cartera, Promociones | §12 |
| V24 | Modal que se corta en pantallas bajas | Editar promoción | §10.6 |
| V25 | Rojo de Ajinomoto (`#c93217`) como acento y `--brand-*` naranja/rojo | `_tokens.scss` | §5: paleta G |
