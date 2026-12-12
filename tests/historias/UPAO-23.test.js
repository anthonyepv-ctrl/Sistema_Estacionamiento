const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3623, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const userA = `u23_a_${suf}`;
  const userB = `u23_b_${suf}`;
  const placaA = `HCA-${suf.slice(1)}`;
  const placaA2 = `HCB-${suf.slice(1)}`;
  env.limpiar.usuarios.push(userA, userB);

  try {
    console.log('=== UPAO-23: Consultar historial de estados ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });

    const regA = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond H Veintitres A', dni: `7831${suf}`, celular: '987654321', correo: `${userA}@test.pe`, usuario: userA, contrasena: 'ClaveCond23', aceptoTerminos: true })
    });
    const regB = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond H Veintitres B', dni: `7832${suf}`, celular: '987654322', correo: `${userB}@test.pe`, usuario: userB, contrasena: 'ClaveCond23', aceptoTerminos: true })
    });
    const hdrA = { Authorization: `Bearer ${regA.data.token}` };
    const hdrB = { Authorization: `Bearer ${regB.data.token}` };

    // ============================================================================
    // CASO DE PRUEBA 1: Conductor nuevo sin estadías previas
    // ============================================================================
    const hEmpty = await env.req('/api/conductor/historial', { headers: hdrA });
    assert.strictEqual(hEmpty.status, 200);
    assert.strictEqual(hEmpty.data.estadias.length, 0);
    console.log('✅ [UPAO-23 | Caso 1] Conductor nuevo sin estadías previas');

    // ============================================================================
    // CASO DE PRUEBA 2: Historial con estadía activa, finalizada y reserva
    // ============================================================================
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 3) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 4, capacidadMotos: disp.motos.capacidad });
    }
    const vehA = (await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaA, tipo: 'auto' }) })).data;
    await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaA2, tipo: 'auto' }) });

    const resA = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vehA.id, sourceToken: 'tkn_test_u23res01', email: `${userA}@test.pe` }) });
    assert.strictEqual(resA.status, 201);
    const confA = await env.req(`/api/reservas/${resA.data.reserva.id}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({}) });
    assert.strictEqual(confA.status, 201);
    env.limpiar.estadiaIds.push(confA.data.estadiaId);
    await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: confA.data.estadiaId, metodoPago: 'Efectivo' }) });

    const ingActiva = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaA2, tipo: 'auto' }) });
    assert.strictEqual(ingActiva.status, 201);
    env.limpiar.estadiaIds.push(ingActiva.data.id);

    const hTodas = await env.req('/api/conductor/historial', { headers: hdrA });
    assert.strictEqual(hTodas.status, 200);
    assert.strictEqual(hTodas.data.estadias.length, 2);
    const conRes = hTodas.data.estadias.find((e) => e.placa === placaA);
    assert.strictEqual(conRes.codigoReserva, resA.data.reserva.codigo);
    assert.ok(conRes.montoAdelanto > 0);
    assert.strictEqual(conRes.metodoPago, 'Efectivo');
    console.log('✅ [UPAO-23 | Caso 2] Historial con estadía activa, finalizada y reserva');

    // ============================================================================
    // CASO DE PRUEBA 3: Filtrar historial por En cochera y Finalizadas
    // ============================================================================
    const hEnCochera = await env.req('/api/conductor/historial?estado=EN_COCHERA', { headers: hdrA });
    assert.strictEqual(hEnCochera.data.estadias.length, 1);
    assert.strictEqual(hEnCochera.data.estadias[0].placa, placaA2);

    const hFin = await env.req('/api/conductor/historial?estado=FINALIZADA', { headers: hdrA });
    assert.strictEqual(hFin.data.estadias.length, 1);
    assert.strictEqual(hFin.data.estadias[0].placa, placaA);
    console.log('✅ [UPAO-23 | Caso 3] Filtrar historial por En cochera y Finalizadas');

    // ============================================================================
    // CASO DE PRUEBA 4: Aislamiento de historial entre dos conductores
    // ============================================================================
    const hB = await env.req('/api/conductor/historial', { headers: hdrB });
    assert.strictEqual(hB.data.estadias.length, 0, 'Conductor B no debe ver movimientos del Conductor A');
    console.log('✅ [UPAO-23 | Caso 4] Aislamiento de historial entre dos conductores');

    // ============================================================================
    // CASO DE PRUEBA 5: Acceso sin sesión o con rol Recepcionista/Dueño
    // ============================================================================
    assert.strictEqual((await env.req('/api/conductor/historial')).status, 401);
    assert.strictEqual((await env.req('/api/conductor/historial', { headers: hdrRecep })).status, 403);
    assert.strictEqual((await env.req('/api/conductor/historial', { headers: hdrDueno })).status, 403);
    console.log('✅ [UPAO-23 | Caso 5] Acceso sin sesión o con rol Recepcionista/Dueño');
  } finally {
    await env.cerrar();
  }
})();
