# Libro de Reclamaciones (UPAO-4)

## Alcance

Registro, consulta, edición y atención de hojas de reclamación virtuales conforme al D.S. N.° 011-2011-PCM y la Ley N.° 31435. El plazo máximo de respuesta es de **15 días hábiles improrrogables**.

## Accesos

- **Cliente / conductor:** pie de página de la vista pública de disponibilidad y tarjeta **Libro de Reclamaciones** del menú principal. Los usuarios autenticados además ven la vista **Libro de Reclamaciones** con sus hojas registradas.
- **Dueño:** módulo **Usuarios y Seguridad**, sección **Libro de Reclamaciones Recibidos**.

## Flujo del cliente

1. Abre el formulario y completa tipo (reclamo o queja), bien contratado, servicio, nombre, documento, celular, correo, domicilio, detalle, pedido y aceptación de privacidad.
2. Si el afectado es menor de edad, registra nombre y documento del padre, madre o apoderado.
3. El sistema valida y genera un código correlativo `LR-AAAA-NNNN` dentro de una transacción con bloqueo.
4. Se muestra una constancia con código, fecha y fecha límite de respuesta; se puede imprimir.
5. La hoja queda en estado `PENDIENTE`. El cliente puede consultarla con **código + documento**, modificar el detalle o el pedido, o eliminarla mientras siga pendiente.
6. Cuando el proveedor responde, la hoja pasa a `ATENDIDO`. El cliente ve la respuesta en la vista **Libro de Reclamaciones**, en el banner del menú principal y en el badge de notificación.

Las hojas también se guardan en `localStorage` (máximo 10) para consultarlas desde el mismo dispositivo. Si el usuario inició sesión, el sistema además busca sus hojas por DNI en el servidor, por lo que la notificación aparece aunque haya registrado la hoja desde otro navegador.

## Flujo del dueño

1. Ingresa a **Usuarios y Seguridad** y revisa la tabla de los últimos 100 reclamos.
2. Puede ver la hoja completa (datos del consumidor, mensaje, pedido y respuesta).
3. Para atender, escribe la respuesta (máximo 1000 caracteres) y confirma. La hoja pasa a `ATENDIDO` y se registra la fecha de respuesta.
4. Puede reabrir una hoja atendida; vuelve a `PENDIENTE` y se limpia la fecha de respuesta, conservando el texto anterior para editarlo.

## Endpoints

| Método | Ruta | Acceso | Uso |
| --- | --- | --- | --- |
| `POST` | `/api/publico/reclamos` | Público | Registrar hoja |
| `GET` | `/api/publico/reclamos/consultar?codigo=&doc=` | Público | Consultar por código y documento |
| `PATCH` | `/api/publico/reclamos/:codigo` | Público | Modificar detalle/pedido si está `PENDIENTE` |
| `DELETE` | `/api/publico/reclamos/:codigo?doc=` | Público | Eliminar si está `PENDIENTE` |
| `GET` | `/api/mis-reclamos` | Sesión | Hojas del usuario autenticado, buscadas por su DNI |
| `GET` | `/api/reclamos` | `DUENO` | Bandeja administrativa (últimos 100) |
| `PATCH` | `/api/reclamos/:id` | `DUENO` | Cambiar estado y registrar respuesta |

La consulta pública devuelve solo los datos necesarios: código, nombre, servicio, monto, detalle, pedido, estado, fechas y respuesta. No devuelve documento, correo, teléfono ni domicilio.

## Validaciones

| Campo | Regla |
| --- | --- |
| DNI | Exactamente 8 dígitos; no secuenciales, no repetidos y con al menos 3 dígitos distintos |
| RUC | Exactamente 11 dígitos; empieza con 10, 15, 17 o 20 y tiene dígito verificador válido (módulo 11) |
| CE | De 8 a 12 caracteres alfanuméricos, sin espacios |
| Pasaporte | De 6 a 12 caracteres alfanuméricos, sin espacios |
| Celular | Exactamente 9 dígitos y empieza con 9 |
| Nombre / razón social | 3 a 120 caracteres, solo letras, espacios, punto, guion, apóstrofo y `&`; sin números |
| Domicilio | 5 a 200 caracteres, con letras; puede incluir números, comas, puntos, `#`, `°`, `/` y guiones |
| Servicio | 3 a 100 caracteres con texto real; admite letras, números, espacios, punto, coma, `#`, `°`, `/`, paréntesis y guiones |
| Detalle | 10 a 1000 caracteres con texto real |
| Pedido | 5 a 500 caracteres con texto real |
| Monto | Opcional, entre `0.00` y `99999.00` |
| Privacidad | Obligatorio aceptar (`aceptoPrivacidad: true`) |

El formulario ajusta el teclado, el largo máximo y el texto de ayuda según el tipo de documento. El número de documento no admite espacios ni símbolos.

## Plazo legal

La fecha límite se calcula sumando 15 días hábiles desde la fecha de registro en la zona horaria de Lima, omitiendo sábados, domingos, feriados fijos del Perú y Jueves/Viernes Santo.

## Pruebas

La suite `tests/historias/UPAO-4.test.js` cubre:

- Registro público y constancia.
- Consulta, edición y eliminación mientras está pendiente.
- Validaciones estrictas de documento, celular, nombre, domicilio y privacidad.
- Correlativo estable al eliminar una hoja intermedia.
- Atención por el dueño y lectura del mensaje antes de responder.
- Acceso del conductor a su hoja, badge, banner y vista propia del Libro de Reclamaciones.

## Limitaciones conocidas

- No se envía correo electrónico; la respuesta se consulta en la web.
- La bandeja administrativa no tiene filtros ni paginación (muestra los últimos 100).
- La notificación del conductor se apoya en su DNI registrado en la cuenta y en el `localStorage` del navegador.
