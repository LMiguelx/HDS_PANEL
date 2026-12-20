# PLANTILLA-MD-CLAUDE-CODE.md — Plantilla de los md del panel para Claude Code

> Claude en el proyecto copia esta plantilla para cada md `claude/NN-panel-admin-<tema>.md`.
> Se borran las secciones que no apliquen (escribiendo "No aplica" si conviene dejar constancia). Nunca se agregan detalles de backend.
> Todo lo que está entre `<…>` se reemplaza.

---

```markdown
# NN · Panel admin — <Título corto del cambio>

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (sistema de diseño v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `<carpeta del zip>/prototipo/<archivo>.html` (ábrelo en el navegador) <y/o enlace del lienzo>.
> El prototipo manda en lo visual; este documento manda en datos, reglas y textos.
> Prioridad: diseño profesional, consistente con el resto del panel, responsive desde 1093 px de ventana, claro y oscuro.

## 1. Objetivo
<2–4 líneas: qué problema resuelve, para quién (rol) y qué podrá hacer el usuario al terminar.>

## 2. Alcance
- **Nuevo / Cambia:** <pantalla, modal, componente>.
- **Ruta:** `<ruta del panel>` · **Menú:** <sección> → <opción> · **Roles:** <ADMIN, SUPERVISOR, …>.
- **No se toca:** <lo que debe quedar igual>.

## 2.1 Fases
Rama `hds_design`. Una fase a la vez: al terminar, commit y push, resumen (archivos, cómo probar, qué revisar) y **esperar confirmación** antes de la siguiente. Ninguna fase adelanta trabajo de otra.

| Fase | Qué se hace | Se ve terminado cuando… | Commit |
|---|---|---|---|
| 1 | <p. ej. modelos y servicio de datos> | <…> | `feat(<módulo>): …` |
| 2 | <p. ej. listado con sus estados> | <coincide con el prototipo en claro/oscuro> | `feat(<módulo>): …` |
| 3 | <p. ej. modal de edición y errores> | <…> | `feat(<módulo>): …` |

## 3. Cómo se ve (según el prototipo)
- **Plantilla:** <Listado | Detalle | Formulario | Reporte | Modal | Importación> (`DESIGN.md` §10).
- **Estructura**, de arriba abajo:
  1. Cabecera: eyebrow "<…>", título "<…>", meta "<…>", acciones [<secundaria>] [<primaria>].
  2. <Bloque>: <qué muestra>.
  3. …
- **Estados de cada zona:** cargando <…> · vacío "<título>" / "<texto>" + [<acción>] · error con Reintentar · solo lectura "<motivo>".
- **Compacto (contenido < 1100 px):** <qué pasa: columnas ocultas, resumen arriba…>.

## 4. Datos

### 4.1 Endpoints
| Método | Ruta | Para qué | Parámetros |
|---|---|---|---|
| GET | `/api/<…>` | <…> | `<param>` (<tipo>, opcional, por defecto <…>) |
| POST | `/api/<…>` | <…> | cuerpo `<Request>` |

### 4.2 DTOs (TypeScript)
```ts
export interface <Nombre>View {
  <campo>: <tipo>;        // <qué es; cómo se muestra>
  <campo>: <tipo> | null; // <cuándo viene null → mostrar "—">
}
```

### 4.3 Errores esperados
| Código | Cuándo | Cómo se muestra |
|---|---|---|
| 409 | <…> | `detail` tal cual en un `ui-alert` danger dentro del modal, sin cerrarlo |
| 400 | <…> | Error junto al campo |

## 5. Reglas de la pantalla
- <Cuándo se habilita cada acción y para qué rol.>
- <Valores por defecto, mínimos y máximos de los campos.>
- <Qué se refresca después de guardar.>
- <Confirmaciones de acciones irreversibles: título, texto y botón exactos.>

## 6. Textos exactos
| Lugar | Texto |
|---|---|
| Botón principal | "<…>" |
| Toast de éxito | "<…>" |
| Vacío | "<…>" |
| Ayuda del campo <…> | "<…>" |

## 7. Componentes
- **Usa:** `ui-…`, `ui-…` (de `shared/ui`).
- **Crea en `shared/ui` (si no existe):** `ui-<nombre>` — <para qué, entradas, salidas, variantes> (ficha `DESIGN.md` §11).
- **Ajusta:** <componente y qué cambia>.

## 8. Archivos esperados
- `features/<módulo>/<…>.ts` · `.html` · `.scss`
- `features/<módulo>/data/<…>.service.ts`, `<…>.models.ts`
- <rutas, menú, guard si aplica>

## 9. Checklist de aceptación
- [ ] Coincide con el prototipo en claro y oscuro.
- [ ] Probado en ventanas de 1093, 1280, 1536 y 1920, con el menú abierto y contraído; nada cortado ni encimado.
- [ ] Cargando, vacío, error y solo lectura resueltos.
- [ ] Sin ids internos; fechas `dd/MM/yyyy`; montos `S/`.
- [ ] Solo tokens y componentes de `shared/ui`; ningún color ni tamaño a mano.
- [ ] Errores del backend con su `detail` sin perder lo escrito.
- [ ] Funciona igual en el `.exe` (Electron) y en web.
- [ ] Pasa el checklist de `DESIGN.md` §19.
- [ ] <criterios propios del cambio>
```

---

## Cómo se arma el zip que acompaña al md

```
NN-<tema>.zip
├── NN-panel-admin-<tema>.md
├── prototipo/
│   ├── <pantalla>.html          ← se abre directo en el navegador
│   └── <pantalla>-estados.html  ← vacío, error, compacto (si van aparte)
└── recursos/                    ← logo, íconos, CSV de ejemplo (si aplica)
```

El HTML del prototipo usa los mismos tokens que `_tokens.scss` (nombres y valores). Si usa fuentes por CDN, es solo para el prototipo: en el panel siempre `@fontsource/inter`.
