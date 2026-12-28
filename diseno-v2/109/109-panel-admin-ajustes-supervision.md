# 109 · Panel admin — Ajustes de supervisión: precio, descuento y bonificación manual en pedidos

> **Para Claude Code.** Antes de empezar lee `DESIGN.md` (v2) y `ARCHITECTURE_PANEL.md`.
> **Prototipo:** `prototipo/ajustes-supervision.html` de este zip (ábrelo en Chrome).
> - La barra negra de arriba (tema, ventana, pantalla, permiso) es **solo del prototipo**.
> - Pantallas: **Nuevo pedido · Productos**, **Nuevo pedido · Revisar** y **Detalle del pedido**, cada una con el modal **Nuevo ajuste / Editar ajuste**.
> - En el prototipo los cálculos se hacen en el navegador solo para que se vea vivo. **En el panel, todo número sale del backend** (§4).
> - El chip `order.adjust` del prototipo y el texto "(order.adjust)" **no se muestran**: nunca se pintan códigos de permiso.
>
> El prototipo manda en lo visual; este documento manda en datos, reglas, textos y fases.
> El backend ya tiene todo lo de §4 (script 108 aplicado).
> Continúa los docs 30 (pedido de mostrador, detalle, simulación), 32 y 65 (validación de facturación) y 31 / 53 (planillas).

## 1. Objetivo

Supervisión necesita vender o corregir un pedido **fuera de las reglas normales**: darle a un cliente la lista de otro tipo de cliente, poner un precio a mano, hacer un descuento que no viene de una promoción o regalar un producto sin que haya promoción.

Al terminar, quien tenga el permiso de ajustes podrá:
- en **Nuevo pedido** (mostrador), agregar ajustes y ver en vivo cómo queda el pedido antes de registrarlo;
- en el **detalle** de cualquier pedido abierto (también los de los vendedores), **ajustarlo** después;
- ver en el detalle qué ajustó supervisión, quién y cuándo, con el precio de lista original al lado del ajustado.

Y el resto del sistema lo respeta:
- la **validación de facturación** ya no marca como error un precio o descuento ajustado: lo muestra como **aviso**;
- en **reparto**, el pedido ajustado es **venta cerrada**: solo se entrega o se rechaza completo;
- el **vendedor** ya no puede editarlo ni anularlo desde la app (eso lo resuelve la app; el panel solo lo informa).

### 1.1 Los tres tipos de ajuste

