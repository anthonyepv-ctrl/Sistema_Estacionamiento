const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3622, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const userA = `u22_a_${suf}`;
  const userB = `u22_b_${suf}`;
  env.limpiar.usuarios.push(userA, userB);

  try {
    console.log('=== UPAO-22: Anular reserva ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 5) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 8, capacidadMotos: disp.motos.capacidad });
    }

    const regA = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Veintidos A', dni: `7822${suf}`, celular: '987654321', correo: `${userA}@test.pe`, usuario: userA, contrasena: 'ClaveCond22', aceptoTerminos: true })
    });
    const regB = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Veintidos B', dni: `7823${suf}`, celular: '987654322', correo: `${userB}@test.pe`, usuario: userB, contrasena: 'ClaveCond22', aceptoTerminos: true })
    });
    const hdrA = { Authorization: `Bearer ${regA.data.token}` };
    const hdrB = { Authorization: `Bearer ${regB.data.token}` };

    const crearReserva = async (prefijo, idx) => {
      const rv = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: `${prefijo}-${suf.slice(1)}`, tipo: 'auto' }) });
      assert.strictEqual(rv.status, 201);
      const rr = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: rv.data.id, sourceToken: `tkn_test_u22mock${idx}`, email: `${userA}@test.pe` }) });
      assert.strictEqual(rr.status, 201);
      return rr.data.reserva;
    };

    const r1 = await crearReserva('DBA', 1);
    const r2 = await crearReserva('DBB', 2);
    const r3 = await crearReserva('DBC', 3);
    const r4 = await crearReserva('DBD', 4);

    // ============================================================================
    // CASO DE PRUEBA 1: Anulación exitosa con reembolso y liberación de cupo
    // ============================================================================
    const dispAntesAnu = (await env.req('/api/publico/disponibilidad')).data.autos.disponibles;
    const refundsAntes = env.mock.getRefunds();
    const rAnu1 = await env.req(`/api/reservas/${r1.id}`, { method: 'DELETE', headers: hdrA });
    assert.strictEqual(rAnu1.status, 200);
    assert.strictEqual(rAnu1.data.reserva.estado, 'ANULADA');
    assert.strictEqual(rAnu1.data.reserva.estadoPago, 'REEMBOLSADO');
    assert.strictEqual(env.mock.getRefunds() - refundsAntes, 1);
    assert.strictEqual((await env.req('/api/publico/disponibilidad')).data.autos.disponibles, dispAntesAnu + 1, 'Anulación debe liberar +1 cupo inmediatamente');
    console.log('✅ [UPAO-22 | Caso 1] Anulación exitosa con reembolso y liberación de cupo');

    // ============================================================================
    // CASO DE PRUEBA 2: Doble clic simultáneo en el botón Anular
    // ============================================================================
    const refundsAntes2 = env.mock.getRefunds();
    const [d1, d2] = await Promise.all([
      env.req(`/api/reservas/${r2.id}`, { method: 'DELETE', headers: hdrA }),
      env.req(`/api/reservas/${r2.id}`, { method: 'DELETE', headers: hdrA })
    ]);
    assert.deepStrictEqual([d1.status, d2.status].sort((a, b) => a - b), [200, 409]);
    assert.strictEqual(env.mock.getRefunds() - refundsAntes2, 1);
    console.log('✅ [UPAO-22 | Caso 2] Doble clic simultáneo en el botón Anular');

    // ============================================================================
    // CASO DE PRUEBA 3: Anular al mismo tiempo que recepción confirma el ingreso
    // ============================================================================
    const [rAnu, rConf] = await Promise.all([
      env.req(`/api/reservas/${r3.id}`, { method: 'DELETE', headers: hdrA }),
      env.req(`/api/reservas/${r3.id}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({}) })
    ]);
    const ganoAnu = rAnu.status === 200 ? 1 : 0;
    const ganoConf = rConf.status === 201 ? 1 : 0;
    assert.strictEqual(ganoAnu + ganoConf, 1, 'Solo una operación debe triunfar');
    if (rConf.status === 201 && rConf.data?.estadiaId) {
      env.limpiar.estadiaIds.push(rConf.data.estadiaId);
    }
    console.log('✅ [UPAO-22 | Caso 3] Anular al mismo tiempo que recepción confirma el ingreso');

    // ============================================================================
    // CASO DE PRUEBA 4: Intentar anular reserva ya anulada, utilizada o vencida
    // ============================================================================
    assert.strictEqual((await env.req(`/api/reservas/${r1.id}`, { method: 'DELETE', headers: hdrA })).status, 409);
    await env.prisma.reserva.update({ where: { id: r2.id }, data: { estado: 'VIGENTE', fechaLimite: new Date(Date.now() - 60000) } });
    assert.strictEqual((await env.req(`/api/reservas/${r2.id}`, { method: 'DELETE', headers: hdrA })).status, 409);
    console.log('✅ [UPAO-22 | Caso 4] Intentar anular reserva ya anulada, utilizada o vencida');

    // ============================================================================
    // CASO DE PRUEBA 5: Fallo de comunicación con Culqi durante el reembolso
    // ============================================================================
    env.mock.setForceRefundFail(true);
    const rFail = await env.req(`/api/reservas/${r4.id}`, { method: 'DELETE', headers: hdrA });
    assert.strictEqual(rFail.status, 502);
    env.mock.setForceRefundFail(false);
    const mias = (await env.req('/api/reservas/mias', { headers: hdrA })).data.reservas;
    assert.strictEqual(mias.find((r) => r.id === r4.id)?.estado, 'VIGENTE', 'Fallo Culqi debe mantener reserva VIGENTE');
    console.log('✅ [UPAO-22 | Caso 5] Fallo de comunicación con Culqi durante el reembolso');

    // ============================================================================
    // CASO DE PRUEBA 6: Intentar anular reserva de otro conductor
    // ============================================================================
    const rAjeno = await env.req(`/api/reservas/${r4.id}`, { method: 'DELETE', headers: hdrB });
    assert.ok([403, 404].includes(rAjeno.status));
    console.log('✅ [UPAO-22 | Caso 6] Intentar anular reserva de otro conductor');
  } finally {
    await env.cerrar();
  }
})();
