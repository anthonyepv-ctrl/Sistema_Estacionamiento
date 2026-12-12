const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3621, { conCulqi: true });
  const origTarifas = await env.prisma.tarifa.findMany();
  const suf = String((Date.now() % 8999) + 1000);
  const userA = `u21_a_${suf}`;
  const userB = `u21_b_${suf}`;
  const placaA = `RVA-${suf.slice(1)}`;
  const placaMoto = `MVM-1${suf.slice(1)}`;
  env.limpiar.usuarios.push(userA, userB);

  try {
    console.log('=== UPAO-21: Realizar reserva y pagar en pasarela real ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };

    // ============================================================================
    // CASO DE PRUEBA 1: Configuración de llaves Culqi por el dueño
    // ============================================================================
    const rCfg = await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });
    assert.strictEqual(rCfg.status, 200);
    console.log('✅ [UPAO-21 | Caso 1] Configuración de llaves Culqi por el dueño');

    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 2 || disp.motos.disponibles < 2) {
      env.guardarCapacidad({
        capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 4,
        capacidadMotos: disp.motos.enCochera + disp.motos.reservasVigentes + 4
      });
    }

    const regA = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Veintiuno A', dni: `7921${suf}`, celular: '987654321', correo: `${userA}@test.pe`, usuario: userA, contrasena: 'ClaveCond21', aceptoTerminos: true })
    });
    const regB = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Veintiuno B', dni: `7922${suf}`, celular: '987654322', correo: `${userB}@test.pe`, usuario: userB, contrasena: 'ClaveCond21', aceptoTerminos: true })
    });
    const hdrA = { Authorization: `Bearer ${regA.data.token}` };
    const hdrB = { Authorization: `Bearer ${regB.data.token}` };

    const rVA = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaA, tipo: 'auto' }) });
    const rVM = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaMoto, tipo: 'moto' }) });
    assert.strictEqual(rVA.status, 201);
    assert.strictEqual(rVM.status, 201);
    const vA = rVA.data;
    const vM = rVM.data;

    // ============================================================================
    // CASO DE PRUEBA 2: Reserva exitosa con pago Culqi aprobado
    // ============================================================================
    const dispAntes = (await env.req('/api/publico/disponibilidad')).data.autos.disponibles;
    const resOk = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vA.id, sourceToken: 'tkn_test_u21mock01', email: `${userA}@test.pe` }) });
    assert.strictEqual(resOk.status, 201);
    assert.strictEqual(resOk.data.reserva.estado, 'VIGENTE');
    assert.ok(/^RES-/.test(resOk.data.reserva.codigo), 'Debe generar código único RES-...');
    const diffMin = (new Date(resOk.data.reserva.fechaLimite) - new Date(resOk.data.reserva.fechaReserva)) / 60000;
    assert.ok(diffMin >= 29 && diffMin <= 31, `Tolerancia debe ser 30 min (fue ${diffMin})`);
    const dispDespues = (await env.req('/api/publico/disponibilidad')).data.autos.disponibles;
    assert.strictEqual(dispDespues, dispAntes - 1, 'La reserva confirmada debe descontar 1 cupo');
    console.log('✅ [UPAO-21 | Caso 2] Reserva exitosa con pago Culqi aprobado');

    // ============================================================================
    // CASO DE PRUEBA 3: Regla de monto mínimo online (S/ 3.00 tarjeta / S/ 6.00 Yape)
    // ============================================================================
    const prepMoto = await env.req('/api/reservas/preparar-pago', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vM.id }) });
    assert.strictEqual(prepMoto.status, 200);
    assert.ok(prepMoto.data.montoAdelanto >= 3.0);
    assert.strictEqual(prepMoto.data.yapeHabilitado, prepMoto.data.montoAdelanto >= 6.0);
    console.log('✅ [UPAO-21 | Caso 3] Regla de monto mínimo online (S/ 3.00 tarjeta / S/ 6.00 Yape)');

    // ============================================================================
    // CASO DE PRUEBA 4: Mezcla de llaves de distinto entorno o acceso no autorizado
    // ============================================================================
    const rMix = await env.req('/api/reservas/config-pasarela', {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ publishableKey: 'pk_test_abc123456', secretKey: 'sk_live_abc123456' })
    });
    assert.strictEqual(rMix.status, 400);
    assert.strictEqual((await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ restaurarPorDefecto: true }) })).status, 403);
    console.log('✅ [UPAO-21 | Caso 4] Mezcla de llaves de distinto entorno o acceso no autorizado');

    // ============================================================================
    // CASO DE PRUEBA 5: Intento de reserva con aforo lleno o placa ya reservada
    // ============================================================================
    const resDup = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vA.id, sourceToken: 'tkn_test_u21mock02', email: `${userA}@test.pe` }) });
    assert.strictEqual(resDup.status, 409);

    const dispCur = (await env.req('/api/publico/disponibilidad')).data;
    env.guardarCapacidad({
      capacidadAutos: dispCur.autos.capacidad,
      capacidadMotos: dispCur.motos.enCochera + dispCur.motos.reservasVigentes
    });
    const resLleno = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vM.id, sourceToken: 'tkn_test_u21full01', email: `${userA}@test.pe` }) });
    assert.strictEqual(resLleno.status, 409, 'Aforo lleno debe bloquear la reserva');
    console.log('✅ [UPAO-21 | Caso 5] Intento de reserva con aforo lleno o placa ya reservada');

    // ============================================================================
    // CASO DE PRUEBA 6: Pago rechazado por la pasarela o vehículo ajeno
    // ============================================================================
    env.guardarCapacidad({
      capacidadAutos: dispCur.autos.capacidad,
      capacidadMotos: dispCur.motos.enCochera + dispCur.motos.reservasVigentes + 2
    });
    const dispMotoAntes = (await env.req('/api/publico/disponibilidad')).data.motos.disponibles;
    env.mock.setForceChargeFail(true);
    const resRechazado = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: vM.id, sourceToken: 'tkn_test_u21fail01', email: `${userA}@test.pe` }) });
    env.mock.setForceChargeFail(false);
    assert.strictEqual(resRechazado.status, 402);
    assert.strictEqual((await env.req('/api/publico/disponibilidad')).data.motos.disponibles, dispMotoAntes, 'Pago rechazado no debe descontar cupo');

    const resAjeno = await env.req('/api/reservas', { method: 'POST', headers: hdrB, body: JSON.stringify({ idVehiculo: vA.id, sourceToken: 'tkn_test_ajeno01', email: `${userB}@test.pe` }) });
    assert.strictEqual(resAjeno.status, 404);
    console.log('✅ [UPAO-21 | Caso 6] Pago rechazado por la pasarela o vehículo ajeno');

    // ============================================================================
    // CASO DE PRUEBA 7: Protección de espacios CONADIS y reserva accesible online
    // ============================================================================
    const vBAuto = (await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrB, body: JSON.stringify({ placa: `RBD-${suf.slice(1)}`, tipo: 'auto' }) })).data;
    const dispDisc = (await env.req('/api/publico/disponibilidad')).data;
    const compRegDisc = Math.max(0, (dispDisc.autos.enCochera - dispDisc.discapacidad.enCochera) + (dispDisc.autos.reservasVigentes - (dispDisc.discapacidad.reservasVigentes || 0)));
    const compDiscNow = dispDisc.discapacidad.enCochera + (dispDisc.discapacidad.reservasVigentes || 0);
    const capDiscTest = Math.max(1, compDiscNow + 1);
    env.guardarCapacidad({
      capacidadAutos: compRegDisc + capDiscTest,
      capacidadMotos: dispDisc.motos.capacidad,
      capacidadDiscapacidad: capDiscTest
    });

    const rPrepRegBlock = await env.req('/api/reservas/preparar-pago', {
      method: 'POST',
      headers: hdrB,
      body: JSON.stringify({ idVehiculo: vBAuto.id, esPreferencial: false })
    });
    assert.strictEqual(rPrepRegBlock.status, 409, 'Reserva regular debe bloquearse si solo queda cupo CONADIS');

    const rResDiscRuiMalo = await env.req('/api/reservas', {
      method: 'POST',
      headers: hdrB,
      body: JSON.stringify({
        idVehiculo: vBAuto.id,
        sourceToken: 'tkn_test_u21disc00',
        email: `${userB}@test.pe`,
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'RD 0',
        declaracionConadis: true
      })
    });
    assert.strictEqual(rResDiscRuiMalo.status, 400, 'El RUI CONADIS cero debe rechazarse');

    const rResDiscOk = await env.req('/api/reservas', {
      method: 'POST',
      headers: hdrB,
      body: JSON.stringify({
        idVehiculo: vBAuto.id,
        sourceToken: 'tkn_test_u21disc01',
        email: `${userB}@test.pe`,
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: '390',
        declaracionConadis: true
      })
    });
    assert.strictEqual(rResDiscOk.status, 201, 'Reserva con espacio accesible CONADIS debe aprobarse');
    assert.strictEqual(rResDiscOk.data.reserva.esPreferencial, true);
    assert.strictEqual(rResDiscOk.data.reserva.codigoConadis, 'RD 390', 'El RUI debe guardarse normalizado');
    assert.strictEqual(rResDiscOk.data.reserva.verificacionConadis, 'PENDIENTE', 'La reserva accesible queda pendiente de verificación física');
    console.log('✅ [UPAO-21 | Caso 7] Protección de cupos CONADIS y reserva en espacio accesible');

    // ============================================================================
    // CASO DE PRUEBA 8: Tarifa congelada en reserva vigente ante cambio posterior
    // ============================================================================
    const resAId = resOk.data.reserva.id;
    const resADb = await env.prisma.reserva.findUnique({ where: { id: resAId } });
    assert.ok(resADb && resADb.idTarifa, 'La reserva creada debe congelar el idTarifa contratado');
    const idTarifaOriginal = resADb.idTarifa;

    const rSubir = await env.req(`/api/tarifas/${idTarifaOriginal}`, {
      method: 'PUT',
      headers: hdrDueno,
      body: JSON.stringify({ precioHora: 9.5, precioFraccion: 4.5 })
    });
    assert.strictEqual(rSubir.status, 200);
    assert.notStrictEqual(rSubir.data.id, idTarifaOriginal, 'Con reserva vigente debe versionar la tarifa en vez de sobrescribirla');

    const rConfA = await env.req(`/api/reservas/${resAId}/confirmar`, {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({})
    });
    assert.strictEqual(rConfA.status, 201);
    env.limpiar.estadiaIds.push(rConfA.data.estadiaId);
    const estA = await env.prisma.estadia.findUnique({ where: { id: rConfA.data.estadiaId } });
    assert.strictEqual(estA.idTarifa, idTarifaOriginal, 'La estadía creada al confirmar reserva debe conservar la tarifa original congelada');
    console.log('✅ [UPAO-21 | Caso 8] Tarifa congelada en reserva vigente ante cambio posterior (Art. 19 INDECOPI)');

    // ============================================================================
    // CASO DE PRUEBA 9: Actualización de celular y correo del conductor (Mi Perfil)
    // ============================================================================
    const rPerfGet = await env.req('/api/conductor/perfil', { headers: hdrA });
    assert.strictEqual(rPerfGet.status, 200);
    assert.strictEqual(rPerfGet.data.celular, '987654321');

    const rPerfBad = await env.req('/api/conductor/perfil', {
      method: 'PUT',
      headers: hdrA,
      body: JSON.stringify({ celular: '12345', correo: 'correo-invalido' })
    });
    assert.strictEqual(rPerfBad.status, 400);

    const rPerfOk = await env.req('/api/conductor/perfil', {
      method: 'PUT',
      headers: hdrA,
      body: JSON.stringify({ celular: '912345678', correo: `nuevo_${userA}@test.pe` })
    });
    assert.strictEqual(rPerfOk.status, 200);
    assert.strictEqual(rPerfOk.data.perfil.celular, '912345678');
    assert.strictEqual(rPerfOk.data.perfil.correo, `nuevo_${userA}@test.pe`);

    assert.strictEqual((await env.req('/api/conductor/perfil', { headers: hdrRecep })).status, 403);
    console.log('✅ [UPAO-21 | Caso 9] Actualización de celular y correo del conductor en Mi Perfil');

    // ============================================================================
    // CASO DE PRUEBA 10: Desvincular vehículo con historial y liberar placa
    // ============================================================================
    const rDelConEstadia = await env.req(`/api/conductor/vehiculos/${vA.id}`, { method: 'DELETE', headers: hdrA });
    assert.strictEqual(rDelConEstadia.status, 409, 'No debe desvincular vehículo mientras está dentro de la cochera');

    const rSalA = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ estadiaId: rConfA.data.estadiaId, metodoPago: 'Efectivo' })
    });
    assert.strictEqual(rSalA.status, 200);

    const rDesvOk = await env.req(`/api/conductor/vehiculos/${vA.id}`, { method: 'DELETE', headers: hdrA });
    assert.strictEqual(rDesvOk.status, 200);
    assert.strictEqual(rDesvOk.data.desvinculado, true, 'Vehículo con historial debe desvincularse suavemente');

    const listaADespues = await env.req('/api/conductor/vehiculos', { headers: hdrA });
    assert.strictEqual(listaADespues.data.vehiculos.some((v) => v.id === vA.id), false, 'Vehículo desvinculado no debe aparecer en Mis Vehículos de A');

    const rReRegB = await env.req('/api/conductor/vehiculos', {
      method: 'POST',
      headers: hdrB,
      body: JSON.stringify({ placa: placaA, tipo: 'auto' })
    });
    assert.strictEqual(rReRegB.status, 201, 'Otra cuenta debe poder registrar la placa ya desvinculada');
    console.log('✅ [UPAO-21 | Caso 10] Desvincular vehículo con historial y liberar placa para otra cuenta');
  } finally {
    const origIds = new Set(origTarifas.map((t) => t.id));
    const allTarifas = await env.prisma.tarifa.findMany().catch(() => []);
    for (const t of allTarifas) {
      if (!origIds.has(t.id)) {
        await env.prisma.tarifa.delete({ where: { id: t.id } }).catch(() => {});
      }
    }
    for (const t of origTarifas) {
      await env.prisma.tarifa.update({ where: { id: t.id }, data: { precioHora: t.precioHora, precioFraccion: t.precioFraccion, estado: t.estado } }).catch(() => {});
    }
    await env.cerrar();
  }
})();
