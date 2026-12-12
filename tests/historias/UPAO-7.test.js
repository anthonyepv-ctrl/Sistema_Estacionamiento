const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3607, { conCulqi: true });
  const suf = String((Date.now() % 899) + 100);
  const placa = `SPA-${suf}`;
  const placaRes = `SRB-${suf}`;
  const placaDup = `SPB-${suf}`;
  const placaMet = `SPC-${suf}`;
  const userCond = `u7_cond_${suf}`;
  env.limpiar.usuarios.push(userCond);

  try {
    console.log('=== UPAO-7: Registrar salida ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 4) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 6, capacidadMotos: disp.motos.capacidad });
    }

    const regC = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Siete', dni: `77010${suf}`, celular: '987654321', correo: `${userCond}@test.pe`, usuario: userCond, contrasena: 'ClaveCond7', aceptoTerminos: true })
    });
    const hdrCond = { Authorization: `Bearer ${regC.data.token}` };

    // ============================================================================
    // CASO DE PRUEBA 1: Salida normal por placa sin guion con pago Yape
    // ============================================================================
    const rIng1 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa, tipo: 'auto' }) });
    assert.strictEqual(rIng1.status, 201);
    const idEst1 = rIng1.data.id;
    env.limpiar.estadiaIds.push(idEst1);

    const rSalYape = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placa.replace('-', ''), metodoPago: 'Yape', codigoTicket: rIng1.data.codigoTicket }) });
    assert.strictEqual(rSalYape.status, 200);
    assert.strictEqual(rSalYape.data.salida.metodoPago, 'Yape');
    console.log('✅ [UPAO-7 | Caso 1] Salida normal por placa sin guion con pago Yape');

    // ============================================================================
    // CASO DE PRUEBA 2: Salida de vehículo con reserva web en primera hora
    // ============================================================================
    const vehRes = (await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrCond, body: JSON.stringify({ placa: placaRes, tipo: 'auto' }) })).data;
    const res = await env.req('/api/reservas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ idVehiculo: vehRes.id, sourceToken: 'tkn_test_u7res001', email: `${userCond}@test.pe` }) });
    assert.strictEqual(res.status, 201);
    const conf = await env.req(`/api/reservas/${res.data.reserva.id}/confirmar`, { method: 'POST', headers: hdrRecep, body: JSON.stringify({}) });
    assert.strictEqual(conf.status, 201);
    env.limpiar.estadiaIds.push(conf.data.estadiaId);

    const salRes = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: conf.data.estadiaId, metodoPago: 'Efectivo', codigoTicket: conf.data.codigoTicket }) });
    assert.strictEqual(salRes.status, 200);
    assert.ok(salRes.data.salida.adelantoReserva > 0, 'Debe registrar adelanto de reserva');
    assert.strictEqual(Number(salRes.data.salida.monto), 0, 'Saldo primera hora cubierta por reserva debe ser S/ 0.00');
    console.log('✅ [UPAO-7 | Caso 2] Salida de vehículo con reserva web en primera hora');

    // ============================================================================
    // CASO DE PRUEBA 3: Doble clic simultáneo al confirmar salida
    // ============================================================================
    const rIng3 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaDup, tipo: 'auto' }) });
    assert.strictEqual(rIng3.status, 201);
    const idEst3 = rIng3.data.id;
    env.limpiar.estadiaIds.push(idEst3);

    const [rSal1, rSal2] = await Promise.all([
      env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst3, metodoPago: 'Yape', codigoTicket: rIng3.data.codigoTicket }) }),
      env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst3, metodoPago: 'Yape', codigoTicket: rIng3.data.codigoTicket }) })
    ]);
    assert.strictEqual([rSal1, rSal2].filter((r) => r.status === 200).length, 1, 'Doble clic simultáneo solo debe procesar un cobro');
    console.log('✅ [UPAO-7 | Caso 3] Doble clic simultáneo al confirmar salida');

    // ============================================================================
    // CASO DE PRUEBA 4: Vehículo inexistente o estadía ya finalizada
    // ============================================================================
    assert.strictEqual((await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: 999999, metodoPago: 'Efectivo' }) })).status, 404);
    const rYaCerrada = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst1, metodoPago: 'Efectivo' }) });
    assert.ok([404, 409].includes(rYaCerrada.status));
    console.log('✅ [UPAO-7 | Caso 4] Vehículo inexistente o estadía ya finalizada');

    // ============================================================================
    // CASO DE PRUEBA 5: Método de pago no válido o usuario no autorizado
    // ============================================================================
    const rIng5 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMet, tipo: 'auto' }) });
    assert.strictEqual(rIng5.status, 201);
    const idEst5 = rIng5.data.id;
    env.limpiar.estadiaIds.push(idEst5);

    const rBadMet = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst5, metodoPago: 'Bitcoin' }) });
    assert.strictEqual(rBadMet.status, 400);
    const rPosDeshab = await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: idEst5, metodoPago: 'POS' }) });
    assert.strictEqual(rPosDeshab.status, 400);
    assert.strictEqual((await env.req('/api/salidas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ estadiaId: idEst5, metodoPago: 'Yape' }) })).status, 403);
    console.log('✅ [UPAO-7 | Caso 5] Método de pago no válido o usuario no autorizado');

    // ============================================================================
    // CASO DE PRUEBA 6: Salida de cortesía (<= 5 min) o cobro normal en ese rango
    // ============================================================================
    const rCortSinMotivo = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ estadiaId: idEst5, esCortesia: true, codigoTicket: rIng5.data.codigoTicket })
    });
    assert.strictEqual(rCortSinMotivo.status, 400, 'Cortesía sin motivo debe rechazarse');

    const rCortOk = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: idEst5,
        esCortesia: true,
        motivoCortesia: 'Desistimiento del cliente (<= 5 min)',
        codigoTicket: rIng5.data.codigoTicket
      })
    });
    assert.strictEqual(rCortOk.status, 200);
    assert.strictEqual(Number(rCortOk.data.salida.monto), 0);
    assert.strictEqual(rCortOk.data.salida.esCortesia, true);
    assert.strictEqual(rCortOk.data.salida.idPago, null);

    const placaExp = `SPE-${suf}`;
    const rIng6 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaExp, tipo: 'auto' }) });
    assert.strictEqual(rIng6.status, 201);
    env.limpiar.estadiaIds.push(rIng6.data.id);
    await env.prisma.estadia.update({
      where: { id: rIng6.data.id },
      data: { horaIngreso: new Date(Date.now() - 6 * 60 * 1000) }
    });
    const rCortExp = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIng6.data.id,
        esCortesia: true,
        motivoCortesia: 'Desistimiento del cliente (<= 5 min)',
        codigoTicket: rIng6.data.codigoTicket
      })
    });
    assert.strictEqual(rCortExp.status, 409, 'Cortesía tras > 5 minutos debe bloquearse');
    console.log('✅ [UPAO-7 | Caso 6] Salida de cortesía (≤ 5 min), cobro normal en rango y bloqueo tras > 5 min');

    // ============================================================================
    // CASO DE PRUEBA 7: Verificación de ticket (rechazo falso) y protocolo Sin Ticket (DNI + TIV)
    // ============================================================================
    assert.ok(/^TK-[A-Z0-9]{6,}$/.test(rIng6.data.codigoTicket), `Debe generar ticket único alfanumérico: ${rIng6.data.codigoTicket}`);
    const rTicketFalso = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIng6.data.id,
        metodoPago: 'Efectivo',
        verificacionSalida: 'TICKET',
        codigoTicket: 'TK-FALSO1'
      })
    });
    assert.strictEqual(rTicketFalso.status, 400, 'Ticket falso o no coincidente debe bloquearse');

    const rTicketVacio = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIng6.data.id,
        metodoPago: 'Efectivo',
        verificacionSalida: 'TICKET'
      })
    });
    assert.strictEqual(rTicketVacio.status, 400, 'Ticket vacío debe bloquearse cuando la estadía tiene ticket emitido');

    const rSinDni = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIng6.data.id,
        metodoPago: 'Efectivo',
        verificacionSalida: 'SIN_TICKET_DNI',
        dniRetiro: '00000000',
        tivVerificada: true
      })
    });
    assert.strictEqual(rSinDni.status, 400, 'Protocolo sin ticket debe rechazar DNI inválido');

    const rSinTiv = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIng6.data.id,
        metodoPago: 'Efectivo',
        verificacionSalida: 'SIN_TICKET_DNI',
        dniRetiro: '72345678',
        tivVerificada: false
      })
    });
    assert.strictEqual(rSinTiv.status, 400, 'Protocolo sin ticket debe exigir confirmación de TIV');

    const rSinTicketOk1 = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIng6.data.id,
        metodoPago: 'Efectivo',
        verificacionSalida: 'SIN_TICKET_DNI',
        dniRetiro: '72345678',
        tivVerificada: true
      })
    });
    assert.strictEqual(rSinTicketOk1.status, 200);
    assert.strictEqual(rSinTicketOk1.data.salida.verificacionSalida, 'SIN_TICKET_DNI');
    assert.strictEqual(rSinTicketOk1.data.salida.dniRetiro, '72345678');

    const placaMismoDni = `SPD-${suf}`;
    const rIng7 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMismoDni, tipo: 'auto' }) });
    assert.strictEqual(rIng7.status, 201);
    assert.notStrictEqual(rIng7.data.codigoTicket, rIng6.data.codigoTicket, 'Cada ingreso debe tener un código de ticket único');
    env.limpiar.estadiaIds.push(rIng7.data.id);

    const rSinTicketOk2 = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIng7.data.id,
        metodoPago: 'Yape',
        verificacionSalida: 'SIN_TICKET_DNI',
        dniRetiro: '72345678',
        tivVerificada: true
      })
    });
    assert.strictEqual(rSinTicketOk2.status, 200, 'El mismo DNI debe poder retirar un segundo vehículo propio sin bloqueo');
    console.log('✅ [UPAO-7 | Caso 7] Verificación de ticket (rechazo falso) y protocolo Sin Ticket (DNI + TIV en múltiples autos)');

    // ============================================================================
    // CASO DE PRUEBA 8: Declaración/verificación CONADIS antes de registrar la salida
    // ============================================================================
    const placaConadis = `SPF-${suf}`;
    const dniConadis = '72345678';
    const dispConadis = (await env.req('/api/publico/disponibilidad')).data;
    if (dispConadis.discapacidad.disponibles < 1) {
      env.guardarCapacidad({
        capacidadDiscapacidad: dispConadis.discapacidad.enCochera + dispConadis.discapacidad.reservasVigentes + 2
      });
    }
    const rIngConadis = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        placa: placaConadis,
        tipo: 'auto',
        esPreferencial: true,
        dniConadis,
        codigoConadis: '390',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rIngConadis.status, 201, 'Debe registrarse el ingreso en espacio accesible');
    env.limpiar.estadiaIds.push(rIngConadis.data.id);

    const activosSalida = (await env.req('/api/salidas/activos', { headers: hdrRecep })).data;
    const activoConadis = activosSalida.find((a) => a.id === rIngConadis.data.id);
    assert.ok(activoConadis?.esPreferencial === true, 'La lista de salida debe indicar el espacio accesible');
    assert.strictEqual(activoConadis.codigoConadis, 'RD 390', 'La lista de salida debe devolver el RUI declarado');
    assert.strictEqual(activoConadis.dniConadis, dniConadis, 'La lista de salida debe devolver el DNI declarado');

    const rSalSinConadis = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ estadiaId: rIngConadis.data.id, metodoPago: 'Yape', esPreferencial: true })
    });
    assert.strictEqual(rSalSinConadis.status, 400, 'Salida accesible sin DNI/RUI debe rechazarse');

    const rSalRuiMalo = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIngConadis.data.id,
        metodoPago: 'Yape',
        esPreferencial: true,
        dniConadis,
        codigoConadis: 'RD CERO',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rSalRuiMalo.status, 400, 'RUI CONADIS inválido debe rechazarse al cerrar la salida');

    const rSalSinVerificacion = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIngConadis.data.id,
        metodoPago: 'Yape',
        esPreferencial: true,
        dniConadis,
        codigoConadis: 'RD 390'
      })
    });
    assert.strictEqual(rSalSinVerificacion.status, 400, 'Sin confirmación física no debe cerrarse una salida accesible');

    const rSalConadisOk = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIngConadis.data.id,
        metodoPago: 'Yape',
        esPreferencial: true,
        dniConadis,
        codigoConadis: 'RD 390',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rSalConadisOk.status, 200);
    assert.strictEqual(rSalConadisOk.data.salida.esPreferencial, true);
    assert.strictEqual(rSalConadisOk.data.salida.dniConadis, dniConadis);
    assert.strictEqual(rSalConadisOk.data.salida.codigoConadis, 'RD 390');
    assert.strictEqual(rSalConadisOk.data.salida.verificacionConadis, 'VERIFICADO');

    const estadiaConadisDb = await env.prisma.estadia.findUnique({ where: { id: rIngConadis.data.id } });
    assert.strictEqual(estadiaConadisDb.verificacionConadis, 'VERIFICADO');
    assert.strictEqual(estadiaConadisDb.dniConadis, dniConadis);
    assert.strictEqual(estadiaConadisDb.codigoConadis, 'RD 390');
    assert.ok(estadiaConadisDb.verificadoPor, 'Debe registrarse quién verificó el CONADIS en la salida');

    const placaMoto = `SPM-${suf}1`;
    const rIngMoto = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto, tipo: 'moto' }) });
    assert.strictEqual(rIngMoto.status, 201);
    env.limpiar.estadiaIds.push(rIngMoto.data.id);
    const rSalMotoConadis = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIngMoto.data.id,
        metodoPago: 'Yape',
        esPreferencial: true,
        dniConadis,
        codigoConadis: 'RD 390',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rSalMotoConadis.status, 400, 'Los espacios accesibles CONADIS aplican solo a autos');
    console.log('✅ [UPAO-7 | Caso 8] Declaración y verificación CONADIS al registrar la salida');
  } finally {
    await env.cerrar();
  }
})();
