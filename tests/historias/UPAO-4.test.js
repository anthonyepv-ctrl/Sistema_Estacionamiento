const { assert, iniciarEntorno } = require('./_helper');

(async () => {
  const env = await iniciarEntorno(3604);
  const suf = String((Date.now() % 8999) + 1000);

  try {
    console.log('=== UPAO-4: Libro de Reclamaciones y legal ===');
    let codigoRec = '';
    let footerTxt = '';

    // ============================================================================
    // CASO DE PRUEBA 1: Registro público de hoja de reclamación con constancia
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      footerTxt = await page.textContent('#footer-comercio-culqi');

      await page.click('#btn-abrir-libro-reclamaciones');
      await page.waitForFunction(() => !document.getElementById('modal-libro-reclamaciones').classList.contains('hidden'));
      await page.fill('#rec-nombre', 'Consumidor UPAO4');
      await page.selectOption('#rec-tipo-doc', 'DNI');
      await page.fill('#rec-num-doc', `7412${suf}`);
      await page.fill('#rec-telefono', '987654321');
      await page.fill('#rec-correo', `u4_${suf}@correo.pe`);
      await page.fill('#rec-domicilio', 'Av. España 456, Trujillo');
      await page.fill('#rec-detalle', 'Detalle completo de prueba para hoja de reclamación.');
      await page.fill('#rec-pedido', 'Confirmar generación de constancia legal.');
      await page.check('#rec-acepto-privacidad');
      await page.click('#btn-enviar-reclamo');
      await page.waitForFunction(() => !document.getElementById('box-constancia-reclamo').classList.contains('hidden'));
      codigoRec = (await page.textContent('#rec-constancia-codigo')).trim();
      const constanciaTxt = await page.textContent('#box-constancia-reclamo');
      assert.ok(/^LR-\d{4}-\d{4}$/.test(codigoRec), `Código correlativo inválido: ${codigoRec}`);
      assert.ok(/15 días hábiles/i.test(constanciaTxt), 'Constancia debe indicar plazo legal de 15 días hábiles');
      env.limpiar.reclamoCodigos.push(codigoRec);
    });
    console.log(`✅ [UPAO-4 | Caso 1] Registro público de hoja de reclamación con constancia (${codigoRec})`);

    // ============================================================================
    // CASO DE PRUEBA 2: Consulta y atención de reclamo por el dueño
    // ============================================================================
    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const lista = (await env.req('/api/reclamos', { headers: hdrDueno })).data.reclamos;
    const mio = lista.find((x) => x.codigo === codigoRec);
    assert.ok(mio, 'Dueño debe ver el reclamo recién registrado');
    const rPatch = await env.req(`/api/reclamos/${mio.id}`, { method: 'PATCH', headers: hdrDueno, body: JSON.stringify({ estado: 'ATENDIDO' }) });
    assert.strictEqual(rPatch.status, 200);
    assert.strictEqual(rPatch.data.reclamo.estado, 'ATENDIDO');
    console.log('✅ [UPAO-4 | Caso 2] Consulta y atención de reclamo por el dueño');

    // ============================================================================
    // CASO DE PRUEBA 3: Datos incompletos, documento inválido o sin aceptar privacidad
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.click('#btn-abrir-libro-reclamaciones');
      await page.waitForFunction(() => !document.getElementById('modal-libro-reclamaciones').classList.contains('hidden'));
      await page.fill('#rec-num-doc', '123');
      await page.fill('#rec-correo', 'mal');
      await page.fill('#rec-detalle', 'corto');
      await page.click('#btn-enviar-reclamo');
      const errVisible = await page.evaluate(() =>
        ['feedback-rec-num-doc', 'feedback-rec-correo', 'feedback-rec-detalle', 'feedback-rec-privacidad']
          .every((id) => document.getElementById(id)?.classList.contains('visible'))
      );
      assert.ok(errVisible, 'Todos los campos inválidos y privacidad deben marcarse inline');
    });
    console.log('✅ [UPAO-4 | Caso 3] Datos incompletos, documento inválido o sin aceptar privacidad');

    // ============================================================================
    // CASO DE PRUEBA 4: Acceso a bandeja de reclamos por rol no autorizado
    // ============================================================================
    const hdrRecep = { Authorization: (await env.login('recepcion', '123456')).Authorization };
    const rForb = await env.req('/api/reclamos', { headers: hdrRecep });
    assert.strictEqual(rForb.status, 403);
    console.log('✅ [UPAO-4 | Caso 4] Acceso a bandeja de reclamos por rol no autorizado');

    // ============================================================================
    // VERIFICACIONES COMPLEMENTARIAS (UI / SEGURIDAD ADICIONAL)
    // ============================================================================
    assert.ok(footerTxt.includes('10607991664'), 'Footer debe mostrar RUC del titular');
    assert.ok(/Términos/i.test(footerTxt) && /Privacidad/i.test(footerTxt) && /Anulaci|Reembolso/i.test(footerTxt), 'Footer debe mostrar enlaces legales');
    console.log('✅ [UPAO-4 | Extra] Footer legal público verificado.');
  } finally {
    await env.cerrar();
  }
})();
