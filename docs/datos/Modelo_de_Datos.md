# Modelo de Datos — Sistema de Gestión de Cochera

Base de datos PostgreSQL gestionada con Prisma 6 (migración inicial 20261005120000_init hasta 20261127160000_auditoria_legal_usuarios_capacidad).

## Archivos

| Archivo | Descripción |
| --- | --- |
| prisma/schema.prisma | Esquema Prisma (modelos, tipos y relaciones). |
| prisma/migrations/ | Historial de migraciones SQL (tablas, PK, FK, CHECK, índices y políticas legales/capacidad). |
| `diagrama-er.erd` | Diagrama entidad-relación editable (referencia visual). |
| `diagrama-er.jpg` | Captura visual del diagrama ER actualizado al Sprint 3. |
| `modelo-sprint1.png` | Imagen del modelo del Sprint 1. |

![Diagrama Entidad-Relación (Sprint 3)](diagrama-er.jpg)

## Cómo aplicar la migración

1. Copiar `.env.example` a `.env` y completar `DATABASE_URL`.
2. `npm install`
3. `npm run db:deploy` — aplica las migraciones pendientes.
4. `npm run db:generate` — genera el cliente Prisma.
5. `npm run db:studio` — (opcional) explorar los datos.

---

## 1. Entidades (tablas)

Nombres en singular `snake_case`.

### usuario

Credenciales y rol de acceso al sistema.

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_usuario` | SERIAL | PK |
| `usuario` | VARCHAR(50) | UNIQUE, NOT NULL — nombre de usuario para iniciar sesión (sin correo) |
| `nombre` | VARCHAR(100) | NOT NULL — nombre visible de la persona |
| `contrasena` | VARCHAR(255) | NOT NULL — se guardará hasheada |
| `rol` | ENUM `rol_usuario` | NOT NULL, DEFAULT `RECEPCIONISTA` — valores: `RECEPCIONISTA`, `DUEÑO`, `CONDUCTOR` |
| `dni` | VARCHAR(8) | UNIQUE, NULL (obligatorio para rol `CONDUCTOR`, 8 dígitos) |
| `celular` | VARCHAR(9) | NULL (obligatorio para rol `CONDUCTOR`, 9 dígitos iniciando en 9) |
| `correo` | VARCHAR(120) | NULL (correo de contacto y comprobantes del conductor) |
| `activo` | BOOLEAN | NOT NULL, DEFAULT `true` (control administrativo de acceso) |
| `acepto_terminos_en` | TIMESTAMP | NULL (constancia de consentimiento Ley N.° 29733 y Términos) |

### tipo_vehiculo

Catálogo de categorías (Auto, Moto, Camioneta, Pesado, Reserva…).

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_tipo_vehiculo` | SERIAL | PK |
| `nombre` | VARCHAR(50) | UNIQUE, NOT NULL |

### tarifa

Precios por hora y fracción para cada tipo de vehículo.

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_tarifa` | SERIAL | PK |
| `id_tipo_vehiculo` | INTEGER | FK → `tipo_vehiculo`, NOT NULL |
| `precio_hora` | DECIMAL(10,2) | NOT NULL, CHECK `>= 0` |
| `precio_fraccion` | DECIMAL(10,2) | NOT NULL, CHECK `>= 0` |
| `estado` | BOOLEAN | NOT NULL, DEFAULT `true` (tarifa activa) |

### estadia

Registro de ingresos y salidas (tabla central).

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_estadia` | SERIAL | PK |
| `placa` | VARCHAR(10) | NOT NULL |
| `id_tipo_vehiculo` | INTEGER | FK → `tipo_vehiculo`, NOT NULL |
| `id_tarifa` | INTEGER | FK → `tarifa`, NOT NULL |
| `id_usuario` | INTEGER | FK → `usuario`, NOT NULL |
| `id_pago` | INTEGER | FK → `pago`, UNIQUE, NULL (se completa al cobrar) |
| `id_reserva` | INTEGER | FK → `reserva`, UNIQUE, NULL (si ingresó confirmando una reserva web) |
| `hora_ingreso` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |
| `hora_salida` | TIMESTAMP | NULL mientras la estadía está activa |
| `nota` | VARCHAR(250) | NULL (observaciones/daños físicos al ingresar; opcional e inmutable) |
| `es_preferencial` | BOOLEAN | NOT NULL, DEFAULT `false` (espacio accesible Ley N.° 29973) |
| `dni_conadis` | VARCHAR(8) | NULL (DNI de la persona con discapacidad verificada) |
| `codigo_conadis` | VARCHAR(30) | NULL (RUI del carné CONADIS normalizado como `RD <número>`, por ejemplo `RD 390`) |
| `verificacion_conadis` | VARCHAR(20) | NOT NULL, DEFAULT `NO_APLICA` (`NO_APLICA`, `PENDIENTE`, `VERIFICADO`, `RECHAZADO`) |
| `verificado_por` | VARCHAR(50) | NULL (usuario de garita que verificó físicamente) |
| `fecha_verificacion` | TIMESTAMP | NULL |
| `codigo_ticket` | VARCHAR(16) | UNIQUE, NULL (código aleatorio alfanumérico único de ticket `TK-XXXXXX` generado al ingresar o confirmar reserva) |
| `verificacion_salida` | VARCHAR(20) | NULL (`TICKET` o `SIN_TICKET_DNI` según protocolo de retiro Ley N.° 29461) |
| `dni_retiro` | VARCHAR(8) | NULL (DNI de 8 dígitos de quien retira el vehículo cuando se activa protocolo sin ticket + TIV; permite múltiples retiros con el mismo DNI) |

