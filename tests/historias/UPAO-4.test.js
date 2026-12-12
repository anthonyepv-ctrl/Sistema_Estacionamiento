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
      await page.fill('#rec-nombre', 'Consumidor UPAO Cuatro');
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
        nombreConsumidor: 'Consumidor Eliminar UPAO Cuatro',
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
    // CASO DE PRUEBA 2C: El correlativo no se rompe al eliminar una hoja intermedia
    // ============================================================================
    const crearHoja = async (nombre, doc, correoSufijo) => env.req('/api/publico/reclamos', {
      method: 'POST',
      body: JSON.stringify({
        tipo: 'QUEJA',
        tipoBien: 'SERVICIO',
        nombreConsumidor: nombre,
        tipoDocumento: 'DNI',
        numeroDocumento: doc,
        correo: `u4corr_${correoSufijo}_${suf}@correo.pe`,
        telefono: '987654325',
        domicilio: 'Av. Larco 456, Trujillo',
        servicio: 'Estacionamiento',
        detalle: 'Detalle de prueba para validar el correlativo de hojas de reclamación.',
        pedido: 'Confirmar que el correlativo no se repita después de una eliminación.',
        aceptoPrivacidad: true
      })
    });
    const docCorrA = `7430${suf}`;
    const docCorrB = `7431${suf}`;
    const docCorrC = `7432${suf}`;
    const rCorrA = await crearHoja('Consumidor Correlativo Alfa', docCorrA, 'a');
    const rCorrB = await crearHoja('Consumidor Correlativo Beta', docCorrB, 'b');
    assert.strictEqual(rCorrA.status, 201);
    assert.strictEqual(rCorrB.status, 201);
    const codCorrA = rCorrA.data.reclamo.codigo;
    const codCorrB = rCorrB.data.reclamo.codigo;
    env.limpiar.reclamoCodigos.push(codCorrA, codCorrB);
    const rDelCorrA = await env.req(`/api/publico/reclamos/${encodeURIComponent(codCorrA)}?doc=${encodeURIComponent(docCorrA)}`, { method: 'DELETE' });
    assert.strictEqual(rDelCorrA.status, 200);
    const rCorrC = await crearHoja('Consumidor Correlativo Gamma', docCorrC, 'c');
    assert.strictEqual(rCorrC.status, 201, 'Eliminar una hoja intermedia no debe romper el siguiente correlativo');
    const codCorrC = rCorrC.data.reclamo.codigo;
    env.limpiar.reclamoCodigos.push(codCorrC);
    assert.notStrictEqual(codCorrC, codCorrB, 'El nuevo código no debe repetir uno existente');
    console.log('✅ [UPAO-4 | Caso 2C] El correlativo se mantiene tras eliminar una hoja intermedia');

    // ============================================================================
    // CASO DE PRUEBA 2D: Eliminar la última hoja no libera su código
    // ============================================================================
    const docUltA = `7440${suf}`;
    const docUltB = `7441${suf}`;
    const rUltA = await crearHoja('Consumidor Ultimo Alfa', docUltA, 'ua');
    assert.strictEqual(rUltA.status, 201);
    const codUltA = rUltA.data.reclamo.codigo;
    env.limpiar.reclamoCodigos.push(codUltA);
    const rDelUlt = await env.req(`/api/publico/reclamos/${encodeURIComponent(codUltA)}?doc=${encodeURIComponent(docUltA)}`, { method: 'DELETE' });
    assert.strictEqual(rDelUlt.status, 200);
    const rUltB = await crearHoja('Consumidor Ultimo Beta', docUltB, 'ub');
    assert.strictEqual(rUltB.status, 201);
    const codUltB = rUltB.data.reclamo.codigo;
    env.limpiar.reclamoCodigos.push(codUltB);
    assert.notStrictEqual(codUltB, codUltA, 'El código de una hoja eliminada no debe reutilizarse');
    console.log('✅ [UPAO-4 | Caso 2D] El código de una hoja eliminada no se reutiliza');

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
    // CASO DE PRUEBA 3B: Validaciones estrictas de documento, celular y nombre
    // ============================================================================
    const baseValido = {
      tipo: 'RECLAMO',
      tipoBien: 'SERVICIO',
      nombreConsumidor: 'Consumidor Valido',
      tipoDocumento: 'DNI',
      numeroDocumento: `7425${suf}`,
      correo: `u4val_${suf}@correo.pe`,
      telefono: '987654324',
      domicilio: 'Av. America Sur 3145, Trujillo',
      servicio: 'Estacionamiento',
      detalle: 'Detalle valido para probar las validaciones estrictas del formulario.',
      pedido: 'Validar que se rechacen los datos incorrectos.',
      aceptoPrivacidad: true
    };
    const casosInvalidos = [
      ['DNI de 7 dígitos', { numeroDocumento: '7425123' }],
      ['DNI con letras', { numeroDocumento: '7425ABCD' }],
      ['RUC de 10 dígitos', { tipoDocumento: 'RUC', numeroDocumento: '1060799166' }],
      ['celular de 8 dígitos', { telefono: '98765432' }],
      ['celular que no empieza con 9', { telefono: '887654321' }],
      ['nombre con números', { nombreConsumidor: 'Consumidor 123' }],
      ['domicilio solo con símbolos', { domicilio: '...---###' }],
      ['sin aceptar privacidad', { aceptoPrivacidad: false }]
    ];
    for (const [nombreCaso, cambio] of casosInvalidos) {
      const rInvalido = await env.req('/api/publico/reclamos', {
        method: 'POST',
        body: JSON.stringify({ ...baseValido, ...cambio })
      });
      assert.strictEqual(rInvalido.status, 400, `El caso "${nombreCaso}" debe rechazarse con 400`);
    }
    console.log('✅ [UPAO-4 | Caso 3B] Validaciones estrictas de documento, celular, nombre y privacidad');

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
        nombreConsumidor: 'Consumidor Admin UPAO Cuatro',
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
    // CASO DE PRUEBA 7: El conductor ve su reclamo y la notificación en su panel
    // ============================================================================
    const usuarioConductor = `cond${suf}`;
    const dniConductor = `7421${suf}`;
    const celularConductor = `987${suf}12`;
    const correoConductor = `cond_${suf}@correo.pe`;
    const rRegConductor = await env.req('/api/auth/registro-conductor', {
      method: 'POST',
      body: JSON.stringify({
        nombre: 'Conductor Reclamos',
        dni: dniConductor,
        celular: celularConductor,
        correo: correoConductor,
        usuario: usuarioConductor,
        contrasena: '123456',
        aceptoTerminos: true
      })
    });
    assert.strictEqual(rRegConductor.status, 201, `No se pudo registrar el conductor: ${JSON.stringify(rRegConductor.data)}`);
    env.limpiar.usuarios.push(usuarioConductor);

    const rRecConductor = await env.req('/api/publico/reclamos', {
      method: 'POST',
      body: JSON.stringify({
        tipo: 'RECLAMO',
        tipoBien: 'SERVICIO',
        nombreConsumidor: 'Conductor Reclamos',
        tipoDocumento: 'DNI',
        numeroDocumento: dniConductor,
        correo: correoConductor,
        telefono: celularConductor,
        domicilio: 'Av. America Sur 3145, Trujillo',
        servicio: 'Reserva web',
        detalle: 'Reclamo registrado por el conductor para validar la notificación en su panel.',
        pedido: 'Que la respuesta aparezca en el panel del conductor.',
        aceptoPrivacidad: true
      })
    });
    assert.strictEqual(rRecConductor.status, 201);
    const codigoConductor = rRecConductor.data.reclamo.codigo;
    env.limpiar.reclamoCodigos.push(codigoConductor);

    const hdrDuenoConductor = { Authorization: (await env.login('admin', '123456')).Authorization };
    const listaConductorAdmin = (await env.req('/api/reclamos', { headers: hdrDuenoConductor })).data.reclamos;
    const mioConductor = listaConductorAdmin.find((x) => x.codigo === codigoConductor);
    assert.ok(mioConductor, 'El dueño debe ver el reclamo del conductor');
    const respuestaConductor = 'Se revisó el caso del conductor y se brindó la solución solicitada.';
    const rAtenderConductor = await env.req(`/api/reclamos/${mioConductor.id}`, {
      method: 'PATCH',
      headers: hdrDuenoConductor,
      body: JSON.stringify({ estado: 'ATENDIDO', respuestaProveedor: respuestaConductor })
    });
    assert.strictEqual(rAtenderConductor.status, 200);

    const hdrConductor = { Authorization: (await env.login(usuarioConductor, '123456')).Authorization };
    const rMiosConductor = await env.req('/api/mis-reclamos', { headers: hdrConductor });
    assert.strictEqual(rMiosConductor.status, 200);
    assert.ok(rMiosConductor.data.reclamos.some((x) => x.codigo === codigoConductor), 'El conductor debe ver su reclamo por DNI');
    const rDetalleConductor = await env.req(`/api/mis-reclamos/${encodeURIComponent(codigoConductor)}`, { headers: hdrConductor });
    assert.strictEqual(rDetalleConductor.status, 200, 'El conductor debe consultar su hoja sin reingresar el documento');
    assert.strictEqual(rDetalleConductor.data.reclamo.codigo, codigoConductor);
    const rMiosSinSesion = await env.req('/api/mis-reclamos');
    assert.strictEqual(rMiosSinSesion.status, 401, 'Mis reclamos debe exigir sesión');

    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', usuarioConductor);
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.waitForSelector('#card-modulo-reclamos:visible');
      await page.waitForSelector('#badge-card-reclamos:not(.hidden)');
      await page.waitForSelector('#banner-respuesta-reclamo-dashboard:not(.hidden)');

      await page.click('#card-modulo-reclamos');
      await page.waitForSelector('#view-reclamos.active');
      await page.waitForFunction(
        (codigo) => document.getElementById('lista-mis-reclamos-panel')?.textContent?.includes(codigo),
        codigoConductor
      );

      const btnVerPanel = page.locator('#lista-mis-reclamos-panel .btn-ver-reclamo-guardado').first();
      await btnVerPanel.click();
      await page.waitForFunction(() => !document.getElementById('modal-consultar-reclamo').classList.contains('hidden'));
      await page.waitForFunction(
        (respuesta) => document.getElementById('res-cons-respuesta')?.textContent?.includes(respuesta),
        respuestaConductor
      );
      await page.click('#btn-cerrar-consulta-reclamo');

      await page.click('#card-reclamo-nuevo');
      await page.waitForFunction(() => !document.getElementById('modal-libro-reclamaciones').classList.contains('hidden'));
      assert.strictEqual(await page.inputValue('#rec-num-doc'), dniConductor, 'El DNI del conductor debe precargarse');
      await page.selectOption('#rec-tipo-doc', 'RUC');
      assert.strictEqual(await page.getAttribute('#rec-num-doc', 'maxlength'), '11', 'RUC debe limitar a 11 dígitos');
      await page.selectOption('#rec-tipo-doc', 'DNI');
      assert.strictEqual(await page.getAttribute('#rec-num-doc', 'maxlength'), '8', 'DNI debe limitar a 8 dígitos');
      await page.click('#btn-cancelar-reclamo');
    });
    console.log('✅ [UPAO-4 | Caso 7] El conductor ve su reclamo y la notificación en su panel');

    // ============================================================================
    // CASO DE PRUEBA 8: Privacidad del dispositivo compartido
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', usuarioConductor);
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      await page.waitForSelector('#card-modulo-reclamos:visible');
      await page.waitForFunction(
        (codigo) => JSON.parse(localStorage.getItem('cochera_mis_reclamos') || '[]').some((it) => it.codigo === codigo),
        codigoConductor
      );

      const guardados = await page.evaluate(() => JSON.parse(localStorage.getItem('cochera_mis_reclamos') || '[]'));
      assert.ok(guardados.length > 0, 'El conductor debe tener hojas sincronizadas');
      assert.ok(guardados.every((it) => !Object.prototype.hasOwnProperty.call(it, 'doc')), 'El documento del reclamo no debe persistir en el navegador');

      await page.evaluate(() => document.getElementById('btn-logout')?.click());
      await page.waitForSelector('#view-disponibilidad.active');
      const trasLogout = await page.evaluate(() => localStorage.getItem('cochera_mis_reclamos'));
      assert.strictEqual(trasLogout, null, 'Al cerrar sesión debe borrarse la lista de reclamos del dispositivo');

      await page.click('#btn-abrir-consulta-reclamo');
      await page.waitForFunction(() => !document.getElementById('modal-consultar-reclamo').classList.contains('hidden'));
      assert.strictEqual(await page.inputValue('#cons-rec-codigo'), '', 'El código no debe precargarse solo');
      assert.strictEqual(await page.inputValue('#cons-rec-doc'), '', 'El documento no debe precargarse solo');
      await page.click('#btn-cerrar-consulta-reclamo');
    });
    console.log('✅ [UPAO-4 | Caso 8] Sin datos privados del reclamo tras cerrar sesión');

    // ============================================================================
    // CASO DE PRUEBA 9: Recepción no accede al Libro de Reclamaciones
    // ============================================================================
    await env.abrirBrowser(async (page) => {
      await page.goto(`${env.baseUrl}/#login`, { waitUntil: 'networkidle' });
      await page.fill('#login-usuario', 'recepcion');
      await page.fill('#login-password', '123456');
      await page.click('#btn-login-submit');
      await page.waitForSelector('#view-dashboard.active');
      assert.strictEqual(await page.isVisible('#card-modulo-reclamos'), false, 'Recepción no debe ver el módulo de reclamos');
      await page.evaluate(() => window.mostrarPantalla('reclamos'));
      await page.waitForSelector('#view-dashboard.active');
      assert.strictEqual(await page.isVisible('#view-reclamos'), false, 'Recepción no debe abrir la vista de reclamos');
    });
    console.log('✅ [UPAO-4 | Caso 9] Recepción no accede al Libro de Reclamaciones');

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
