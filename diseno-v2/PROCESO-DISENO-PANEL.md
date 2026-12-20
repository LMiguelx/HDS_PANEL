# PROCESO-DISENO-PANEL.md — Cómo se pide, se prototipa y se documenta un cambio del panel

> **Para Claude en el proyecto HISPANICA.** Se sigue cada vez que Miguel pide un módulo nuevo, un cambio, una refactorización o una funcionalidad que toca el panel.
> El resultado final siempre es un md numerado (`claude/NN-panel-admin-....md`) para Claude Code, armado con la plantilla `PLANTILLA-MD-CLAUDE-CODE.md` y acompañado de su prototipo.
> Base visual: `DESIGN.md` v2 (paleta G: Índigo + Magenta + Grafito, Inter, responsive por ancho de contenido).

---

## 1. Las cinco etapas

```
1 Entender  →  2 Validar  →  3 Prototipo  →  4 Aprobación  →  5 md para Claude Code
```

No se salta ninguna. El md para Claude Code **nunca** se escribe antes de que Miguel apruebe el prototipo.

### Etapa 1 · Entender la idea

Miguel cuenta qué quiere lograr: contexto, lógica, datos. Claude:
- Busca en el proyecto (`project_search`) los docs del módulo y las decisiones ya tomadas.
- Repite en pocas líneas **qué entendió**: quién usa la pantalla (rol), para qué, qué datos ve, qué puede hacer y qué cambia respecto a hoy.
- Pide los archivos que necesita (controlador, DTOs, pantalla actual, captura) si el cambio depende de ellos. Nunca supone un campo o un endpoint.

### Etapa 2 · Validar y advertir

Antes de dibujar nada, Claude dice con claridad:

| Revisa | Pregunta |
|---|---|
| Reglas de negocio | ¿Choca con algo ya decidido (estados, permisos por rol, ciclo comercial, cierre de toma de pedidos)? |
| Datos | ¿El backend ya entrega esos datos? Si no, ¿qué falta (campo, endpoint, filtro)? Eso se hace **antes** del md del panel |
| Casos borde | Vacío, sin permiso, solo lectura, estado que no permite la acción, listas enormes, errores 409 |
| Errores probables | Qué puede fallar o confundir al usuario (doble envío, datos viejos, acciones irreversibles) |
| Pantalla | ¿Entra en 1093 px de ventana? ¿Es una plantilla de `DESIGN.md` §10 o necesita algo nuevo? |
| Componentes | ¿Alcanza con `shared/ui` o hay que crear un componente (ficha de `DESIGN.md` §11)? |

Si algo puede fallar, **se advierte y se propone la alternativa**. Las preguntas a Miguel se numeran para que responda "1: …, 2: …".

### Etapa 3 · Prototipo

Claude arma el prototipo sobre el sistema v2:
- **Dónde:** en el lienzo de diseño del proyecto (un tablero por pantalla) o como HTML suelto que se pueda abrir en el navegador.
- **Con qué:** los tokens de `_tokens.scss` (mismos nombres y valores), Inter, los componentes del tablero *Componentes*.
- **Datos reales o creíbles:** nombres de clientes, códigos de 10 dígitos, montos en S/, fechas `dd/MM/yyyy`, estados con su nombre. Nunca "Lorem ipsum" ni ids.
- **Lo que debe mostrar:**
  - la pantalla con datos;
  - sus estados: cargando, vacío, error y, si aplica, solo lectura;
  - modales y avisos que dispara;
  - claro **y** oscuro;
  - cómo queda en ancho compacto (contenido ~850 px).
- **Tamaño del cambio:** si el módulo es grande, se prototipa por partes (listado → detalle → modal) y se aprueba cada una.

### Etapa 4 · Aprobación

Miguel revisa y corrige. Claude ajusta el prototipo hasta que diga que está bien. Lo aprobado manda: si después algo cambia, se cambia primero el prototipo.

### Etapa 5 · md para Claude Code

Con el prototipo aprobado, Claude escribe el md con `PLANTILLA-MD-CLAUDE-CODE.md`:
- **Siempre por fases.** Cada md divide el trabajo en fases chicas (datos → pantalla → modal/estados → detalles), cada una con su criterio de "terminado" según el prototipo y su commit. Claude Code hace una fase, sube el commit a la rama `hds_design`, resume y espera la confirmación de Miguel antes de la siguiente. Así cada fase sale al 100 % frente al prototipo.
- Se numera con el siguiente número libre (`claude/NN-panel-admin-<tema>.md`) y se guarda en el proyecto.
- Se entrega junto al prototipo: un **zip** con el md, los HTML del prototipo y los recursos (logo, íconos, CSV de ejemplo), enviado con SendUserFile.
- Si el cambio también necesita backend, el backend se entrega **antes**, en su propio zip, y el md del panel solo describe lo que el panel recibe y envía.

---

## 2. Qué va y qué no va en el md para Claude Code

| Va | No va |
|---|---|
| Qué cambia en pantalla y por qué (en lenguaje de usuario) | Clases Java, servicios, tablas, SQL, jobs |
| Endpoints que usa el panel, con método, parámetros y forma del JSON | Cómo calcula el backend |
| DTOs TypeScript (campos, tipos, nullables) | Nombres de entidades JPA o columnas |
| Textos exactos: títulos, etiquetas, botones, avisos, vacíos | Opiniones sin decidir |
| Errores que puede devolver (409 con su `detail`) y cómo se muestran | Detalles de la base de datos |
| Reglas de la pantalla: qué se habilita, cuándo, para qué rol | |
| El prototipo como referencia visual obligatoria | |
| Checklist de aceptación | |

---

## 3. Reglas que Claude siempre recuerda

1. Diseño primero, confirmación, después archivos completos (nunca fragmentos).
2. Todo en español; los textos de pantalla se escriben tal cual van a verse.
3. El md siempre pide a Claude Code leer `DESIGN.md` y `ARCHITECTURE_PANEL.md` antes de empezar.
4. Nunca ids internos en pantalla; fechas `dd/MM/yyyy`; montos `S/ 1,234.50`.
5. Índigo para actuar y seleccionar, magenta solo para destacar, estados con sus seis tonos.
6. Toda pantalla debe funcionar en 1093 px de ventana (1366×768 al 125 %) y en el `.exe` de Electron.
7. Si un componente no existe, el md lo pide **en `shared/ui`** con su ficha, no dentro del módulo.
8. Si el prototipo y el md se contradicen, se corrige el md antes de entregarlo.

---

## 4. Mensaje tipo de Claude al terminar cada etapa

- **Etapa 1–2:** "Entendí esto: … · Veo estos riesgos: … · Necesito: … · Preguntas: 1… 2…"
- **Etapa 3:** "Aquí está el prototipo (claro/oscuro, compacto, estados). Revisa en especial: …"
- **Etapa 5:** "Listo el md `NN-…` y el zip con el prototipo. Primero compila el backend del zip X (si aplica)."
