const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3619);
  const suf = String((Date.now() % 8999) + 1000);
  const uCond = `u19_c_${suf}`;
  env.limpiar.usuarios.push(uCond);

  try {
    console.log('=== UPAO-19: Consultar nivel de ocupación ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // ============================================================================
    // CASO DE PRUEBA 1: Consulta de ocupación en rango válido
    // ============================================================================
    const rOk = await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2026-11-27', { headers: hdrDueno });
    assert.strictEqual(rOk.status, 200);
    assert.strictEqual(typeof rOk.data.resumen.totalAutos, 'number');
    assert.strictEqual(typeof rOk.data.resumen.totalMotos, 'number');
    assert.strictEqual(typeof rOk.data.resumen.aforoMaximoSimultaneo, 'number');
    assert.ok(Array.isArray(rOk.data.bloquesHorarios));
    console.log('✅ [UPAO-19 | Caso 1] Consulta de ocupación en rango válido');

    // ============================================================================
    // CASO DE PRUEBA 2: Exportación del reporte de ocupación en CSV y vista PDF
    // ============================================================================
    const rExp = await env.req('/api/ocupacion/exportar?fechaInicio=2026-11-01&fechaFin=2026-11-27', { headers: hdrDueno });
    assert.strictEqual(rExp.status, 200);
    assert.ok((rExp.headers.get('content-type') || '').includes('text/csv'));

    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', 'admin');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#card-modulo-ocupacion');
      await page.waitForSelector('#view-ocupacion.active');
      assert.ok(await page.isVisible('#btn-imprimir-ocupacion'), 'Botón Imprimir / PDF debe ser visible');
    });
    console.log('✅ [UPAO-19 | Caso 2] Exportación del reporte de ocupación en CSV y vista PDF');

    // ============================================================================
    // CASO DE PRUEBA 3: Rango de fechas invertido
    // ============================================================================
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-25&fechaFin=2026-11-01', { headers: hdrDueno })).status, 400);
    console.log('✅ [UPAO-19 | Caso 3] Rango de fechas invertido');

    // ============================================================================
    // CASO DE PRUEBA 4: Fecha futura en el rango
    // ============================================================================
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2099-12-31', { headers: hdrDueno })).status, 400);
    console.log('✅ [UPAO-19 | Caso 4] Fecha futura en el rango');

    // ============================================================================
    // CASO DE PRUEBA 5: Acceso por rol no autorizado
    // ============================================================================
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2026-11-10', { headers: hdrRecep })).status, 403);
    const rCond = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Diecinueve', dni: `7191${suf}`, celular: '987654321', correo: `${uCond}@test.pe`, usuario: uCond, contrasena: 'ClaveCond19', aceptoTerminos: true })
    });
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2026-11-10', { headers: { Authorization: `Bearer ${rCond.data.token}` } })).status, 403);
    console.log('✅ [UPAO-19 | Caso 5] Acceso por rol no autorizado');
  } finally {
    await env.cerrar();
  }
})();
