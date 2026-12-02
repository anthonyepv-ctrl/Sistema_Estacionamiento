const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3605, { rateLimitAuth: 15 });

  try {
    console.log('=== UPAO-5: Seguridad API y anti-bot ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };

    // ============================================================================
    // CASO DE PRUEBA 1: Bloqueo ante intentos masivos de fuerza bruta
    // ============================================================================
    let hit429 = false;
    for (let i = 0; i < 20; i++) {
      const r = await env.req('/api/auth/login', {
        method: 'POST',
        headers: { 'X-Forwarded-For': '10.5.5.1' },
        body: JSON.stringify({ usuario: 'admin', contrasena: 'bad' })
      });
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.ok(hit429, 'Debe activar bloqueo 429 ante ráfaga de intentos');
    console.log('✅ [UPAO-5 | Caso 1] Bloqueo ante intentos masivos de fuerza bruta');

    // ============================================================================
    // CASO DE PRUEBA 2: Rechazo de petición con cuerpo de datos masivo
    // ============================================================================
    const r413 = await env.req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usuario: 'x'.repeat(130000), contrasena: '123' })
    });
    assert.strictEqual(r413.status, 413);
    console.log('✅ [UPAO-5 | Caso 2] Rechazo de petición con cuerpo de datos masivo');

    // ============================================================================
    // CASO DE PRUEBA 3: Intento de inyección SQL o scripts maliciosos (XSS)
    // ============================================================================
    const rSqli = await env.req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usuario: "' OR 1=1 --", contrasena: '123' })
    });
    assert.strictEqual(rSqli.status, 401);
    const rXssReg = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: '<script>alert(1)</script>', dni: '79991111', celular: '987654321', correo: 'xss@test.pe', usuario: 'xss_u5', contrasena: 'ClaveXss1', aceptoTerminos: true })
    });
    assert.strictEqual(rXssReg.status, 400);
    console.log('✅ [UPAO-5 | Caso 3] Intento de inyección SQL o scripts maliciosos (XSS)');

    // ============================================================================
    // CASO DE PRUEBA 4: Parámetros inválidos o números desbordados en rutas
    // ============================================================================
    const rNan = await env.req('/api/tarifas/abc', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 5, precioFraccion: 2 }) });
    const rOver = await env.req('/api/tarifas/99999999999', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 5, precioFraccion: 2 }) });
    assert.strictEqual(rNan.status, 400);
    assert.strictEqual(rOver.status, 400);
    console.log('✅ [UPAO-5 | Caso 4] Parámetros inválidos o números desbordados en rutas');

    // ============================================================================
    // CASO DE PRUEBA 5: Descarga segura sin exponer sesión en la URL
    // ============================================================================
    const token = hdrDueno.Authorization.replace('Bearer ', '');
    const rUrlToken = await env.req(`/api/reportes/exportar?periodo=anual&anio=2026&token=${encodeURIComponent(token)}`);
    assert.strictEqual(rUrlToken.status, 401);
    assert.ok(rUrlToken.headers.get('content-security-policy'), 'Debe incluir CSP');
    assert.strictEqual(rUrlToken.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(rUrlToken.headers.get('x-frame-options'), 'Debe incluir X-Frame-Options');
    console.log('✅ [UPAO-5 | Caso 5] Descarga segura sin exponer sesión en la URL');
  } finally {
    await env.cerrar();
  }
})();
