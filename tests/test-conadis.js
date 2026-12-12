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

    const rPrepRuiMalo = await env.req('/api/reservas/preparar-pago', {
      method: 'POST',
      headers: hdrCond,
      body: JSON.stringify({
        idVehiculo: veh.data.id,
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'ABC-123',
        declaracionConadis: true
      })
    });
    assert.strictEqual(rPrepRuiMalo.status, 400, 'Preparar pago debe rechazar un RUI inválido antes de abrir el checkout');

    const ruiInvalidos = [
      { codigo: '', caso: 'vacío' },
      { codigo: 'RD 0', caso: 'RUI cero' },
      { codigo: 'ABC-123', caso: 'letras ajenas a RD' },
      { codigo: 'RD 12345678901', caso: 'más de 10 dígitos' },
      { codigo: 'RD 390.5', caso: 'decimal' }
    ];
    for (const { codigo, caso } of ruiInvalidos) {
      const r = await env.req('/api/reservas', {
        method: 'POST',
        headers: hdrCond,
        body: JSON.stringify({
          idVehiculo: veh.data.id,
          sourceToken: 'tkn_test_conadis_inv',
          email: `conadis_${suf}@correo.pe`,
          esPreferencial: true,
          dniConadis: '73021936',
          codigoConadis: codigo,
          declaracionConadis: true
        })
      });
      assert.strictEqual(r.status, 400, `El RUI ${caso} debe rechazarse`);
    }
    console.log('✅ [CONADIS] Se rechazan RUI vacío, cero, con letras, decimales o más de 10 dígitos');

    const rReserva = await env.req('/api/reservas', {
      method: 'POST',
      headers: hdrCond,
      body: JSON.stringify({
        idVehiculo: veh.data.id,
        sourceToken: 'tkn_test_conadis02',
        email: `conadis_${suf}@correo.pe`,
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: '390',
        declaracionConadis: true
      })
    });
    assert.strictEqual(rReserva.status, 201, `Reserva accesible falló: ${JSON.stringify(rReserva.data)}`);
    assert.strictEqual(rReserva.data.reserva.esPreferencial, true);
    assert.strictEqual(rReserva.data.reserva.verificacionConadis, 'PENDIENTE');
    assert.strictEqual(rReserva.data.reserva.dniConadis, '73021936');
    assert.strictEqual(rReserva.data.reserva.codigoConadis, 'RD 390', 'El RUI debe guardarse normalizado');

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
        codigoConadis: 'RD-999',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rNoCoincide.status, 400, 'Un RUI distinto al declarado debe rechazarse');

    const rOk = await env.req(`/api/reservas/${rReserva.data.reserva.id}/confirmar`, {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        dniConadis: '73021936',
        codigoConadis: 'RD-390',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rOk.status, 201, `Confirmación accesible falló: ${JSON.stringify(rOk.data)}`);
    assert.strictEqual(rOk.data.verificacionConadis, 'VERIFICADO');
    env.limpiar.estadiaIds.push(rOk.data.estadiaId);

    const estadia = await env.prisma.estadia.findUnique({ where: { id: rOk.data.estadiaId } });
    assert.strictEqual(estadia.verificacionConadis, 'VERIFICADO');
    assert.strictEqual(estadia.dniConadis, '73021936');
    assert.strictEqual(estadia.codigoConadis, 'RD 390');
    assert.strictEqual(estadia.verificadoPor, 'recepcion');

    const rMotoConadis = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        placa: `77${suf.slice(-2)}-CD`,
        tipo: 'moto',
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'RD-392',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rMotoConadis.status, 201, `Moto con espacio accesible CONADIS falló: ${JSON.stringify(rMotoConadis.data)}`);
    env.limpiar.estadiaIds.push(rMotoConadis.data.id);

    const rCupoLleno = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        placa: `88${suf.slice(-2)}-EF`,
        tipo: 'moto',
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'RD-393',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rCupoLleno.status, 409, 'Cuando el cupo accesible compartido está lleno debe rechazar tanto auto como moto');

    console.log('✅ [CONADIS] Declaración, verificación física y trazabilidad compartida (Auto/Moto) correctas');
  } finally {
    await env.cerrar();
  }
})();
