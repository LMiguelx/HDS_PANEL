# 102 · Panel admin — Login y splash "La ruta del día"

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/login-splash.html` de este zip (ábrelo en Chrome). La barra negra de arriba (tema, ventana, estado, movimiento, "Ver splash otra vez") es **solo del prototipo**; no va al panel.
> El prototipo manda en lo visual (medidas, colores, tiempos, textos); este documento manda en alcance, reglas y fases.
> Es **solo diseño de panel**: no cambia el backend ni el contrato del login.

## 1. Objetivo

Que al abrir el panel se sienta una herramienta profesional de Hispánica: un splash que arma el logo mientras carga y un login dividido. A la izquierda, un mapa con una ruta de reparto que se dibuja sola (almacén → bodegas entregadas) y la frase de marca. A la derecha, un formulario limpio con la empresa ya puesta. También se quita la barra de menú de Electron.

## 2. Alcance

- **Cambia:**
  - splash de arranque (`index.html`);
  - pantalla de login (layout, formulario, panel de marca);
  - `electron/main.js` (barra de menú y título);
  - versión visible en el pie del login.
- **No se toca:**
  - el servicio de autenticación, el endpoint, lo que se envía al iniciar sesión, los guards y el manejo de sesión;
  - el login sigue enviando el RUC, el usuario y la contraseña igual que hoy.
- **Roles:** todos (pantalla pública).

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar, qué revisar en el `.exe`;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Splash y ventana** | §3.1 splash, §3.5 Electron | Al abrir el `.exe` se ve el grafito con el logo armándose y la barra de carga, y luego el login o Inicio, sin destello blanco. No hay barra File/Edit/View. La ventana dice "Panel de Supervisión · Hispánica". El zoom con `Ctrl +/−/0` sigue funcionando | `feat(login): splash animado y ventana sin menú` |
| **2 · Formulario** | §3.2 layout de dos columnas (izquierda vacía con su fondo), §3.3 formulario, §3.6 versión | Lado derecho igual al prototipo en claro y oscuro, con empresa fija, Cambiar/Usar Hispánica, recordar usuario, estados ingresando y error | `feat(login): formulario v2 con empresa fija y recordar usuario` |
| **3 · Panel de marca** | §3.4 mapa animado, textos y chips, §3.7 responsive | Ruta, camión y entregas animadas como en el prototipo; quieto con movimiento reducido; se pausa con la ventana oculta; bajo 900 px solo queda el formulario en tarjeta | `feat(login): panel de marca con ruta animada` |
| **4 · Pulido** | §3.8 entradas y transición a Inicio, checklist §6 | Entradas escalonadas, transición suave al entrar, checklist completo en 1093/1280/1536/1920 | `feat(login): pulido de animaciones y transición` |

## 3. Detalle

### 3.1 Splash (Fase 1)

- **Dónde:** dentro de `index.html`, con HTML y CSS **inline** (sin depender de Angular), para que se vea desde el primer instante. Ocupa toda la ventana, fondo `#17161c` (igual que el `backgroundColor` de Electron).
- **Contenido** (centrado, columna, separación 22 px):
  1. La marca (`recursos/splash-marca.svg`, 88×88), con sus tres piezas animadas:

     | Pieza | Desde | Retraso | Duración |
     |---|---|---|---|
     | Izquierda (magenta) | `translate(-34px,-26px) rotate(-14deg)` | 0 ms | 620 ms |
     | Derecha (índigo/verde) | `translate(34px,26px) rotate(14deg)` | 140 ms | 620 ms |
     | Banda (naranja) | `scale(.2) rotate(-30deg)` | 300 ms | 560 ms |

     Todas parten con opacidad 0, usan `cubic-bezier(.2,0,0,1)` y tienen el origen en el centro de la marca.
  2. Una barra de 140×3 px, fondo `#2b2933`, que se llena de izquierda a derecha con el degradado del logo (`--brand-stripe`): retraso 720 ms, duración 700 ms.
  3. El texto "PANEL DE SUPERVISIÓN": 12 px, mayúsculas, espaciado .08em, `#8e8a9c`. Aparece a los 700 ms.
