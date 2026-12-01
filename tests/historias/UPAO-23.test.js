const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3623);
  const suf = String((Date.now() % 8999) + 1000);
  const userA = `u23_a_${suf}`;
  const userB = `u23_b_${suf}`;
  const placaA = `HCA-${suf.slice(1)}`;
  env.limpiar.usuarios.push(userA, userB);

  try {
    console.log('=== UPAO-23: Consultar Historial de Estadías del Conductor ===');
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 5: Sin sesión (401) o rol no Conductor (403)
    assert.strictEqual((await env.req('/api/conductor/historial')).status, 401);
    assert.strictEqual((await env.req('/api/conductor/historial', { headers: hdrRecep })).status, 403);

    const regA = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond H23 A', dni: `7831${suf}`, celular: '987654321', correo: `${userA}@test.pe`, usuario: userA, contrasena: 'ClaveCond23', aceptoTerminos: true })
    });
    const regB = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond H23 B', dni: `7832${suf}`, celular: '987654322', correo: `${userB}@test.pe`, usuario: userB, contrasena: 'ClaveCond23', aceptoTerminos: true })
    });
    const hdrA = { Authorization: `Bearer ${regA.data.token}` };
    const hdrB = { Authorization: `Bearer ${regB.data.token}` };

    // Caso 1: Conductor nuevo ve historial vacío
    const hEmpty = await env.req('/api/conductor/historial', { headers: hdrA });
    assert.strictEqual(hEmpty.status, 200);
    assert.strictEqual(hEmpty.data.estadias.length, 0);

    // Registrar vehículo A, generar estadía activa y luego cerrarla para probar filtros
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 1) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 2, capacidadMotos: disp.motos.capacidad });
    }
    await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaA, tipo: 'auto' }) });

    const ing = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaA, tipo: 'auto' }) });
    env.limpiar.estadiaIds.push(ing.data.id);

    // Caso 2, 3, 4: Filtro EN_COCHERA y aislamiento respecto de Conductor B
    const hEnCochera = await env.req('/api/conductor/historial?estado=EN_COCHERA', { headers: hdrA });
    assert.strictEqual(hEnCochera.data.estadias.length, 1);
    const hB = await env.req('/api/conductor/historial', { headers: hdrB });
    assert.strictEqual(hB.data.estadias.length, 0, 'Conductor B no debe ver movimientos del Conductor A');

    await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: ing.data.id, metodoPago: 'Efectivo' }) });
    const hFin = await env.req('/api/conductor/historial?estado=FINALIZADA', { headers: hdrA });
    assert.strictEqual(hFin.data.estadias.length, 1);
    console.log('✅ [UPAO-23 | Caso 1-5] Historial vacío, filtros EN_COCHERA/FINALIZADA, aislamiento y RBAC verificados.');
  } finally {
    await env.cerrar();
  }
})();
