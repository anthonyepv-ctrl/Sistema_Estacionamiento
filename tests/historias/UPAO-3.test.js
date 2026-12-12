const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3603);
  const suf = String((Date.now() % 8999) + 1000);
  const userRec = `u3_rec_${suf}`;
  const userCond = `u3_cond_${suf}`;
  env.limpiar.usuarios.push(userRec, userCond);

  try {
    console.log('=== UPAO-3: Gestión de usuarios y roles ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // ============================================================================
    // CASO DE PRUEBA 1: Crear cuenta de recepcionista y desactivarla
    // ============================================================================
    const rCreate = await env.req('/api/usuarios', {
      method: 'POST',
      headers: hdrDueno,
      body: JSON.stringify({ nombre: 'Personal U Tres', usuario: userRec, rol: 'RECEPCIONISTA', contrasena: 'ClaveInit1' })
    });
    assert.strictEqual(rCreate.status, 201);
    const idRec = rCreate.data.usuario.id;

    await env.req(`/api/usuarios/${idRec}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ activo: false }) });
    const rBlocked = await env.req('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario: userRec, contrasena: 'ClaveInit1' }) });
    assert.strictEqual(rBlocked.status, 403);

    await env.req(`/api/usuarios/${idRec}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ activo: true }) });
    console.log('✅ [UPAO-3 | Caso 1] Crear cuenta de recepcionista y desactivarla');

    // ============================================================================
    // CASO DE PRUEBA 2: Editar datos y restablecer clave de personal
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', 'admin');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#card-modulo-usuarios');
      await page.waitForSelector('#view-usuarios.active');
      const fila = page.locator(`#tbody-usuarios-admin tr:has-text("${userRec}")`);
      await fila.locator('.btn-editar-usuario').click();
      await page.waitForFunction(() => !document.getElementById('modal-editar-usuario').classList.contains('hidden'));
      await page.fill('#edit-usr-nombre', 'Personal U Tres Editado');
      await page.fill('#edit-usr-password', 'ClaveEdit9');
      await page.click('#btn-guardar-edit-usr');
      await page.waitForFunction(() => document.getElementById('modal-editar-usuario').classList.contains('hidden'));
      await page.waitForFunction(
        (u) => document.getElementById('tbody-usuarios-admin')?.textContent?.includes('Personal U Tres Editado') && document.getElementById('tbody-usuarios-admin')?.textContent?.includes(u),
        userRec
      );
    });
    await env.login(userRec, 'ClaveEdit9');
    console.log('✅ [UPAO-3 | Caso 2] Editar datos y restablecer clave de personal');

    // ============================================================================
    // CASO DE PRUEBA 3: Intento de auto-desactivación del dueño actual
    // ============================================================================
    const lista = (await env.req('/api/usuarios', { headers: hdrDueno })).data.usuarios;
    const adminRow = lista.find((u) => u.usuario === 'admin');
    const rSelfOff = await env.req(`/api/usuarios/${adminRow.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ activo: false }) });
    assert.strictEqual(rSelfOff.status, 409);
    console.log('✅ [UPAO-3 | Caso 3] Intento de auto-desactivación del dueño actual');

    // ============================================================================
    // CASO DE PRUEBA 4: Intento de desactivar al último dueño activo
    // ============================================================================
    const rSelfDeg = await env.req(`/api/usuarios/${adminRow.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ rol: 'RECEPCIONISTA' }) });
    assert.strictEqual(rSelfDeg.status, 409);
    console.log('✅ [UPAO-3 | Caso 4] Intento de desactivar al último dueño activo');

    // ============================================================================
    // CASO DE PRUEBA 5: Usuario duplicado, rol inválido o contraseña corta
    // ============================================================================
    const rDup = await env.req('/api/usuarios', { method: 'POST', headers: hdrDueno, body: JSON.stringify({ nombre: 'Dup', usuario: userRec, rol: 'RECEPCIONISTA', contrasena: 'ClaveInit1' }) });
    const rBadRol = await env.req('/api/usuarios', { method: 'POST', headers: hdrDueno, body: JSON.stringify({ nombre: 'Test', usuario: `${userRec}_x`, rol: 'SUPERADMIN', contrasena: 'ClaveInit1' }) });
    const rShort = await env.req('/api/usuarios', { method: 'POST', headers: hdrDueno, body: JSON.stringify({ nombre: 'Test', usuario: `${userRec}_y`, rol: 'RECEPCIONISTA', contrasena: '123' }) });
    assert.strictEqual(rDup.status, 409);
    assert.strictEqual(rBadRol.status, 400);
    assert.strictEqual(rShort.status, 400);
    console.log('✅ [UPAO-3 | Caso 5] Usuario duplicado, rol inválido o contraseña corta');

    // ============================================================================
    // CASO DE PRUEBA 6: Acceso por Recepcionista o Conductor
    // ============================================================================
    assert.strictEqual((await env.req('/api/usuarios', { headers: hdrRecep })).status, 403);
    const rCond = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Tres', dni: `7331${suf}`, celular: '987654321', correo: `${userCond}@test.pe`, usuario: userCond, contrasena: 'ClaveCond3', aceptoTerminos: true })
    });
    assert.strictEqual((await env.req('/api/usuarios', { headers: { Authorization: `Bearer ${rCond.data.token}` } })).status, 403);
    console.log('✅ [UPAO-3 | Caso 6] Acceso por Recepcionista o Conductor');

    // ============================================================================
    // CASO DE PRUEBA 7: Bloqueo al desactivar conductor con reserva o auto adentro
    // ============================================================================
    const condDb = await env.prisma.usuario.findUnique({ where: { usuario: userCond } });
    const idCond = condDb.id;
    const hdrCond = { Authorization: `Bearer ${rCond.data.token}` };
    const placaCond = `U3C-${suf.slice(1)}`;
    const rVehCond = await env.req('/api/conductor/vehiculos', {
      method: 'POST',
      headers: hdrCond,
      body: JSON.stringify({ placa: placaCond, tipo: 'auto' })
    });
    assert.strictEqual(rVehCond.status, 201);

    const tarifaAuto = await env.prisma.tarifa.findFirst({ where: { estado: true, tipoVehiculo: { nombre: { contains: 'Auto', mode: 'insensitive' } } } });
    const resTemp = await env.prisma.reserva.create({
      data: {
        codigo: `RES-U3${suf}`,
        idUsuario: idCond,
        idVehiculo: rVehCond.data.id,
        idTipoVehiculo: tarifaAuto.idTipoVehiculo,
        idTarifa: tarifaAuto.id,
        estado: 'VIGENTE',
        estadoPago: 'PAGADO',
        montoAdelanto: 5,
        fechaLimite: new Date(Date.now() + 30 * 60 * 1000)
      }
    });
    const rBlockRes = await env.req(`/api/usuarios/${idCond}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ activo: false })
    });
    assert.strictEqual(rBlockRes.status, 409, 'No debe desactivar conductor con reserva vigente');
    await env.prisma.reserva.delete({ where: { id: resTemp.id } });

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 1) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 2, capacidadMotos: disp.motos.capacidad });
    }
    const rIngCond = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ placa: placaCond, tipo: 'auto' })
    });
    assert.strictEqual(rIngCond.status, 201);
    env.limpiar.estadiaIds.push(rIngCond.data.id);

    const rBlockEst = await env.req(`/api/usuarios/${idCond}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ activo: false })
    });
    assert.strictEqual(rBlockEst.status, 409, 'No debe desactivar conductor con vehículo estacionado');

    const rSalCond = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ estadiaId: rIngCond.data.id, metodoPago: 'Efectivo' })
    });
    assert.strictEqual(rSalCond.status, 200);

    const rOffOk = await env.req(`/api/usuarios/${idCond}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ activo: false })
    });
    assert.strictEqual(rOffOk.status, 200, 'Debe permitir desactivar conductor una vez sin reservas ni estadías activas');

    const rPwdEspacio = await env.req(`/api/usuarios/${idCond}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ contrasena: 'Clave Con Espacio' })
    });
    assert.strictEqual(rPwdEspacio.status, 400, 'No debe aceptar contraseña con espacios');

    const rPwdIgual = await env.req(`/api/usuarios/${idCond}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ contrasena: 'ClaveCond3' })
    });
    assert.strictEqual(rPwdIgual.status, 400, 'No debe aceptar nueva contraseña igual a la anterior');

    const rEditCondParcial = await env.req(`/api/usuarios/${idCond}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ celular: '911223344', correo: `${userCond}@test.pe`, contrasena: 'ClaveNueva99' })
    });
    assert.strictEqual(rEditCondParcial.status, 200, 'Debe actualizar celular y contraseña sin rechazar el correo si no cambió');
    console.log('✅ [UPAO-3 | Caso 7] Bloqueo al desactivar conductor + edición parcial de cliente y validación de clave');
  } finally {
    await env.cerrar();
  }
})();