- **Cuándo se va:** cuando Angular terminó de arrancar y la primera ruta está lista, pero **nunca antes de 1.2 s** (para que el logo termine de armarse) y sin esperas artificiales después. Sale con un fundido de 320 ms y se **elimina del DOM**.
- **A dónde va:** si hay sesión válida, a Inicio; si no, al login. El splash no decide nada; solo se oculta.
- **Movimiento reducido** (`prefers-reduced-motion`): sin animaciones. Marca y barra completas, quieto, mismo tiempo mínimo.
- Respaldo: si por algún motivo Angular no marca "listo" en 8 s, el splash se oculta igual.

### 3.2 Layout del login (Fase 2)

- Grid de dos columnas a pantalla completa (sin barra superior ni menú del panel):
  - **más de 1200 px:** `minmax(0, 1.45fr) minmax(400px, 1fr)`;
  - **de 900 a 1200 px:** `minmax(0, 1fr) minmax(380px, 440px)`.
- **Izquierda (panel de marca):** fondo `--bp-bg` (ver §3.4). En la Fase 2 va vacía, solo con su fondo.
- **Derecha:** fondo `--surface`, borde izquierdo `--hairline`. Contenido centrado vertical, ancho máximo 400 px, padding 48 / 32. Pie fijo abajo (§3.6).
- El responsive se hace con `@container` sobre el contenedor del login (no `@media`).

### 3.3 Formulario (Fase 2)

En orden, con textos exactos:

1. **Título:** "Inicia sesión" (24/700). **Subtítulo:** "Ingresa con tu usuario del panel." (`--ink-muted`), margen inferior 28.
2. **Aviso de error** (`ui-alert` danger; si aún no existe, con el mismo aspecto del prototipo). Solo cuando falla el login.
   - Título "No pudimos iniciar sesión" + el mensaje que devuelve el backend tal cual.
   - Si no hay respuesta del servidor: "No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo."
   - Al fallar, se marca en rojo el campo contraseña, **se conserva lo escrito** y el foco va a la contraseña.
3. **Empresa** (bloque `--surface-sunk`, borde `--hairline`, radio `--radius-control`, padding 12/12/12/14):
   - a la izquierda, un cuadrito 36×36 con la marca;
   - "Hispánica Distribuciones" (600) y debajo "RUC 20498441662" (13, `--ink-muted`, cifras tabulares);
   - botón ghost "Cambiar" a la derecha.
   - **Cambiar** oculta el bloque y muestra el campo **"RUC de la empresa"** (ícono de edificio, 11 dígitos, solo números, placeholder "11 dígitos"), con el foco en él. A la derecha de la etiqueta va el ghost "Usar Hispánica", que vuelve al bloque fijo.
   - El RUC de Hispánica (`20498441662`) es una constante del módulo de login, no un texto suelto en el HTML.
4. **Usuario:** ícono de persona, `autocomplete="username"`, placeholder "Ej. mrojas".
5. **Contraseña:** ícono de candado, botón de ojo para mostrar/ocultar (`aria-label` "Mostrar contraseña" / "Ocultar contraseña"), `autocomplete="current-password"`.
6. **Recordar usuario** (casilla).
   - Si está marcada, al iniciar sesión **con éxito** se guarda en `localStorage` (try/catch) el usuario y, si se cambió, el RUC usado.
   - La próxima vez se precargan y el foco va a la contraseña.
   - Si se desmarca y se inicia sesión, se borra lo guardado.
   - **Nunca se guarda la contraseña.**
7. **Botón** "Iniciar sesión": alto 44, ancho completo, primario índigo.
   - Mientras se envía: spinner + "Ingresando…", deshabilitado, sin doble envío.
   - `Enter` en cualquier campo envía.
