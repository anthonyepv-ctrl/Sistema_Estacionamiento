const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3606, { conCulqi: true });
  const suf = String((Date.now() % 899) + 100);
  const placaAuto = `ISA-${suf}`;
  const placaMoto6 = `1${suf}-AB`;
  const placaMoto7 = `ISM-1${suf}`;
  const placaRes = `RSA-${suf}`;
  const userRes = `u6_res_${suf}`;
  env.limpiar.usuarios.push(userRes);

  try {
    console.log('=== UPAO-6: Registrar Ingreso y Validación SUNARP/MTC ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 3 || disp.motos.disponibles < 2) {
      env.guardarCapacidad({
        capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 5,
        capacidadMotos: disp.motos.enCochera + disp.motos.reservasVigentes + 4
      });
    }

    // Caso 1 & 2: Ingreso auto y moto (6 y 7 chars) sin guion
    const rA = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto.replace('-', '').toLowerCase(), tipo: 'auto' }) });
    const rM6 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto6.replace('-', '').toLowerCase(), tipo: 'moto' }) });
    const rM7 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto7.replace('-', '').toLowerCase(), tipo: 'moto' }) });
    assert.strictEqual(rA.status, 201);
    assert.strictEqual(rA.data.placa, placaAuto);
    assert.strictEqual(rM6.status, 201);
    assert.strictEqual(rM6.data.placa, placaMoto6);
    assert.strictEqual(rM7.status, 201);
    assert.strictEqual(rM7.data.placa, placaMoto7);
    env.limpiar.estadiaIds.push(rA.data.id, rM6.data.id, rM7.data.id);
    console.log('✅ [UPAO-6 | Caso 1-2] Ingreso normalizado auto y moto (6 y 7 chars) verificados.');

    // Caso 3 & 4: Duplicado activo (409), placas prohibidas/vacías/Poka-Yoke (400)
    const rDup = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto, tipo: 'auto' }) });
    assert.strictEqual(rDup.status, 409);
    assert.ok(rDup.data.error.includes('ya registra un ingreso activo'));
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: 'AAA-000', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '123456', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '123456', tipo: 'moto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: 'ABCDEF', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '12', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto, tipo: 'moto' }) })).status, 400);

    // Caso 6: Placa con reserva web vigente bloqueada en ingreso normal (409)
    const regC = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U6', dni: `76010${suf}`, celular: '987654321', correo: `${userRes}@test.pe`, usuario: userRes, contrasena: 'ClaveCond6', aceptoTerminos: true })
    });
    const hdrCond = { Authorization: `Bearer ${regC.data.token}` };
    const vehRes = (await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrCond, body: JSON.stringify({ placa: placaRes, tipo: 'auto' }) })).data;
    const resVig = await env.req('/api/reservas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ idVehiculo: vehRes.id, sourceToken: 'tkn_test_u6res001', email: `${userRes}@test.pe` }) });
    assert.strictEqual(resVig.status, 201);
    const rBlockRes = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaRes, tipo: 'auto' }) });
    assert.strictEqual(rBlockRes.status, 409, 'Ingreso normal debe bloquear placa con reserva vigente');

    // Caso 5: Aforo lleno en concurrencia (1 espacio restante)
    const disp2 = (await env.req('/api/publico/disponibilidad')).data;
    env.guardarCapacidad({
      capacidadAutos: disp2.autos.enCochera + disp2.autos.reservasVigentes + 1,
      capacidadMotos: disp2.motos.capacidad
    });
    const pC1 = `CAA-${suf}`;
    const pC2 = `CAB-${suf}`;
    const [rc1, rc2] = await Promise.all([
      env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pC1, tipo: 'auto' }) }),
      env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pC2, tipo: 'auto' }) })
    ]);
    const statuses = [rc1.status, rc2.status].sort((a, b) => a - b);
    assert.deepStrictEqual(statuses, [201, 409], `Concurrencia último cupo debe ser [201, 409]: ${JSON.stringify(statuses)}`);
    if (rc1.status === 201) env.limpiar.estadiaIds.push(rc1.data.id);
    if (rc2.status === 201) env.limpiar.estadiaIds.push(rc2.data.id);
    console.log('✅ [UPAO-6 | Caso 3-6] Duplicado 409, placa 000/vacía/Poka-Yoke, bloqueo reserva vigente y concurrencia verificados.');
  } finally {
    await env.cerrar();
  }
})();
