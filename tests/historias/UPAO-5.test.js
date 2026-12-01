const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3605, { rateLimitAuth: 15 });

  try {
    console.log('=== UPAO-5: Seguridad, Anti-Bot, XSS, SQLi e IDOR ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };

    // Caso 2: Payload > 100KB -> 413
    const r413 = await env.req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usuario: 'x'.repeat(130000), contrasena: '123' })
    });
    assert.strictEqual(r413.status, 413);

    // Caso 3 & 4: SQLi/XSS y parámetros desbordados INT4 -> 400/401 controlado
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
    const rNan = await env.req('/api/tarifas/abc', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 5, precioFraccion: 2 }) });
    const rOver = await env.req('/api/tarifas/99999999999', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 5, precioFraccion: 2 }) });
    assert.strictEqual(rNan.status, 400);
    assert.strictEqual(rOver.status, 400);

    // Caso 5: Cabeceras seguras (CSP, X-Frame-Options, nosniff) + rechazo de token en URL
    const token = hdrDueno.Authorization.replace('Bearer ', '');
    const rUrlToken = await env.req(`/api/reportes/exportar?periodo=anual&anio=2026&token=${encodeURIComponent(token)}`);
    assert.strictEqual(rUrlToken.status, 401);
    assert.ok(rUrlToken.headers.get('content-security-policy'), 'Debe incluir CSP');
    assert.strictEqual(rUrlToken.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(rUrlToken.headers.get('x-frame-options'), 'Debe incluir X-Frame-Options');

    // Caso 1: Rate limit (429) ante ráfaga
    let hit429 = false;
    for (let i = 0; i < 20; i++) {
      const r = await env.req('/api/auth/login', { method: 'POST', body: JSON.stringify({ usuario: 'admin', contrasena: 'bad' }) });
      if (r.status === 429) { hit429 = true; break; }
    }
    assert.ok(hit429, 'Debe activar bloqueo 429 ante ráfaga de intentos');
    console.log('✅ [UPAO-5 | Caso 1-5] Rate limit 429, 413, INT4, SQLi, CSP y rechazo ?token= verificados.');
  } finally {
    await env.cerrar();
  }
})();