- Validación antes de enviar: usuario y contraseña obligatorios ("Ingresa tu usuario", "Ingresa tu contraseña") debajo del campo. Si se está cambiando el RUC: 11 dígitos ("El RUC debe tener 11 dígitos").
- Campos de 40 px, radio `--radius-control`, foco con borde `--accent` + `--halo-focus`, ícono a 12 px a la izquierda.

### 3.4 Panel de marca (Fase 3)

- **Mapa:** `recursos/login-mapa.svg` es el SVG exacto del prototipo: costa, manzanas, calles, avenidas, bodegas grises, ruta base punteada, ruta, almacén, 6 entregas y camión.
  - Va en un componente propio del login (por ejemplo `login-route-map`), con `preserveAspectRatio="xMidYMin slice"` cubriendo todo el panel.
  - Los colores salen de tokens del login (`--bp-*`), no fijos en el SVG.
  - Excepciones fijas de la marca: degradado de la ruta `#E2207D → #EB6F2B → #FBC57F`, almacén `#3B3170`, entregado `#4FA052`.
- **Tokens del panel de marca:** valores en el `<style>` del prototipo (bloques `[data-theme=light]` y `[data-theme=dark]`, variables `--bp-*`). Se agregan a `_tokens.scss` con `light-dark()` en una sección "Login".
- **Animación**, ciclo de 12 s en bucle:

  | Tramo del ciclo | Qué pasa |
  |---|---|
  | 0 – 58 % | La ruta se dibuja (`stroke-dashoffset` 1000 → 0, `pathLength=1000`) y el camión la recorre al mismo ritmo |
  | Al pasar por cada bodega | Aparece el ✓ verde (escala .4 → 1.25 → 1) y un anillo que se expande y desvanece |
  | 58 – 85 % | Todo queda completo |
  | 85 – 95 % | Ruta, entregas y camión se desvanecen |
  | 95 – 100 % | Reinicia |

  - Las posiciones de las entregas están a 14 %, 30 %, 47 %, 62 %, 80 % y 100 % del largo de la ruta (los keyframes exactos están en el prototipo).
  - El camión se mueve con `getPointAtLength` en `requestAnimationFrame`, o con CSS `offset-path` si funciona en Electron; el resultado debe ser el mismo.
  - **Rendimiento:** solo `transform`, `opacity` y `stroke-dashoffset`. La animación **se pausa** si la ventana está oculta o minimizada, o si el usuario salió del login, y se detiene al destruir el componente.
  - **Movimiento reducido:** ruta completa, todas las entregas con ✓, camión al final, sin animación.
- **Encima del mapa:**
  - arriba a la izquierda (40/48 px), el logo `hispanica-logo.svg` de 44 px de alto, con el texto en `currentColor` = `--bp-ink`;
  - un velo degradado arriba (160 px) y otro abajo (62 % del alto) para que el texto se lea (`--bp-fade-top`, `--bp-fade`);
  - abajo a la izquierda (48 px de margen, ancho máximo 620):
    - eyebrow "PANEL DE SUPERVISIÓN";
    - título **"Del almacén a cada bodega, a tiempo."**: tamaño `clamp(30px, 3.4cqi, 44px)`, 700, interlineado 1.12. "a tiempo." lleva un degradado magenta→naranja y espacio no separable entre "a" y "tiempo";
    - texto "Pedidos, clientes y reparto en un solo lugar." (15, `--bp-muted`);
    - chips "Toma de pedidos" (punto índigo), "Reparto" (punto naranja) y "Almacén e inventario" (punto verde).
- Todo el panel de marca es decorativo: `aria-hidden="true"`.

### 3.5 Electron (Fase 1)

- Quitar la barra de menú: `Menu.setApplicationMenu(null)` (o `autoHideMenuBar` + `setMenu(null)`).
- **Los atajos de zoom (`Ctrl +`, `Ctrl −`, `Ctrl 0`) deben seguir funcionando** aunque no haya menú; si dependían del menú, registrarlos con `before-input-event`. También deben seguir `Ctrl R` (recargar) y `F12` (herramientas de desarrollo), solo en modo desarrollo.
- Título de la ventana: "Panel de Supervisión · Hispánica". El `<title>` de `index.html` también, para que Angular no lo cambie a "HdsappFrontend".

