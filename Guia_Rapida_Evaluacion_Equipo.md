# Guía Rápida de Evaluación en Vivo — Sistema de Gestión de Cochera (UPAO)

Manual operativo paso a paso para todo el equipo durante la sustentación y prueba de mutación en vivo.

---

## 1. Enlaces y credenciales

| Recurso | Detalle |
| --- | --- |
| **Producción (Green / `main`)** | https://cochera-sp.onrender.com |
| **Staging (Blue / `develop`)** | https://sistema-estacionamiento-yk2d.onrender.com |
| **Repositorio y GitHub Actions** | https://github.com/anthonyepv-ctrl/Sistema_Estacionamiento/actions |
| **Excel de Historias y Casos de Prueba** | `Historias_de_Usuario_y_Casos_de_Prueba.xlsx` |
| **Usuario Dueño** | `admin` / `123456` |
| **Usuario Recepcionista** | `recepcion` / `123456` |
| **Usuario Conductor** | Registro en vivo desde la portada pública |

---

## 2. Pasos exactos en VS Code cuando el profesor pide probar o mutar

### Paso A — Sincronizar siempre en `develop` (nunca hacer push directo a `main`)

```bash
git checkout develop
git pull origin develop
```

### Paso B — Ejecutar pruebas en local

- **Una historia puntual:** `npm run test:UPAO-6` *(reemplazar el número según la historia solicitada)*
- **Todas las 18 historias:** `npm test`

### Paso C — Prueba de mutación (cuando el profesor pide provocar un fallo)

1. Abrir el archivo de lógica en `src/` correspondiente a la historia (ver tabla §3), modificar la validación o cálculo y guardar.
2. Ejecutar en local el test de esa historia para confirmar que **falla en rojo**:
   ```bash
   npm run test:UPAO-<N>
   ```
3. Subir la mutación a `develop` para demostrar que el pipeline bloquea el despliegue:
   ```bash
   git add <archivo-editado>
   git commit -m "test: mutacion temporal para validacion CI"
   git push origin develop
   ```
4. Mostrar en **GitHub → Actions** cómo el trabajo `1. Pruebas Automatizadas` falla en rojo y `2. Despliegue Automático a Blue` **queda bloqueado**.

### Paso D — Corregir, validar en Blue y promover a Green (Producción)

1. Restaurar el archivo original (o guardar la corrección solicitada por el profesor):
   ```bash
   git checkout -- <archivo-editado>
   ```
2. Verificar en local que el test vuelve a pasar en verde:
   ```bash
   npm run test:UPAO-<N>
   ```
3. Subir a `develop` (el pipeline ejecuta las 18 pruebas y despliega automáticamente en **Blue**):
   ```bash
   git add <archivo-editado>
   git commit -m "fix: restaurar validacion y aprobar pruebas"
   git push origin develop
   ```
4. Cuando **GitHub Actions en `develop`** esté en verde:
   - Ir a **GitHub → Pull requests → New pull request**.
   - Seleccionar **`base: main` ← `compare: develop`**.
   - Hacer clic en **Create pull request** y luego **Merge pull request**.
   - GitHub Actions ejecutará nuevamente las 18 historias y desplegará automáticamente en **Green (Producción)**.

---

## 3. Mapa rápido por Historia de Usuario (`UPAO-1` a `UPAO-23`)

| Código | Historia de Usuario | Lógica principal (`src/`) | Archivo de prueba (`tests/historias/`) | Comando |
| --- | --- | --- | --- | --- |
| `UPAO-1` | Login, roles, logout y cambio de clave | `src/routes/auth.js` | `tests/historias/UPAO-1.test.js` | `npm run test:UPAO-1` |
| `UPAO-2` | Registro de conductor y vehículos | `src/routes/conductor.js` | `tests/historias/UPAO-2.test.js` | `npm run test:UPAO-2` |
| `UPAO-3` | Gestión de usuarios y roles | `src/routes/usuarios.js` | `tests/historias/UPAO-3.test.js` | `npm run test:UPAO-3` |
| `UPAO-4` | Información legal y Libro de Reclamaciones | `src/routes/reclamos.js` | `tests/historias/UPAO-4.test.js` | `npm run test:UPAO-4` |
| `UPAO-5` | Seguridad API y protección anti-bot | `src/middleware/seguridad.js` | `tests/historias/UPAO-5.test.js` | `npm run test:UPAO-5` |
| `UPAO-6` | Registrar ingreso y placas MTC | `src/routes/ingresos.js`, `src/utils/placas.js` | `tests/historias/UPAO-6.test.js` | `npm run test:UPAO-6` |
| `UPAO-7` | Registrar salida, cobro e integridad | `src/routes/salidas.js` | `tests/historias/UPAO-7.test.js` | `npm run test:UPAO-7` |
| `UPAO-8` | Buscar reservas y confirmar en garita | `src/routes/reservas.js` | `tests/historias/UPAO-8.test.js` | `npm run test:UPAO-8` |
| `UPAO-9` | Adjuntar notas en ingreso y ver en salida | `src/routes/ingresos.js` | `tests/historias/UPAO-9.test.js` | `npm run test:UPAO-9` |
| `UPAO-11` | Ver estado de espacios y capacidad | `src/routes/espacios.js` | `tests/historias/UPAO-11.test.js` | `npm run test:UPAO-11` |
| `UPAO-16` | Configurar tarifas por hora y fracción | `src/routes/tarifas.js` | `tests/historias/UPAO-16.test.js` | `npm run test:UPAO-16` |
| `UPAO-17` | Consultar ingresos recaudados (Caja Diaria) | `src/routes/reportes.js` | `tests/historias/UPAO-17.test.js` | `npm run test:UPAO-17` |
| `UPAO-18` | Gráficos de ingresos y exportación CSV | `src/routes/reportes.js` | `tests/historias/UPAO-18.test.js` | `npm run test:UPAO-18` |
| `UPAO-19` | Consultar nivel de ocupación y PDF/CSV | `src/routes/ocupacion.js` | `tests/historias/UPAO-19.test.js` | `npm run test:UPAO-19` |
| `UPAO-20` | Ver espacios disponibles (Portada pública) | `src/routes/publico.js`, `public/js/disponibilidad.js` | `tests/historias/UPAO-20.test.js` | `npm run test:UPAO-20` |
| `UPAO-21` | Realizar reserva y pago online Culqi | `src/routes/reservas.js`, `src/payments/culqi.js` | `tests/historias/UPAO-21.test.js` | `npm run test:UPAO-21` |
| `UPAO-22` | Anular reserva y reembolso Culqi | `src/routes/reservas.js` | `tests/historias/UPAO-22.test.js` | `npm run test:UPAO-22` |
| `UPAO-23` | Consultar historial del conductor | `src/routes/conductor.js` | `tests/historias/UPAO-23.test.js` | `npm run test:UPAO-23` |

---

## 4. Recordatorios clave antes de cada push

- **Nunca subir `src/config/espacios.json`** si quedó modificado tras pruebas locales: ejecutar `git checkout -- src/config/espacios.json`.
- **Nunca hacer push directo a `main`:** siempre trabajar en `develop` (Blue) y promover a `main` (Green) mediante Pull Request una vez que CI/CD esté en verde.
- **Pruebas en CI/CD:** `npm test` corre automáticamente las 18 historias (`UPAO-1` a `UPAO-23`) en PostgreSQL limpio en ~1 min 40 s.
