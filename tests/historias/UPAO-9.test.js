const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3609);
  const suf = String(Date.now()).slice(-3);
  const pNota = `N9A-${suf}`;
  const pVacia = `N9B-${suf}`;

  try {
    console.log('=== UPAO-9: Adjuntar Notas al Ingreso y Verlas en Salida ===');
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    const disp = (await env.req('/api/publico/disponibilidad')).data;
    if (disp.autos.disponibles < 2) {
      env.guardarCapacidad({ capacidadAutos: disp.autos.enCochera + disp.autos.reservasVigentes + 4, capacidadMotos: disp.motos.capacidad });
    }

    // Caso 4: Nota > 250 chars rechazada
    const rOver = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pNota, tipo: 'auto', nota: 'Z'.repeat(251) }) });
    assert.strictEqual(rOver.status, 400);

    // Caso 2: Nota solo espacios -> null
    const rBlank = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pVacia, tipo: 'auto', nota: '   ' }) });
    assert.strictEqual(rBlank.status, 201);
    env.limpiar.estadiaIds.push(rBlank.data.id);

    // Caso 1, 3, 5: Nota exactamente 250 chars con caracteres HTML, vinculada a usuario, inmutable y escapada en Salida UI
    const notaXss = `<script>alert(1)</script> ${'A'.repeat(224)}`;
    assert.strictEqual(notaXss.length, 250);
    const rOk = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: pNota, tipo: 'auto', nota: notaXss }) });
    assert.strictEqual(rOk.status, 201);
    assert.ok(rOk.data.usuario, 'Debe vincular el recepcionista que registró la nota');
    assert.strictEqual(rOk.data.nota, notaXss);
    env.limpiar.estadiaIds.push(rOk.data.id);
    // Inmutabilidad: no existe ruta PUT/PATCH para editar o borrar la nota tras el ingreso
    assert.strictEqual((await env.req(`/api/ingresos/${rOk.data.id}`, { method: 'PUT', headers: hdrRecep, body: JSON.stringify({ nota: 'Editada' }) })).status, 404);
    const activos = (await env.req('/api/salidas/activos', { headers: hdrRecep })).data;
    assert.strictEqual(activos.find((a) => a.id === rOk.data.id)?.nota, notaXss);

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
      await page.locator(`#tabla-activos-body tr:has-text("${pNota}") .btn-seleccionar-activo`).click();
      await page.waitForFunction(() => document.getElementById('salida-resumen').style.display !== 'none');
      const txt = await page.textContent('#salida-nota-container');
      const html = await page.innerHTML('#salida-nota-container');
      assert.ok(txt.includes('<script>alert(1)</script>'), 'Nota debe verse en texto plano');
      assert.ok(!html.includes('<script>alert(1)</script>'), 'Etiqueta <script> debe estar escapada en el DOM');
    });
    console.log('✅ [UPAO-9 | Caso 1-5] Límite 250 chars, espacios vacíos y XSS escapado en Salida verificados.');
  } finally {
    await env.cerrar();
  }
})();
