# Verificación de espacios accesibles (CONADIS)

## Base legal

- **Ley N.° 29973, Ley General de la Persona con Discapacidad, artículo 19:** los estacionamientos públicos y privados reservan espacios para vehículos conducidos por personas con discapacidad o que las transporten.
- **Ley N.° 28084, Ley que regula el parqueo especial para vehículos ocupados por personas con discapacidad, artículo 4 (modificado por el D.L. N.° 1310):** el derecho se ejerce exhibiendo el **distintivo vehicular** emitido por el CONADIS, en un lugar visible del vehículo. El distintivo es **personal, portátil e intransferible** y se emite de forma gratuita con el **carné de inscripción en el Registro Nacional de la Persona con Discapacidad**.
- **Reglamento de la Ley N.° 29973 (D.S. N.° 002-2014-MIMP), artículos 19, 69, 76 y 78:** el MTC emite el permiso especial de parqueo; los gobiernos locales fiscalizan; el certificado de discapacidad acredita la condición y su autenticidad se verifica ante el Ministerio de Salud; el CONADIS administra el Registro Nacional de la Persona con Discapacidad.
- **Resolución de Presidencia N.° D000129-2026-CONADIS-PRE (26/06/2026, publicada el 28/06/2026):** aprueba el nuevo Reglamento del Registro Nacional de la Persona con Discapacidad y los nuevos diseños del carné. Deroga la Resolución N.° 013-2017-CONADIS/PRE (distintivo vehicular), la Resolución N.° 037-2021-CONADIS/PRE (diseño del carné) y la Resolución N.° D000253-2025-CONADIS-PRE. El distintivo vehicular continúa vigente y se solicita con el Formulario N.° 03 de la misma resolución.

## ¿Qué número se pide y por qué?

El carné de inscripción se identifica por su **RUI (Registro Único de Inscripción)**: el número que aparece después de **RD** en el carné. Por ejemplo, si el carné muestra **RD 390**, el RUI es **390**.

El **distintivo vehicular** es un documento físico distinto: la placa o calcomanía que se coloca en el vehículo. El sistema no le asigna un código alfanumérico genérico. Por eso el formulario pide el **RUI del carné** y la garita verifica **físicamente** el distintivo y el DNI.

## Formato aceptado y rechazado

### Se acepta

| Entrada | Se guarda como | Observación |
| --- | --- | --- |
| `390` | `RD 390` | Solo el número. |
| `RD 390` | `RD 390` | Formato recomendado. |
| `rd 390` | `RD 390` | No distingue mayúsculas/minúsculas. |
| `RD-390`, `RD.390`, `RD:390`, `RD390` | `RD 390` | Se toleran separadores después de RD. |
| `RD 000390` | `RD 390` | Se eliminan ceros a la izquierda. |

**Límites:** de **1 a 10 dígitos** después de RD y el número debe ser **mayor que cero**.

### Se rechaza

| Entrada | Motivo |
| --- | --- |
| vacío | El RUI es obligatorio. |
| `RD` | Falta el número. |
| `0`, `RD 0`, `000` | El RUI debe ser mayor que cero. |
| `RD 12345678901` | Supera los 10 dígitos. |
| `RD 390.5`, `-390`, `+390` | No se aceptan decimales ni signos. |
| `ABC-123`, `RD ABC`, `RD 390-A` | Solo se permiten dígitos después de RD. |
| `R.D. 390` | La abreviatura admitida es `RD`; si el carné usa otra variante, ingrese solo `390`. |

El sistema normaliza todo RUI válido a la forma **`RD <número>`** antes de guardarlo y compararlo. Así, una reserva declarada como `390` coincide con una verificación en garita escrita como `RD-390`.

## ¿Se puede verificar automáticamente?

**No se encontró una API oficial pública para que un estacionamiento privado valide en tiempo real el carné o el distintivo.** El CONADIS ofrece una consulta del Registro Nacional para entidades públicas con usuario y contraseña, y la plataforma `sirnpdpide.conadisperu.gob.pe` para que la persona realice sus trámites y consultas. El Ministerio de Salud verifica la autenticidad de los certificados de discapacidad a solicitud de las entidades, con un plazo administrativo. El carné del CONADIS incluye un código QR que redirige al portal oficial para verificar su autenticidad; úselo como apoyo a la verificación física.