| Tipo | Qué hace | Cómo se define | A qué aplica |
|---|---|---|---|
| **Precio** | Cambia el precio unitario | Lista de **otro tipo de cliente** · **precio manual** (S/ fijo) · **% sobre la lista** (−5 = 5 % menos) | Un producto · una marca · todo el pedido |
| **Descuento manual** | Descuento aparte del de promociones | **%** sobre el subtotal de la línea · **monto S/** (se reparte entre las líneas según su subtotal) | Un producto · una marca · todo el pedido |
| **Bonificación manual** | Regala un **código de bonificación** (precio 0) sin promoción | Producto (buscador) + cantidad | — |

### 1.2 Reglas de negocio que el panel debe entender (las aplica el backend)

- **Gana el más específico:** producto > marca > pedido. Un descuento de producto **reemplaza** al de marca o pedido en esa línea; **no se suman** los descuentos manuales entre sí.
- Una regla de **marca** vale también para los productos de esa marca que se agreguen después.
- **Las promociones se evalúan con el pedido ya ajustado** (subtotales a precio ajustado). El canal y el vendedor del pedido no cambian.
- El descuento manual se suma al de promociones, pero nunca deja una línea por debajo de 0.
- Una bonificación manual sin stock **queda pendiente** (un negativo más), igual que un premio sin stock.
- **Sin límites, sin autorización, sin notificaciones.** Todo lo valida el backend.
- **Venta cerrada:** con al menos un ajuste, el pedido solo se entrega o se rechaza completo. Si se quitan todos los ajustes, el pedido **sigue marcado como ajustado** (bloqueado para la app), pero **deja de ser venta cerrada**.
- Un pedido de mostrador que **se entrega en el momento** nunca va a reparto: la venta cerrada no le afecta.

## 2. Alcance

- **Cambia:**
  - *Ventas → Nuevo pedido* (mostrador): tarjeta **Ajustes de supervisión**, botón ajustar por línea, carrito, resumen y paso Revisar.
  - *Ventas → Pedidos → detalle*: distintivos, aviso, bloqueo, tabla de líneas, tarjeta de ajustes y botón **Ajustar**.
  - *Validación de facturación* (docs 32 / 65): avisos del pedido ajustado y un motivo nuevo.
  - *Reparto → Planillas → detalle* y su mapa: distintivo **Venta cerrada** por comprobante.
- **Nuevo:** modal **Nuevo ajuste / Editar ajuste** (uno solo para Nuevo pedido y detalle).
- **Permiso nuevo:** `order.adjust` (ADMIN y SUPERVISOR). Agrégalo a `PERMISSIONS` como `ORDER_ADJUST`. Después del script, **hay que volver a iniciar sesión** para que llegue en el JWT.
- **No se toca:**
  - el **listado de Pedidos**: sin distintivo nuevo (ya existe el filtro por origen);
  - televentas;
  - la app.
- **Sin aviso de "precio bajo el costo"** por ahora.

## 2.1 Fases

Rama `hds_design`. Una fase a la vez. Al terminar cada una:
- `ng build`;
- commit y push;
- resumen: archivos, cómo probar y qué revisar en claro, oscuro, 1093 y 1920;
- **esperar confirmación**.

No adelantes trabajo de otra fase.

| Fase | Qué se hace | Terminada cuando… | Commit |
|---|---|---|---|
| **1 · Datos y modal** | §4 (modelos y servicio), §5 (textos de reglas) y §6 (modal con vista previa y buscador de bonificación), probado desde Nuevo pedido | El modal crea, edita y reemplaza reglas; la vista previa sale del backend; el buscador encuentra códigos por nombre o código | `feat(ajustes): modelos y editor de ajustes` |
| **2 · Nuevo pedido** | §7 (tarjeta, ajustar por línea, carrito, resumen, Revisar, registrar) | Un pedido de mostrador con ajustes se registra y el detalle muestra lo mismo que la vista previa | `feat(ajustes): ajustes en nuevo pedido` |
| **3 · Detalle** | §8 (distintivos, aviso, bloqueo, líneas, tarjeta, Ajustar, `expectedUpdatedAt`) | Se ajusta un pedido de un vendedor; sin permiso, Editar / Recalcular / Anular quedan bloqueados | `feat(ajustes): ajustar desde el detalle` |
| **4 · Facturación, planillas y pulido** | §9, §10, §11 y §14 | Avisos en la validación; "Venta cerrada" en planillas; estados y checklist completos | `feat(ajustes): facturacion, planillas y estados` |

## 3. Estructura (según el prototipo)

### 3.1 Nuevo pedido · Productos

La pantalla actual (doc 30 §7), con estos cambios:
1. **Carrito:** cada línea muestra precio de lista tachado + precio ajustado, chips del ajuste que ganó y, bajo el neto, "Promo −x.xx" y "Manual {3 %} · {marca} −x.xx". Las bonificaciones muestran "{n} por promoción", "{n} manual" y "Sin stock: queda pendiente". Botón icono `tune` por línea (§7.2).
2. **Tarjeta nueva "Ajustes de supervisión"**, debajo del carrito (§7.1). Solo con permiso.
3. **Resumen** (columna derecha, sticky): filas nuevas "Subtotal a precio de lista", "Ajuste de precios" y "Descuento manual", y la nota **Venta cerrada** (§7.3).

### 3.2 Nuevo pedido · Revisar

Carrito en solo lectura + tarjeta de ajustes en solo lectura (sin botones) + el mismo resumen con [Registrar pedido]. Sin ajustes: nota info "Sin ajustes de supervisión: es un pedido de mostrador normal."

### 3.3 Detalle del pedido

1. **Cabecera:** título "Pedido #N" y, debajo, los chips de estado y origen de hoy, más **"Ajustado por supervisión"** (`tune`) y **"Venta cerrada"** (`lock`, warning). Acciones: [Editar] [Recalcular promociones] [**Ajustar**] (primario, `tune`) [Anular].
2. **Aviso** `ui-alert` info "Ajustado por {nombre} el dd/MM/yyyy HH:mm" (§8.2).
3. Datos del pedido (como hoy).
4. **Fila de dos:** tabla de **Líneas** (con Lista, Precio, Desc. promo, Desc. manual) y el **Resumen**. Una columna con contenido < 1100 px.
5. **Tarjeta "Ajustes de supervisión"**.

### 3.4 Modal

Plantilla Modal (`DESIGN.md` §10.6–10.7), ancho medio, cabecera y pie fijos, cuerpo con scroll. Ver §6.

## 4. Datos

### 4.1 Endpoints

| Método | Ruta | Para qué | Permiso | Cambio |
|---|---|---|---|---|
| POST | `/api/promos/simulate-order` | Vista previa en vivo (Nuevo pedido y modal) | `order.manage` | Acepta `adjustments` y devuelve `adjustment` |
| POST | `/api/orders/counter` | Registrar el pedido de mostrador | `order.manage` | Acepta `adjustments` |
| GET | `/api/orders/{orderId}` | Detalle | el de siempre | Trae `updatedAt`, `adjusted`, `adjustedByName`, `adjustedAt`, `fullDeliveryOnly`, `adjustment` |
| PATCH | `/api/orders/{orderId}/items` | Editar líneas **y/o** ajustes | `order.edit` u `order.manage` | Acepta `adjustments` y `expectedUpdatedAt` |
| GET | `/api/orders/adjustments/bonus-products?q=&limit=` | **Nuevo.** Buscador de códigos de bonificación | `order.adjust` | `limit` por defecto 30, máx. 50 |
| GET | `/api/catalog/customer-types` | Listas (tipos de cliente) para "Lista de otro tipo de cliente" | autenticado | Sin cambio. Pedir una vez |
| POST | `/api/orders/billing/validate` · `/recalculate` | Validación de facturación | `order.send_to_billing` | Cada pedido trae `adjusted`, `fullDeliveryOnly`, `notes` |
| GET | `/api/deliveries/batches/{batchId}` · `/customers` | Planilla y mapa | los de siempre | Cada comprobante / cliente trae `fullDeliveryOnly` |

Notas:
- **Solo se envía `adjustments` si el usuario tiene `order.adjust`.** Sin permiso, el backend responde 409.
- En `simulate-order` y `counter`, `adjustments` vacío o ausente = sin ajustes (todo igual que hoy).
- En `PATCH /items`, `adjustments`:
  - **`null` / ausente** = los ajustes **no cambian** (al editar líneas se vuelven a aplicar solos);
  - **una lista** = **reemplaza todos** los ajustes;
  - **`[]`** = los quita todos.
  - Puede ir **solo** (sin `catalogItems` ni otros campos).
- **`expectedUpdatedAt`:** el panel lo envía **siempre** en `PATCH /items` (también al editar líneas de un pedido sin ajustes) con el `updatedAt` del detalle que abrió. Si otra persona cambió el pedido mientras tanto, responde 409 (§4.3).

### 4.2 DTOs (TypeScript)

```ts
export type AdjustmentRuleType = 'PRICE' | 'DISCOUNT' | 'BONUS';
export type AdjustmentScope = 'LINE' | 'BRAND' | 'ORDER';   // LINE = un producto
export type PriceMode = 'CUSTOMER_TYPE' | 'MANUAL' | 'PERCENT';
export type DiscountMode = 'PERCENT' | 'AMOUNT';

/** Lo que el panel ENVÍA (simulate-order, counter, PATCH items). */
export interface AdjustmentCommand {
  type: AdjustmentRuleType;
  scope: AdjustmentScope | null;     // null en BONUS
  productId: number | null;          // LINE: el producto de la línea · BONUS: el código de bonificación
  brandId: number | null;            // solo BRAND
  priceMode: PriceMode | null;       // solo PRICE
  customerTypeId: number | null;     // solo PRICE + CUSTOMER_TYPE
  discountMode: DiscountMode | null; // solo DISCOUNT
  value: number | null;              // PRICE MANUAL: S/ unitario (4 dec.) · PRICE PERCENT: % (2 dec., ≠ 0, > −100)
                                     // DISCOUNT PERCENT: 0 < v ≤ 100 · DISCOUNT AMOUNT: S/ > 0 (2 dec.)
                                     // BONUS: cantidad > 0 (3 dec.) · PRICE CUSTOMER_TYPE: null
  reason: string | null;             // opcional, máx. 200; vacío → null
}
```

Qué campos van en cada caso (los demás en `null`; si sobra uno, el backend responde 409):

| Caso | `scope` | `productId` | `brandId` | `priceMode` | `customerTypeId` | `discountMode` | `value` |
|---|---|---|---|---|---|---|---|
| Precio de otra lista | ✓ | si LINE | si BRAND | `CUSTOMER_TYPE` | ✓ | — | — |
| Precio manual | ✓ | si LINE | si BRAND | `MANUAL` | — | — | ✓ |
| % sobre la lista | ✓ | si LINE | si BRAND | `PERCENT` | — | — | ✓ |
| Descuento % | ✓ | si LINE | si BRAND | — | — | `PERCENT` | ✓ |
| Descuento S/ | ✓ | si LINE | si BRAND | — | — | `AMOUNT` | ✓ |
| Bonificación | — | ✓ | — | — | — | — | ✓ |

```ts
// ---- Simulación (agrega a los modelos existentes del doc 30 §10) ----
export interface SimulateOrderCommand {
  customerId: number; paymentConditionId: number; salesChannelId: number;
  lines: { productId: number; quantity: number }[];
  promoId?: number | null; salespersonId?: number | null;
  adjustments?: AdjustmentCommand[] | null;          // NUEVO
}

