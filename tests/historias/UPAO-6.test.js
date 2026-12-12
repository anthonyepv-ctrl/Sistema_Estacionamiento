const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3606, { conCulqi: true });
  const suf = String((Date.now() % 899) + 100);
  const placaAuto = `ISA-${suf}`;
  const placaMoto6 = `1${suf}-AB`;
  const placaMoto6L = `IP-1${suf}`;
  const placaMoto7 = `ISM-1${suf}`;
  const placaMoto7A = `I1M-1${suf}`;
  const placaRes = `RSA-${suf}`;
  const userRes = `u6_res_${suf}`;
  env.limpiar.usuarios.push(userRes);

  try {
    console.log('=== UPAO-6: Registrar ingreso ===');
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 3 || disp.motos.disponibles < 4) {
      env.guardarCapacidad({
        capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 5,
        capacidadMotos: disp.motos.enCochera + disp.motos.reservasVigentes + 6
      });
    }

    // ============================================================================
    // CASO DE PRUEBA 1: Ingreso válido de automóvil sin escribir guion
    // ============================================================================
    const rA = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto.replace('-', '').toLowerCase(), tipo: 'auto' }) });
    assert.strictEqual(rA.status, 201);
    assert.strictEqual(rA.data.placa, placaAuto);
    env.limpiar.estadiaIds.push(rA.data.id);
    console.log('✅ [UPAO-6 | Caso 1] Ingreso válido de automóvil sin escribir guion');

    // ============================================================================
    // CASO DE PRUEBA 2: Ingreso válido de motocicleta (6 y 7 caracteres)
    // ============================================================================
    const rM6 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto6.replace('-', '').toLowerCase(), tipo: 'moto' }) });
    const rM6L = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto6L.replace('-', '').toLowerCase(), tipo: 'moto' }) });
    const rM7 = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto7.replace('-', '').toLowerCase(), tipo: 'moto' }) });
    const rM7A = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaMoto7A.replace('-', '').toLowerCase(), tipo: 'moto' }) });
    assert.strictEqual(rM6.status, 201);
    assert.strictEqual(rM6.data.placa, placaMoto6);
    assert.strictEqual(rM6L.status, 201);
    assert.strictEqual(rM6L.data.placa, placaMoto6L);
    assert.strictEqual(rM7.status, 201);
    assert.strictEqual(rM7.data.placa, placaMoto7);
    assert.strictEqual(rM7A.status, 201);
    assert.strictEqual(rM7A.data.placa, placaMoto7A);
    env.limpiar.estadiaIds.push(rM6.data.id, rM6L.data.id, rM7.data.id, rM7A.data.id);
    console.log('✅ [UPAO-6 | Caso 2] Ingreso válido de motocicleta (6 y 7 caracteres)');

    // ============================================================================
    // CASO DE PRUEBA 3: Placa que ya tiene estadía activa en cochera
    // ============================================================================
    const rDup = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto, tipo: 'auto' }) });
    assert.strictEqual(rDup.status, 409);
    assert.ok(rDup.data.error.includes('ya registra un ingreso activo'));
    console.log('✅ [UPAO-6 | Caso 3] Placa que ya tiene estadía activa en cochera');

    // ============================================================================
    // CASO DE PRUEBA 4: Placa inválida, prohibida o campos vacíos
    // ============================================================================
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '123-ABC', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: 'A-12345', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '123456', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '123456', tipo: 'moto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: 'ABCDEF', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '12', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: '', tipo: 'auto' }) })).status, 400);
    assert.strictEqual((await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto, tipo: 'moto' }) })).status, 400);
    console.log('✅ [UPAO-6 | Caso 4] Placa inválida, prohibida o campos vacíos');

    // ============================================================================
    // CASO DE PRUEBA 5: Aforo lleno o dos ingresos simultáneos con último cupo regular
    // ============================================================================
    const disp2 = (await env.req('/api/publico/disponibilidad')).data;
    const compReg2 = Math.max(0, (disp2.autos.enCochera - disp2.discapacidad.enCochera) + (disp2.autos.reservasVigentes - (disp2.discapacidad.reservasVigentes || 0)));
    const capDisc2 = Math.max(1, disp2.discapacidad.capacidad || 1);
    env.guardarCapacidad({
      capacidadAutos: compReg2 + capDisc2 + 1,
      capacidadMotos: disp2.motos.capacidad,
      capacidadDiscapacidad: capDisc2
    });
    const pC1 = `CAA-${suf}`;
    const pC2 = `CAB-${suf}`;
    const [rc1, rc2] = await Promise.all([
      env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pC1, tipo: 'auto' }) }),
      env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pC2, tipo: 'auto' }) })
    ]);
    const statuses = [rc1.status, rc2.status].sort((a, b) => a - b);
    assert.deepStrictEqual(statuses, [201, 409], `Concurrencia último cupo regular debe ser [201, 409]: ${JSON.stringify(statuses)}`);
    if (rc1.status === 201) env.limpiar.estadiaIds.push(rc1.data.id);
    if (rc2.status === 201) env.limpiar.estadiaIds.push(rc2.data.id);
    console.log('✅ [UPAO-6 | Caso 5] Aforo lleno o dos ingresos simultáneos con último cupo regular');

    // ============================================================================
    // CASO DE PRUEBA 8: Protección de espacios accesibles (Ley N.° 29973 / CONADIS)
    // ============================================================================
    const pRegBlock = `CAC-${suf}`;
    const rRegBlock = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pRegBlock, tipo: 'auto', esPreferencial: false }) });
    assert.strictEqual(rRegBlock.status, 409, 'Auto regular no debe poder quitar el espacio reservado para discapacidad');
    const pDiscOk = `CAD-${suf}`;
    const rDiscSinVerif = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: `CAE-${suf}`, tipo: 'auto', esPreferencial: true }) });
    assert.strictEqual(rDiscSinVerif.status, 400, 'El espacio accesible debe exigir DNI, RUI CONADIS y verificación física');
    const rDiscRuiMalo = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        placa: `CAF-${suf}`,
        tipo: 'auto',
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'ABC-123',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rDiscRuiMalo.status, 400, 'El RUI CONADIS con letras ajenas a RD debe rechazarse');
    const rDiscOk = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        placa: pDiscOk,
        tipo: 'auto',
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'RD-390',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rDiscOk.status, 201, 'Auto con espacio accesible CONADIS sí debe ingresar en su cupo reservado');
    assert.strictEqual(rDiscOk.data.verificacionConadis, 'VERIFICADO', 'El espacio accesible debe quedar verificado');
    const estadiaDisc = await env.prisma.estadia.findUnique({ where: { id: rDiscOk.data.id } });
    assert.strictEqual(estadiaDisc.codigoConadis, 'RD 390', 'El RUI debe guardarse normalizado como RD 390');
    const rMotoDiscBlock = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        placa: `19${suf.slice(-2)}-AB`,
        tipo: 'moto',
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'RD-391',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rMotoDiscBlock.status, 409, 'Moto CONADIS debe respetar el único espacio accesible si ya está ocupado por un auto');
    env.limpiar.estadiaIds.push(rDiscOk.data.id);
    await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: rDiscOk.data.id, metodoPago: 'Efectivo' }) });
    const rMotoDiscOk = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        placa: `29${suf.slice(-2)}-CD`,
        tipo: 'moto',
        esPreferencial: true,
        dniConadis: '73021936',
        codigoConadis: 'RD-391',
        verificacionConadisFisica: true
      })
    });
    assert.strictEqual(rMotoDiscOk.status, 201, 'Moto con CONADIS debe poder ocupar el espacio accesible compartido al estar libre');
    env.limpiar.estadiaIds.push(rMotoDiscOk.data.id);
    await env.req('/api/salidas', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ estadiaId: rMotoDiscOk.data.id, metodoPago: 'Efectivo' }) });
    console.log('✅ [UPAO-6 | Caso 8] Protección de espacios accesibles (Ley N.° 29973 / CONADIS) compartidos entre auto y moto');

    // ============================================================================
    // CASO DE PRUEBA 6: Placa con reserva web vigente en ingreso normal
    // ============================================================================
    const disp3 = (await env.req('/api/publico/disponibilidad')).data;
    env.guardarCapacidad({
      capacidadAutos: disp3.autos.enCochera + disp3.autos.reservasVigentes + 4,
      capacidadMotos: disp3.motos.capacidad
    });
    const regC = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Cond U Seis', dni: `76010${suf}`, celular: '987654321', correo: `${userRes}@test.pe`, usuario: userRes, contrasena: 'ClaveCond6', aceptoTerminos: true })
    });
    const hdrCond = { Authorization: `Bearer ${regC.data.token}` };
    const vehRes = (await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrCond, body: JSON.stringify({ placa: placaRes, tipo: 'auto' }) })).data;
    const resVig = await env.req('/api/reservas', { method: 'POST', headers: hdrCond, body: JSON.stringify({ idVehiculo: vehRes.id, sourceToken: 'tkn_test_u6res001', email: `${userRes}@test.pe` }) });
    assert.strictEqual(resVig.status, 201);
    const rBlockRes = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaRes, tipo: 'auto' }) });
    assert.strictEqual(rBlockRes.status, 409, 'Ingreso normal debe bloquear placa con reserva vigente');
    console.log('✅ [UPAO-6 | Caso 6] Placa con reserva web vigente en ingreso normal');

    // ============================================================================
    // VERIFICACIONES COMPLEMENTARIAS (UI PLAYWRIGHT EN VIVO)
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', 'recepcion');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#card-modulo-ingreso');
      await page.waitForSelector('#view-ingreso.active');

      await page.click('#btn-limpiar-ingreso');
      await page.locator('#input-placa').pressSequentially('t1m1234', { delay: 15 });
      await page.locator('#input-placa').blur();
      const m7Ui = await page.evaluate(() => ({
        val: document.getElementById('input-placa').value,
        tipo: document.getElementById('select-tipo-ingreso').value,
        err: document.getElementById('input-placa').classList.contains('error')
      }));
      assert.strictEqual(m7Ui.val, 'T1M-1234');
      assert.strictEqual(m7Ui.tipo, 'moto');
      assert.strictEqual(m7Ui.err, false, 'Moto 7 chars alfanumérica T1M-1234 debe aceptarse sin error');

      for (const invalida of ['123456', 'abcdef']) {
        await page.click('#btn-limpiar-ingreso');
        await page.locator('#input-placa').pressSequentially(invalida, { delay: 15 });
        await page.locator('#input-placa').blur();
        assert.strictEqual(await page.evaluate(() => document.getElementById('input-placa').classList.contains('error')), true, `${invalida} debe mostrar error inline`);
      }

      await page.click('#btn-limpiar-ingreso');
      await page.locator('#input-placa').pressSequentially('aaa000', { delay: 15 });
      await page.locator('#input-placa').blur();
      const ok000 = await page.evaluate(() => ({
        val: document.getElementById('input-placa').value,
        tipo: document.getElementById('select-tipo-ingreso').value,
        err: document.getElementById('input-placa').classList.contains('error')
      }));
      assert.strictEqual(ok000.val, 'AAA-000');
      assert.strictEqual(ok000.tipo, 'auto');
      assert.strictEqual(ok000.err, false, 'Serie terminada en -000 debe aceptarse según D.S. 017-2008-MTC');

      await page.click('#btn-limpiar-ingreso');
      await page.locator('#input-placa').pressSequentially('cd0123', { delay: 15 });
      await page.locator('#input-placa').blur();
      const okDipl = await page.evaluate(() => ({
        val: document.getElementById('input-placa').value,
        tipo: document.getElementById('select-tipo-ingreso').value,
        err: document.getElementById('input-placa').classList.contains('error')
      }));
      assert.strictEqual(okDipl.val, 'CD-0123');
      assert.strictEqual(okDipl.tipo, 'auto');
      assert.strictEqual(okDipl.err, false, 'Placa diplomática CD-0123 debe aceptarse como auto');

      for (const oficial of [
        { raw: 'pl1234', esperado: 'PL-1234' },
        { raw: 'ep5678', esperado: 'EP-5678' }
      ]) {
        await page.click('#btn-limpiar-ingreso');
        await page.locator('#input-placa').pressSequentially(oficial.raw, { delay: 15 });
        await page.locator('#input-placa').blur();
        const okOf = await page.evaluate(() => ({
          val: document.getElementById('input-placa').value,
          tipo: document.getElementById('select-tipo-ingreso').value,
          err: document.getElementById('input-placa').classList.contains('error')
        }));
        assert.strictEqual(okOf.val, oficial.esperado);
        assert.strictEqual(okOf.tipo, 'auto', `${oficial.esperado} debe detectarse como Automóvil`);
        assert.strictEqual(okOf.err, false, `Placa policial/estatal ${oficial.esperado} debe aceptarse sin error`);
      }

      await page.click('#btn-limpiar-ingreso');
      await page.locator('#input-placa').pressSequentially('123abc', { delay: 15 });
      await page.locator('#input-placa').blur();
      assert.strictEqual(await page.evaluate(() => document.getElementById('input-placa').classList.contains('error')), true, 'Formato invertido 123-ABC debe marcar error inline');

      await page.click('#btn-limpiar-ingreso');
      await page.locator('#input-placa').pressSequentially('tpx123', { delay: 15 });
      await page.selectOption('#select-tipo-ingreso', 'moto');
      assert.strictEqual(await page.evaluate(() => document.getElementById('input-placa').classList.contains('error')), true, 'Poka-Yoke debe marcar incoherencia auto vs moto');

      await page.click('#btn-limpiar-ingreso');
      await page.locator('#input-placa').pressSequentially('tpm1234', { delay: 15 });
      await page.keyboard.press('Backspace');
      const backUi = await page.evaluate(() => ({
        val: document.getElementById('input-placa').value,
        tipo: document.getElementById('select-tipo-ingreso').value
      }));
      assert.strictEqual(backUi.val, 'TPM-123');
      assert.strictEqual(backUi.tipo, 'auto');

      await page.click('#btn-limpiar-ingreso');
      await page.check('#check-placa-extranjera');
      await page.locator('#input-placa').pressSequentially('aa 123 bb', { delay: 10 });
      await page.locator('#input-placa').blur();
      const extUi = await page.evaluate(() => ({
        val: document.getElementById('input-placa').value,
        tipo: document.getElementById('select-tipo-ingreso').value,
        err: document.getElementById('input-placa').classList.contains('error'),
        etiqueta: document.getElementById('preview-especial-texto')?.textContent?.trim()
      }));
      assert.strictEqual(extUi.val, 'AA123BB', 'En UI extranjera los espacios deben bloquearse automáticamente');
      assert.strictEqual(extUi.tipo, 'auto');
      assert.strictEqual(extUi.err, false);
      assert.ok(extUi.etiqueta && extUi.etiqueta.includes('Placa Extranjera'), `Debe mostrar etiqueta Placa Extranjera (fue ${extUi.etiqueta})`);

      await page.click('#btn-limpiar-ingreso');
      await page.check('#check-placa-extranjera');
      await page.locator('#input-placa').pressSequentially('ABC12D', { delay: 10 });
      const extMotoUi = await page.evaluate(() => ({
        tipo: document.getElementById('select-tipo-ingreso').value,
        prefOculto: document.getElementById('grupo-preferencial-ingreso').classList.contains('hidden')
      }));
      assert.strictEqual(extMotoUi.tipo, 'moto', 'Placa extranjera de moto (ej. ABC12D) debe autodetectar Motocicleta');
      assert.strictEqual(extMotoUi.prefOculto, false, 'Al autodetectar moto también debe mantenerse visible la opción CONADIS');
    });
    console.log('✅ [UPAO-6 | Extra] Formatos SUNARP/MTC y Placa Extranjera en UI Playwright verificados.');

    // ============================================================================
    // CASO DE PRUEBA 9: Placa extranjera blindada (espacios, símbolos, repetidos y duplicados)
    // ============================================================================
    for (const badExt of ['AA 123 BB', '   ', 'AA$123', '<script>', 'AAAA12', 'AB0000', 'ABCDEF', '123456', 'AB1', 'ABCDEFGHIJ1', '-AA123-', 'AA--12']) {
      const rBadExt = await env.req('/api/ingresos', {
        method: 'POST',
        headers: hdrRecep,
        body: JSON.stringify({ placa: badExt, tipo: 'auto', esExtranjera: true })
      });
      assert.strictEqual(rBadExt.status, 400, `Placa extranjera inválida "${badExt}" debe rechazarse`);
    }

    const rExtOk = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ placa: `PBA-${suf}`, tipo: 'auto', esExtranjera: true })
    });
    assert.strictEqual(rExtOk.status, 201, 'Placa extranjera de 7 chars como auto debe aceptarse sin bloqueo de moto');
    assert.strictEqual(rExtOk.data.placa, `PBA${suf}`);
    env.limpiar.estadiaIds.push(rExtOk.data.id);

    const rExtDup = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ placa: `PBA-${suf}`, tipo: 'auto', esExtranjera: true })
    });
    assert.strictEqual(rExtDup.status, 409, 'Debe bloquear duplicado de placa extranjera activa');

    const rExtCrossDup = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ placa: placaAuto.replace('-', ''), tipo: 'auto', esExtranjera: true })
    });
    assert.strictEqual(rExtCrossDup.status, 409, 'Debe bloquear duplicado cruzado entre placa peruana (con guion) y extranjera (sin guion)');

    const rSalExt = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ placa: `PBA-${suf}`, metodoPago: 'Efectivo' })
    });
    assert.strictEqual(rSalExt.status, 200, 'Debe permitir salida buscando placa extranjera con o sin guion');
    console.log('✅ [UPAO-6 | Caso 9] Placa extranjera blindada (espacios, símbolos, repetidos y duplicados cruzados)');
  } finally {
    await env.cerrar();
  }
})();
