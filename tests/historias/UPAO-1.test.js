const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3601);
  const suf = String((Date.now() % 8999) + 1000);
  const userRec = `u1_rec_${suf}`;
  const userCond = `u1_cond_${suf}`;
  env.limpiar.usuarios.push(userRec, userCond);

  try {
    console.log('=== UPAO-1: Gestionar cuentas de usuario ===');

    // ============================================================================
    // CASO DE PRUEBA 1: Inicio de sesión correcto según perfil
    // ============================================================================
    const loginDueno = await env.login('admin', '123456');
    assert.strictEqual(loginDueno.user.rol, 'DUENO');
    const hdrDueno = { Authorization: loginDueno.Authorization };

    const rCreate = await env.req('/api/usuarios', {
      method: 'POST',
      headers: hdrDueno,
      body: JSON.stringify({ nombre: 'Rec UPAO Uno', usuario: userRec, rol: 'RECEPCIONISTA', contrasena: 'ClaveInit1' })
    });
    assert.strictEqual(rCreate.status, 201);
    const idRec = rCreate.data.usuario.id;

    const loginRec = await env.login(userRec, 'ClaveInit1');
    assert.strictEqual(loginRec.user.rol, 'RECEPCIONISTA');
    let hdrRec = { Authorization: loginRec.Authorization };

    const rCond = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({
        nombre: 'Cond UPAO Uno',
        dni: `7101${suf}`,
        celular: '987654321',
        correo: `${userCond}@test.pe`,
        usuario: userCond,
        contrasena: 'ClaveCond1',
        aceptoTerminos: true
      })
    });
    assert.strictEqual(rCond.status, 201);
    const loginCond = await env.login(userCond, 'ClaveCond1');
    assert.strictEqual(loginCond.user.rol, 'CONDUCTOR');
    console.log('✅ [UPAO-1 | Caso 1] Inicio de sesión correcto según perfil');

    // ============================================================================
    // CASO DE PRUEBA 2: Credenciales incorrectas o campos vacíos
    // ============================================================================
    const rBadUser = await env.req('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario: 'no_existe_u1', contrasena: '123456' }) });
    const rBadPass = await env.req('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario: 'admin', contrasena: 'mal' }) });
    assert.strictEqual(rBadUser.status, 401);
    assert.strictEqual(rBadPass.status, 401);
    assert.strictEqual(rBadUser.data.error, rBadPass.data.error, 'No debe revelar si falló usuario o contraseña');

    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.click('#btn-login-submit');
      const errTxt = (await page.textContent('#login-error')).trim();
      assert.strictEqual(errTxt, 'Ingrese su usuario y su contraseña.');

      await page.fill('#login-usuario', 'admin');
      await page.fill('#login-password', 'wrongpass');
      await page.click('#btn-login-submit');
      await page.waitForFunction(() => !document.getElementById('login-error').classList.contains('hidden'));
      assert.strictEqual((await page.textContent('#login-error')).trim(), 'Usuario o contraseña incorrectos.');
    });
    console.log('✅ [UPAO-1 | Caso 2] Credenciales incorrectas o campos vacíos');

    // ============================================================================
    // CASO DE PRUEBA 3: Cierre de sesión activo
    // ============================================================================
    const rLogout = await env.req('/api/auth/logout', { method: 'POST', headers: hdrRec });
    assert.strictEqual(rLogout.status, 200);
    const rAfterLogout = await env.req('/api/ingresos/activos', { headers: hdrRec });
    assert.strictEqual(rAfterLogout.status, 401, 'Token revocado tras logout no debe reutilizarse');
    console.log('✅ [UPAO-1 | Caso 3] Cierre de sesión activo');

    // ============================================================================
    // CASO DE PRUEBA 4: Cambio de contraseña desde la cuenta
    // ============================================================================
    const hdrRec2 = { Authorization: (await env.login(userRec, 'ClaveInit1')).Authorization };
    const rPwdBad = await env.req('/api/auth/cambiar-contrasena', {
      method: 'PUT',
      headers: hdrRec2,
      body: JSON.stringify({ contrasenaActual: 'equivocada', contrasenaNueva: 'ClaveNueva2' })
    });
    assert.strictEqual(rPwdBad.status, 400);

    const rPwdOk = await env.req('/api/auth/cambiar-contrasena', {
      method: 'PUT',
      headers: hdrRec2,
      body: JSON.stringify({ contrasenaActual: 'ClaveInit1', contrasenaNueva: 'ClaveNueva2' })
    });
    assert.strictEqual(rPwdOk.status, 200);
    await env.login(userRec, 'ClaveNueva2');
    console.log('✅ [UPAO-1 | Caso 4] Cambio de contraseña desde la cuenta');

    // ============================================================================
    // CASO DE PRUEBA 5: Cuenta desactivada intenta ingresar
    // ============================================================================
    await env.req(`/api/usuarios/${idRec}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ activo: false }) });
    const rDisabled = await env.req('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario: userRec, contrasena: 'ClaveNueva2' }) });
    assert.strictEqual(rDisabled.status, 403);
    console.log('✅ [UPAO-1 | Caso 5] Cuenta desactivada intenta ingresar');

    // ============================================================================
    // CASO DE PRUEBA 6: Acceso directo a módulo privado sin sesión
    // ============================================================================
    assert.strictEqual((await env.req('/api/tarifas')).status, 401);
    assert.strictEqual((await env.req('/api/usuarios')).status, 401);
    console.log('✅ [UPAO-1 | Caso 6] Acceso directo a módulo privado sin sesión');

    // ============================================================================
    // VERIFICACIONES COMPLEMENTARIAS (UI / SEGURIDAD ADICIONAL)
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', userCond);
      await page.fill('#login-password', 'ClaveCond1');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#card-modulo-conductor-reservas');
      await page.waitForSelector('#view-conductor-reservas.active');
      const linksVisibles = await page.evaluate(() =>
        Array.from(document.querySelectorAll('#app-sidebar .sidebar-link'))
          .filter((el) => getComputedStyle(el).display !== 'none')
          .map((el) => el.getAttribute('data-view'))
      );
      assert.ok(
        !linksVisibles.includes('usuarios') && !linksVisibles.includes('tarifas') && !linksVisibles.includes('reportes'),
        `Sidebar Conductor no debe mostrar módulos admin: ${JSON.stringify(linksVisibles)}`
      );
    });
    console.log('✅ [UPAO-1 | Extra] Sidebar RBAC Conductor verificado.');
  } finally {
    await env.cerrar();
  }
})();
