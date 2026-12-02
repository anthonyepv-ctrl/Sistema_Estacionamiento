const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3611);
  const suf = String((Date.now() % 899) + 100);
  const placa = `ALA-${suf}`;

  try {
    console.log('=== UPAO-11: Ver estado de espacios y capacidad ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // ============================================================================
    // CASO DE PRUEBA 1: Visualizar aforo descontando estadías y reservas vigentes
    // ============================================================================
    const disp0 = (await env.req('/api/espacios', { headers: hdrDueno })).data;
    const capPrueba = disp0.autos.ocupados + disp0.autos.reservasVigentes + 2;
    assert.strictEqual((await env.req('/api/espacios/capacidad', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ capacidadAutos: capPrueba, capacidadMotos: disp0.motos.capacidad }) })).status, 200);

    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa, tipo: 'auto', nota: 'Nota aforo U11' }) });
    assert.strictEqual(rIng.status, 201);
    env.limpiar.estadiaIds.push(rIng.data.id);

    let disp1 = (await env.req('/api/espacios', { headers: hdrDueno })).data;
    assert.strictEqual(disp1.autos.disponibles, 1);
    assert.ok(disp1.vehiculosActivos.some((v) => v.placa === placa), 'vehiculosActivos debe listar la placa ingresada');
    console.log('✅ [UPAO-11 | Caso 1] Visualizar aforo descontando estadías y reservas vigentes');

    // ============================================================================
    // CASO DE PRUEBA 2: Actualizar capacidad máxima como dueño
    // ============================================================================
    const nuevaCap = capPrueba + 3;
    const rCapOk = await env.req('/api/espacios/capacidad', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ capacidadAutos: nuevaCap, capacidadMotos: disp1.motos.capacidad }) });
    assert.strictEqual(rCapOk.status, 200);
    const cfgDb = await env.prisma.configuracionEspacios.findUnique({ where: { id: 1 } });
    assert.strictEqual(cfgDb.capacidadAutos, nuevaCap, 'Capacidad actualizada debe persistir en PostgreSQL');
    console.log('✅ [UPAO-11 | Caso 2] Actualizar capacidad máxima como dueño');

    // ============================================================================
    // CASO DE PRUEBA 3: Reducir capacidad por debajo del aforo comprometido
    // ============================================================================
    if (disp1.autos.ocupados < 2) {
      const rIng2 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: `ALB-${suf}`, tipo: 'auto' }) });
      assert.strictEqual(rIng2.status, 201);
      env.limpiar.estadiaIds.push(rIng2.data.id);
      disp1 = (await env.req('/api/espacios', { headers: hdrDueno })).data;
    }
    const rUnder = await env.req('/api/espacios/capacidad', {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ capacidadAutos: disp1.autos.ocupados - 1, capacidadMotos: disp1.motos.capacidad })
    });
    assert.strictEqual(rUnder.status, 400, 'No debe reducir capacidad por debajo del aforo ocupado');
    console.log('✅ [UPAO-11 | Caso 3] Reducir capacidad por debajo del aforo comprometido');

    // ============================================================================
    // CASO DE PRUEBA 4: Capacidad cero, negativa o mayor a 5000
    // ============================================================================
    for (const bad of [0, -5, 5001]) {
      const rBad = await env.req('/api/espacios/capacidad', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ capacidadAutos: bad, capacidadMotos: 10 }) });
      assert.strictEqual(rBad.status, 400);
    }
    console.log('✅ [UPAO-11 | Caso 4] Capacidad cero, negativa o mayor a 5000');

    // ============================================================================
    // CASO DE PRUEBA 5: Modificación de capacidad por rol no autorizado
    // ============================================================================
    const rForb = await env.req('/api/espacios/capacidad', { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ capacidadAutos: 15, capacidadMotos: 10 }) });
    assert.strictEqual(rForb.status, 403);
    console.log('✅ [UPAO-11 | Caso 5] Modificación de capacidad por rol no autorizado');
  } finally {
    await env.cerrar();
  }
})();
