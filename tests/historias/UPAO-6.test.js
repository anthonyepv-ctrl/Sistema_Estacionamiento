const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3606);
  const suf = String((Date.now() % 899) + 100);
  const placaAuto = `ISA-${suf}`;
  const placaMoto = `ISM-1${suf}`;

  try {
    console.log('=== UPAO-6: Registrar Ingreso y Validación SUNARP/MTC ===');
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 2 || disp.motos.disponibles < 1) {
      env.guardarCapacidad({
        capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 4,
        capacidadMotos: disp.motos.enCochera + disp.motos.reservasVigentes + 2
      });
    }

    // Caso 1 & 2: Ingreso auto y moto 7 chars
    const rA = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto.replace('-', '').toLowerCase(), tipo: 'auto' }) });
    const rM = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto.replace('-', '').toLowerCase(), tipo: 'moto' }) });
    assert.strictEqual(rA.status, 201);
    assert.strictEqual(rA.data.placa, placaAuto);
    assert.strictEqual(rM.status, 201);
    assert.strictEqual(rM.data.placa, placaMoto);
    env.limpiar.estadiaIds.push(rA.data.id, rM.data.id);
    console.log('✅ [UPAO-6 | Caso 1-2] Ingreso normalizado auto y moto verificados.');

    // Caso 3 & 4: Duplicado activo (409) y placas prohibidas/vacías (400)
    const rDup = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto, tipo: 'auto' }) });
    assert.strictEqual(rDup.status, 409);
    const r000 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: 'AAA-000', tipo: 'auto' }) });
    const rShort = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '12', tipo: 'auto' }) });
    assert.strictEqual(r000.status, 400);
    assert.strictEqual(rShort.status, 400);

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
    console.log('✅ [UPAO-6 | Caso 3-5] Duplicado 409, placa 000 bloqueada 400 y concurrencia último cupo verificados.');
  } finally {
    await env.cerrar();
  }
})();
