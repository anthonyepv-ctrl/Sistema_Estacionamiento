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

    // Caso 5: Recepcionista puede consultar (200) pero no modificar (403); Conductor bloqueado (403)
    assert.strictEqual((await env.req('/api/tarifas', { headers: hdrRecep })).status, 200);
    const rForb = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ precioHora: 5, precioFraccion: 2.5 }) });
    assert.strictEqual(rForb.status, 403);
    const suf = String((Date.now() % 8999) + 1000);
    const uCond = `u16_cond_${suf}`;
    env.limpiar.usuarios.push(uCond);
    const regC = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U16', dni: `7161${suf}`, celular: '987654321', correo: `${uCond}@test.pe`, usuario: uCond, contrasena: 'ClaveCond16', aceptoTerminos: true })
    });
    const hdrCond = { Authorization: `Bearer ${regC.data.token}` };
    assert.strictEqual((await env.req('/api/tarifas', { headers: hdrCond })).status, 403);

    // Caso 3 & 4: Negativo, cero, vacío, >999.99, no numérico o >2 decimales -> 400
    for (const bad of [{ precioHora: -5, precioFraccion: 2 }, { precioHora: 0, precioFraccion: 2 }, { precioHora: '', precioFraccion: 2 }, { precioHora: 1000, precioFraccion: 2 }, { precioHora: 'abc', precioFraccion: 2 }, { precioHora: 5.555, precioFraccion: 2 }]) {
      const rBad = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify(bad) });
      assert.strictEqual(rBad.status, 400);
    }

    // Caso 1 & 2: Actualizar Auto y Moto y verificar que se aplica en nuevo ingreso/salida
    const rOkA = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 7.0, precioFraccion: 3.25 }) });
    const rOkM = await env.req(`/api/tarifas/${tMoto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 3.0, precioFraccion: 1.5 }) });
    assert.strictEqual(rOkA.status, 200);
    assert.strictEqual(rOkM.status, 200);
    assert.ok(rOkA.data.mensaje.includes('Tarifa actualizada correctamente'));

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 1) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 2, capacidadMotos: disp.motos.capacidad });
    }
    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: `TFA-${suf.slice(1)}`, tipo: 'auto' }) });
    assert.strictEqual(rIng.status, 201);
    env.limpiar.estadiaIds.push(rIng.data.id);
    const rSal = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: rIng.data.id, metodoPago: 'Efectivo' }) });
    assert.strictEqual(rSal.status, 200);
    assert.strictEqual(Number(rSal.data.salida.monto), 3.25, 'La salida debe aplicar la tarifa recién actualizada');
    console.log('✅ [UPAO-16 | Caso 1-5] Consulta, actualización aplicada en salida, límites y RBAC verificados.');
  } finally {
    for (const t of origTarifas) {
      await env.prisma.tarifa.update({ where: { id: t.id }, data: { precioHora: t.precioHora, precioFraccion: t.precioFraccion } });
    }
    await env.cerrar();
  }
})();
