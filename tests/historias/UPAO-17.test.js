const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3617);
  const suf = String((Date.now() % 899) + 100);
  const placa = `RQA-${suf}`;

  try {
    console.log('=== UPAO-17: Consultar Ingresos Recaudados (Caja Diaria) ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // Caso 5: Recepcionista y Conductor denegados (403)
    assert.strictEqual((await env.req('/api/reportes/diario', { headers: hdrRecep })).status, 403);
    const uCond = `u17_c_${suf}`;
    env.limpiar.usuarios.push(uCond);
    const rCond = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U17', dni: `71701${suf}`, celular: '987654321', correo: `${uCond}@test.pe`, usuario: uCond, contrasena: 'ClaveCond17', aceptoTerminos: true })
    });
    assert.strictEqual((await env.req('/api/reportes/diario', { headers: { Authorization: `Bearer ${rCond.data.token}` } })).status, 403);

    // Caso 3 & 4: Fecha inexistente 2026-02-30 y fecha futura 2099-01-01 -> 400
    assert.strictEqual((await env.req('/api/reportes/diario?fecha=2026-02-30', { headers: hdrDueno })).status, 400);
    assert.strictEqual((await env.req('/api/reportes/diario?fecha=2099-01-01', { headers: hdrDueno })).status, 400);

    // Caso 2: Fecha pasada sin movimientos -> S/ 0.00 y SIN_MOVIMIENTOS sin errores
    const rVacio = await env.req('/api/reportes/diario?fecha=2024-01-15', { headers: hdrDueno });
    assert.strictEqual(rVacio.status, 200);
    assert.strictEqual(rVacio.data.totalGeneral, 0);
    assert.strictEqual(rVacio.data.cuadre.estadoCuadre, 'SIN_MOVIMIENTOS');

    // Caso 1: Cuadre real con nuevo cobro Efectivo y verificación en tabla de movimientos
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 1) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 2, capacidadMotos: disp.motos.capacidad });
    }
    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa, tipo: 'auto' }) });
    assert.strictEqual(rIng.status, 201);
    env.limpiar.estadiaIds.push(rIng.data.id);
    const rSal = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: rIng.data.id, metodoPago: 'Efectivo' }) });
    assert.strictEqual(rSal.status, 200);

    const hoy = await env.req('/api/reportes/diario', { headers: hdrDueno });
    assert.strictEqual(hoy.status, 200);
    assert.strictEqual(hoy.data.cuadre.estadoCuadre, 'CON_MOVIMIENTOS');
    assert.strictEqual(Number((hoy.data.cuadre.dineroFisico.total + hoy.data.cuadre.dineroDigital.total).toFixed(2)), hoy.data.totalGeneral);
    assert.ok(hoy.data.movimientos.some((m) => m.placa === placa && m.metodoPago === 'Efectivo'), 'Tabla de movimientos debe incluir el cobro Efectivo');
    console.log('✅ [UPAO-17 | Caso 1-5] Cuadre físico+digital, movimientos, fecha vacía, calendario inválido, futura y RBAC verificados.');
  } finally {
    await env.cerrar();
  }
})();
