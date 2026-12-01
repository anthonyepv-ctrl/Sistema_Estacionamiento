const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3616);
  const origTarifas = await env.prisma.tarifa.findMany();

  try {
    console.log('=== UPAO-16: Configurar Tarifas ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    const tarifas = (await env.req('/api/tarifas', { headers: hdrDueno })).data;
    const tAuto = tarifas.find((t) => t.tipo.toLowerCase().includes('auto'));
    const tMoto = tarifas.find((t) => t.tipo.toLowerCase().includes('moto'));
    assert.ok(tAuto && tMoto, 'Deben existir tarifas activas de auto y moto');

    // Caso 5: Recepcionista bloqueado (403)
    const rForb = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ precioHora: 5, precioFraccion: 2.5 }) });
    assert.strictEqual(rForb.status, 403);

    // Caso 3 & 4: Negativo, cero, vacío o >2 decimales -> 400
    for (const bad of [{ precioHora: -5, precioFraccion: 2 }, { precioHora: 0, precioFraccion: 2 }, { precioHora: 'abc', precioFraccion: 2 }, { precioHora: 5.555, precioFraccion: 2 }]) {
      const rBad = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify(bad) });
      assert.strictEqual(rBad.status, 400);
    }

    // Caso 1 & 2: Actualizar Auto y Moto
    const rOkA = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 5.5, precioFraccion: 2.5 }) });
    const rOkM = await env.req(`/api/tarifas/${tMoto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 3.0, precioFraccion: 1.5 }) });
    assert.strictEqual(rOkA.status, 200);
    assert.strictEqual(rOkM.status, 200);
    assert.ok(rOkA.data.mensaje.includes('Tarifa actualizada correctamente'));
    console.log('✅ [UPAO-16 | Caso 1-5] Consulta, actualización válida, límites y RBAC verificados.');
  } finally {
    for (const t of origTarifas) {
      await env.prisma.tarifa.update({ where: { id: t.id }, data: { precioHora: t.precioHora, precioFraccion: t.precioFraccion } });
    }
    await env.cerrar();
  }
})();
