const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3622, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const userA = `u22_a_${suf}`;
  const userB = `u22_b_${suf}`;
  const placa1 = `DBA-${suf.slice(1)}`;
  const placa2 = `DBB-${suf.slice(1)}`;
  env.limpiar.usuarios.push(userA, userB);

  try {
    console.log('=== UPAO-22: Anular Reserva y Reembolso Culqi ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 3) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 5, capacidadMotos: disp.motos.capacidad });
    }

    const regA = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U22 A', dni: `7822${suf}`, celular: '987654321', correo: `${userA}@test.pe`, usuario: userA, contrasena: 'ClaveCond22', aceptoTerminos: true })
    });
    const regB = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U22 B', dni: `7823${suf}`, celular: '987654322', correo: `${userB}@test.pe`, usuario: userB, contrasena: 'ClaveCond22', aceptoTerminos: true })
    });
    const hdrA = { Authorization: `Bearer ${regA.data.token}` };
    const hdrB = { Authorization: `Bearer ${regB.data.token}` };

    const rV1 = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placa1, tipo: 'auto' }) });
    const rV2 = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placa2, tipo: 'auto' }) });
    assert.strictEqual(rV1.status, 201);
    assert.strictEqual(rV2.status, 201);
    const v1 = rV1.data;
    const v2 = rV2.data;

    const r1 = (await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: v1.id, sourceToken: 'tkn_test_u22mock1', email: `${userA}@test.pe` }) })).data.reserva;
    const r2 = (await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: v2.id, sourceToken: 'tkn_test_u22mock2', email: `${userA}@test.pe` }) })).data.reserva;

    // Caso 6: Conductor B no puede anular reserva de Conductor A (403/404)
    const rAjeno = await env.req(`/api/reservas/${r1.id}`, { method: 'DELETE', headers: hdrB });
    assert.ok([403, 404].includes(rAjeno.status));

    // Caso 1 & 2: Doble clic simultáneo en Anular -> exactamente 1 reembolso (200 + 409), estado ANULADA/REEMBOLSADO y +1 espacio liberado
    const dispAntesAnu = (await env.req('/api/publico/disponibilidad')).data.autos.disponibles;
    const refundsAntes = env.mock.getRefunds();
    const [d1, d2] = await Promise.all([
      env.req(`/api/reservas/${r1.id}`, { method: 'DELETE', headers: hdrA }),
      env.req(`/api/reservas/${r1.id}`, { method: 'DELETE', headers: hdrA })
    ]);
    assert.deepStrictEqual([d1.status, d2.status].sort((a, b) => a - b), [200, 409]);
    assert.strictEqual(env.mock.getRefunds() - refundsAntes, 1);
    const ganadora = d1.status === 200 ? d1.data.reserva : d2.data.reserva;
    assert.strictEqual(ganadora.estado, 'ANULADA');
    assert.strictEqual(ganadora.estadoPago, 'REEMBOLSADO');
    assert.strictEqual((await env.req('/api/publico/disponibilidad')).data.autos.disponibles, dispAntesAnu + 1, 'Anulación debe liberar +1 cupo inmediatamente');

    // Caso 4: Re-anular reserva ya anulada -> 409
    assert.strictEqual((await env.req(`/api/reservas/${r1.id}`, { method: 'DELETE', headers: hdrA })).status, 409);

    // Caso 5: Si Culqi falla en refund -> 502 y reserva sigue VIGENTE
    env.mock.setForceRefundFail(true);
    const rFail = await env.req(`/api/reservas/${r2.id}`, { method: 'DELETE', headers: hdrA });
    assert.strictEqual(rFail.status, 502);
    env.mock.setForceRefundFail(false);
    const mias = (await env.req('/api/reservas/mias', { headers: hdrA })).data.reservas;
    assert.strictEqual(mias.find((r) => r.id === r2.id)?.estado, 'VIGENTE', 'Fallo Culqi debe mantener reserva VIGENTE');

    // Caso 3: Exclusión mutua Anular vs Confirmar Garita
    const [rAnu, rConf] = await Promise.all([
      env.req(`/api/reservas/${r2.id}`, { method: 'DELETE', headers: hdrA }),
      env.req(`/api/reservas/${r2.id}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({}) })
    ]);
    const ganoAnu = rAnu.status === 200 ? 1 : 0;
    const ganoConf = rConf.status === 201 ? 1 : 0;
    assert.strictEqual(ganoAnu + ganoConf, 1, 'Solo una operación debe triunfar');
    if (rConf.status === 201 && rConf.data?.estadiaId) {
      env.limpiar.estadiaIds.push(rConf.data.estadiaId);
    }
    // Caso 4b: Reserva vencida (>30 min) no puede anularse (409)
    await env.prisma.reserva.update({ where: { id: r1.id }, data: { estado: 'VIGENTE', fechaLimite: new Date(Date.now() - 60000) } });
    assert.strictEqual((await env.req(`/api/reservas/${r1.id}`, { method: 'DELETE', headers: hdrA })).status, 409);
    console.log('✅ [UPAO-22 | Caso 1-6] Anulación + reembolso + cupo, doble clic, re-anulación/vencida, fallo Culqi, aislamiento y exclusión mutua verificados.');
  } finally {
    await env.cerrar();
  }
})();
