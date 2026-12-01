const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3621, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const userA = `u21_a_${suf}`;
  const userB = `u21_b_${suf}`;
  const placaA = `RVA-${suf.slice(1)}`;
  const placaMoto = `MVM-1${suf.slice(1)}`;
  env.limpiar.usuarios.push(userA, userB);

  try {
    console.log('=== UPAO-21: Realizar Reserva y Pago Online Culqi ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 1 & 4: Llaves Culqi incompatibles rechazadas (400) + config válida y acceso denegado a no Dueño (403)
    const rMix = await env.req('/api/reservas/config-pasarela', {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ publishableKey: 'pk_test_abc123456', secretKey: 'sk_live_abc123456' })
    });
    assert.strictEqual(rMix.status, 400);
    assert.strictEqual((await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ restaurarPorDefecto: true }) })).status, 403);
    assert.strictEqual((await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) })).status, 200);

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 2 || disp.motos.disponibles < 1) {
      env.guardarCapacidad({
        capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 4,
        capacidadMotos: disp.motos.enCochera + disp.motos.reservasVigentes + 3
      });
    }

    const regA = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U21 A', dni: `7921${suf}`, celular: '987654321', correo: `${userA}@test.pe`, usuario: userA, contrasena: 'ClaveCond21', aceptoTerminos: true })
    });
    const regB = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U21 B', dni: `7922${suf}`, celular: '987654322', correo: `${userB}@test.pe`, usuario: userB, contrasena: 'ClaveCond21', aceptoTerminos: true })
    });
    const hdrA = { Authorization: `Bearer ${regA.data.token}` };
    const hdrB = { Authorization: `Bearer ${regB.data.token}` };

    const rVA = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaA, tipo: 'auto' }) });
    const rVM = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaMoto, tipo: 'moto' }) });
    assert.strictEqual(rVA.status, 201);
    assert.strictEqual(rVM.status, 201);
    const vA = rVA.data;
    const vM = rVM.data;

    // Caso 3: Regla monto mínimo online (S/ 3.00 tarjeta, S/ 6.00 Yape)
    const prepMoto = await env.req('/api/reservas/preparar-pago', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vM.id }) });
    assert.strictEqual(prepMoto.status, 200);
    assert.ok(prepMoto.data.montoAdelanto >= 3.0);
    assert.strictEqual(prepMoto.data.yapeHabilitado, prepMoto.data.montoAdelanto >= 6.0);

    // Caso 2, 5, 6: Reserva exitosa, bloqueo reserva duplicada (409) y vehículo ajeno (404)
    const resOk = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vA.id, sourceToken: 'tkn_test_u21mock01', email: `${userA}@test.pe` }) });
    assert.strictEqual(resOk.status, 201);
    assert.strictEqual(resOk.data.reserva.estado, 'VIGENTE');

    const resDup = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vA.id, sourceToken: 'tkn_test_u21mock02', email: `${userA}@test.pe` }) });
    assert.strictEqual(resDup.status, 409);

    const resAjeno = await env.req('/api/reservas', { method: 'POST', headers: hdrB, body: JSON.stringify({ idVehiculo: vA.id, sourceToken: 'tkn_test_ajeno01', email: `${userB}@test.pe` }) });
    assert.strictEqual(resAjeno.status, 404);
    console.log('✅ [UPAO-21 | Caso 1-6] Config Culqi, mínimos S/ 3/6, reserva exitosa, duplicada y ajena verificados.');
  } finally {
    await env.cerrar();
  }
})();
