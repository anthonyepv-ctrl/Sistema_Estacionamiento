const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3620);

  try {
    console.log('=== UPAO-20: Ver Espacios Disponibles (Portada Pública) ===');
    const apiDisp = (await env.req('/api/publico/disponibilidad')).data;
    assert.ok(apiDisp.autos.disponibles >= 0 && apiDisp.motos.disponibles >= 0);
    assert.ok(apiDisp.ultimaActualizacion, 'Debe devolver marca temporal de actualización');

    await env.abrirBrowser(async (page) => {
      // Caso 1, 5 & 6: Portada pública sin login (móvil 360px + escritorio 1366px sin overflow) + tarjetas auto/moto + Reservar lleva a Login
      await page.setViewportSize({ width: 1366, height: 850 });
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('disp-cupos-autos')?.textContent?.trim() !== '--' && document.getElementById('disp-cupos-motos')?.textContent?.trim() !== '--');
      const overflowDesk = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflowDesk <= 2, `Escritorio 1366px no debe tener overflow (${overflowDesk}px)`);

      await page.setViewportSize({ width: 360, height: 740 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 2, `Móvil 360px no debe tener overflow (${overflow}px)`);

      await page.click('#btn-reservar-auto');
      await page.waitForSelector('#view-login.active');

      // Caso 2 & 3: Logo mantiene sesión + Espacios Disponibles desde panel muestra solo sección limpia + sidebar
      await page.fill('#login-usuario', 'admin');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#btn-brand-inicio');
      await page.waitForSelector('#view-disponibilidad.active');
      assert.ok(await page.isVisible('#btn-header-portal'), 'Logo conserva sesión y muestra Mi Panel');

      await page.click('#btn-header-portal');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#card-modulo-disponibilidad');
      await page.waitForSelector('#view-disponibilidad.active');
      assert.ok(await page.evaluate(() => document.getElementById('view-disponibilidad').classList.contains('modo-panel-aforo')));
      assert.ok(await page.evaluate(() => !document.getElementById('app-sidebar').classList.contains('hidden')));

      // Caso 4: Aforo lleno -> tarjeta roja y botón bloqueado (funciona incluso en BD CI vacía)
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
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => /Aforo lleno/i.test(document.getElementById('badge-estado-autos')?.textContent || ''));
      assert.ok(await page.isDisabled('#btn-reservar-auto'));
    });
    console.log('✅ [UPAO-20 | Caso 1-6] Portada pública, móvil 360px, logo con sesión, panel interno y Aforo lleno verificados.');
  } finally {
    await env.cerrar();
  }
})();
