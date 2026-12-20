# 101 · Panel admin — Sistema de diseño v2: tokens, Inter, logo y shell

> **Para Claude Code.** Antes de empezar lee el **`DESIGN.md` v2** que viene en este zip (reemplaza al actual) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** lienzo "Hispánica · Opciones de paleta del panel", **opción G**: tableros *Componentes*, *Clientes* y *Reporte*. En el zip, `prototipo/` trae los HTML de esos tableros como referencia de marcado (usan Google Fonts solo para el prototipo).
> El prototipo manda en lo visual; este documento manda en alcance y reglas.
> Es la **parte 1 de la migración** (`DESIGN.md` §18): base visual y shell. Los componentes de `shared/ui` y las pantallas vienen en los siguientes md. Ninguna pantalla debe romperse.

## 1. Objetivo

Cambiar la identidad del panel a la paleta G (Índigo + Magenta + Grafito) con Inter y el logo de Hispánica, y arreglar de raíz los problemas de resolución del `.exe` en laptops 1366×768 al 125 %. Al terminar, todo el panel toma los colores nuevos sin tocar cada pantalla, la barra superior es grafito con el logo y la franja de marca, el menú se contrae en ventanas chicas y el contenido responde a su propio ancho.

## 2. Alcance

- **Cambia:** `src/styles/_tokens.scss`, `styles.scss` (estilos globales), fuentes, `assets/brand/`, shell (barra superior, menú lateral, área de contenido), login y splash, `electron/main.js`, `package.json` (build de Electron), `index.html`, favicon y `manifest`.
- **No se toca:** lógica de pantallas, servicios, rutas ni guards. Los componentes de `shared/ui` solo cambian de color porque usan tokens; su rediseño viene en el md 102.

## 2.1 Ejecución por fases

Rama: **`hds_design`**. Se hace **una fase a la vez**: al terminar cada una, commit y push a `hds_design`, resumen y **esperar la confirmación de Miguel** antes de empezar la siguiente. Una fase no adelanta trabajo de otra.

| Fase | Tareas (§3) | Commit |
|---|---|---|
| **0 · Diagnóstico** | Leer repo, `DESIGN.md` v2 y `ARCHITECTURE_PANEL.md`. Reemplazar `DESIGN.md` por el v2. Informe: estructura del shell, colores fijos (archivo y línea), fuentes en uso, overrides de Material, cómo está `electron/main.js`. **No cambia código** | `docs: DESIGN.md v2` |
| **1 · Tokens e Inter** | 3.1, 3.2, 3.7 (salvo View Transitions) | `feat(design): tokens v2 e Inter` |
| **2 · Marca y barra** | 3.3, 3.4 | `feat(design): logo, barra grafito y franja de marca` |
| **3 · Menú y responsive** | 3.5, 3.6, View Transitions de 3.7 | `feat(design): menú contraíble y contenido responsive` |
| **4 · Login y Electron** | 3.8, 3.9 | `feat(design): login, splash y ventana de Electron` |

Resumen de cada fase: qué cambió (archivos), cómo probarlo, qué revisar en el `.exe` y cualquier duda o riesgo encontrado.

## 3. Tareas

### 3.1 Tokens
1. Reemplazar `src/styles/_tokens.scss` por el del zip (`src/styles/_tokens.scss`).
2. Conserva todos los nombres de la v1 (`--accent`, `--st-*`, `--status-*`, `--fs-*`, `--radius-*`, `--map-*`, `--chart-series-*`…); solo cambian valores y se agregan nuevos (`--highlight`, `--tone-*`, `--topbar-*`, `--brand-stripe`, `--sidebar-*`, `--surface-raise`, `--control-*`, `--sidebar-w-collapsed`, `--modal-w-*`, `--dur-*`, `--ease-*`…).
3. Buscar en todo `src/` tokens de la v1 que ya no existan y avisar en el resumen final; si alguno falta, agregarlo en `_tokens.scss` apuntando al equivalente v2 (no se crean colores nuevos).
4. Buscar colores fijos (`#…`, `rgb(`, `rgba(`) en los `.scss` de `shared/ui` y del shell y cambiarlos por tokens. En las pantallas de features **solo listarlos** en el resumen (se corrigen al migrar cada pantalla).

