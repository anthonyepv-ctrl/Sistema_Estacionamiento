const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3620);

  try {
    console.log('=== UPAO-20: Ver Espacios Disponibles (Portada Pública) ===');
    const apiDisp = (await env.req('/api/publico/disponibilidad')).data;
    assert.ok(apiDisp.autos.disponibles >= 0 && apiDisp.motos.disponibles >= 0);

    await env.abrirBrowser(async (page) => {
      // Caso 1 & 6: Portada pública sin login + Reservar lleva a Login
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.getElementById('disp-cupos-autos')?.textContent?.trim() !== '--');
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

      // Caso 4: Aforo lleno -> tarjeta roja y botón bloqueado
      env.guardarCapacidad({ capacidadAutos: Math.max(1, apiDisp.autos.enCochera), capacidadMotos: apiDisp.motos.capacidad });
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => /Aforo lleno/i.test(document.getElementById('badge-estado-autos')?.textContent || ''));
      assert.ok(await page.isDisabled('#btn-reservar-auto'));
    });
    console.log('✅ [UPAO-20 | Caso 1-6] Portada pública, móvil 360px, logo con sesión, panel interno y Aforo lleno verificados.');
  } finally {
    await env.cerrar();
  }
})();
