const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3607, { conCulqi: true });
  const suf = String((Date.now() % 899) + 100);
  const placa = `SPA-${suf}`;
  const placaRes = `SRB-${suf}`;
  const userCond = `u7_cond_${suf}`;
  env.limpiar.usuarios.push(userCond);

  try {
    console.log('=== UPAO-7: Registrar Salida, Cobro e Integridad ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 2) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 4, capacidadMotos: disp.motos.capacidad });
    }

    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa, tipo: 'auto' }) });
    assert.strictEqual(rIng.status, 201);
    const idEst = rIng.data.id;
    env.limpiar.estadiaIds.push(idEst);

    // Caso 5: Método inválido rechazado (400) y rol Conductor bloqueado (403)
    const rBadMet = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'Bitcoin' }) });
    assert.strictEqual(rBadMet.status, 400);

    const regC = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U7', dni: `77010${suf}`, celular: '987654321', correo: `${userCond}@test.pe`, usuario: userCond, contrasena: 'ClaveCond7', aceptoTerminos: true })
    });
    const hdrCond = { Authorization: `Bearer ${regC.data.token}` };
    assert.strictEqual((await env.req('/api/salidas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'POS' }) })).status, 403);

    // Caso 1 & 3: Salida por placa sin guion + pago POS con doble clic simultáneo -> exactamente 1 cobro
    const [rSal1, rSal2] = await Promise.all([
      env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placa.replace('-', ''), metodoPago: 'POS' }) }),
      env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placa.replace('-', ''), metodoPago: 'POS' }) })
    ]);
    const okList = [rSal1, rSal2].filter((r) => r.status === 200);
    assert.strictEqual(okList.length, 1, 'Doble clic simultáneo solo debe procesar un cobro');
    assert.strictEqual(okList[0].data.salida.metodoPago, 'POS');

    // Caso 4: Vehículo inexistente (404) y estadía ya cerrada (404/409)
    assert.strictEqual((await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: 999999, metodoPago: 'Efectivo' }) })).status, 404);
    const rYaCerrada = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'Efectivo' }) });
    assert.ok([404, 409].includes(rYaCerrada.status));

    // Caso 2: Salida de vehículo con reserva web en primera hora -> descuenta adelanto (saldo S/ 0.00)
    const vehRes = (await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrCond, body: JSON.stringify({ placa: placaRes, tipo: 'auto' }) })).data;
    const res = await env.req('/api/reservas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ idVehiculo: vehRes.id, sourceToken: 'tkn_test_u7res001', email: `${userCond}@test.pe` }) });
    assert.strictEqual(res.status, 201);
    const conf = await env.req(`/api/reservas/${res.data.reserva.id}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({}) });
    assert.strictEqual(conf.status, 201);
    env.limpiar.estadiaIds.push(conf.data.estadiaId);
    const salRes = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: conf.data.estadiaId, metodoPago: 'Efectivo' }) });
    assert.strictEqual(salRes.status, 200);
    assert.ok(salRes.data.salida.adelantoReserva > 0, 'Debe registrar adelanto de reserva');
    assert.strictEqual(Number(salRes.data.salida.monto), 0, 'Saldo primera hora cubierta por reserva debe ser S/ 0.00');
    console.log('✅ [UPAO-7 | Caso 1-5] Salida por placa sin guion (POS), descuento de reserva web, doble clic atómico, inexistente/cerrada y RBAC verificados.');
  } finally {
    await env.cerrar();
  }
})();
