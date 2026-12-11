# Mapa de Pruebas Automatizadas por Historia de Usuario (Proyecto UPAO)

Este directorio contiene las suites integradoras de CI/CD y las **18 pruebas individuales organizadas 1:1 por código de Historia de Usuario** en `tests/historias/` (alineadas con `Historias_de_Usuario_y_Casos_de_Prueba.xlsx`).

## Ejecución rápida

- **Las 18 Historias de Usuario (pipeline principal CI/CD):** `npm test` (alias `npm run test:historias`)
- **Una sola Historia por código:** `npm run test:UPAO-<N>` (por ejemplo `npm run test:UPAO-6` o `npm run test:UPAO-16`)
- **Suites integradoras complementarias (opcional):** `npm run test:suites`

---

## Pruebas individuales por Historia (`tests/historias/`)

| Código | Historia de Usuario | Archivo individual | Comando NPM |
| --- | --- | --- | --- |
| `UPAO-1` | Gestionar cuentas de usuario (Login, Roles, Logout, Cambio de clave) | `tests/historias/UPAO-1.test.js` | `npm run test:UPAO-1` |
| `UPAO-2` | Registro de conductor y gestión de vehículos propios | `tests/historias/UPAO-2.test.js` | `npm run test:UPAO-2` |
| `UPAO-3` | Gestión de usuarios de personal, roles, edición y estado | `tests/historias/UPAO-3.test.js` | `npm run test:UPAO-3` |
| `UPAO-4` | Información legal y Libro de Reclamaciones Virtual | `tests/historias/UPAO-4.test.js` | `npm run test:UPAO-4` |
| `UPAO-5` | Seguridad, protección anti-bot, XSS, SQLi y cabeceras HTTP | `tests/historias/UPAO-5.test.js` | `npm run test:UPAO-5` |
| `UPAO-16` | Configurar tarifas por hora y fracción | `tests/historias/UPAO-16.test.js` | `npm run test:UPAO-16` |
| `UPAO-6` | Registrar ingreso de vehículo y validación SUNARP/MTC | `tests/historias/UPAO-6.test.js` | `npm run test:UPAO-6` |
| `UPAO-7` | Registrar salida, cobro e integridad ante doble clic | `tests/historias/UPAO-7.test.js` | `npm run test:UPAO-7` |
| `UPAO-11` | Ver estado de espacios y configurar capacidad | `tests/historias/UPAO-11.test.js` | `npm run test:UPAO-11` |
| `UPAO-17` | Consultar ingresos recaudados (Caja Diaria) | `tests/historias/UPAO-17.test.js` | `npm run test:UPAO-17` |
| `UPAO-9` | Adjuntar notas al ingreso y visualizarlas en salida | `tests/historias/UPAO-9.test.js` | `npm run test:UPAO-9` |
| `UPAO-18` | Gráficos estadísticos de ingresos y exportación CSV | `tests/historias/UPAO-18.test.js` | `npm run test:UPAO-18` |
| `UPAO-19` | Consultar nivel de ocupación, CSV e Imprimir / PDF | `tests/historias/UPAO-19.test.js` | `npm run test:UPAO-19` |
| `UPAO-20` | Ver espacios disponibles (Portada pública y modo panel) | `tests/historias/UPAO-20.test.js` | `npm run test:UPAO-20` |
| `UPAO-21` | Realizar reserva y pago en línea con Culqi | `tests/historias/UPAO-21.test.js` | `npm run test:UPAO-21` |
| `UPAO-22` | Anular reserva vigente y reembolso Culqi | `tests/historias/UPAO-22.test.js` | `npm run test:UPAO-22` |
| `UPAO-8` | Buscar reservas en garita, confirmar y descontar adelanto | `tests/historias/UPAO-8.test.js` | `npm run test:UPAO-8` |
| `UPAO-23` | Consultar historial cronológico de estadías del conductor | `tests/historias/UPAO-23.test.js` | `npm run test:UPAO-23` |

---

## Suites integradoras adicionales (`npm test`)

- `tests/test-pasarela-culqi-unit.js` (`npm run test:culqi`)
- `tests/test-upao22-anulacion.js` (`npm run test:upao22`)
- `tests/test-upao8-garita.js` (`npm run test:upao8`)
- `tests/test-upao23-historial.js` (`npm run test:upao23`)
- `tests/test-reservas-sprint3.js` (`npm run test:reservas`)
- `tests/test-ataque-bot.js` (`npm run test:ataque`)
- `tests/test-seguridad-api.js` (`npm run test:seguridad`)
- `tests/test-no-regresion.js` (`npm run test:regresion`)
- `tests/test-pagos-mixtos.js` (`npm run test:pagos-mixtos`)
- `tests/test-sesion-persistente.js` (`npm run test:sesion-persistente`)
- `tests/test-conadis.js` (`npm run test:conadis`)
- `tests/test-auditoria-batalla.js` (`npm run test:auditoria`)
- `tests/e2e-disponibilidad.js` (`npm run test:disponibilidad`)