### 3.6 Versión en el pie (Fase 2)

- Pie del lado derecho: padding 16/32/20, borde superior `--hairline`, 12 px, `--ink-muted`.
  - Izquierda: la marca 16 px + "Hispánica Distribuciones".
  - Derecha: "Panel de Supervisión · v{versión}".
- La versión es **la real** del panel: la de `package.json` en el build (sin meter todo el `package.json` en el bundle) o, en Electron, `app.getVersion()` expuesta por el preload. En web sale la del build.

### 3.7 Responsive (Fase 3)

- **900 a 1200 px:** columnas `1fr / 380–440px`; logo de 38 px y márgenes de 36 px en el panel de marca.
- **Menos de 900 px:**
  - el panel de marca desaparece;
  - el fondo de la página pasa a `--bg`;
  - el formulario va en una tarjeta (`--surface`, borde `--hairline`, radio `--radius-card`, padding 28/24) de máximo 440 px;
  - arriba de la tarjeta, el logo de 36 px centrado;
  - el pie va centrado y sin borde.
- En 1093 px (1366×768 al 125 %) la ruta se ve completa, igual que en el prototipo con el botón "1093".

### 3.8 Entradas y transición (Fase 4)

- Al ocultarse el splash:
  - los elementos del formulario entran con opacidad 0 → 1 y `translateY(10px)` → 0, en 360 ms, escalonados 40 ms;
  - el logo y los textos del panel de marca, igual, con 120 ms de retraso;
  - la ruta empieza su ciclo desde cero.
- Al entrar con éxito: transición de vista (View Transitions) a Inicio con el fundido del shell.
- El aviso de error entra con `translateY(-4px)` → 0 en 200 ms.
- Todo desactivado con movimiento reducido.

## 4. Reglas

- No cambiar el servicio de login, lo que se envía, los guards ni la sesión.
- Colores, tamaños y radios con tokens; las únicas excepciones fijas son los colores de marca del mapa (§3.4).
- Nada por CDN: Inter ya está local; los SVG van en `public/brand/` o inline en el componente.
- Las fuentes del prototipo vienen de jsdelivr solo para poder verlo; en el panel no.

## 5. Archivos esperados

- `src/index.html` (splash inline, título)
- `public/brand/login-mapa.svg` o el SVG inline en `features/auth/login/login-route-map.ts`
- `features/auth/login/login.ts` · `.html` · `.scss` (o donde esté hoy el login)
- `src/styles/_tokens.scss` (sección "Login", `--bp-*`)
- `electron/main.js` y preload (menú, título, versión)
- `app.config.ts` o `app.ts` (ocultar el splash cuando la app está lista)

## 6. Checklist de aceptación

- [ ] El splash y el login coinciden con el prototipo en claro y oscuro.
- [ ] El `.exe` abre sin destello blanco, sin barra de menú, con el título correcto, y el zoom con atajos funciona.
- [ ] El splash dura lo que tarda en cargar (mínimo 1.2 s) y lleva a Inicio si hay sesión.
- [ ] Empresa fija con Cambiar / Usar Hispánica; RUC validado a 11 dígitos.
- [ ] Recordar usuario precarga usuario (y RUC si se cambió) y nunca guarda la contraseña.
- [ ] Error del backend en el aviso, con su mensaje tal cual, sin perder lo escrito; error de conexión con su texto.
- [ ] "Ingresando…" sin doble envío; `Enter` envía.
- [ ] La ruta anima a buen ritmo sin subir el uso de CPU de forma notable; se pausa con la ventana minimizada.
- [ ] Con movimiento reducido, todo queda quieto y completo.
- [ ] Probado en 1093, 1280, 1536 y 1920, y bajo 900 px (solo formulario).
- [ ] El pie muestra la versión real.
- [ ] Pasa el checklist de `DESIGN.md` §19.
