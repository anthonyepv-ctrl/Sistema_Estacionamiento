const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3607);
  const suf = String(Date.now()).slice(-3);
  const placa = `S7A-${suf}`;

  try {
    console.log('=== UPAO-7: Registrar Salida, Cobro e Integridad ===');
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 1) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 2, capacidadMotos: disp.motos.capacidad });
    }

    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa, tipo: 'auto' }) });
    assert.strictEqual(rIng.status, 201);
    const idEst = rIng.data.id;
    env.limpiar.estadiaIds.push(idEst);

    // Caso 5: Método inválido rechazado
    const rBadMet = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'Bitcoin' }) });
    assert.strictEqual(rBadMet.status, 400);

    // Caso 1 & 3: Doble clic simultáneo en salida -> exactamente 1 cobro (200 + 404/409)
    const [rSal1, rSal2] = await Promise.all([
      env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'POS' }) }),
      env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'POS' }) })
    ]);
    const okCount = [rSal1, rSal2].filter((r) => r.status === 200).length;
    assert.strictEqual(okCount, 1, 'Doble clic simultáneo solo debe procesar un cobro');

    // Caso 4: Reintento sobre estadía ya cerrada
    const rYaCerrada = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst, metodoPago: 'Efectivo' }) });
    assert.ok([404, 409].includes(rYaCerrada.status));
    console.log('✅ [UPAO-7 | Caso 1, 3, 4, 5] Salida POS, doble clic atómico, método inválido y cierre verificados.');
  } finally {
    await env.cerrar();
  }
})();