Por eso el sistema **no inventa una validación automática**. Aplica el criterio legal:

1. En la **reserva web**, el conductor declara bajo juramento el DNI de la persona con discapacidad y el RUI del carné, y acepta presentar el distintivo al ingresar.
2. En la **garita**, el recepcionista verifica **físicamente** el distintivo vehicular y el DNI antes de confirmar el ingreso. Solo entonces el espacio accesible queda como `VERIFICADO`.
3. Si el DNI o el RUI no coinciden con lo declarado en la reserva, el sistema bloquea la confirmación.
4. El sistema guarda la trazabilidad: DNI, RUI, estado (`NO_APLICA`, `PENDIENTE`, `VERIFICADO`, `RECHAZADO`), usuario que verificó y fecha.
5. Los datos se tratan como información sensible (Ley N.° 29733) y no se exponen en la vista pública.

Consulta oficial para el ciudadano: <https://sirnpdpide.conadisperu.gob.pe/>

## Flujo implementado

### Reserva web (conductor)

- Al marcar **Solicitar espacio accesible**, se habilitan:
  - DNI de la persona con discapacidad (8 dígitos).
  - RUI del carné CONADIS (formato `RD 390` o `390`).
  - Declaración jurada.
- `POST /api/reservas/preparar-pago` y `POST /api/reservas` validan los datos antes de cobrar.
- La reserva queda con `verificacionConadis = PENDIENTE`.

### Ingreso directo (recepción)

- Si se marca **Espacio accesible**, se exigen DNI, RUI y confirmación de verificación física.
- `POST /api/ingresos` registra la estadía con `verificacionConadis = VERIFICADO`, `verificadoPor` y `fechaVerificacion`.

### Confirmación de reserva en garita

- El botón **Confirmar** de una reserva accesible abre el modal de verificación CONADIS.
- Se prellenan el DNI y el RUI declarados; el recepcionista debe confirmar la verificación física y puede corregir los datos para que coincidan con el documento presentado.
- `POST /api/reservas/:id/confirmar` exige que los datos coincidan con la reserva y registra la verificación en la reserva y en la estadía.

### Registro de salida (UPAO-7)

- Antes de cerrar la estadía, el módulo de salida declara si el vehículo ocupó un espacio accesible.
- Si la respuesta es **Sí**, `POST /api/salidas` exige DNI, RUI y confirmación de verificación física, y actualiza la estadía con `esPreferencial`, `dniConadis`, `codigoConadis`, `verificacionConadis = VERIFICADO`, `verificadoPor` y `fechaVerificacion`.
- Si la estadía había sido declarada accesible al ingreso y en la salida no se acredita la condición, queda `verificacionConadis = RECHAZADO` para conservar la trazabilidad.
- La constancia de salida muestra la condición de accesibilidad, el DNI y el RUI verificados.
- La condición CONADIS no altera el monto: se cobra la tarifa vigente del tipo de vehículo.

## Modelo de datos

Columnas agregadas a `estadia` y `reserva`:

- `dni_conadis`
- `codigo_conadis` (RUI normalizado, por ejemplo `RD 390`)
- `verificacion_conadis` (`NO_APLICA`, `PENDIENTE`, `VERIFICADO`, `RECHAZADO`)
- `verificado_por`
- `fecha_verificacion`

Migración: `prisma/migrations/20261210180000_conadis_verificacion/migration.sql`.

Las estadías y reservas accesibles que ya estaban activas al aplicar la migración quedan en `PENDIENTE` para revisión.

## Pruebas

- `npm run test:conadis`: declaración, rechazo de RUI vacío/cero/con letras/decimales/más de 10 dígitos, rechazo sin verificación física, rechazo por datos no coincidentes y trazabilidad de la confirmación.
- `UPAO-6`: ingreso accesible sin datos o con RUI inválido se rechaza; con `RD-390` y verificación física se registra como `VERIFICADO` y se guarda `RD 390`.
- `UPAO-21`: reserva accesible con `390` se normaliza a `RD 390` y queda en `PENDIENTE`; un RUI cero se rechaza.