### 3.2 Tipografía
1. `npm i @fontsource/inter`; importar pesos 400, 500, 600 y 700 en `styles.scss`.
2. `--font-sans` ya apunta a Inter. Quitar los imports de DM Sans y Archivo de `styles.scss`; **no desinstalar** los paquetes todavía si algún archivo aún los usa (listarlos en el resumen).
3. En `body`: `font-family: var(--font-sans); font-size: var(--fs-body); line-height: var(--lh-body); color: var(--ink); background: var(--bg); -webkit-font-smoothing: antialiased; font-feature-settings: 'cv11', 'ss01';` (cifras más legibles de Inter).
4. Utilidad global `.tnum { font-variant-numeric: var(--tnum); }`.

### 3.3 Logo y marca
1. Copiar `recursos/brand/*` del zip a `src/assets/brand/`: `hispanica-logo.svg`, `hispanica-logo-blanco.svg`, `hispanica-logo-negro.svg`, `hispanica-marca.svg`, PNG.
2. Favicon: `hispanica-marca.svg` (con PNG de respaldo). Íconos de la PWA en `manifest.webmanifest` desde `icon-256.png` (192 y 512). `theme_color: #17161c`, `background_color: #f6f6f8`.
3. `build/icon.ico` de Electron: el `icon.ico` del zip.
4. Reglas de uso: `DESIGN.md` §1 (nunca recolorear ni estirar).

### 3.4 Barra superior
Según el tablero *Componentes* y *Clientes*:
- Alto `--topbar-h` (56 px), fondo `--topbar-bg` en **los dos temas**, texto `--topbar-ink`, secundarios `--topbar-ink-muted`, divisores `--topbar-line`.
- Izquierda: `hispanica-logo-blanco.svg`, 28 px de alto, enlazado a Inicio.
- Derecha (se mantiene lo que ya hay): chip de estado de la toma de pedidos (usa `--topbar-warn` cuando está cerrada), campana con punto `--highlight` si hay no leídas, cambio de tema, usuario con su rol.
- Botones de ícono sobre grafito: hover `color-mix(in srgb, var(--topbar-ink) 10%, transparent)`, foco con `--halo-focus`.
- **Debajo, la franja de marca**: un elemento de 3 px con `background: var(--brand-stripe)`. Es parte del shell (fila propia del grid), no un borde de la barra.

### 3.5 Menú lateral
- Ancho `--sidebar-w` (240); contraído `--sidebar-w-collapsed` (72).
- Fondo `--sidebar-bg`, borde derecho `--hairline`. Ítems: alto 40, radio `--radius-sm-control`, ícono 20 + texto 14/500 `--sidebar-ink`; hover `--sidebar-hover`; **activo** `--sidebar-active-bg` + texto `--sidebar-active-ink` + barra izquierda de 3 px `--sidebar-active-bar`. Títulos de grupo en estilo `label`.
- **Contraído:** solo íconos centrados; tooltip con el nombre al pasar el mouse; arriba `hispanica-marca.svg` de 28 px; los grupos se separan con una línea `--hairline`.
- **Se contrae solo** cuando la ventana mide menos de 1280 px. Un botón al pie del menú lo abre o contrae a mano; la elección se guarda en `localStorage` (envuelto en try/catch) y manda sobre lo automático hasta que se limpie.
- Transición de ancho con `--dur-base` y `--ease-standard`; con `prefers-reduced-motion` sin transición.

### 3.6 Área de contenido (responsive base)
```scss
.shell   { height: 100dvh; overflow: hidden; display: grid;
           grid-template-rows: var(--topbar-h) 3px 1fr;
           grid-template-columns: auto 1fr; }
.content { overflow: auto; container-type: inline-size; container-name: content;
           padding: var(--sp-8); }
.content > .page { max-width: var(--content-max); margin-inline: auto; }

@container content (max-width: 1100px) { .page { /* padding compacto */ } }
```
- El padding de `.content` baja a `--sp-6` con contenido < 1100 px y a `--sp-4` con < 720 px (con `@container`, no `@media`).
- Es el **único** scroll vertical de la página. Revisar que el shell no tenga `100vh` (usar `100dvh`) ni un segundo scroll.
- Agregar en `styles.scss` utilidades globales que las próximas pantallas usarán:
  - `.grid-auto` → `display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--sp-4);`
  - `.stack` (columna con `gap: var(--sp-6)`) y `.row-wrap` (`display:flex; flex-wrap:wrap; gap: var(--sp-3)`).
  - `* { min-width: 0 }` dentro de hijos de grid/flex del contenido (con selector acotado a `.content`), para que las elipsis funcionen.

