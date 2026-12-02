const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3620);

  try {
    console.log('=== UPAO-20: Ver espacios disponibles (Portada) ===');

    // ============================================================================
    // CASO DE PRUEBA 1: Consulta pública sin iniciar sesión
    // ============================================================================
    const apiDisp = (await env.req('/api/publico/disponibilidad')).data;
    assert.ok(apiDisp.autos.disponibles >= 0 && apiDisp.motos.disponibles >= 0);
    assert.ok(apiDisp.ultimaActualizacion, 'Debe devolver marca temporal de actualización');

    await env.abrirBrowser(async (page) => {
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('disp-cupos-autos')?.textContent?.trim() !== '--' && document.getElementById('disp-cupos-motos')?.textContent?.trim() !== '--');
    });
    console.log('✅ [UPAO-20 | Caso 1] Consulta pública sin iniciar sesión');

    // ============================================================================
    // CASO DE PRUEBA 2: Navegación entre portada y panel sin cerrar sesión
    // ============================================================================
    // CASO DE PRUEBA 3: Vista Espacios Disponibles desde el panel interno
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', 'admin');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');

      await page.click('#btn-brand-inicio');
      await page.waitForSelector('#view-disponibilidad.active');
      assert.ok(await page.isVisible('#btn-header-portal'), 'Logo conserva sesión y muestra Mi Panel');
      console.log('✅ [UPAO-20 | Caso 2] Navegación entre portada y panel sin cerrar sesión');

      await page.click('#btn-header-portal');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#card-modulo-disponibilidad');
      await page.waitForSelector('#view-disponibilidad.active');
      assert.ok(await page.evaluate(() => document.getElementById('view-disponibilidad').classList.contains('modo-panel-aforo')));
      assert.ok(await page.evaluate(() => !document.getElementById('app-sidebar').classList.contains('hidden')));
      console.log('✅ [UPAO-20 | Caso 3] Vista Espacios Disponibles desde el panel interno');
    });

    // ============================================================================
    // CASO DE PRUEBA 4: Estado crítico 'Aforo lleno' con 0 cupos
    // ============================================================================
    let ocupAutos = apiDisp.autos.enCochera + apiDisp.autos.reservasVigentes;
    if (ocupAutos < 1) {
      const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
      const suf20 = String((Date.now() % 899) + 100);
      const rTmp = await env.req('/api/ingresos', { method: 'POST', headers: hdrRecep, body: JSON.stringify({ placa: `VPA-${suf20}`, tipo: 'auto' }) });
      assert.strictEqual(rTmp.status, 201);
      env.limpiar.estadiaIds.push(rTmp.data.id);
      ocupAutos = 1;
    }
    env.guardarCapacidad({ capacidadAutos: ocupAutos, capacidadMotos: apiDisp.motos.capacidad });

    await env.abrirBrowser(async (page) => {
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => /Aforo lleno/i.test(document.getElementById('badge-estado-autos')?.textContent || ''));
      assert.ok(await page.isDisabled('#btn-reservar-auto'));
    });
    console.log('✅ [UPAO-20 | Caso 4] Estado crítico Aforo lleno con 0 cupos');

    // ============================================================================
    // CASO DE PRUEBA 5: Visualización adaptable en móvil y escritorio
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.setViewportSize({ width: 1366, height: 850 });
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('disp-cupos-autos')?.textContent?.trim() !== '--');
      const overflowDesk = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflowDesk <= 2, `Escritorio 1366px no debe tener overflow (${overflowDesk}px)`);

      await page.setViewportSize({ width: 360, height: 740 });
      const overflowMob = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflowMob <= 2, `Móvil 360px no debe tener overflow (${overflowMob}px)`);
    });
    console.log('✅ [UPAO-20 | Caso 5] Visualización adaptable en móvil y escritorio');

    // ============================================================================
    // CASO DE PRUEBA 6: Pulsar Reservar y Pagar sin sesión activa
    // ============================================================================
    env.guardarCapacidad({ capacidadAutos: Math.max(2, ocupAutos + 2), capacidadMotos: apiDisp.motos.capacidad });
    await env.abrirBrowser(async (page) => {
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !document.getElementById('btn-reservar-auto')?.disabled);
      await page.click('#btn-reservar-auto');
      await page.waitForSelector('#view-login.active');
    });
    console.log('✅ [UPAO-20 | Caso 6] Pulsar Reservar y Pagar sin sesión activa');
  } finally {
    await env.cerrar();
  }
})();
