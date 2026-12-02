const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3609);
  const suf = String((Date.now() % 899) + 100);
  const pNota = `NAA-${suf}`;
  const pVacia = `NAB-${suf}`;
  const p250 = `NAC-${suf}`;
  const pXss = `NAD-${suf}`;

  try {
    console.log('=== UPAO-9: Adjuntar notas ===');
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 5) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 6, capacidadMotos: disp.motos.capacidad });
    }

    // ============================================================================
    // CASO DE PRUEBA 1: Ingreso con nota sobre estado del vehículo
    // ============================================================================
    const notaEstado = 'Rayón leve en puerta derecha y faro delantero intacto.';
    const rEstado = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pNota, tipo: 'auto', nota: notaEstado }) });
    assert.strictEqual(rEstado.status, 201);
    assert.ok(rEstado.data.usuario, 'Debe vincular el recepcionista que registró la nota');
    assert.strictEqual(rEstado.data.nota, notaEstado);
    env.limpiar.estadiaIds.push(rEstado.data.id);
    assert.strictEqual((await env.req(`/api/ingresos/${rEstado.data.id}`, { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ nota: 'Editada' }) })).status, 404);
    const activos = (await env.req('/api/salidas/activos', { headers: hdrRecep })).data;
    assert.strictEqual(activos.find((a) => a.id === rEstado.data.id)?.nota, notaEstado);
    console.log('✅ [UPAO-9 | Caso 1] Ingreso con nota sobre estado del vehículo');

    // ============================================================================
    // CASO DE PRUEBA 2: Ingreso con nota vacía o solo espacios
    // ============================================================================
    const rBlank = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pVacia, tipo: 'auto', nota: '   ' }) });
    assert.strictEqual(rBlank.status, 201);
    assert.strictEqual(rBlank.data.nota, null);
    env.limpiar.estadiaIds.push(rBlank.data.id);
    console.log('✅ [UPAO-9 | Caso 2] Ingreso con nota vacía o solo espacios');

    // ============================================================================
    // CASO DE PRUEBA 3: Nota exactamente en el límite de 250 caracteres
    // ============================================================================
    const nota250 = 'A'.repeat(250);
    const rLim = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: p250, tipo: 'auto', nota: nota250 }) });
    assert.strictEqual(rLim.status, 201);
    assert.strictEqual(rLim.data.nota.length, 250);
    env.limpiar.estadiaIds.push(rLim.data.id);
    console.log('✅ [UPAO-9 | Caso 3] Nota exactamente en el límite de 250 caracteres');

    // ============================================================================
    // CASO DE PRUEBA 4: Nota mayor a 250 caracteres
    // ============================================================================
    const rOver = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: `NAE-${suf}`, tipo: 'auto', nota: 'Z'.repeat(251) }) });
    assert.strictEqual(rOver.status, 400);
    console.log('✅ [UPAO-9 | Caso 4] Nota mayor a 250 caracteres');

    // ============================================================================
    // CASO DE PRUEBA 5: Ingreso de caracteres HTML dentro de la nota
    // ============================================================================
    const notaXss = `<script>alert(1)</script> rayón visible`;
    const rOk = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pXss, tipo: 'auto', nota: notaXss }) });
    assert.strictEqual(rOk.status, 201);
    env.limpiar.estadiaIds.push(rOk.data.id);

    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', 'recepcion');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/activos')),
        page.waitForResponse((r) => r.url().includes('/api/tarifas')),
        page.click('#card-modulo-salida')
      ]);
      await page.locator(`#tabla-activos-body tr:has-text("${pXss}") .btn-seleccionar-activo`).click();
      await page.waitForFunction(() => document.getElementById('salida-resumen').style.display !== 'none');
      const txt = await page.textContent('#salida-nota-container');
      const html = await page.innerHTML('#salida-nota-container');
      assert.ok(txt.includes('<script>alert(1)</script>'), 'Nota debe verse en texto plano');
      assert.ok(!html.includes('<script>alert(1)</script>'), 'Etiqueta <script> debe estar escapada en el DOM');
    });
    console.log('✅ [UPAO-9 | Caso 5] Ingreso de caracteres HTML dentro de la nota');
  } finally {
    await env.cerrar();
  }
})();
