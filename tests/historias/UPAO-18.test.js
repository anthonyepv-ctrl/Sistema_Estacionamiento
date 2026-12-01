const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3618);

  try {
    console.log('=== UPAO-18: Gráficos Estadísticos de Ingresos ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 5: Recepcionista y Conductor denegados (403)
    assert.strictEqual((await env.req('/api/reportes/graficos?periodo=mensual&anio=2026&mes=1', { headers: hdrRecep })).status, 403);
    assert.strictEqual((await env.req('/api/reportes/exportar?periodo=mensual&anio=2026&mes=1', { headers: hdrRecep })).status, 403);
    const suf = String((Date.now() % 8999) + 1000);
    const uCond = `u18_c_${suf}`;
    env.limpiar.usuarios.push(uCond);
    const rCond = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U18', dni: `7181${suf}`, celular: '987654321', correo: `${uCond}@test.pe`, usuario: uCond, contrasena: 'ClaveCond18', aceptoTerminos: true })
    });
    assert.strictEqual((await env.req('/api/reportes/graficos?periodo=mensual&anio=2026&mes=1', { headers: { Authorization: `Bearer ${rCond.data.token}` } })).status, 403);

    // Caso 4: Mes/Año futuro o inválido -> 400
    assert.strictEqual((await env.req('/api/reportes/graficos?periodo=mensual&anio=2099&mes=1', { headers: hdrDueno })).status, 400);
    assert.strictEqual((await env.req('/api/reportes/graficos?periodo=mensual&anio=2026&mes=13', { headers: hdrDueno })).status, 400);

    // Caso 3: Mes pasado sin ingresos
    const rEmpty = await env.req('/api/reportes/graficos?periodo=mensual&anio=2024&mes=1', { headers: hdrDueno });
    assert.strictEqual(rEmpty.status, 200);
    assert.strictEqual(rEmpty.data.tieneDatos, false);

    // Caso 1 & 2: Consulta mensual actual + anual + exportación CSV autenticada (rechazando ?token= en URL)
    const now = new Date();
    const nowAnio = now.getUTCFullYear();
    const nowMes = now.getUTCMonth() + 1;
    const rMensual = await env.req(`/api/reportes/graficos?periodo=mensual&anio=${nowAnio}&mes=${nowMes}`, { headers: hdrDueno });
    assert.strictEqual(rMensual.status, 200);
    assert.ok(Array.isArray(rMensual.data.serieDiaria) && Array.isArray(rMensual.data.totales.porMetodo));

    const rAnual = await env.req(`/api/reportes/graficos?periodo=anual&anio=${nowAnio}`, { headers: hdrDueno });
    assert.strictEqual(rAnual.status, 200);
    assert.ok(Array.isArray(rAnual.data.serieMensual));
    const rCsv = await env.req(`/api/reportes/exportar?periodo=anual&anio=${nowAnio}`, { headers: hdrDueno });
    assert.strictEqual(rCsv.status, 200);
    assert.ok((rCsv.headers.get('content-type') || '').includes('text/csv'));
    const token = hdrDueno.Authorization.replace('Bearer ', '');
    assert.strictEqual((await env.req(`/api/reportes/exportar?periodo=anual&anio=${nowAnio}&token=${encodeURIComponent(token)}`)).status, 401);
    console.log('✅ [UPAO-18 | Caso 1-5] Gráficos mensual/anual, período vacío, futuro bloqueado, export CSV segura y RBAC verificados.');
  } finally {
    await env.cerrar();
  }
})();