export interface OrderSimulationView {
  // …campos actuales sin cambio (totalAmount, discountAmount, netAmount, lines, appliedPromos, …)
  adjustment: SimulatedAdjustmentView | null;        // NUEVO: null si no se enviaron ajustes
}

export interface SimulatedAdjustmentView {
  listTotalAmount: number;        // "Subtotal a precio de lista"
  priceAdjustmentAmount: number;  // "Ajuste de precios" (negativo si bajó)
  adjustedTotalAmount: number;    // "Subtotal" (= totalAmount)
  promoDiscountAmount: number;    // "Descuento de promociones"
  manualDiscountAmount: number;   // "Descuento manual"
  fullDeliveryOnly: boolean;      // al registrarlo será venta cerrada
  lines: AdjustedLineView[];      // una por producto vendido
  bonuses: ManualBonusView[];     // solo bonificaciones con parte manual
}

export interface AdjustedLineView {
  productId: number;
  listUnitPrice: number;          // precio de lista del cliente
  unitPrice: number;              // precio final (= lista si no hay ajuste de precio)
  priceScope: AdjustmentScope | null;   // regla de precio que GANÓ; null = precio de lista
  priceMode: PriceMode | null;
  promoDiscountAmount: number;
  manualDiscountAmount: number;
  discountScope: AdjustmentScope | null; // regla de descuento manual que GANÓ; null = sin manual
  discountMode: DiscountMode | null;
}

export interface ManualBonusView {
  productId: number; productCode: string; productName: string;
  promoQuantity: number;          // de promociones
  manualQuantity: number;         // de supervisión
  totalQuantity: number;          // una sola línea con la suma
  stockPending: boolean;          // true → "Sin stock: queda pendiente"
  stockNote: string | null;       // mostrar tal cual si viene
}

// ---- Registrar ----
// CreateCounterOrderCommand: los campos actuales + adjustments?: AdjustmentCommand[] | null

// ---- Editar ----
export interface UpdateOrderCommand {
  paymentConditionId?: number | null;
  catalogItems?: OrderItemEditCommand[] | null;
  predictedItems?: OrderItemEditCommand[] | null;
  allocationItems?: AllocationEditCommand[] | null;
  promoChoices?: PromoChoiceCommand[] | null;
  adjustments?: AdjustmentCommand[] | null;   // NUEVO (ver §4.1)
  expectedUpdatedAt?: string | null;          // NUEVO: el updatedAt del detalle, tal cual llegó
}

// ---- Detalle (agrega al modelo existente) ----
export interface OrderDetail {
  // …campos actuales sin cambio
  updatedAt: string | null;       // NUEVO: se devuelve en expectedUpdatedAt
  adjusted: boolean;              // NUEVO: lo ajustó supervisión (aunque hoy no tenga reglas)
  adjustedByName: string | null;  // NUEVO: último ajuste
  adjustedAt: string | null;      // NUEVO
  fullDeliveryOnly: boolean;      // NUEVO: venta cerrada
  adjustment: OrderAdjustmentView | null; // NUEVO: null si no está ajustado
}

export interface OrderAdjustmentView {
  adjustedById: number;           // NO mostrar
  adjustedByName: string;
  adjustedAt: string;
  fullDeliveryOnly: boolean;
  rules: AdjustmentRuleView[];    // vigentes; [] si se quitaron todas
  lines: AdjustmentLineView[];    // la foto por producto del último cálculo
}

export interface AdjustmentRuleView {
  ruleId: number;                 // NO mostrar
  type: AdjustmentRuleType;
  scope: AdjustmentScope | null;
  productId: number | null; productCode: string | null; productName: string | null; // LINE o BONUS
  brandId: number | null; brandName: string | null;
  priceMode: PriceMode | null;
  customerTypeId: number | null; customerTypeName: string | null;
  discountMode: DiscountMode | null;
  value: number | null;
  reason: string | null;
  createdById: number | null; createdByName: string | null; createdAt: string;
}

export interface AdjustmentLineView {
  productId: number;
  listUnitPrice: number | null;   // precio de lista del DÍA DEL AJUSTE; null = el precio no se ajustó
  manualDiscountAmount: number;   // parte manual del descuento de la línea
  manualBonusQuantity: number;    // parte manual de una línea bonificada
}

// ---- Buscador de bonificación ----
export interface BonusProductOptionView {
  productId: number;              // NO mostrar
  code: string; name: string; brandName: string;
  stock: number | null;           // de la sede del usuario; null = sin sede → no mostrar stock
}

