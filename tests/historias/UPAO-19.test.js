const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3619);

  try {
    console.log('=== UPAO-19: Consultar Nivel de Ocupación y Afluencia ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 5: Recepcionista y Conductor denegados (403)
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2026-11-10', { headers: hdrRecep })).status, 403);
    const suf = String((Date.now() % 8999) + 1000);
    const uCond = `u19_c_${suf}`;
    env.limpiar.usuarios.push(uCond);
    const rCond = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U19', dni: `7191${suf}`, celular: '987654321', correo: `${uCond}@test.pe`, usuario: uCond, contrasena: 'ClaveCond19', aceptoTerminos: true })
    });
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2026-11-10', { headers: { Authorization: `Bearer ${rCond.data.token}` } })).status, 403);

    // Caso 3 & 4: Rango invertido y fecha futura -> 400
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-25&fechaFin=2026-11-01', { headers: hdrDueno })).status, 400);
    assert.strictEqual((await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2099-12-31', { headers: hdrDueno })).status, 400);

    // Caso 1 & 2: Rango válido (tarjetas resumen + bloques horarios) + exportación CSV + botón Imprimir/PDF presente en UI
    const rOk = await env.req('/api/ocupacion?fechaInicio=2026-11-01&fechaFin=2026-11-27', { headers: hdrDueno });
    assert.strictEqual(rOk.status, 200);
    assert.strictEqual(typeof rOk.data.resumen.totalAutos, 'number');
    assert.strictEqual(typeof rOk.data.resumen.totalMotos, 'number');
    assert.strictEqual(typeof rOk.data.resumen.aforoMaximoSimultaneo, 'number');
    assert.ok(Array.isArray(rOk.data.bloquesHorarios));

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
    console.log('✅ [UPAO-19 | Caso 1-5] Ocupación, CSV, botón Imprimir/PDF, rango invertido, futura y RBAC verificados.');
  } finally {
    await env.cerrar();
  }
})();
