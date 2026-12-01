const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3618);

  try {
    console.log('=== UPAO-18: Gráficos Estadísticos de Ingresos ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 5: Recepcionista denegado (403)
    assert.strictEqual((await env.req('/api/reportes/graficos?periodo=mensual&anio=2026&mes=1', { headers: hdrRecep })).status, 403);
    assert.strictEqual((await env.req('/api/reportes/exportar?periodo=mensual&anio=2026&mes=1', { headers: hdrRecep })).status, 403);

    // Caso 4: Mes/Año futuro o inválido -> 400
    assert.strictEqual((await env.req('/api/reportes/graficos?periodo=mensual&anio=2099&mes=1', { headers: hdrDueno })).status, 400);
    assert.strictEqual((await env.req('/api/reportes/graficos?periodo=mensual&anio=2026&mes=13', { headers: hdrDueno })).status, 400);

    // Caso 3: Mes pasado sin ingresos
    const rEmpty = await env.req('/api/reportes/graficos?periodo=mensual&anio=2024&mes=1', { headers: hdrDueno });
    assert.strictEqual(rEmpty.status, 200);
    assert.strictEqual(rEmpty.data.tieneDatos, false);

    // Caso 1 & 2: Consulta actual y exportación CSV autenticada (sin token en URL)
    const nowAnio = new Date().getUTCFullYear();
    const rAnual = await env.req(`/api/reportes/graficos?periodo=anual&anio=${nowAnio}`, { headers: hdrDueno });
    assert.strictEqual(rAnual.status, 200);
    const rCsv = await env.req(`/api/reportes/exportar?periodo=anual&anio=${nowAnio}`, { headers: hdrDueno });
    assert.strictEqual(rCsv.status, 200);
    assert.ok((rCsv.headers.get('content-type') || '').includes('text/csv'));
    console.log('✅ [UPAO-18 | Caso 1-5] Gráficos, período vacío, futuro bloqueado, export CSV y RBAC verificados.');
  } finally {
    await env.cerrar();
  }
})();
