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
    const docRec = `7412${suf}`;
    const detalleOriginal = 'Detalle completo de prueba para hoja de reclamación.';
    const pedidoOriginal = 'Confirmar generación de constancia legal.';
    const detalleEditado = 'Detalle actualizado por el consumidor antes de la respuesta del proveedor.';
    const pedidoEditado = 'Pedido actualizado: confirmar la respuesta y conservar la constancia.';

    const rConsPendiente = await env.req(`/api/publico/reclamos/consultar?codigo=${encodeURIComponent(codigoRec)}&doc=${encodeURIComponent(docRec)}`);
    assert.strictEqual(rConsPendiente.status, 200);
    assert.strictEqual(rConsPendiente.data.reclamo.detalle, detalleOriginal, 'La consulta pública debe devolver el mensaje enviado');
    assert.strictEqual(rConsPendiente.data.reclamo.pedido, pedidoOriginal, 'La consulta pública debe devolver el pedido enviado');
    assert.strictEqual(rConsPendiente.data.reclamo.puedeEditar, true, 'Un reclamo pendiente debe poder modificarse');

    const rConsInvalida = await env.req(`/api/publico/reclamos/consultar?codigo=${encodeURIComponent(codigoRec)}&doc=${encodeURIComponent('S/ 10.00')}`);
    assert.strictEqual(rConsInvalida.status, 400, 'La consulta debe rechazar montos o símbolos en el documento');

    const rEdit = await env.req(`/api/publico/reclamos/${encodeURIComponent(codigoRec)}`, {
      method: 'PATCH',
      body: JSON.stringify({ doc: docRec, detalle: detalleEditado, pedido: pedidoEditado })
    });
    assert.strictEqual(rEdit.status, 200);
    assert.strictEqual(rEdit.data.reclamo.detalle, detalleEditado, 'El consumidor debe poder modificar su mensaje pendiente');
    assert.strictEqual(rEdit.data.reclamo.pedido, pedidoEditado, 'El consumidor debe poder modificar su pedido pendiente');

    const hdrDueno = { Authorization: (await env.login('admin', '123456')).Authorization };
    const lista = (await env.req('/api/reclamos', { headers: hdrDueno })).data.reclamos;
    const mio = lista.find((x) => x.codigo === codigoRec);
    assert.ok(mio, 'Dueño debe ver el reclamo recién registrado');
    assert.strictEqual(mio.detalle, detalleEditado, 'Dueño debe ver el mensaje actualizado del usuario');
    assert.strictEqual(mio.pedido, pedidoEditado, 'Dueño debe ver el pedido del usuario antes de responder');
    const respuestaDueno = 'Se verificó el caso y se brindó la solución solicitada por el consumidor.';
    const rPatch = await env.req(`/api/reclamos/${mio.id}`, { method: 'PATCH', headers: hdrDueno, body: JSON.stringify({ estado: 'ATENDIDO', respuestaProveedor: respuestaDueno }) });
    assert.strictEqual(rPatch.status, 200);
    assert.strictEqual(rPatch.data.reclamo.estado, 'ATENDIDO');

    const rConsAtendido = await env.req(`/api/publico/reclamos/consultar?codigo=${encodeURIComponent(codigoRec)}&doc=${encodeURIComponent(docRec)}`);
    assert.strictEqual(rConsAtendido.status, 200);
    assert.strictEqual(rConsAtendido.data.reclamo.respuestaProveedor, respuestaDueno, 'La consulta pública debe devolver la respuesta del proveedor');
    assert.strictEqual(rConsAtendido.data.reclamo.detalle, detalleEditado, 'La consulta pública debe seguir mostrando el mensaje del usuario');
    assert.strictEqual(rConsAtendido.data.reclamo.puedeEditar, false, 'Un reclamo atendido no debe poder modificarse');

    const rEditAtendido = await env.req(`/api/publico/reclamos/${encodeURIComponent(codigoRec)}`, {
      method: 'PATCH',
      body: JSON.stringify({ doc: docRec, detalle: detalleEditado, pedido: pedidoEditado })
    });
    assert.strictEqual(rEditAtendido.status, 409, 'No se debe modificar un reclamo ya atendido');

    console.log('✅ [UPAO-4 | Caso 2] Consulta y atención de reclamo por el dueño');

    // ============================================================================
    // CASO DE PRUEBA 2B: Eliminación de un reclamo pendiente por el consumidor
    // ============================================================================
    const docNuevo = `7413${suf}`;
    const rNuevo = await env.req('/api/publico/reclamos', {
      method: 'POST',
      body: JSON.stringify({
        tipo: 'QUEJA',
        tipoBien: 'SERVICIO',
        nombreConsumidor: 'Consumidor Eliminar UPAO4',
        tipoDocumento: 'DNI',
        numeroDocumento: docNuevo,
        correo: `u4del_${suf}@correo.pe`,
        telefono: '987654322',
        domicilio: 'Av. Larco 789, Trujillo',
        servicio: 'Estacionamiento',
        detalle: 'Reclamo temporal que el consumidor eliminará mientras esté pendiente.',
        pedido: 'Eliminar esta hoja de prueba.',
        aceptoPrivacidad: true
      })
    });
    assert.strictEqual(rNuevo.status, 201);
    const codigoNuevo = rNuevo.data.reclamo.codigo;
    env.limpiar.reclamoCodigos.push(codigoNuevo);
    const rEliminar = await env.req(`/api/publico/reclamos/${encodeURIComponent(codigoNuevo)}?doc=${encodeURIComponent(docNuevo)}`, { method: 'DELETE' });
    assert.strictEqual(rEliminar.status, 200);
    const rConsEliminado = await env.req(`/api/publico/reclamos/consultar?codigo=${encodeURIComponent(codigoNuevo)}&doc=${encodeURIComponent(docNuevo)}`);
    assert.strictEqual(rConsEliminado.status, 404, 'La hoja eliminada no debe poder consultarse');
    console.log('✅ [UPAO-4 | Caso 2B] Eliminación de reclamo pendiente por el consumidor');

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
    // CASO DE PRUEBA 5: El consumidor ve su mensaje y la respuesta en el modal
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(env.baseUrl, { waitUntil: 'networkidle' });
      await page.click('#btn-abrir-consulta-reclamo');
      await page.waitForFunction(() => !document.getElementById('modal-consultar-reclamo').classList.contains('hidden'));
      await page.fill('#cons-rec-codigo', codigoRec);
      await page.fill('#cons-rec-doc', docRec);
      await page.click('#btn-buscar-consulta-reclamo');
      await page.waitForFunction(() => !document.getElementById('box-resultado-consulta-reclamo').classList.contains('hidden'));

      const detalleVisible = (await page.textContent('#res-cons-detalle')).trim();
      const pedidoVisible = (await page.textContent('#res-cons-pedido')).trim();
      const respuestaVisible = (await page.textContent('#res-cons-respuesta')).trim();
      assert.ok(detalleVisible.includes('Detalle actualizado'), 'El consumidor debe ver el mensaje que envió');
      assert.ok(pedidoVisible.includes('Pedido actualizado'), 'El consumidor debe ver el pedido que envió');
      assert.ok(respuestaVisible.includes('solución solicitada'), 'El consumidor debe ver la respuesta del proveedor');
      assert.ok(await page.isVisible('#res-cons-respuesta-box'), 'El panel de respuesta debe mostrarse en el modal');

      await page.fill('#cons-rec-codigo', codigoRec);
      await page.fill('#cons-rec-doc', 'S/ 10.00');
      await page.click('#btn-buscar-consulta-reclamo');
      const feedbackDoc = (await page.textContent('#cons-rec-error-doc')).trim();
      assert.ok(/DNI|RUC|documento/i.test(feedbackDoc), 'El documento con montos o símbolos debe rechazarse con un mensaje claro');
    });
    console.log('✅ [UPAO-4 | Caso 5] El consumidor ve su mensaje y la respuesta en el modal');

    // ============================================================================
    // CASO DE PRUEBA 6: El dueño lee el mensaje del usuario antes de responder
    // ============================================================================
    const docAdmin = `7414${suf}`;
    const detalleAdmin = 'Mensaje exclusivo que el dueño debe leer antes de marcar el reclamo como atendido.';
    const pedidoAdmin = 'Pedido exclusivo visible en la bandeja administrativa.';
    const rAdminRec = await env.req('/api/publico/reclamos', {
      method: 'POST',
      body: JSON.stringify({
        tipo: 'RECLAMO',
        tipoBien: 'SERVICIO',
        nombreConsumidor: 'Consumidor Admin UPAO4',
        tipoDocumento: 'DNI',
        numeroDocumento: docAdmin,
        correo: `u4adm_${suf}@correo.pe`,
        telefono: '987654323',
        domicilio: 'Av. Húsares 123, Trujillo',
        servicio: 'Reserva web',
        detalle: detalleAdmin,
        pedido: pedidoAdmin,
        aceptoPrivacidad: true
      })
    });
    assert.strictEqual(rAdminRec.status, 201);
    const codigoAdmin = rAdminRec.data.reclamo.codigo;
    env.limpiar.reclamoCodigos.push(codigoAdmin);

    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', 'admin');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.click('#card-modulo-usuarios');
      await page.waitForSelector('#view-usuarios.active');
      await page.waitForFunction(
        (codigo) => document.getElementById('tbody-reclamos-admin')?.textContent?.includes(codigo),
        codigoAdmin
      );

      const filaAdmin = page.locator(`#tbody-reclamos-admin tr:has-text("${codigoAdmin}")`);
      await filaAdmin.locator('.btn-ver-hoja-reclamo').click();
      await page.waitForFunction(() => !document.getElementById('modal-detalle-reclamo').classList.contains('hidden'));
      const contenidoDetalle = await page.textContent('#det-rec-contenido');
      assert.ok(contenidoDetalle.includes(detalleAdmin), 'La hoja completa debe mostrar el mensaje del usuario');
      assert.ok(contenidoDetalle.includes(pedidoAdmin), 'La hoja completa debe mostrar el pedido del usuario');
      await page.click('#btn-cerrar-detalle-reclamo');

      await filaAdmin.locator('.btn-estado-reclamo').click();
      await page.waitForFunction(() => !document.getElementById('modal-responder-reclamo').classList.contains('hidden'));
      const resumenResponder = await page.textContent('#resp-rec-resumen');
      assert.ok(resumenResponder.includes(detalleAdmin), 'El modal de respuesta debe mostrar el mensaje del usuario');
      assert.ok(resumenResponder.includes(pedidoAdmin), 'El modal de respuesta debe mostrar el pedido del usuario');
      await page.click('#btn-cancelar-resp-rec');
    });
    console.log('✅ [UPAO-4 | Caso 6] El dueño lee el mensaje del usuario antes de responder');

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
