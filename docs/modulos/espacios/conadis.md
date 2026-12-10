# Verificación de espacios accesibles (CONADIS)

## Base legal

- **Ley N.° 29973, Ley General de la Persona con Discapacidad, artículo 19:** los estacionamientos públicos y privados reservan espacios para vehículos conducidos por personas con discapacidad o que las transporten.
- **Ley N.° 28084, Ley que regula el parqueo especial para vehículos ocupados por personas con discapacidad, artículo 4 (modificado por el D.L. N.° 1310):** el derecho se ejerce exhibiendo el **distintivo vehicular** emitido por el CONADIS, en un lugar visible del vehículo. El distintivo es **personal, portátil e intransferible** y se emite de forma gratuita con el **carné de inscripción en el Registro Nacional de la Persona con Discapacidad**.
- **Reglamento de la Ley N.° 29973 (D.S. N.° 002-2014-MIMP), artículos 19, 69, 76 y 78:** el MTC emite el permiso especial de parqueo; los gobiernos locales fiscalizan; el certificado de discapacidad acredita la condición y su autenticidad se verifica ante el Ministerio de Salud; el CONADIS administra el Registro Nacional de la Persona con Discapacidad.
- **Resolución N.° 013-2017-CONADIS-PRE:** aprueba el distintivo vehicular y establece que se otorga con el carné de inscripción en el registro.

## ¿Se puede verificar automáticamente?

**No se encontró una API oficial pública para que un estacionamiento privado valide en tiempo real el carné o el distintivo.** El CONADIS ofrece una consulta del Registro Nacional para entidades públicas con usuario y contraseña, y la plataforma `sirnpdpide.conadisperu.gob.pe` para que la persona realice sus trámites y consultas. El Ministerio de Salud verifica la autenticidad de los certificados de discapacidad a solicitud de las entidades, con un plazo administrativo.

Por eso el sistema **no inventa una validación automática**. Aplica el criterio legal:

1. En la **reserva web**, el conductor declara bajo juramento el DNI de la persona con discapacidad y el número del carné/distintivo, y acepta presentarlo al ingresar.
2. En la **garita**, el recepcionista verifica **físicamente** el distintivo vehicular y el DNI antes de confirmar el ingreso. Solo entonces el espacio accesible queda como `VERIFICADO`.
3. Si el DNI o el número no coinciden con lo declarado en la reserva, el sistema bloquea la confirmación.
4. El sistema guarda la trazabilidad: DNI, código, estado (`NO_APLICA`, `PENDIENTE`, `VERIFICADO`, `RECHAZADO`), usuario que verificó y fecha.
5. Los datos se tratan como información sensible (Ley N.° 29733) y no se exponen en la vista pública.

Consulta oficial para el ciudadano: <https://sirnpdpide.conadisperu.gob.pe/>

## Flujo implementado

### Reserva web (conductor)

- Al marcar **Solicitar espacio accesible**, se habilitan:
  - DNI de la persona con discapacidad (8 dígitos).
  - N° de carné o distintivo CONADIS (4 a 30 caracteres alfanuméricos).
  - Declaración jurada.
- `POST /api/reservas/preparar-pago` y `POST /api/reservas` validan los datos antes de cobrar.
- La reserva queda con `verificacionConadis = PENDIENTE`.

### Ingreso directo (recepción)

- Si se marca **Espacio accesible**, se exigen DNI, número de carné/distintivo y confirmación de verificación física.
- `POST /api/ingresos` registra la estadía con `verificacionConadis = VERIFICADO`, `verificadoPor` y `fechaVerificacion`.

### Confirmación de reserva en garita

- El botón **Confirmar** de una reserva accesible abre el modal de verificación CONADIS.
- Se prellenan el DNI y el código declarados; el recepcionista debe confirmar la verificación física y puede corregir los datos para que coincidan con el documento presentado.
- `POST /api/reservas/:id/confirmar` exige que los datos coincidan con la reserva y registra la verificación en la reserva y en la estadía.

## Modelo de datos

Columnas agregadas a `estadia` y `reserva`:

- `dni_conadis`
- `codigo_conadis`
- `verificacion_conadis` (`NO_APLICA`, `PENDIENTE`, `VERIFICADO`, `RECHAZADO`)
- `verificado_por`
- `fecha_verificacion`

Migración: `prisma/migrations/20261210180000_conadis_verificacion/migration.sql`.

Las estadías y reservas accesibles que ya estaban activas al aplicar la migración quedan en `PENDIENTE` para revisión.

## Pruebas

- `npm run test:conadis`: declaración, rechazo sin verificación física, rechazo por datos no coincidentes y trazabilidad de la confirmación.
- `UPAO-6`: ingreso accesible sin datos se rechaza; con datos y verificación física se registra como `VERIFICADO`.
- `UPAO-21`: reserva accesible con declaración queda en `PENDIENTE`.