Índices/restricciones adicionales:

- Índice `estadia_placa_idx` sobre `placa`.
- Índice único parcial `estadia_placa_activa_key` sobre `placa` **donde `hora_salida IS NULL`** → una placa no puede tener dos estadías activas.
- CHECK `estadia_hora_salida_valida`: `hora_salida` es NULL o `>= hora_ingreso`.

### pago

Cobro de una estadía.

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_pago` | SERIAL | PK |
| `id_metodo_pago` | INTEGER | FK → `metodo_pago`, NOT NULL |
| `monto` | DECIMAL(10,2) | NOT NULL, CHECK `>= 0` |
| `tiempo_horas` | DECIMAL(6,2) | NOT NULL, DEFAULT `0`, CHECK `>= 0` |
| `tiempo_fraccion` | DECIMAL(6,2) | NOT NULL, DEFAULT `0`, CHECK `>= 0` |
| `fecha_hora` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |

### metodo_pago

Catálogo de formas de pago (Efectivo, Yape, POS…).

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_metodo_pago` | SERIAL | PK |
| `nombre` | VARCHAR(50) | UNIQUE, NOT NULL |

### vehiculo_conductor

Vehículos asociados a la cuenta de un conductor (`Sprint 3 / UPAO-21`).

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_vehiculo` | SERIAL | PK |
| `id_usuario` | INTEGER | FK → `usuario`, NOT NULL (ON DELETE CASCADE) |
| `placa` | VARCHAR(10) | NOT NULL — `UNIQUE(id_usuario, placa)` |
| `id_tipo_vehiculo` | INTEGER | FK → `tipo_vehiculo`, NOT NULL |
| `activo` | BOOLEAN | NOT NULL, DEFAULT `true` (en `false` al desvincular un vehículo con historial para liberar la placa) |
| `desvinculado_en` | TIMESTAMP | NULL (fecha de desvinculación; delimita la privacidad del historial del conductor) |
| `creado_en` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |

### reserva

Reservas web realizadas por conductores con adelanto de 1 hora (mínimo `S/ 3.00`) vía Culqi Perú (`Sprint 3 / UPAO-21, UPAO-22, UPAO-8`).

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_reserva` | SERIAL | PK |
| `codigo` | VARCHAR(16) | UNIQUE, NOT NULL (ej. `RES-123456`) |
| `id_usuario` | INTEGER | FK → `usuario`, NOT NULL |
| `id_vehiculo` | INTEGER | FK → `vehiculo_conductor`, NOT NULL |
| `id_tipo_vehiculo` | INTEGER | FK → `tipo_vehiculo`, NOT NULL |
| `id_tarifa` | INTEGER | FK → `tarifa`, NULL (tarifa contratada vigente al momento de reservar; se respeta al confirmar en garita — Art. 19 INDECOPI) |
| `fecha_reserva` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |
| `fecha_limite` | TIMESTAMP | NOT NULL (`fecha_reserva + 30 min`) |
| `estado` | ENUM `estado_reserva` | NOT NULL, DEFAULT `VIGENTE` (`VIGENTE`, `UTILIZADA`, `ANULADA`, `VENCIDA`) |
| `monto_adelanto` | DECIMAL(10,2) | NOT NULL |
| `pasarela_pago_id` | VARCHAR(100) | UNIQUE, NULL (ID del cargo en Culqi `chr_...`) |
| `pasarela_proveedor` | VARCHAR(30) | NOT NULL, DEFAULT `'culqi'` |
| `pasarela_reembolso_id` | VARCHAR(100) | NULL (ID de devolución en Culqi `ref_...`) |
| `estado_pago` | ENUM `estado_pago_reserva` | NOT NULL, DEFAULT `PAGADO` (`PAGADO`, `REEMBOLSADO`) |
| `es_preferencial` | BOOLEAN | NOT NULL, DEFAULT `false` (reserva de espacio accesible Ley N.° 29973 / CONADIS) |
| `dni_conadis` | VARCHAR(8) | NULL (DNI declarado de la persona con discapacidad) |
| `codigo_conadis` | VARCHAR(30) | NULL (RUI declarado, normalizado como `RD <número>`; se contrasta físicamente en garita) |
| `verificacion_conadis` | VARCHAR(20) | NOT NULL, DEFAULT `NO_APLICA` (`PENDIENTE` en reservas accesibles hasta la verificación física) |
| `verificado_por` | VARCHAR(50) | NULL (usuario de garita que verificó) |
| `fecha_verificacion` | TIMESTAMP | NULL |
| `fecha_anulacion` | TIMESTAMP | NULL |
| `creado_en` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |

### configuracion_pasarela

Credenciales de la pasarela configuradas por el `DUEÑO` desde la web (`Sprint 3 / UPAO-21`), persistidas en PostgreSQL para sobrevivir reinicios/redeploys en Render.

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_configuracion` | SERIAL | PK |
| `proveedor` | VARCHAR(30) | UNIQUE, NOT NULL (ej. `'culqi'`) |
| `llave_publica` | VARCHAR(120) | NOT NULL (`pk_test_...` o `pk_live_...`) |
| `llave_secreta_cifrada` | TEXT | NOT NULL (cifrada con AES-256-GCM en servidor) |
| `actualizado_por_id` | INTEGER | FK → `usuario`, NULL (`ON DELETE SET NULL`) |
| `actualizado_en` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |

### reclamo

Hojas de reclamación y quejas registradas en el Libro de Reclamaciones Virtual (Indecopi, D.S. N.° 011-2011-PCM).

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id_reclamo` | SERIAL | PK |
| `codigo` | VARCHAR(20) | UNIQUE, NOT NULL (formato `LR-YYYY-NNNN`) |
| `tipo` | VARCHAR(20) | NOT NULL (`RECLAMO` o `QUEJA`) |
| `nombre_consumidor` | VARCHAR(120) | NOT NULL |
| `tipo_documento` | VARCHAR(10) | NOT NULL (`DNI`, `CE` o `RUC`) |
| `numero_documento` | VARCHAR(15) | NOT NULL |
| `correo` | VARCHAR(120) | NOT NULL |
| `telefono` | VARCHAR(15) | NOT NULL |
| `domicilio` | VARCHAR(200) | NOT NULL |
| `servicio` | VARCHAR(100) | NOT NULL |
| `monto_reclamado` | DECIMAL(10,2) | NULL |
| `detalle` | TEXT | NOT NULL |
| `pedido` | TEXT | NOT NULL |
| `estado` | VARCHAR(20) | NOT NULL, DEFAULT `'PENDIENTE'` (`PENDIENTE` o `ATENDIDO`) |
| `creado_en` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |

### configuracion_espacios

Capacidad máxima persistente de la cochera en base de datos para sobrevivir reinicios y despliegues en Render (cierra DEF-77-08).

| Columna | Tipo | Restricciones |
| --- | --- | --- |
| `id` | INTEGER | PK, DEFAULT `1` |
| `capacidad_autos` | INTEGER | NOT NULL, DEFAULT `20` |
| `capacidad_motos` | INTEGER | NOT NULL, DEFAULT `15` |
| `actualizado_en` | TIMESTAMP | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` |

---

## 2. Relaciones

| Origen | Destino | Cardinalidad |
| --- | --- | --- |
| `tipo_vehiculo.id_tipo_vehiculo` | `tarifa.id_tipo_vehiculo` | 1 — N |
| `tipo_vehiculo.id_tipo_vehiculo` | `estadia.id_tipo_vehiculo` | 1 — N |
| `tarifa.id_tarifa` | `estadia.id_tarifa` | 1 — N |
| `usuario.id_usuario` | `estadia.id_usuario` | 1 — N |
| `pago.id_pago` | `estadia.id_pago` | 1 — 1 (UNIQUE) |
| `metodo_pago.id_metodo_pago` | `pago.id_metodo_pago` | 1 — N |

Regla de borrado: `RESTRICT` en las FK de catálogos (no se puede borrar un tipo con tarifas/estadías), `SET NULL` en `estadia.id_pago`.

---

## 3. Reglas de negocio respaldadas por la BD

- Una **estadía activa** es aquella con `hora_salida IS NULL`.
- **No puede haber dos estadías activas con la misma placa** (índice único parcial).
- `hora_salida` nunca puede ser anterior a `hora_ingreso` (CHECK).
- **Precios, montos y tiempos no pueden ser negativos** (CHECK).
- Los catálogos (`tipo_vehiculo.nombre`, `metodo_pago.nombre`, `usuario.usuario`) son únicos.

---

## 4. Decisiones tomadas (respecto al ERD)

- Nombres de tabla en **singular `snake_case`**.
- `usuario.usuario` (UNIQUE) es la credencial de acceso (sin correo); `usuario.nombre` es el nombre visible.
- `pago.tiempo_horas` y `pago.tiempo_fraccion` pasaron de `TIME` a `DECIMAL(6,2)` (número de horas).
- `estadia.id_pago` es **UNIQUE** (relación 1:1 estadía–pago).
- Se eliminaron columnas duplicadas (`id_tipo` / `id_tipo_vehiculo`).
- Precisión monetaria explícita: `DECIMAL(10,2)`.

## 5. Pendientes

- **BD compartida:** configurar **Neon** y compartir el `DATABASE_URL` con el equipo (solo por privado, nunca en Git).
- Implementar **hash de contraseñas** (bcrypt) al crear usuarios.
- **Seed inicial:** tipos de vehículo, tarifas por defecto, métodos de pago y usuario dueño.
- Evaluar campo `correo` en `usuario` y campos de auditoría (`creado_en`, `actualizado_en`).
