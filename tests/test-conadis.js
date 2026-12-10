const { assert, iniciarEntorno } = require('./historias/_helper');

(async () => {
  const env = await iniciarEntorno(3619, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const usuario = `conadis_${suf}`;
  env.limpiar.usuarios.push(usuario);

  try {
    console.log('=== CONADIS: declaración, verificación física y trazabilidad ===');
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    env.guardarCapacidad({
      capacidadAutos: Math.max(10, disp.autos.enCochera + 6),
      capacidadMotos: Math.max(5, disp.motos.capacidad),
      capacidadDiscapacidad: 2
    });

    const reg = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({
        nombre: 'Conductor Conadis',
        dni: `75${suf}12`,
        celular: `987${suf}12`,
        correo: `conadis_${suf}@correo.pe`,
        usuario,
        contrasena: 'Clave123456',
        aceptoTerminos: true
      })
    });
    assert.strictEqual(reg.status, 201, `Registro conductor falló: ${JSON.stringify(reg.data)}`);
    const hdrCond = { Authorization: `Bearer ${reg.data.token}` };

    const veh = await env.req('/api/conductor/vehiculos', {
      method: 'POST',
      headers: hdrCond,
      body: JSON.stringify({ placa: `CDS-${suf.slice(-3)}`, tipo: 'auto' })
    });
    assert.strictEqual(veh.status, 201, `Registro vehículo falló: ${JSON.stringify(veh.data)}`);

    const rSinDeclaracion = await env.req('/api/reservas', {
      method: 'POST',
      headers: hdrCond,
      body: JSON.stringify({
        idVehiculo: veh.data.id,
        sourceToken: 'tkn_test_conadis01',
        email: `conadis_${suf}@correo.pe`,
        esPreferencial: true
      })
    });
    assert.strictEqual(rSinDeclaracion.status, 400, 'La reserva accesible sin declaración jurada debe rechazarse');

    const rReserva = await env.req('/api/reservas', {
      method: 'POST',
      headers: hdrCond,
      body: JSON.stringify({
        idVehiculo: veh.data.id,
        sourceToken: 'tkn_test_conadis02',
        email: `conadis_${suf}@correo.pe`,
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'RD-123456',
        declaracionConadis: true
      })
    });
    assert.strictEqual(rReserva.status, 201, `Reserva accesible falló: ${JSON.stringify(rReserva.data)}`);
    assert.strictEqual(rReserva.data.reserva.esPreferencial, true);
    assert.strictEqual(rReserva.data.reserva.verificacionConadis, 'PENDIENTE');
    assert.strictEqual(rReserva.data.reserva.dniConadis, '73021936');

    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    const rSinFisica = await env.req(`/api/reservas/${rReserva.data.reserva.id}/confirmar`, {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({})
    });
    assert.strictEqual(rSinFisica.status, 400, 'La confirmación accesible sin verificación física debe rechazarse');

    const rNoCoincide = await env.req(`/api/reservas/${rReserva.data.reserva.id}/confirmar`, {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        dniConadis: '73021936',
        codigoConadis: 'RD-999999',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rNoCoincide.status, 400, 'Un distintivo distinto al declarado debe rechazarse');

    const rOk = await env.req(`/api/reservas/${rReserva.data.reserva.id}/confirmar`, {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        dniConadis: '73021936',
        codigoConadis: 'RD-123456',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rOk.status, 201, `Confirmación accesible falló: ${JSON.stringify(rOk.data)}`);
    assert.strictEqual(rOk.data.verificacionConadis, 'VERIFICADO');
    env.limpiar.estadiaIds.push(rOk.data.estadiaId);

    const estadia = await env.prisma.estadia.findUnique({ where: { id: rOk.data.estadiaId } });
    assert.strictEqual(estadia.verificacionConadis, 'VERIFICADO');
    assert.strictEqual(estadia.dniConadis, '73021936');
    assert.strictEqual(estadia.codigoConadis, 'RD-123456');
    assert.strictEqual(estadia.verificadoPor, 'recepcion');

    console.log('✅ [CONADIS] Declaración, verificación física y trazabilidad correctas');
  } finally {
    await env.cerrar();
  }
})();