// ---- Validación de facturación (agrega al final de OrderBillingValidation) ----
//   adjusted: boolean; fullDeliveryOnly: boolean; notes: string[];   // notes nunca es null

// ---- Planillas (agrega al final) ----
//   BatchItemView.fullDeliveryOnly: boolean
//   BatchCustomerView.fullDeliveryOnly: boolean
```

**Convertir una regla del detalle en comando** (para reenviarlas al ajustar desde el detalle): copiar `type`, `scope`, `productId`, `brandId`, `priceMode`, `customerTypeId`, `discountMode`, `value` y `reason`. Ponlo en un único `toCommand(rule)` en `adjustment-rules.ts`.

### 4.3 Errores esperados

Todos con el `detail` del ProblemDetail **tal cual**. En el modal, en un `ui-alert` danger **sin cerrarlo** y sin perder lo escrito. En la vista previa en vivo, en la zona de la vista previa.

| Código | Cuándo | `detail` (ejemplo) |
|---|---|---|
| 409 | Enviar ajustes sin permiso | "No tiene permiso para ajustar precios, descuentos o bonificaciones de un pedido" |
| 409 | Editar, recalcular o anular un pedido ajustado sin permiso | "Supervisión ajustó el pedido 48213: ya no se puede editar, recalcular ni anular desde aquí" |
| 409 | Otra persona cambió el pedido (`expectedUpdatedAt`) | "El pedido 48213 cambió mientras lo editaba; vuelva a abrirlo" → además del alert, botón [Volver a cargar] que recarga el detalle |
| 409 | Dos reglas para lo mismo | "Hay dos ajustes para lo mismo (…)" (no debería pasar: el panel reemplaza, §6.4) |
| 409 | Regla de producto sin su línea | "El producto … no está en el pedido …" (no debería pasar: §7.4) |
| 409 | Bonificar un producto que se vende | (no debería pasar: el modal lo impide, §6.5) |
| 409 | El cliente no tiene precio en la otra lista | Texto del backend con el producto: se muestra tal cual |
| 409 | Valores fuera de rango | "El % sobre la lista debe ser distinto de 0 y mayor a -100" · "El % de descuento debe ser mayor a 0 y hasta 100" · etc. |

## 5. Cómo se escribe una regla (helper `adjustment-rules.ts`)

Un solo lugar para los textos, usado en la tarjeta, el modal y el detalle.

**Efecto** (texto principal, en 600):

| Regla | Texto |
|---|---|
| PRICE + CUSTOMER_TYPE | "Precio de lista {customerTypeName}" |
| PRICE + MANUAL | "Precio manual S/ {value}" |
| PRICE + PERCENT | "{+/−}{value} % sobre la lista" (con signo: "+3 %", "−5 %") |
| DISCOUNT + PERCENT | "Descuento manual {value} %" |
| DISCOUNT + AMOUNT | "Descuento manual S/ {value}" |
| BONUS | "{value} × {productName}" |

**Alcance** (texto secundario, en meta; se le agrega " · {reason}" si hay motivo):

| Scope | Texto | Chip a la derecha |
|---|---|---|
| ORDER | "Todo el pedido" | "Alcance: pedido" |
| BRAND | "Marca {brandName}" | "Alcance: marca" |
| LINE | "{productName}" | "Alcance: línea" |
| BONUS | "Bonificación" | "Sin promoción" |

- Íconos por tipo: PRICE `sell`, DISCOUNT `percent`, BONUS `redeem`.
- Grupos en este orden: **Precio**, **Descuento manual**, **Bonificación manual**. Dentro de cada grupo, de más a menos específico (producto, marca, pedido).
- Montos con `S/` y 2 decimales (precio manual: hasta 4 si los trae); cantidades sin decimales si son enteras.

## 6. Modal "Nuevo ajuste" / "Editar ajuste" (Fase 1)

### 6.1 Contenido, de arriba abajo (prototipo)

- **Cabecera:** título "Nuevo ajuste" o "Editar ajuste"; subtítulo "Pedido de {cliente}".
- **Tipo:** tres tarjetas (`ui-option-card`):
  - **Precio**: "Otra lista, manual o %";
  - **Descuento**: "% o monto en S/";
  - **Bonificación**: "Producto gratis sin promoción".
- **"¿A qué aplica?"** (Precio y Descuento): `ui-segmented` **Todo el pedido** (por defecto) · **Una marca** · **Un producto**.
  - **Una marca:** select **Marca** con las marcas de los productos vendidos del pedido. El producto del catálogo / del detalle trae su marca; si el modelo del panel no la tiene, usa `GET /api/catalog/brands` (doc 27).
  - **Un producto:** lista para elegir **solo entre los productos vendidos del pedido** (nombre y código), no bonificaciones.
- **Precio:** tres filas con radio (`modes` del prototipo):
  - **Lista de otro tipo de cliente** — "La lista del cliente es {tipo del cliente}" — select con `customer-types` (por defecto el primero distinto al del cliente);
  - **Precio manual** — "Precio unitario fijo" — campo "S/ 0.00";
  - **% sobre la lista** — "Negativo baja el precio (−5 = 5 % menos)" — campo "−5".
  - El campo de la fila no elegida queda deshabilitado; cambiar de fila limpia el valor.
- **Descuento:** `ui-segmented` **%** · **S/** + campo (placeholder "3" o "50.00"). Ayuda:
  - S/ con alcance marca o pedido: "El monto se reparte entre las líneas según su subtotal.";
  - en los demás: "Se aplica sobre el subtotal de cada línea, aparte del descuento de promociones."
- **Bonificación:** buscador (§6.5) + **Cantidad** (placeholder "1").
- **Motivo (opcional):** máx. 200, placeholder "Ej.: negociación por volumen".
- **Vista previa** (§6.3).
- **Pie:** a la izquierda, meta con `person` "Quedará como ajustado por ti"; a la derecha [Cancelar] [**Agregar ajuste**] o [**Guardar cambios**], deshabilitado mientras la validación de §6.2 falle.

Los campos aceptan coma decimal y el signo "−" tipográfico: normaliza a punto y "-" antes de validar y enviar.

### 6.2 Validación en el navegador (antes de llamar)

En orden; el primer mensaje que falle va en la vista previa y deshabilita el primario:

| Caso | Mensaje |
|---|---|
| Bonificación o "Un producto" sin producto | "Elige el producto" |
| Falta el valor (todo menos "otra lista") | "Escribe el valor" |
| Bonificación con cantidad ≤ 0 | "La cantidad debe ser mayor a 0" |
| Bonificación de un producto que se vende en el pedido | "Ese producto se vende en el pedido: no puede bonificarse también" |
| Precio manual ≤ 0 | "El precio debe ser mayor a 0" |
| % sobre la lista = 0 o ≤ −100 | "El % debe ser distinto de 0 y mayor a −100" |
| Descuento % ≤ 0 o > 100 | "El % va de 0 a 100" |
| Descuento S/ ≤ 0 | "El monto debe ser mayor a 0" |

Decimales: precio manual hasta 4; % y S/ hasta 2; cantidad hasta 3. Más decimales → "Demasiados decimales".

### 6.3 Vista previa (del backend)

- Con la validación en verde, se llama a `POST /api/promos/simulate-order` con las líneas actuales y **la lista de reglas como quedaría** (las demás + la nueva, reemplazando la del mismo lugar, §6.4). Debounce 400 ms; se cancela la llamada anterior si llega otra.
- "Antes" = lo que la pantalla ya muestra (la última vista previa en Nuevo pedido; el detalle en el pedido guardado). No se pide dos veces.
- **Cabecera de la vista previa:** "Vista previa · Total S/ {antes} → S/ {después}" (`netAmount`).
- **Precio o descuento:** una fila por línea vendida:
  - si la regla nueva **gana** en esa línea (`priceScope`/`discountScope` y su objetivo coinciden con la regla): "S/ {antes} → **S/ {después}**" (precio unitario o descuento manual);
  - si **no gana**: la fila en gris, "sin cambio", y debajo "Gana: {efecto} ({alcance corto})" con la regla que ganó, o "No aplica" si no le toca.
- **Bonificación:** "{producto}" / "Precio 0 · el total no cambia" y a la derecha "{total} en total ({promo} promo + {manual} manual)"; si `stockPending`, "· **pendiente de stock**" en warning.
- Si reemplaza a otra regla: fila "`swap_horiz` Reemplaza: {efecto} · {alcance}".
- Alcance marca: fila "También valdrá para los productos de esta marca que se agreguen después."
- **En el detalle**, una nota bajo la vista previa: "Vista previa con la lista de precios de hoy. Al guardar, las líneas que no cambias conservan el precio de lista del día del ajuste."
- Mientras carga: esqueleto de 3 filas. Si falla: el `detail` tal cual, y el primario sigue habilitado (el backend volverá a validar al guardar).

**Con qué se llama en el detalle:** `customerId`, `paymentConditionId`, `salesChannelId` (0 si viene null), `salespersonId` del pedido, y `lines` = las líneas **vendidas** (no bonificadas) con su cantidad.

### 6.4 Guardar en el modal

- **"Mismo lugar"** = mismo tipo y mismo objetivo: PRICE / DISCOUNT con el mismo alcance y el mismo producto o marca (o los dos "todo el pedido"); BONUS con el mismo producto.
- Guardar **reemplaza** la regla del mismo lugar (si la hay) y la que se estaba editando. Nunca quedan dos en el mismo lugar.
- **En Nuevo pedido:** solo cambia la lista local de reglas; cierra el modal y se vuelve a pedir la vista previa de la pantalla. No hay toast.
- **En el detalle:** se guarda en el momento (§8.4).

### 6.5 Buscador de bonificación

- Campo "Busca por nombre o código de bonificación". `GET /api/orders/adjustments/bonus-products?q=&limit=30`, debounce 300 ms. Al abrir con el campo vacío, se piden los primeros 30.
- Cada resultado: **nombre**, debajo "{código} · {marca}"; a la derecha "Stock {n}" o chip warning "Sin stock" si `stock ≤ 0`; nada si `stock` es null.
- Sin resultados: "Ningún código de bonificación coincide con “{texto}”."
- Al elegir, el buscador se reemplaza por la ficha del producto (ícono `redeem`, nombre, "{código} · {marca} · stock {n}" o "sin stock: quedará pendiente") con [Cambiar].
- Ayuda fija: "Solo códigos de bonificación (precio 0): no cambian el total, solo descuentan stock. Si no hay stock, queda pendiente (un negativo más)."
- Un código que ya se vende en el pedido no se puede elegir (§6.2).

### 6.6 Cerrar

Con cambios sin guardar, ✕, Cancelar y `Esc` piden "¿Cerrar sin guardar?" / "Se perderá el ajuste que estabas armando." · [Seguir] [Cerrar].

## 7. Nuevo pedido de mostrador (Fase 2)

Todo lo de esta sección **solo con `order.adjust`**. Sin el permiso, la pantalla queda exactamente como hoy.

### 7.1 Tarjeta "Ajustes de supervisión"

- Título con `tune` "Ajustes de supervisión"; subtítulo "Precio de otra lista, precio manual, descuentos y bonificaciones sin promoción. Gana el ajuste más específico: producto, luego marca, luego pedido."
- Acción [**Agregar ajuste**] (`add`, secundario chico) → modal vacío.
- **Lista** agrupada (§5), cada fila con [`edit`] (modal con la regla) y [`delete`] (la quita sin confirmar y se vuelve a pedir la vista previa).
- **Vacío:** "Sin ajustes. El pedido se calcula con la lista de precios del cliente y sus promociones."
- Con al menos una regla y **sin** "El cliente se lo lleva ahora": nota `lock` "**Venta cerrada de supervisión** Al registrarlo, en reparto solo se podrá entregar o rechazar completa, y el vendedor no podrá editarlo ni anularlo desde la app."
- Con "se lo lleva ahora" activo: en su lugar, nota info "Se entrega en el momento: no pasa a reparto, así que no aplica la venta cerrada."
- Las reglas se guardan en el estado de la pantalla: sobreviven al ir a Revisar y volver; se pierden al cambiar de cliente (con la confirmación que ya tenga la pantalla) o al cancelar.

### 7.2 Ajustar una línea

Botón icono `tune` (title "Ajustar esta línea") en cada línea vendida del carrito: abre el modal con **Precio · Un producto · esa línea · Precio manual** preseleccionados.

### 7.3 Vista previa en vivo (la de hoy, con ajustes)

- La llamada actual a `simulate-order` (doc 30 §7.8 y doc 107 §7.6) **agrega `adjustments`** con la lista de reglas (si hay alguna).
- **Carrito**, por línea, con `adjustment.lines` del mismo `productId`:
  - si `priceScope` no es null: precio de lista tachado (`listUnitPrice`) + `unitPrice`, y chip `sell` "{Lista X | Manual | −5 %} · {línea | marca | pedido}";
  - bajo el neto: "Promo −{promoDiscountAmount}" si > 0 y "Manual {3 % · }{alcance} −{manualDiscountAmount}" si > 0.
- **Bonificaciones:** una línea por producto, como hoy; con `adjustment.bonuses` del mismo producto, chips "{promoQuantity} por promoción" (si > 0), "{manualQuantity} manual" y, si `stockPending`, "Sin stock: queda pendiente" (warning). Una bonificación solo manual aparece aunque no la dé ninguna promoción.
- **Resumen** (si `adjustment` no es null):

| Fila | Campo | Cuándo |
|---|---|---|
| Subtotal a precio de lista | `listTotalAmount` | siempre |
| Ajuste de precios | `priceAdjustmentAmount` con signo (+ / −) | si ≠ 0, en tono accent |
| Subtotal | `adjustedTotalAmount` | siempre |
| Descuento de promociones | `promoDiscountAmount` | siempre |
| Descuento manual | `manualDiscountAmount` | si > 0 |
| **Total** | `netAmount` | siempre |

  Sin ajustes, el resumen es el de hoy. Encima del botón, si `fullDeliveryOnly` y no "se lo lleva ahora": nota `lock` "**Venta cerrada** Solo entrega o rechazo total."
- El texto bajo "Carrito" sobre promociones ganadas o cercanas es el de hoy: ahora coincide con el pedido ajustado sin hacer nada.

### 7.4 Reglas que mantienen el pedido válido

- **Un producto, una línea:** con ajustes, cada producto va en una sola línea. Si se agrega desde Sugerido o predicción un producto que ya está en el carrito, se **suma a la línea existente** (no se crea otra).
- **Quitar un producto del carrito** quita también sus reglas de "Un producto" y avisa con un toast: "Se quitó también el ajuste de {producto}."
- Las reglas de marca y de pedido se quedan aunque ya no haya productos de esa marca (no hacen nada).

### 7.5 Revisar y registrar

- Paso **Revisar**: §3.2.
- [Registrar pedido] envía `POST /api/orders/counter` con los campos de hoy + `adjustments` (solo si hay reglas).
- Éxito: el toast de hoy; con reglas, "Pedido #{N} registrado · Venta cerrada de supervisión" (con "se lo lleva ahora": "Pedido #{N} registrado con ajustes de supervisión"). Luego, lo de hoy (abrir el detalle).
- Error: el `detail` tal cual, sin perder el carrito ni las reglas.

## 8. Detalle del pedido (Fase 3)

### 8.1 Distintivos

- `adjusted` → chip `tune` "Ajustado por supervisión" (tono accent).
- `fullDeliveryOnly` → chip `lock` "Venta cerrada" (warning) con `title` "En reparto solo se entrega o se rechaza completo".
- Ajustado sin reglas → solo el primero.

### 8.2 Aviso y bloqueo

Si `adjusted`:
- `ui-alert` info, ícono `tune`: "**Ajustado por {adjustedByName} el dd/MM/yyyy HH:mm**" y:
  - **con permiso:** "El vendedor ya no puede editarlo ni anularlo desde la app. Si cambias las líneas, los ajustes se vuelven a aplicar.";
  - **sin permiso:** "Solo supervisión con permiso de ajustes puede editar, recalcular o anular este pedido."
- **Sin permiso:** [Editar], [Recalcular promociones], [Anular] y "Elegir premio" (doc 30 §8.6) **deshabilitados**, con `title` "Pedido ajustado por supervisión". La resolución de bonificaciones sin stock y el recorte **siguen habilitados** (no se bloquean).

### 8.3 Líneas y resumen

La tabla de líneas, si `adjusted`, cruza cada línea con `adjustment.lines` por `productId`:

| Columna | Línea vendida | Línea bonificada |
|---|---|---|
| Producto | nombre; debajo, en meta: "Precio: {efecto} ({alcance corto})" si `listUnitPrice` no es null y difiere de `unitPrice`, o "Precio de lista" | nombre; debajo "Bonificación: {promo} por promoción + {manual} manual" (sin las partes en 0) y " · pendiente de stock" si `stockPending` |
| Cant. | `quantity` | `quantity` |
| Lista | `listUnitPrice` ?? `unitPrice` | — |
| Precio | `unitPrice` (en 600 si es ajustado) | "Gratis" |
| Desc. promo | `discountAmount − manualDiscountAmount` ("—" si 0) | — |
| Desc. manual | `manualDiscountAmount` ("—" si 0) | — |
| Neto | `netSubtotal` | S/ 0.00 |

- Para la línea bonificada: manual = `manualBonusQuantity`, promo = `quantity − manualBonusQuantity`.
- Para el texto "Precio: {efecto}", usa la regla de precio vigente más específica para ese producto (LINE de ese producto, si no BRAND de su marca, si no ORDER). Si no hay ninguna pero `listUnitPrice` difiere, "Precio ajustado".
- Nota bajo la tabla (`history`): "“Lista” es el precio de lista del día del ajuste: no cambia si después sube la lista."
- Sin `adjusted`, la tabla queda como hoy.
- **Resumen** del detalle, si `adjusted`:
  - "Subtotal a precio de lista" = suma de `round2(lista × cantidad)` de las líneas vendidas (redondeo HALF_UP por línea);
  - "Ajuste de precios" = `totalAmount −` lo anterior, si ≠ 0;
  - "Subtotal" = `totalAmount`;
  - "Descuento de promociones" = `discountAmount −` suma de `manualDiscountAmount`;
  - "Descuento manual" = suma de `manualDiscountAmount`, si > 0;
  - "Total" = `netAmount`;
  - nota `lock` "**Venta cerrada** Solo entrega o rechazo total." si `fullDeliveryOnly`.

### 8.4 Tarjeta de ajustes y botón Ajustar

- **[Ajustar]** visible solo con `order.adjust` y con las **mismas condiciones que [Editar]** (doc 30 §8.1: pedido abierto, no enviado a facturación). Abre el modal vacío.
- **Tarjeta "Ajustes de supervisión"**: visible si `adjusted`. Igual que en Nuevo pedido (§7.1), con estas diferencias:
  - [Agregar ajuste], [`edit`] y [`delete`] solo con permiso y si el pedido se puede editar; si no, la lista en solo lectura;
  - cada fila agrega en meta "por {createdByName} · dd/MM/yyyy HH:mm";
  - nota de venta cerrada: "**Venta cerrada de supervisión** En reparto solo se puede entregar o rechazar completa. El vendedor ya no puede editarlo ni anularlo desde la app.";
  - **vacío** (ajustado sin reglas): "Sin ajustes vigentes. El pedido sigue marcado como ajustado por supervisión, pero ya no es venta cerrada."
- **Guardar** (agregar, editar o quitar): `PATCH /api/orders/{orderId}/items` con **solo** `adjustments` = la lista completa como queda (`toCommand` de las vigentes + el cambio) y `expectedUpdatedAt` = `updatedAt` del detalle.
  - **Quitar** pide confirmación: "¿Quitar este ajuste?" / "{efecto} · {alcance}. El pedido se vuelve a calcular." · [Cancelar] [Quitar]. Si es el **último**: "¿Quitar el último ajuste?" / "El pedido se vuelve a calcular y deja de ser venta cerrada. Seguirá marcado como ajustado por supervisión." · [Cancelar] [Quitar].
  - Mientras guarda: primario "Guardando…", sin doble envío.
  - Éxito: toast "Ajuste agregado." / "Ajuste actualizado." / "Ajuste quitado." y se **vuelve a pedir el detalle** (líneas, montos, `updatedAt`).
  - Error: dentro del modal (o en un toast de error al quitar), con el `detail`. Si es el de "cambió mientras lo editaba", ofrece [Volver a cargar].
- **[Editar]** (editar líneas, flujo de hoy): envía `adjustments` **ausente** (las reglas se conservan y se vuelven a aplicar) y `expectedUpdatedAt`. Si se quita un producto que tenía regla de producto, el backend la quita solo; después de guardar, el detalle recargado ya no la trae.
- **[Recalcular promociones]**: como hoy; conserva los ajustes.

## 9. Validación de facturación (Fase 4)

En la pantalla de validación (docs 32 y 65) y en el envío individual desde el detalle:
- Fila del pedido con `adjusted`: chip pequeño `tune` "Ajustado" junto al número (title "Ajustado por supervisión").
- Al desplegar el pedido, **debajo** de las verificaciones y los motivos, bloque **"Avisos"** (`ui-alert` info, sin tono de error) con cada texto de `notes` en una línea, tal cual. Ejemplos:
  - "Pedido ajustado por supervisión: venta cerrada, solo entrega o rechazo total"
  - "Precio ajustado por supervisión en 0101203 AJINOMOTO 20UND *90GR: lista S/ 40.55 → S/ 38.90"
  - "Descuento manual de supervisión en …: S/ 5.84"
  - "Bonificación manual de supervisión: 2 de …"
- **Los avisos no son motivos:** un pedido con avisos y sin `issues` es **válido** y se puede enviar.
- **Motivo nuevo** `MANUAL_BONUS_MISSING` (grupo Promociones): "Supervisión bonificó 2 de … y el pedido lleva 1; recalcule el pedido". Su acción es **Recalcular** (llega en `nextAction`, como los demás). No hace falta código especial: se muestra como cualquier motivo.
- `PRICE_MISMATCH` en un pedido ajustado compara contra el **precio ajustado**; su texto ya lo dice. Tampoco cambia nada en el panel.

## 10. Planillas de reparto (Fase 4)

- **Detalle de planilla → pestaña Comprobantes:** si `fullDeliveryOnly`, chip `lock` "Venta cerrada" (warning) junto al comprobante, con `title` "Venta de supervisión: solo se entrega o se rechaza completa".
- **Mapa de la planilla:** en la ficha o popup del cliente, el mismo chip si `fullDeliveryOnly`.
- Si el panel tiene una acción para registrar una devolución, en estos comprobantes **oculta "Parcial"** (solo Entregado / Rechazado). Si igual llega, el backend responde 409 "Venta de supervisión: solo se puede entregar o rechazar completa", que se muestra tal cual.
- Sin otro cambio en planillas.

## 11. Estados

- **Nuevo pedido:**
  - la vista previa conserva el patrón de hoy (cargando sin parpadeo);
  - error de la vista previa con ajustes: el `detail` en el resumen (`ui-alert` danger), [Revisar pedido] deshabilitado hasta que la vista previa salga bien;
  - `customer-types` que no carga: la opción "Lista de otro tipo de cliente" deshabilitada con "No se pudieron cargar las listas".
- **Modal:** vista previa en esqueleto; buscador con su cargando (3 filas) y error con [Reintentar].
- **Detalle:** la tarjeta de ajustes sale con el detalle (sin llamada aparte).
- **Sin permiso:** nada de ajustes visible en Nuevo pedido; en el detalle, solo los distintivos, el aviso, las columnas y la tarjeta en solo lectura.

## 12. Componentes

- **Usa:** `ui-alert`, `ui-chip`, `ui-status`, `ui-option-card`, `ui-segmented`, `ui-field`, `ui-table`, `ui-modal` + `UiDialogService` (`confirm()`), `ui-skeleton`, `ui-empty`, `ui-info-tip`, el toast de `core/ui/toast.ts`.
- **Del módulo de pedidos** (`features/orders/adjustments/`):
  - `adjustment-rules.ts`: tipos, `toCommand`, "mismo lugar", textos de §5, validación de §6.2, normalización de números;
  - `adjustment-editor-dialog`: el modal (§6), con entradas `context: 'new' | 'detail'`, el cliente, las líneas vendidas, las marcas, la lista de reglas y la regla a editar o preselección; emite la lista nueva de reglas;
  - `adjustments-card`: la tarjeta (§7.1 y §8.4), con entradas `rules`, `editable`, `context`, `fullDeliveryOnly`, `deliverNow`; emite agregar, editar y quitar;
  - `bonus-product-search`: el buscador de §6.5.
- **Clases con prefijo del componente** (`adj-editor__preview`, `adj-card__rule`). Nunca nombres genéricos (md 107 §6.6).

## 13. Archivos esperados

- `features/orders/data/orders.models.ts` (y los de simulación, facturación y planillas): campos nuevos de §4.2, **al final y sin renombrar** los existentes.
- `features/orders/data/orders-api.service.ts`: `bonusProducts(q, limit)`; `updateItems` con `adjustments` y `expectedUpdatedAt`.
- `features/orders/adjustments/*` (§12).
- Nuevo pedido de mostrador: tarjeta, botón por línea, carrito, resumen, Revisar y registro.
- Detalle del pedido: distintivos, aviso, bloqueo, columnas, resumen, tarjeta y [Ajustar].
- Validación de facturación: chip y bloque de avisos.
- Detalle de planilla y mapa: chip "Venta cerrada".
- `PERMISSIONS.ORDER_ADJUST = 'order.adjust'`.

## 14. Textos exactos

| Lugar | Texto |
|---|---|
| Título de la tarjeta | "Ajustes de supervisión" |
| Subtítulo de la tarjeta | "Precio de otra lista, precio manual, descuentos y bonificaciones sin promoción. Gana el ajuste más específico: producto, luego marca, luego pedido." |
| Tarjeta vacía (nuevo) | "Sin ajustes. El pedido se calcula con la lista de precios del cliente y sus promociones." |
| Tarjeta vacía (detalle) | "Sin ajustes vigentes. El pedido sigue marcado como ajustado por supervisión, pero ya no es venta cerrada." |
| Venta cerrada (nuevo) | "**Venta cerrada de supervisión** Al registrarlo, en reparto solo se podrá entregar o rechazar completa, y el vendedor no podrá editarlo ni anularlo desde la app." |
| Venta cerrada (detalle) | "**Venta cerrada de supervisión** En reparto solo se puede entregar o rechazar completa. El vendedor ya no puede editarlo ni anularlo desde la app." |
| Venta cerrada (resumen) | "**Venta cerrada** Solo entrega o rechazo total." |
| Se lo lleva ahora | "Se entrega en el momento: no pasa a reparto, así que no aplica la venta cerrada." |
| Revisar sin ajustes | "Sin ajustes de supervisión: es un pedido de mostrador normal." |
| Botón por línea | title "Ajustar esta línea" |
| Aviso del detalle | "**Ajustado por {nombre} el dd/MM/yyyy HH:mm**" + texto de §8.2 |
| Botón bloqueado | title "Pedido ajustado por supervisión" |
| Nota de lista | "“Lista” es el precio de lista del día del ajuste: no cambia si después sube la lista." |
| Pie del modal | "Quedará como ajustado por ti" |
| Ayuda de bonificación | "Solo códigos de bonificación (precio 0): no cambian el total, solo descuentan stock. Si no hay stock, queda pendiente (un negativo más)." |
| Marca en la vista previa | "También valdrá para los productos de esta marca que se agreguen después." |
| Nota de la vista previa (detalle) | "Vista previa con la lista de precios de hoy. Al guardar, las líneas que no cambias conservan el precio de lista del día del ajuste." |
| Toasts del detalle | "Ajuste agregado." · "Ajuste actualizado." · "Ajuste quitado." |
| Toast al registrar | "Pedido #{N} registrado · Venta cerrada de supervisión" / "Pedido #{N} registrado con ajustes de supervisión" |
| Quitar producto con regla | "Se quitó también el ajuste de {producto}." |
| Chip de planilla | "Venta cerrada" (title "Venta de supervisión: solo se entrega o se rechaza completa") |

## 15. Checklist de aceptación

- [ ] Sin `order.adjust`, Nuevo pedido es idéntico a hoy y nunca se envía `adjustments`.
- [ ] Ejemplo del prototipo (cliente Minorista; precio de lista Mayorista para todo el pedido; AJINOMEN a S/ 27.00 manual; 3 % a la marca Ajinomoto; 2 % al pedido; 2 MISKY GELATINA manual): el carrito y el resumen muestran lo que devuelve la vista previa, y el detalle registrado muestra **los mismos montos**.
- [ ] Una regla de producto gana a la de marca y a la de pedido; el modal lo muestra con "Gana: …".
- [ ] Guardar una regla en el mismo lugar que otra la reemplaza ("Reemplaza: …"); nunca hay dos.
- [ ] Quitar un producto del carrito quita su regla de producto con el toast.
- [ ] Agregar un producto de la marca con regla de marca toma el ajuste sin hacer nada.
- [ ] Bonificación manual sin stock: "Sin stock: queda pendiente" en el carrito y "pendiente de stock" en el detalle.
- [ ] Detalle de un pedido de vendedor: [Ajustar] → agregar → el pedido se recalcula, aparecen "Ajustado por supervisión" y "Venta cerrada".
- [ ] Quitar el último ajuste: queda "Ajustado por supervisión" sin "Venta cerrada" y la tarjeta muestra su vacío.
- [ ] Con dos pestañas en el mismo pedido, guardar en la segunda tras guardar en la primera da "cambió mientras lo editaba" con [Volver a cargar].
- [ ] Usuario sin permiso ve el pedido ajustado con Editar, Recalcular, Anular y Elegir premio bloqueados.
- [ ] Validación de facturación: el pedido ajustado sale **válido** con su bloque de avisos; `MANUAL_BONUS_MISSING` aparece con la acción Recalcular.
- [ ] Planilla y mapa muestran "Venta cerrada" en los comprobantes de supervisión.
- [ ] Ningún código de permiso ni id visible; fechas `dd/MM/yyyy`; montos `S/`.
- [ ] Probado en 1093 (menú contraído), 1280, 1536 y 1920, claro y oscuro, y en el `.exe`.
- [ ] Solo tokens y componentes de `shared/ui`; clases con prefijo del componente.
- [ ] Pasa el checklist de `DESIGN.md` §19.
