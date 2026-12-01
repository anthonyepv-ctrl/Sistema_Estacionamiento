const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3611);
  const suf = String((Date.now() % 899) + 100);
  const placa = `ALA-${suf}`;

  try {
    console.log('=== UPAO-11: Ver Estado de Espacios y Capacidad ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 5: Recepcionista bloqueado al modificar capacidad (403)
    const rForb = await env.req('/api/espacios/capacidad', { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ capacidadAutos: 15, capacidadMotos: 10 }) });
    assert.strictEqual(rForb.status, 403);

    // Caso 4: Capacidad 0, negativa o > 5000 rechazada (400)
    for (const bad of [0, -5, 5001]) {
      const rBad = await env.req('/api/espacios/capacidad', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ capacidadAutos: bad, capacidadMotos: 10 }) });
      assert.strictEqual(rBad.status, 400);
    }

    // Caso 1, 2, 3: Descuento real al ingresar vehículo y bloqueo al intentar reducir debajo de ocupados
    const disp0 = (await env.req('/api/espacios', { headers: hdrDueno })).data;
    const capPrueba = disp0.autos.ocupados + disp0.autos.reservasVigentes + 2;
    const rCapOk = await env.req('/api/espacios/capacidad', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ capacidadAutos: capPrueba, capacidadMotos: disp0.motos.capacidad }) });
    assert.strictEqual(rCapOk.status, 200);

    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa, tipo: 'auto', nota: 'Nota aforo U11' }) });
    assert.strictEqual(rIng.status, 201);
    env.limpiar.estadiaIds.push(rIng.data.id);

    let disp1 = (await env.req('/api/espacios', { headers: hdrDueno })).data;
    assert.strictEqual(disp1.autos.disponibles, 1);
    assert.ok(disp1.vehiculosActivos.some((v) => v.placa === placa), 'vehiculosActivos debe listar la placa ingresada');
    const cfgDb = await env.prisma.configuracionEspacios.findUnique({ where: { id: 1 } });
    assert.strictEqual(cfgDb.capacidadAutos, capPrueba, 'Capacidad actualizada debe persistir en PostgreSQL');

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
    console.log('✅ [UPAO-11 | Caso 1-5] Aforo tiempo real, listado activo, persistencia BD, límites 1..5000 y RBAC verificados.');
  } finally {
    await env.cerrar();
  }
})();
