const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3616);
  const origTarifas = await env.prisma.tarifa.findMany();
  const suf = String((Date.now() % 8999) + 1000);
  const uCond = `u16_cond_${suf}`;
  env.limpiar.usuarios.push(uCond);

  try {
    console.log('=== UPAO-16: Configurar tarifas ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    const tarifas = (await env.req('/api/tarifas', { headers: hdrDueno })).data;
    const tAuto = tarifas.find((t) => t.tipo.toLowerCase().includes('auto'));
    const tMoto = tarifas.find((t) => t.tipo.toLowerCase().includes('moto'));
    assert.ok(tAuto && tMoto, 'Deben existir tarifas activas de auto y moto');

    // ============================================================================
    // CASO DE PRUEBA 1: Actualizar tarifa válida de automóvil
    // ============================================================================
    const rOkA = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 7.0, precioFraccion: 3.25 }) });
    assert.strictEqual(rOkA.status, 200);
    assert.ok(rOkA.data.mensaje.includes('Tarifa actualizada correctamente'));

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 1) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 2, capacidadMotos: disp.motos.capacidad });
    }
    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: `TFA-${suf.slice(1)}`, tipo: 'auto' }) });
    assert.strictEqual(rIng.status, 201);
    env.limpiar.estadiaIds.push(rIng.data.id);
    const rSal = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: rIng.data.id, metodoPago: 'Yape' }) });
    assert.strictEqual(rSal.status, 200);
    assert.strictEqual(Number(rSal.data.salida.monto), 3.25, 'La salida electrónica debe aplicar el monto exacto de la tarifa recién actualizada');

    const rIngEfec = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: `TFB-${suf.slice(1)}`, tipo: 'auto' }) });
    assert.strictEqual(rIngEfec.status, 201);
    env.limpiar.estadiaIds.push(rIngEfec.data.id);
    const rSalEfec = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: rIngEfec.data.id, metodoPago: 'Efectivo' }) });
    assert.strictEqual(rSalEfec.status, 200);
    assert.strictEqual(Number(rSalEfec.data.salida.monto), 3.20, 'El cobro en Efectivo debe aplicar redondeo BCRP a S/ 0.10 a favor del consumidor');
    assert.strictEqual(Number(rSalEfec.data.salida.redondeoBcrp), 0.05, 'Debe devolver el descuento de redondeo BCRP (S/ 0.05)');
    console.log('✅ [UPAO-16 | Caso 1] Actualizar tarifa válida de automóvil');

    // ============================================================================
    // CASO DE PRUEBA 1B: La tarifa histórica no se sobrescribe al cambiar precios
    // ============================================================================
    const rOkA2 = await env.req(`/api/tarifas/${rOkA.data.id}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ precioHora: 8.0, precioFraccion: 4.0 })
    });
    assert.strictEqual(rOkA2.status, 200);
    const estHist = await env.prisma.estadia.findUnique({
      where: { id: rIng.data.id },
      select: { tarifa: { select: { precioHora: true, precioFraccion: true } } }
    });
    assert.strictEqual(Number(estHist.tarifa.precioHora), 7.0, 'La estadía histórica debe conservar la tarifa con la que se cobró');
    assert.strictEqual(Number(estHist.tarifa.precioFraccion), 3.25, 'La fracción histórica no debe sobrescribirse');
    console.log('✅ [UPAO-16 | Caso 1B] La tarifa histórica se conserva al versionar precios');

    // ============================================================================
    // CASO DE PRUEBA 2: Actualizar tarifa válida de motocicleta
    // ============================================================================
    const rOkM = await env.req(`/api/tarifas/${tMoto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ precioHora: 3.0, precioFraccion: 1.5 }) });
    assert.strictEqual(rOkM.status, 200);
    assert.ok(rOkM.data.mensaje.includes('Tarifa actualizada correctamente'));
    console.log('✅ [UPAO-16 | Caso 2] Actualizar tarifa válida de motocicleta');

    // ============================================================================
    // CASO DE PRUEBA 3: Tarifa negativa, cero o vacía
    // ============================================================================
    for (const bad of [{ precioHora: -5, precioFraccion: 2 }, { precioHora: 0, precioFraccion: 2 }, { precioHora: '', precioFraccion: 2 }, { precioHora: 1000, precioFraccion: 2 }]) {
      const rBad = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify(bad) });
      assert.strictEqual(rBad.status, 400);
    }
    console.log('✅ [UPAO-16 | Caso 3] Tarifa negativa, cero o vacía');

    // ============================================================================
    // CASO DE PRUEBA 4: Caracteres no numéricos o más de dos decimales
    // ============================================================================
    for (const bad of [{ precioHora: 'abc', precioFraccion: 2 }, { precioHora: 5.555, precioFraccion: 2 }]) {
      const rBad = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrDueno, body: JSON.stringify(bad) });
      assert.strictEqual(rBad.status, 400);
    }
    console.log('✅ [UPAO-16 | Caso 4] Caracteres no numéricos o más de dos decimales');

    // ============================================================================
    // CASO DE PRUEBA 5: Modificación por rol no autorizado
    // ============================================================================
    assert.strictEqual((await env.req('/api/tarifas', { headers: hdrRecep })).status, 200);
    const rForb = await env.req(`/api/tarifas/${tAuto.id}`, { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ precioHora: 5, precioFraccion: 2.5 }) });
    assert.strictEqual(rForb.status, 403);

    const regC = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Dieciseis', dni: `7161${suf}`, celular: '987654321', correo: `${uCond}@test.pe`, usuario: uCond, contrasena: 'ClaveCond16', aceptoTerminos: true })
    });
    const hdrCond = { Authorization: `Bearer ${regC.data.token}` };
    assert.strictEqual((await env.req('/api/tarifas', { headers: hdrCond })).status, 403);
    console.log('✅ [UPAO-16 | Caso 5] Modificación por rol no autorizado');
  } finally {
    const origIds = new Set(origTarifas.map((t) => t.id));
    for (const idEst of env.limpiar.estadiaIds) {
      const est = await env.prisma.estadia.findUnique({ where: { id: idEst }, select: { idPago: true } }).catch(() => null);
      await env.prisma.estadia.deleteMany({ where: { id: idEst } }).catch(() => {});
      if (est && est.idPago) {
        await env.prisma.pago.deleteMany({ where: { id: est.idPago } }).catch(() => {});
      }
    }
    env.limpiar.estadiaIds.length = 0;
    const allTarifas = await env.prisma.tarifa.findMany();
    for (const t of allTarifas) {
      if (!origIds.has(t.id)) {
        await env.prisma.tarifa.delete({ where: { id: t.id } }).catch(() => {});
      }
    }
    for (const t of origTarifas) {
      await env.prisma.tarifa.update({ where: { id: t.id }, data: { precioHora: t.precioHora, precioFraccion: t.precioFraccion, estado: t.estado } });
    }
    await env.cerrar();
  }
})();
