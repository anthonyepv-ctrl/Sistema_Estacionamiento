# Correcciones de la auditoría adversarial — Cochera SP

Documento de cierre de los hallazgos del informe **Auditoría Adversarial y Plan de Blindaje**. Fecha: 2026-12-10.

## Estado por hallazgo

| # | Hallazgo | Estado | Cambio aplicado |
| --- | --- | --- | --- |
| 1 | Doble conteo de pagos mixtos en gráficos y CSV | Corregido | `serieDiaria` y `/api/reportes/exportar` usan `desglosarMetodoPago()` y suman cada parte del pago, no el total repetido. |
| 2 | Contaminación de `metodo_pago` y HTTP 500 por nombres largos | Corregido | Los pagos mixtos usan el método base `Mixto` y guardan el desglose en `pago.detalle_mixto`. El catálogo público solo expone `Efectivo`, `Yape` y `POS`. Migración limpia métodos basura no referenciados. |
| 3 | `AUTH_SECRET` hardcodeado y revocación solo en RAM | Corregido | Se eliminó el secreto fijo. Si falta `AUTH_SECRET`, se usa un secreto aleatorio por proceso con aviso crítico. Se agregó `usuario.token_version`: el logout y el cambio de contraseña lo incrementan y `autenticar()` rechaza tokens anteriores incluso tras reiniciar. |
| 4 | Texto de Yape contradictorio con el mínimo de S/ 6.00 | Corregido | Portada y paso 3 indican tarjeta desde S/ 3.00 y Yape desde S/ 6.00. |
| 5 | Contradicción de horario 24/7 vs 06:00–23:00 | No aplica | La versión actual de la portada ya declara atención 24 horas; no existe el texto de 06:00–23:00. |
| 6 | Ticket opcional con `verificacionSalida: 'TICKET'` | Corregido | Si el cliente envía explícitamente `TICKET` y la estadía tiene ticket emitido, `codigoTicket` es obligatorio y debe coincidir. El frontend también bloquea el envío sin código. |
| 7 | Transacciones de ingreso/salida sin timeout ampliado | Corregido | `POST /api/ingresos` y `POST /api/salidas` usan `{ maxWait: 10000, timeout: 15000 }`. |
| 8 | Tarifa congelada distinta a la cobrada en Culqi | Corregido | La reserva guarda `idTarifa: tarifaPrev.id`, la misma tarifa con la que se calculó y cobró el adelanto. |
| 9 | Tarifas históricas sobrescritas in-place | Corregido | Se versiona la tarifa si existe cualquier estadía o reserva histórica referenciando la fila, no solo las activas. |
| 10 | Falso verde en CI/CD | Corregido | `/api/publico/health` devuelve el commit desplegado. Blue y Green esperan 30 s y verifican que Render haya levantado exactamente `github.sha`; si no coincide, el job falla. |

## Migración

`prisma/migrations/20261210000000_seguridad_sesiones_pago_detalle/migration.sql`

- Agrega `usuario.token_version` (default 1).
- Agrega `pago.detalle_mixto` (VARCHAR 255).
- Elimina métodos de pago mixtos históricos que ya no estén referenciados.

## Pruebas nuevas

- `npm run test:pagos-mixtos`: crea una salida con pago mixto y verifica el desglose, el catálogo y que la suma de métodos coincida con el total en gráficos y CSV.
- `npm run test:sesion-persistente`: hace logout, reinicia el servidor y confirma que el token anterior sigue rechazado.
- `UPAO-7`: agrega el caso de ticket vacío con `TICKET`.
- `UPAO-16`: agrega la conservación de la tarifa histórica.

## Nota operativa

Para que las sesiones sobrevivan a los reinicios de Render, `AUTH_SECRET` debe estar configurada en el servicio. El endpoint `/api/publico/health` informa `authSecretConfigurado` para verificarlo sin exponer el valor.