### 3.7 Estilos globales
- Scrollbars finos con `scrollbar-color: var(--divider) transparent`.
- Selección de texto `::selection { background: var(--accent-soft); }`.
- Foco global: `:focus-visible { outline: none; box-shadow: var(--halo-focus); }` en controles que no lo resuelvan solos.
- Ajustar los overrides de Angular Material que existan para que usen `--accent`, `--surface-raise`, `--radius-*` y `--elev-menu` (menús, datepicker, tooltip grafito).
- Transición de cambio de ruta: `provideRouter(..., withViewTransitions())` con fundido de 150 ms (`::view-transition-old/new(root)`); desactivada con `prefers-reduced-motion`.

### 3.8 Login y splash
- Fondo `--brand-gradient`, logo blanco centrado (alto 40), tarjeta del formulario en `--surface` con radio `--radius-card` y `--elev-dialog`, botón principal índigo.
- Splash de arranque de Electron/`index.html` (si existe): fondo `--topbar-bg` y `hispanica-marca.svg` con un fundido suave; sin texto "Cargando…" de navegador.

### 3.9 Electron
En `electron/main.js`:
- `BrowserWindow`: `minWidth: 1024`, `minHeight: 640`, abre maximizada, `backgroundColor: '#17161c'` (evita el destello blanco), `show: false` hasta `ready-to-show`.
- Zoom: `Ctrl +`, `Ctrl −`, `Ctrl 0` (`webContents.setZoomFactor`), guardado entre sesiones (en un archivo JSON en `app.getPath('userData')`).
- Enlaces externos con `shell.openExternal`.
En `package.json` (`build`): `productName: "Panel de Supervisión · Hispánica"`, `appId: "pe.hispanica.panel"`, ícono `build/icon.ico`.

## 4. Reglas
- No cambiar la lógica ni los textos de ninguna pantalla.
- Ningún color, tamaño o espacio escrito a mano en lo que se toque: solo tokens.
- El tema sigue funcionando igual (sistema por defecto; `html.theme-light` / `html.theme-dark` lo fuerzan).
- Todo local: nada por CDN (fuentes, íconos, imágenes).

## 5. Archivos esperados
- `src/styles/_tokens.scss` (reemplazado), `src/styles.scss`
- `src/assets/brand/*`, `public/` o `src/` favicon y `manifest.webmanifest`
- Componentes del shell (layout, topbar, sidebar) y login — en su ubicación actual
- `electron/main.js`, `package.json`, `build/icon.ico`
- `app.config.ts` (`withViewTransitions`)
- `DESIGN.md` (reemplazado por el v2 del zip)

## 6. Checklist de aceptación
- [ ] Barra grafito con logo en claro y oscuro, franja de marca de 3 px debajo.
- [ ] Botones principales, pestañas, selección y menú activo en índigo en todo el panel.
- [ ] Inter en todo el panel; ningún texto en DM Sans.
- [ ] Menú se contrae solo bajo 1280 px de ventana, se abre/contrae a mano y lo recuerda.
- [ ] Probado en ventanas de 1093, 1280, 1536 y 1920: el contenido no se corta y solo hay un scroll vertical.
- [ ] El `.exe` abre maximizado, sin destello blanco, con el ícono y nombre nuevos; el zoom con `Ctrl +/−/0` se recuerda.
- [ ] Login con el degradado de marca.
- [ ] Ninguna pantalla existente se rompió (recorrer Inicio, Pedidos, Clientes, Promociones, Reparto, Inventario en claro y oscuro).
- [ ] **Resumen final** con: tokens v1 que faltaban, colores fijos encontrados en features (archivo y línea), archivos que aún usan DM Sans/Archivo.
