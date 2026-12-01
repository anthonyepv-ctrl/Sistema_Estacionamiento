const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3603);
  const suf = String(Date.now()).slice(-4);
  const userRec = `u3_rec_${suf}`;
  env.limpiar.usuarios.push(userRec);

  try {
    console.log('=== UPAO-3: Gestión de Usuarios, Roles y Seguridad ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 6: Acceso denegado a Recepcionista y Conductor
    assert.strictEqual((await env.req('/api/usuarios', { headers: hdrRecep })).status, 403);
    const userCond = `u3_cond_${suf}`;
    env.limpiar.usuarios.push(userCond);
    const rCond = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U3', dni: `7331${suf}`, celular: '987654321', correo: `${userCond}@test.pe`, usuario: userCond, contrasena: 'ClaveCond3', aceptoTerminos: true })
    });
    assert.strictEqual((await env.req('/api/usuarios', { headers: { Authorization: `Bearer ${rCond.data.token}` } })).status, 403);

    // Caso 1 y 5: Crear usuario + validaciones de clave corta, rol inválido y duplicado
    const rShort = await env.req('/api/usuarios', { method: 'POST', headers: hdrDueno, body: JSON.stringify({ nombre: 'Test', usuario: userRec, rol: 'RECEPCIONISTA', contrasena: '123' }) });
    const rBadRol = await env.req('/api/usuarios', { method: 'POST', headers: hdrDueno, body: JSON.stringify({ nombre: 'Test', usuario: userRec, rol: 'SUPERADMIN', contrasena: 'ClaveInit1' }) });
    assert.strictEqual(rShort.status, 400);
    assert.strictEqual(rBadRol.status, 400);

    const rCreate = await env.req('/api/usuarios', { method: 'POST', headers: hdrDueno, body: JSON.stringify({ nombre: 'Personal U3', usuario: userRec, rol: 'RECEPCIONISTA', contrasena: 'ClaveInit1' }) });
    assert.strictEqual(rCreate.status, 201);
    const idRec = rCreate.data.usuario.id;

    const rDup = await env.req('/api/usuarios', { method: 'POST', headers: hdrDueno, body: JSON.stringify({ nombre: 'Dup', usuario: userRec, rol: 'RECEPCIONISTA', contrasena: 'ClaveInit1' }) });
    assert.strictEqual(rDup.status, 409);

    // Caso 2 (UI + API): Editar nombre/clave desde modal #modal-editar-usuario + desactivar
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
      await page.fill('#edit-usr-nombre', 'Personal U3 Editado');
      await page.fill('#edit-usr-password', 'ClaveEdit9');
      await page.click('#btn-guardar-edit-usr');
      await page.waitForFunction(() => document.getElementById('modal-editar-usuario').classList.contains('hidden'));
      await page.waitForFunction((u) => document.getElementById('tbody-usuarios-admin')?.textContent?.includes('Personal U3 Editado') && document.getElementById('tbody-usuarios-admin')?.textContent?.includes(u), userRec);
    });
    await env.login(userRec, 'ClaveEdit9');
    console.log('✅ [UPAO-3 | Caso 1-2 & 5-6] Alta, edición UI, re-login y RBAC verificados.');

    // Caso 3 & 4: Bloqueo de auto-desactivación y degradación de rol del dueño en sesión
    const lista = (await env.req('/api/usuarios', { headers: hdrDueno })).data.usuarios;
    const adminRow = lista.find((u) => u.usuario === 'admin');
    const rSelfOff = await env.req(`/api/usuarios/${adminRow.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ activo: false }) });
    const rSelfDeg = await env.req(`/api/usuarios/${adminRow.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ rol: 'RECEPCIONISTA' }) });
    assert.strictEqual(rSelfOff.status, 409);
    assert.strictEqual(rSelfDeg.status, 409);

    await env.req(`/api/usuarios/${idRec}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ activo: false }) });
    const rBlocked = await env.req('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario: userRec, contrasena: 'ClaveEdit9' }) });
    assert.strictEqual(rBlocked.status, 403);
    console.log('✅ [UPAO-3 | Caso 3-4] Guard de auto-desactivación y bloqueo de cuenta inactiva verificados.');
  } finally {
    await env.cerrar();
  }
})();
