const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3608, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const user = `u8_cond_${suf}`;
  const placa = `GTA-${suf.slice(1)}`;
  env.limpiar.usuarios.push(user);

  try {
    console.log('=== UPAO-8: Buscar Reservas y Confirmar en Garita ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 2) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 4, capacidadMotos: disp.motos.capacidad });
    }

    const reg = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond Garita U8', dni: `7808${suf}`, celular: '987654321', correo: `${user}@test.pe`, usuario: user, contrasena: 'ClaveCond8', aceptoTerminos: true })
    });
    assert.strictEqual(reg.status, 201);
    const hdrCond = { Authorization: `Bearer ${reg.data.token}` };

    const veh = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrCond, body: JSON.stringify({ placa, tipo: 'auto' }) });
    assert.strictEqual(veh.status, 201);
    const res = await env.req('/api/reservas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ idVehiculo: veh.data.id, sourceToken: 'tkn_test_u8mock1', email: `${user}@test.pe` }) });
    assert.strictEqual(res.status, 201);
    const idRes = res.data.reserva.id;
    const codRes = res.data.reserva.codigo;

    // Caso 1 & 3: Buscar por código / placa sin guion / sin coincidencias
    const b1 = await env.req(`/api/reservas?q=${codRes}`, { headers: hdrRecep });
    const b2 = await env.req(`/api/reservas?q=${placa.replace('-', '')}`, { headers: hdrRecep });
    const bEmpty = await env.req('/api/reservas?q=NOEXISTEU8', { headers: hdrRecep });
    assert.strictEqual(b1.data.reservas.length, 1);
    assert.strictEqual(b2.data.reservas.length, 1);
    assert.strictEqual(bEmpty.data.reservas.length, 0);

    // Caso 6 & 2 & 4: Nota > 250 rechazada (400), doble confirmación concurrente (201 + 409) con nota válida
    const cBadNota = await env.req(`/api/reservas/${idRes}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({ nota: 'X'.repeat(251) }) });
    assert.strictEqual(cBadNota.status, 400);

    const [c1, c2] = await Promise.all([
      env.req(`/api/reservas/${idRes}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({ nota: 'Nota UPAO-8 Garita' }) }),
      env.req(`/api/reservas/${idRes}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({ nota: 'Nota UPAO-8 Garita' }) })
    ]);
    assert.deepStrictEqual([c1.status, c2.status].sort((a, b) => a - b), [201, 409]);
    const idEst = c1.status === 201 ? c1.data.estadiaId : c2.data.estadiaId;
    env.limpiar.estadiaIds.push(idEst);

    // Salida descontando adelanto
    const sal = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'Efectivo' }) });
    assert.strictEqual(sal.status, 200);
    assert.strictEqual(Number(sal.data.salida.monto), 0, 'Primera hora ya cubierta por adelanto');
    console.log('✅ [UPAO-8 | Caso 1-6] Búsqueda garita, nota, concurrencia y descuento en salida verificados.');
  } finally {
    await env.cerrar();
  }
})();
