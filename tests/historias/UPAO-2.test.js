const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3602, { conCulqi: true });
  const suf = String((Date.now() % 8999) + 1000);
  const userA = `u2_a_${suf}`;
  const userB = `u2_b_${suf}`;
  const placaAuto = `CBA-${suf.slice(1)}`;
  const placaMoto = `CBM-1${suf.slice(1)}`;
  env.limpiar.usuarios.push(userA, userB);

  try {
    console.log('=== UPAO-2: Registro de conductor y vehículos ===');

    // ============================================================================
    // CASO DE PRUEBA 1: Registro completo de nuevo conductor
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.click('#btn-ir-registro-conductor');
      await page.fill('#reg-nombre', 'Conductor UPAO Dos A');
      await page.fill('#reg-dni', `7301${suf}`);
      await page.fill('#reg-celular', '987654321');
      await page.fill('#reg-correo', `${userA}@test.pe`);
      await page.fill('#reg-usuario', userA);
      await page.fill('#reg-password', 'ClaveCond2');
      await page.check('#reg-acepto-terminos');
      await page.click('#btn-registro-conductor-submit');
      await page.waitForFunction(() => document.getElementById('view-conductor-reservas')?.classList.contains('active'), null, { timeout: 10000 });
    });
    const hdrA = { Authorization: (await env.login(userA, 'ClaveCond2')).Authorization };
    console.log('✅ [UPAO-2 | Caso 1] Registro completo de nuevo conductor');

    // ============================================================================
    // CASO DE PRUEBA 2: Registro de vehículo auto y moto
    // ============================================================================
    const rVA = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaAuto.replace('-', ''), tipo: 'auto' }) });
    const rVM = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrA, body: JSON.stringify({ placa: placaMoto.replace('-', ''), tipo: 'moto' }) });
    assert.strictEqual(rVA.status, 201);
    assert.strictEqual(rVA.data.placa, placaAuto);
    assert.strictEqual(rVM.status, 201);
    assert.strictEqual(rVM.data.placa, placaMoto);
    const idVehA = rVA.data.id;
    const idVehM = rVM.data.id;

    const listA = await env.req('/api/conductor/vehiculos', { headers: hdrA });
    assert.strictEqual(listA.status, 200);
    assert.strictEqual(listA.data.vehiculos.length, 2, 'Conductor A debe listar sus 2 vehículos');
    console.log('✅ [UPAO-2 | Caso 2] Registro de vehículo auto y moto');

    // ============================================================================
    // CASO DE PRUEBA 3: Datos inválidos en registro de conductor
    // ============================================================================
    const rBad = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'A', dni: '123', celular: '812345678', usuario: 'ab', contrasena: '123' })
    });
    assert.strictEqual(rBad.status, 400);

    for (const payloadBad of [
      { nombre: 'Juan Perez', dni: '00000001', celular: '987654321', correo: 'valido@gmail.com', usuario: `u2b1_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true },
      { nombre: 'Juan Perez', dni: '12345678', celular: '987654321', correo: 'valido@gmail.com', usuario: `u2b2_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true },
      { nombre: 'Juan Perez', dni: `7391${suf}`, celular: '900000000', correo: 'valido@gmail.com', usuario: `u2b3_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true },
      { nombre: 'Juan Perez', dni: `7392${suf}`, celular: '987654321', correo: 'loooooooooooooooollllll@gmallllllllllll.com', usuario: `u2b4_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true },
      { nombre: 'Juan Perez', dni: `7393${suf}`, celular: '987654321', correo: '@askjdkasdsak.com', usuario: `u2b5_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true },
      { nombre: 'Juan Perez', dni: `7394${suf}`, celular: '987654321', correo: 'test@askjdkasdsak.com', usuario: `u2b6_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true },
      { nombre: 'Juan Perez', dni: `7395${suf}`, celular: '987654321', correo: 'usuario@gmail.co', usuario: `u2b7_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true },
      { nombre: 'Juan Perez', dni: `7396${suf}`, celular: '987654321', correo: 'usuario@dominio.prueba', usuario: `u2b8_${suf}`, contrasena: 'ClaveOk1', aceptoTerminos: true }
    ]) {
      const rInval = await env.req('/api/auth/registro-conductor', {
        method: 'POST',
        body: JSON.stringify(payloadBad)
      });
      assert.strictEqual(rInval.status, 400, `Debe rechazar dato basura: ${JSON.stringify({ dni: payloadBad.dni, celular: payloadBad.celular, correo: payloadBad.correo })}`);
    }

    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.click('#btn-ir-registro-conductor');
      await page.fill('#reg-nombre', 'A');
      await page.fill('#reg-dni', '123');
      await page.fill('#reg-celular', '812345678');
      await page.fill('#reg-correo', 'mal');
      await page.fill('#reg-usuario', 'ab');
      await page.fill('#reg-password', '12');
      await page.click('#btn-registro-conductor-submit');
      const fbs = await page.evaluate(() =>
        ['feedback-reg-nombre', 'feedback-reg-dni', 'feedback-reg-celular', 'feedback-reg-correo', 'feedback-reg-usuario', 'feedback-reg-password']
          .map((id) => document.getElementById(id)?.textContent?.trim() || '')
      );
      assert.ok(fbs.every(Boolean), 'Todos los campos inválidos deben mostrar feedback inline');
    });
    console.log('✅ [UPAO-2 | Caso 3] Datos inválidos en registro de conductor');

    // ============================================================================
    // CASO DE PRUEBA 4: Registrar placa ya vinculada a otro conductor
    // ============================================================================
    const rRegB = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({ nombre: 'Conductor UPAO Dos B', dni: `7302${suf}`, celular: '987654322', correo: `${userB}@test.pe`, usuario: userB, contrasena: 'ClaveCond2', aceptoTerminos: true })
    });
    assert.strictEqual(rRegB.status, 201);
    const hdrB = { Authorization: `Bearer ${rRegB.data.token}` };
    const listB = await env.req('/api/conductor/vehiculos', { headers: hdrB });
    assert.strictEqual(listB.data.vehiculos.length, 0, 'Conductor B no debe ver vehículos de Conductor A');

    const rDupOtro = await env.req('/api/conductor/vehiculos', { method: 'POST', headers: hdrB, body: JSON.stringify({ placa: placaAuto, tipo: 'auto' }) });
    assert.strictEqual(rDupOtro.status, 409);
    console.log('✅ [UPAO-2 | Caso 4] Registrar placa ya vinculada a otro conductor');

    // ============================================================================
    // CASO DE PRUEBA 5: Eliminar vehículo mientras está dentro de la cochera
    // ============================================================================
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 1 || disp.motos.disponibles < 1) {
      env.guardarCapacidad({
        capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 2,
        capacidadMotos: disp.motos.enCochera + disp.motos.reservasVigentes + 2
      });
    }
    const rIng = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: placaAuto, tipo: 'auto' }) });
    assert.strictEqual(rIng.status, 201);
    env.limpiar.estadiaIds.push(rIng.data.id);

    const rDelEnCochera = await env.req(`/api/conductor/vehiculos/${idVehA}`, { method: 'DELETE', headers: hdrA });
    assert.strictEqual(rDelEnCochera.status, 409);
    console.log('✅ [UPAO-2 | Caso 5] Eliminar vehículo mientras está dentro de la cochera');

    // ============================================================================
    // CASO DE PRUEBA 6: Intentar eliminar vehículo de otro conductor
    // ============================================================================
    const rDelAjeno = await env.req(`/api/conductor/vehiculos/${idVehA}`, { method: 'DELETE', headers: hdrB });
    assert.strictEqual(rDelAjeno.status, 404);
    console.log('✅ [UPAO-2 | Caso 6] Intentar eliminar vehículo de otro conductor');

    // ============================================================================
    // VERIFICACIONES COMPLEMENTARIAS (UI / SEGURIDAD ADICIONAL)
    // ============================================================================
    await env.req('/api/reservas/config-pasarela', { method: 'PUT', headers: hdrDueno, body: JSON.stringify({ restaurarPorDefecto: true }) });
    const rResM = await env.req('/api/reservas', { method: 'POST', headers: hdrA, body: JSON.stringify({ idVehiculo: idVehM, sourceToken: 'tkn_test_u2moto01', email: `${userA}@test.pe` }) });
    assert.strictEqual(rResM.status, 201);
    const rDelConReserva = await env.req(`/api/conductor/vehiculos/${idVehM}`, { method: 'DELETE', headers: hdrA });
    assert.strictEqual(rDelConReserva.status, 409, 'No debe eliminar vehículo con reserva vigente');
    console.log('✅ [UPAO-2 | Extra] Bloqueo de eliminación con reserva vigente verificado.');
  } finally {
    await env.cerrar();
  }
})();
