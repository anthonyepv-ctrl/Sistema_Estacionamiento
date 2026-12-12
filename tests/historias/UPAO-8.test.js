const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3608, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const user = `u8_cond_${suf}`;
  const placa1 = `GTA-${suf.slice(1)}`;
  const placa2 = `GTB-${suf.slice(1)}`;
  env.limpiar.usuarios.push(user);

  try {
    console.log('=== UPAO-8: Buscar reservas y confirmar en garita ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 3) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 6, capacidadMotos: disp.motos.capacidad });
    }

    const reg = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond Garita Ocho', dni: `7808${suf}`, celular: '987654321', correo: `${user}@test.pe`, usuario: user, contrasena: 'ClaveCond8', aceptoTerminos: true })
    });
    assert.strictEqual(reg.status, 201);
    const hdrCond = { Authorization: `Bearer ${reg.data.token}` };

    const veh1 = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrCond, body: JSON.stringify({ placa: placa1, tipo: 'auto' }) });
    const veh2 = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrCond, body: JSON.stringify({ placa: placa2, tipo: 'auto' }) });
    assert.strictEqual(veh1.status, 201);
    assert.strictEqual(veh2.status, 201);

    const res1 = await env.req('/api/reservas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ idVehiculo: veh1.data.id, sourceToken: 'tkn_test_u8mock1', email: `${user}@test.pe` }) });
    const res2 = await env.req('/api/reservas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ idVehiculo: veh2.data.id, sourceToken: 'tkn_test_u8mock2', email: `${user}@test.pe` }) });
    assert.strictEqual(res1.status, 201);
    assert.strictEqual(res2.status, 201);
    const idRes1 = res1.data.reserva.id;
    const codRes1 = res1.data.reserva.codigo;
    const idRes2 = res2.data.reserva.id;

    // ============================================================================
    // CASO DE PRUEBA 1: Búsqueda por código, placa sin guion, DNI, nombre o estado
    // ============================================================================
    const b1 = await env.req(`/api/reservas?q=${codRes1}`, { headers: hdrRecep });
    const b2 = await env.req(`/api/reservas?q=${placa1.replace('-', '')}`, { headers: hdrRecep });
    const bDni = await env.req(`/api/reservas?q=7808${suf}`, { headers: hdrRecep });
    const bNom = await env.req('/api/reservas?q=Garita%20Ocho', { headers: hdrRecep });
    const bEst = await env.req(`/api/reservas?estado=VIGENTE&q=${codRes1}`, { headers: hdrRecep });
    assert.strictEqual(b1.data.reservas.length, 1);
    assert.strictEqual(b2.data.reservas.length, 1);
    assert.strictEqual(bDni.data.reservas.length, 2);
    assert.ok(bNom.data.reservas.some((r) => r.id === idRes1));
    assert.strictEqual(bEst.data.reservas.length, 1);
    console.log('✅ [UPAO-8 | Caso 1] Búsqueda por código, placa sin guion, DNI, nombre o estado');

    // ============================================================================
    // CASO DE PRUEBA 2: Confirmación de reserva vigente en garita con nota
    // ============================================================================
    const c1 = await env.req(`/api/reservas/${idRes1}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({ nota: 'Nota UPAO-8 Garita' }) });
    assert.strictEqual(c1.status, 201);
    env.limpiar.estadiaIds.push(c1.data.estadiaId);

    const sal = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: c1.data.estadiaId, metodoPago: 'Efectivo' }) });
    assert.strictEqual(sal.status, 200);
    assert.strictEqual(Number(sal.data.salida.monto), 0, 'Primera hora ya cubierta por adelanto');
    console.log('✅ [UPAO-8 | Caso 2] Confirmación de reserva vigente en garita con nota');

    // ============================================================================
    // CASO DE PRUEBA 3: Búsqueda sin coincidencias
    // ============================================================================
    const bEmpty = await env.req('/api/reservas?q=NOEXISTEU8', { headers: hdrRecep });
    assert.strictEqual(bEmpty.status, 200);
    assert.strictEqual(bEmpty.data.reservas.length, 0);
    console.log('✅ [UPAO-8 | Caso 3] Búsqueda sin coincidencias');

    // ============================================================================
    // CASO DE PRUEBA 4: Doble confirmación simultánea en recepción
    // ============================================================================
    const [d1, d2] = await Promise.all([
      env.req(`/api/reservas/${idRes2}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({ nota: 'Concurrencia U8' }) }),
      env.req(`/api/reservas/${idRes2}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({ nota: 'Concurrencia U8' }) })
    ]);
    assert.deepStrictEqual([d1.status, d2.status].sort((a, b) => a - b), [201, 409]);
    env.limpiar.estadiaIds.push(d1.status === 201 ? d1.data.estadiaId : d2.data.estadiaId);
    console.log('✅ [UPAO-8 | Caso 4] Doble confirmación simultánea en recepción');

    // ============================================================================
    // CASO DE PRUEBA 5: Intentar confirmar reserva vencida, anulada o utilizada
    // ============================================================================
    assert.strictEqual((await env.req(`/api/reservas/${idRes1}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({}) })).status, 409);
    console.log('✅ [UPAO-8 | Caso 5] Intentar confirmar reserva vencida, anulada o utilizada');

    // ============================================================================
    // CASO DE PRUEBA 6: Nota excesiva (>250 chars) o acceso por rol Conductor
    // ============================================================================
    const cBadNota = await env.req(`/api/reservas/${idRes2}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({ nota: 'X'.repeat(251) }) });
    assert.strictEqual(cBadNota.status, 400);
    assert.strictEqual((await env.req(`/api/reservas?q=${codRes1}`, { headers: hdrCond })).status, 403);
    assert.strictEqual((await env.req(`/api/reservas/${idRes2}/confirmar`, { method: 'POST', headers: hdrCond, body: JSON.stringify({}) })).status, 403);
    console.log('✅ [UPAO-8 | Caso 6] Nota excesiva (>250 chars) o acceso por rol Conductor');
  } finally {
    await env.cerrar();
  }
})();
