(function () {
  let configPasarela = null;
  let preparacionActual = null;
  let vehiculosConductor = [];
  let reservaParaAnular = null;
  let disponibilidadReservaActual = null;
  let disponibilidadReservaCargada = false;
  let reservasConductorActuales = [];

  function formatearFechaHora(iso) {
    if (typeof window.formatearFechaHoraPeru === 'function') {
      return window.formatearFechaHoraPeru(iso);
    }
    if (!iso) return '—';
    const f = new Date(iso);
    if (Number.isNaN(f.getTime())) return '—';
    return f.toLocaleString('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).replace(',', '');
  }

  function formatearFechaCorta(iso) {
    if (typeof window.formatearFechaCortaPeru === 'function') {
      return window.formatearFechaCortaPeru(iso);
    }
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(d);
    const val = (tipo) => partes.find((p) => p.type === tipo)?.value || '00';
    return `${val('day')}/${val('month')} ${val('hour')}:${val('minute')}`;
  }

  function formatearSoles(monto) {
    return `S/ ${Number(monto || 0).toFixed(2)}`;
  }

  function mensajePagoAmigable(err) {
    const msg = String(err && err.message ? err.message : 'No se pudo completar el pago.');
    const norm = msg.toLowerCase();
    const codigo = (msg.match(/\(([^)]+)\)\s*$/) || [])[1] || '';
    const conCodigo = (texto) => (codigo ? `${texto} (${codigo})` : texto);
    if (/culqi_card|tarjeta de prueba|tarjeta culqi/.test(norm)) {
      return conCodigo('Culqi rechazó una tarjeta de prueba en producción. Use una tarjeta real o cambie la pasarela a modo prueba.');
    }
    if (/api_error/.test(norm)) {
      return conCodigo('Culqi no pudo procesar el pago. Si la pasarela está en modo producción, use una tarjeta real; si está probando con 4111 1111 1111 1111, cambie las llaves a pk_test_/sk_test_ en Pasarela de Pagos.');
    }
    if (/dnge0116|3ds|autenticaci[oó]n/.test(norm)) {
      return conCodigo('El banco solicita autenticación 3DS. Complete la validación en el checkout o use otra tarjeta.');
    }
    if (/authentication_error|dnge0100|no est[aá] habilitado|comercio/.test(norm)) {
      return conCodigo('El comercio Culqi no está habilitado para cobros. Contacte al administrador.');
    }
    if (/insufficient_funds|fondos insuficientes/.test(norm)) {
      return conCodigo('La tarjeta no tiene fondos suficientes. Use otra tarjeta.');
    }
    if (/invalid_cvv|cvv/.test(norm)) {
      return conCodigo('El CVV de la tarjeta es incorrecto. Verifique los datos.');
    }
    if (/expired_card|vencida/.test(norm)) {
      return conCodigo('La tarjeta está vencida. Use otra tarjeta.');
    }
    if (/no se pudo conectar|tiempo de espera/.test(norm)) {
      return `${msg} Verifique su conexión e intente nuevamente.`;
    }
    return msg;
  }

  function escaparHtml(valor) {
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizarPlacaInput(valor) {
    if (typeof window.normalizarPlacaMtc === 'function') {
      return window.normalizarPlacaMtc(valor);
    }
    const limpio = String(valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (limpio.length === 0) return '';
    let corte = 3;
    if (limpio.length >= 7) corte = 3;
    else if (/^\d/.test(limpio)) corte = 4;
    else if (limpio.length === 6 && /\d{4}$/.test(limpio)) corte = 2;
    if (limpio.length <= corte) return limpio;
    const maxLen = limpio.length >= 7 ? 7 : 6;
    return `${limpio.slice(0, corte)}-${limpio.slice(corte, maxLen)}`;
  }

  function badgeEstadoReserva(estado) {
    const est = String(estado || '').toUpperCase();
    if (est === 'VIGENTE') {
      return '<span class="badge badge-success mono vigente">VIGENTE</span>';
    }
    if (est === 'UTILIZADA') {
      return '<span class="badge badge-primary mono utilizada">UTILIZADA</span>';
    }
    if (est === 'ANULADA') {
      return '<span class="badge badge-danger mono anulada">ANULADA</span>';
    }
    if (est === 'VENCIDA') {
      return '<span class="badge badge-warning mono vencida">VENCIDA</span>';
    }
    return `<span class="badge mono">${estado || '—'}</span>`;
  }

  function actualizarResumenPasarelaDueno(estado) {
    const badge = document.getElementById('badge-estado-pasarela');
    const txtOrigen = document.getElementById('texto-origen-pasarela');
    const txtPk = document.getElementById('texto-pk-pasarela');
    const txtSk = document.getElementById('texto-sk-pasarela');
    const inputPk = document.getElementById('input-pasarela-pk');

    if (badge) {
      if (!estado || !estado.habilitado) {
        badge.className = 'badge badge-danger mono';
        badge.textContent = 'SIN CONFIGURAR';
      } else if (estado.modo === 'PRODUCCION') {
        badge.className = 'badge badge-success mono';
        badge.textContent = 'ACTIVA · PRODUCCIÓN';
      } else {
        badge.className = 'badge badge-warning mono';
        badge.textContent = 'ACTIVA · MODO PRUEBA';
      }
    }

    if (txtOrigen) {
      const mapaOrigen = {
        panel_dueno: 'Panel del Dueño (personalizada en la web)',
        servidor_env: 'Variables del servidor (por defecto)',
        sin_configurar: 'Sin configurar'
      };
      txtOrigen.textContent = `Origen: ${mapaOrigen[estado && estado.origen] || '—'}`;
    }

    if (txtPk) {
      const pk = estado && estado.publishableKey ? estado.publishableKey : null;
      txtPk.textContent = `Clave Pública: ${pk ? `${pk.slice(0, 18)}...` : '—'}`;
    }

    if (txtSk) {
      txtSk.textContent = `Clave Secreta: ${(estado && estado.secretKeyMasked) || '—'}`;
    }

    if (inputPk && estado && estado.publishableKey && !inputPk.value) {
      inputPk.value = estado.publishableKey;
    }
  }

  async function cargarVistaPasarelaDueno() {
    try {
      const estado = await window.pedirApi('/api/reservas/config-pasarela');
      configPasarela = estado;
      actualizarResumenPasarelaDueno(estado);
    } catch (err) {
      window.mostrarToast(err.message, true);
    }
  }

  async function cargarVehiculosConductor() {
    const tbody = document.getElementById('tbody-vehiculos-conductor');
    const selectReserva = document.getElementById('reserva-vehiculo-select');

    try {
      const data = await window.pedirApi('/api/conductor/vehiculos');
      vehiculosConductor = data.vehiculos || [];

      if (tbody) {
        if (vehiculosConductor.length === 0) {
          tbody.innerHTML = '<tr><td colspan="3" class="caption" style="text-align:center;">Aún no tiene vehículos registrados.</td></tr>';
        } else {
          tbody.innerHTML = vehiculosConductor.map((v) => {
            const placaEsc = escaparHtml(v.placa);
            const tipoEsc = escaparHtml(v.tipo);
            return `
            <tr>
              <td class="mono" style="font-weight:700;">${placaEsc}</td>
              <td>${tipoEsc}</td>
              <td class="text-right">
                <button type="button" class="btn btn-secondary btn-sm btn-eliminar-vehiculo" data-id="${Number(v.id)}" data-placa="${placaEsc}">
                  Desvincular
                </button>
              </td>
            </tr>
          `;
          }).join('');

          tbody.querySelectorAll('.btn-eliminar-vehiculo').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const id = btn.getAttribute('data-id');
              if (btn.getAttribute('data-confirmando') !== '1') {
                btn.setAttribute('data-confirmando', '1');
                btn.textContent = '¿Confirmar?';
                btn.style.borderColor = '#EF4444';
                btn.style.color = '#DC2626';
                setTimeout(() => {
                  if (btn.getAttribute('data-confirmando') === '1' && !btn.disabled) {
                    btn.removeAttribute('data-confirmando');
                    btn.textContent = 'Desvincular';
                    btn.style.borderColor = '';
                    btn.style.color = '';
                  }
                }, 4000);
                return;
              }
              btn.removeAttribute('data-confirmando');
              btn.disabled = true;
              try {
                const res = await window.pedirApi(`/api/conductor/vehiculos/${id}`, { method: 'DELETE' });
                window.mostrarToast(res.mensaje || 'Vehículo desvinculado.');
                await cargarVehiculosConductor();
              } catch (err) {
                window.mostrarToast(err.message, true);
                btn.disabled = false;
                btn.textContent = 'Desvincular';
                btn.style.borderColor = '';
                btn.style.color = '';
              }
            });
          });
        }
      }

      if (selectReserva) {
        const valorPrevio = selectReserva.value;
        selectReserva.innerHTML = '<option value="">-- Seleccione un vehículo registrado --</option>' +
          vehiculosConductor.map((v) => `<option value="${Number(v.id)}" data-tipo="${escaparHtml(v.tipoCodigo)}">${escaparHtml(v.placa)} — ${escaparHtml(v.tipo)}</option>`).join('');

        if (window.tipoReservaPreseleccionado) {
          const candidato = vehiculosConductor.find((v) => v.tipoCodigo === window.tipoReservaPreseleccionado);
          if (candidato) {
            selectReserva.value = String(candidato.id);
          } else {
            const selectTipoNuevo = document.getElementById('vehiculo-tipo');
            if (selectTipoNuevo) selectTipoNuevo.value = window.tipoReservaPreseleccionado;
          }
          window.tipoReservaPreseleccionado = null;
        } else if (valorPrevio && vehiculosConductor.some((v) => String(v.id) === String(valorPrevio))) {
          selectReserva.value = valorPrevio;
        } else if (vehiculosConductor.length === 1) {
          selectReserva.value = String(vehiculosConductor[0].id);
        }

        actualizarVistaPreviaAdelanto();
      }

      const hintSinVeh = document.getElementById('hint-sin-vehiculos-reserva');
      if (hintSinVeh) {
        hintSinVeh.classList.toggle('hidden', vehiculosConductor.length > 0);
      }

      if (vehiculosConductor.length === 0) {
        const inputPlacaNew = document.getElementById('vehiculo-placa');
        if (inputPlacaNew && document.getElementById('view-conductor-reservas')?.classList.contains('active')) {
          inputPlacaNew.focus();
        }
      }
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="3" class="caption" style="text-align:center;color:#EF4444;">${escaparHtml(err.message)}</td></tr>`;
      }
    }
  }

  function actualizarVistaPreviaAdelanto() {
    const selectReserva = document.getElementById('reserva-vehiculo-select');
    const boxResumen = document.getElementById('box-resumen-adelanto');
    const elMonto = document.getElementById('reserva-monto-adelanto');
    const grupoPref = document.getElementById('grupo-reserva-preferencial');
    const chkPref = document.getElementById('check-reserva-preferencial');
    if (!selectReserva || !boxResumen || !elMonto) return;

    const idSel = Number(selectReserva.value);
    const veh = vehiculosConductor.find((v) => v.id === idSel);
    if (grupoPref) {
      grupoPref.classList.toggle('hidden', !veh);
      if (!veh && chkPref) chkPref.checked = false;
      sincronizarConadisReserva();
    }
    if (!veh || veh.precioAdelanto === null || veh.precioAdelanto === undefined) {
      boxResumen.classList.add('hidden');
      return;
    }

    elMonto.textContent = formatearSoles(veh.precioAdelanto);
    boxResumen.classList.remove('hidden');
  }

  function actualizarEstadoBotonReserva() {
    const btn = document.getElementById('btn-preparar-pago');
    const select = document.getElementById('reserva-vehiculo-select');
    const feedback = document.getElementById('feedback-reserva-vehiculo');
    if (!btn || !select || btn.classList.contains('loading')) return;

    const limpiar = () => {
      btn.disabled = false;
      btn.classList.remove('btn-disabled');
      if (select) select.classList.remove('error');
      if (feedback) {
        feedback.textContent = '';
        feedback.classList.remove('visible');
      }
    };

    const idSel = Number(select.value);
    if (!idSel) {
      limpiar();
      return;
    }

    const veh = vehiculosConductor.find((v) => v.id === idSel);
    if (!veh) {
      limpiar();
      return;
    }

    const esAuto = veh.tipoCodigo === 'auto';
    const chkPref = document.getElementById('check-reserva-preferencial');
    const esPreferencial = Boolean(chkPref && chkPref.checked);
    const reservaVigente = reservasConductorActuales.find((r) => {
      if (!r || String(r.estado).toUpperCase() !== 'VIGENTE') return false;
      return String(r.placa || '').toUpperCase() === String(veh.placa || '').toUpperCase();
    });

    let bloqueo = '';
    if (reservaVigente) {
      bloqueo = `El vehículo ${veh.placa} ya tiene una reserva VIGENTE (${reservaVigente.codigo}). Ingrese al estacionamiento o anule esa reserva antes de crear otra.`;
    } else if (disponibilidadReservaCargada && disponibilidadReservaActual) {
      const regLib = Number(disponibilidadReservaActual.autos?.regularesDisponibles ?? disponibilidadReservaActual.autos?.disponibles ?? 0);
      const discLib = Number(disponibilidadReservaActual.discapacidad?.disponibles ?? 0);
      const motosLib = Number(disponibilidadReservaActual.motos?.disponibles ?? 0);

      if (esPreferencial && discLib <= 0) {
        bloqueo = 'No hay espacios accesibles (Ley N.° 29973 / CONADIS) disponibles en este momento.';
      } else if (!esPreferencial && esAuto && regLib <= 0) {
        bloqueo = discLib > 0
          ? 'Los espacios regulares para autos están completos. Solo quedan cupos accesibles (CONADIS): marque la opción de espacio accesible para reservar.'
          : 'No hay cupos regulares para autos disponibles en este momento.';
      } else if (!esPreferencial && !esAuto && motosLib <= 0) {
        bloqueo = discLib > 0
          ? 'Los cupos regulares para motos están completos. Solo queda el cupo accesible (CONADIS): marque la opción de espacio accesible si aplica.'
          : 'No hay cupos disponibles para motocicletas en este momento.';
      }
    }

    if (!bloqueo && esPreferencial) {
      const datosConadis = validarConadisReserva(false);
      if (!datosConadis) {
        bloqueo = 'Complete el DNI, el RUI del carné CONADIS y la declaración jurada para reservar el espacio accesible.';
      }
    }

    if (bloqueo) {
      btn.disabled = true;
      btn.classList.add('btn-disabled');
      select.classList.add('error');
      if (feedback) {
        feedback.textContent = bloqueo;
        feedback.classList.add('visible');
      }
    } else {
      limpiar();
    }
  }

  function setFeedbackConadisReserva(inputId, feedbackId, mensaje) {
    const input = document.getElementById(inputId);
    const feedback = document.getElementById(feedbackId);
    if (input) input.classList.toggle('error', Boolean(mensaje));
    if (feedback) {
      feedback.textContent = mensaje || '';
      feedback.classList.toggle('visible', Boolean(mensaje));
    }
  }

  function limpiarFeedbackConadisReserva() {
    [
      ['input-conadis-dni-reserva', 'feedback-conadis-dni-reserva'],
      ['input-conadis-codigo-reserva', 'feedback-conadis-codigo-reserva'],
      ['check-conadis-declaracion-reserva', 'feedback-conadis-declaracion-reserva']
    ].forEach(([inputId, feedbackId]) => setFeedbackConadisReserva(inputId, feedbackId, ''));
  }

  function sincronizarConadisReserva() {
    const chkPref = document.getElementById('check-reserva-preferencial');
    const box = document.getElementById('box-conadis-reserva');
    const activo = Boolean(chkPref && chkPref.checked);
    if (box) box.classList.toggle('hidden', !activo);
    if (!activo) {
      limpiarFeedbackConadisReserva();
      const dni = document.getElementById('input-conadis-dni-reserva');
      const codigo = document.getElementById('input-conadis-codigo-reserva');
      const decl = document.getElementById('check-conadis-declaracion-reserva');
      if (dni) dni.value = '';
      if (codigo) codigo.value = '';
      if (decl) decl.checked = false;
      datosConadisReservaActual = null;
    }
  }

  function validarConadisReserva(mostrarErrores = true) {
    limpiarFeedbackConadisReserva();
    let primerError = '';
    const marcar = (inputId, feedbackId, mensaje) => {
      if (mostrarErrores) setFeedbackConadisReserva(inputId, feedbackId, mensaje);
      if (!primerError) primerError = mensaje;
    };

    const dniInput = document.getElementById('input-conadis-dni-reserva');
    const codigoInput = document.getElementById('input-conadis-codigo-reserva');
    const declInput = document.getElementById('check-conadis-declaracion-reserva');
    const dni = (dniInput?.value || '').replace(/\D/g, '').slice(0, 8);
    const codigoRaw = (codigoInput?.value || '').trim();
    const codigo = window.normalizarRuiConadis(codigoRaw);
    if (dniInput) dniInput.value = dni;
    if (codigoInput) codigoInput.value = codigo || codigoRaw.toUpperCase();

    if (!window.esDniValido(dni)) {
      marcar('input-conadis-dni-reserva', 'feedback-conadis-dni-reserva', 'Ingrese el DNI real de 8 dígitos de la persona con discapacidad.');
    }
    if (!codigoRaw) {
      marcar('input-conadis-codigo-reserva', 'feedback-conadis-codigo-reserva', 'Ingrese el RUI del carné CONADIS: el número que sigue a RD (ej. RD 390).');
    } else if (!codigo) {
      marcar('input-conadis-codigo-reserva', 'feedback-conadis-codigo-reserva', 'RUI CONADIS inválido. Use RD + 1 a 10 dígitos (ej. RD 390) o solo el número (390); no se aceptan letras, símbolos ni 0.');
    }
    if (declInput?.checked !== true) {
      marcar('check-conadis-declaracion-reserva', 'feedback-conadis-declaracion-reserva', 'Debe aceptar la declaración jurada y presentar el distintivo al ingresar.');
    }

    if (primerError) {
      if (mostrarErrores && typeof window.mostrarToast === 'function') {
        window.mostrarToast(primerError, true);
      }
      return null;
    }
    return { dniConadis: dni, codigoConadis: codigo, declaracionConadis: true };
  }

  let pollingReservaTimer = null;
  let ultimoSnapshotCupos = null;
  let datosConadisReservaActual = null;

  async function cargarDisponibilidadEnReservas(desdePolling = false) {
    try {
      const resp = await fetch('/api/publico/disponibilidad');
      if (!resp.ok) return;
      const data = await resp.json();
      disponibilidadReservaActual = data;
      disponibilidadReservaCargada = true;
      const elReg = document.getElementById('res-disp-autos-reg');
      const elDisc = document.getElementById('res-disp-autos-disc');
      const elMotos = document.getElementById('res-disp-motos');
      const avisoCambio = document.getElementById('aviso-cambio-cupos-reserva');
      const textoCambio = document.getElementById('texto-cambio-cupos-reserva');

      const regLib = data.autos
        ? (data.autos.regularesDisponibles !== undefined ? data.autos.regularesDisponibles : data.autos.disponibles)
        : 0;
      const discLib = data.discapacidad ? Number(data.discapacidad.disponibles) : 0;
      const motosLib = data.motos ? Number(data.motos.disponibles) : 0;

      if (elReg && data.autos) {
        elReg.textContent = `${regLib} libre(s)`;
        elReg.style.color = regLib === 0 ? '#DC2626' : '#065F46';
      }
      if (elDisc && data.discapacidad) {
        const discCap = Number(data.discapacidad.capacidad) || 0;
        elDisc.textContent = discLib === 0 && discCap > 0
          ? `0 / ${discCap}`
          : `${discLib} libre(s)`;
        elDisc.style.color = discLib === 0 ? '#DC2626' : '#1E3A8A';
      }
      if (elMotos && data.motos) {
        elMotos.textContent = `${motosLib} libre(s)`;
        elMotos.style.color = motosLib === 0 ? '#DC2626' : '#065F46';
      }

      if (desdePolling && ultimoSnapshotCupos && avisoCambio && textoCambio) {
        const cambio = ultimoSnapshotCupos.regLib !== regLib
          || ultimoSnapshotCupos.discLib !== discLib
          || ultimoSnapshotCupos.motosLib !== motosLib;
        if (cambio) {
          const totalAntes = ultimoSnapshotCupos.regLib + ultimoSnapshotCupos.discLib + ultimoSnapshotCupos.motosLib;
          const totalAhora = regLib + discLib + motosLib;
          textoCambio.textContent = totalAhora < totalAntes
            ? 'Alguien ocupó un espacio recién. Cupos actualizados en tiempo real.'
            : 'Se liberó un espacio disponible. Cupos actualizados en tiempo real.';
          avisoCambio.classList.remove('hidden');
        }
      } else if (!desdePolling && avisoCambio) {
        avisoCambio.classList.add('hidden');
      }

      ultimoSnapshotCupos = { regLib, discLib, motosLib };
      actualizarEstadoBotonReserva();
    } catch (_) {}
  }

  function iniciarPollingDisponibilidadReserva() {
    if (pollingReservaTimer) return;
    pollingReservaTimer = setInterval(() => {
      const view = document.getElementById('view-conductor-reservas');
      if (view && view.classList.contains('active')) {
        cargarDisponibilidadEnReservas(true);
      } else {
        clearInterval(pollingReservaTimer);
        pollingReservaTimer = null;
      }
    }, 8000);
  }

  async function cargarMisReservas() {
    const tbody = document.getElementById('tbody-mis-reservas');
    const contenedorCards = document.getElementById('contenedor-tarjetas-reservas');
    if (!tbody && !contenedorCards) return;

    try {
      const data = await window.pedirApi('/api/reservas/mias');
      const reservas = data.reservas || [];
      reservasConductorActuales = reservas;

      if (reservas.length === 0) {
        if (tbody) {
          tbody.innerHTML = '<tr><td colspan="8" class="caption" style="text-align:center;">No registra reservas hasta el momento.</td></tr>';
        }
        if (contenedorCards) {
          contenedorCards.innerHTML = '<p class="caption" style="text-align:center;grid-column:1/-1;">No registra reservas hasta el momento.</p>';
        }
        actualizarEstadoBotonReserva();
        return;
      }

      // 1. Renderizar Tarjetas de Reserva (§7.1 del Análisis y Diseño)
      if (contenedorCards) {
        contenedorCards.innerHTML = reservas.map((r) => {
          const puedeAnular = r.estado === 'VIGENTE';
          const codigoEsc = escaparHtml(r.codigo);
          const placaEsc = escaparHtml(r.placa);
          const tipoEsc = escaparHtml(r.tipo || 'Automóvil');
          return `
            <div class="card reserva-card" data-id="${Number(r.id)}">
              <h4>
                <span>Reserva #${Number(r.id)}</span>
                <span class="mono" style="font-size:0.85rem;color:var(--text2);">${codigoEsc}</span>
              </h4>
              <p><strong>Placa:</strong> <span class="mono" style="font-weight:700;">${placaEsc}</span></p>
              <p><strong>Tipo:</strong> ${tipoEsc}${r.esPreferencial ? ' <span class="badge badge-primary" style="font-size:10px;">♿ Accesible</span>' : ''}</p>
              <p><strong>Periodo:</strong> <span class="mono" style="font-size:0.82rem;">${formatearFechaHora(r.fechaReserva)} → ${formatearFechaHora(r.fechaLimite)}</span></p>
              <p><strong>Estado:</strong> ${badgeEstadoReserva(r.estado)}</p>
              <div class="reserva-monto-tag">
                <span class="caption">Monto Adelanto:</span>
                <span class="mono" style="font-size:1.05rem;color:var(--primary);font-weight:700;">${formatearSoles(r.montoAdelanto)}</span>
              </div>
              ${puedeAnular ? `
                <button type="button" class="btn-anular btn btn-danger btn-abrir-anular-reserva"
                  data-id="${Number(r.id)}"
                  data-codigo="${codigoEsc}"
                  data-placa="${placaEsc}"
                  data-tipo="${tipoEsc}"
                  data-monto="${Number(r.montoAdelanto)}">
                  Anular reserva
                </button>
              ` : ''}
            </div>
          `;
        }).join('');
      }

      // 2. Renderizar Tabla de Mis Reservas
      if (tbody) {
        tbody.innerHTML = reservas.map((r) => {
          const puedeAnular = r.estado === 'VIGENTE';
          const codigoEsc = escaparHtml(r.codigo);
          const placaEsc = escaparHtml(r.placa);
          const tipoEsc = escaparHtml(r.tipo || 'Automóvil');
          return `
            <tr>
              <td class="mono" style="font-weight:700;">${codigoEsc}</td>
              <td class="mono" style="font-weight:700;">${placaEsc}</td>
              <td>${tipoEsc}${r.esPreferencial ? ` <span class="badge badge-primary" style="font-size:10px;">♿ Accesible</span>${r.verificacionConadis === 'VERIFICADO' ? ' <span class="badge badge-success" style="font-size:10px;">CONADIS verificado</span>' : ' <span class="badge badge-warning" style="font-size:10px;">Por verificar</span>'}` : ''}</td>
              <td class="mono">${formatearFechaHora(r.fechaReserva)}</td>
              <td class="mono">${formatearFechaHora(r.fechaLimite)}</td>
              <td class="text-right mono" style="font-weight:600;">${formatearSoles(r.montoAdelanto)}</td>
              <td>${badgeEstadoReserva(r.estado)}</td>
              <td class="text-right">
                ${puedeAnular ? `
                  <button type="button" class="btn btn-danger btn-sm btn-anular btn-abrir-anular-reserva"
                    title="Anular reserva"
                    data-id="${Number(r.id)}"
                    data-codigo="${codigoEsc}"
                    data-placa="${placaEsc}"
                    data-tipo="${tipoEsc}"
                    data-monto="${Number(r.montoAdelanto)}">
                    Anular
                  </button>
                ` : '<span class="caption">—</span>'}
              </td>
            </tr>
          `;
        }).join('');
      }

      // 3. Vincular botones de Anulación
      document.querySelectorAll('.btn-abrir-anular-reserva').forEach((btn) => {
        btn.addEventListener('click', () => {
          abrirModalAnularReserva({
            id: Number(btn.getAttribute('data-id')),
            codigo: btn.getAttribute('data-codigo'),
            placa: btn.getAttribute('data-placa'),
            tipo: btn.getAttribute('data-tipo') || 'Automóvil',
            montoAdelanto: Number(btn.getAttribute('data-monto'))
          });
        });
      });

      actualizarEstadoBotonReserva();
    } catch (err) {
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="8" class="caption" style="text-align:center;color:#EF4444;">${escaparHtml(err.message)}</td></tr>`;
      }
      if (contenedorCards) {
        contenedorCards.innerHTML = `<p class="caption" style="text-align:center;color:#EF4444;grid-column:1/-1;">${escaparHtml(err.message)}</p>`;
      }
    }
  }

  function abrirModalAnularReserva(reserva) {
    reservaParaAnular = reserva;
    const modal = document.getElementById('modal-anular') || document.getElementById('modal-anular-reserva');
    const elCodigo = document.getElementById('modal-anular-codigo');
    const elPlaca = document.getElementById('modal-anular-placa');
    const elTipo = document.getElementById('modal-anular-tipo');
    const elMonto = document.getElementById('modal-anular-monto');

    if (elCodigo) elCodigo.textContent = reserva.codigo;
    if (elPlaca) elPlaca.textContent = reserva.placa;
    if (elTipo) elTipo.textContent = reserva.tipo || 'Automóvil';
    if (elMonto) elMonto.textContent = formatearSoles(reserva.montoAdelanto);
    if (modal) {
      modal.classList.remove('hidden');
      modal.setAttribute('aria-hidden', 'false');
    }
  }

  function cerrarModalAnularReserva() {
    reservaParaAnular = null;
    const modal = document.getElementById('modal-anular') || document.getElementById('modal-anular-reserva');
    if (modal) {
      modal.classList.add('hidden');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  async function cargarVistaConductor() {
    ocultarCheckoutPasarela();
    await Promise.all([
      cargarVehiculosConductor(),
      cargarMisReservas(),
      cargarDisponibilidadEnReservas(false)
    ]);
    iniciarPollingDisponibilidadReserva();
  }

  function ocultarCheckoutPasarela() {
    preparacionActual = null;
    if (window.PasarelaPago && typeof window.PasarelaPago.cancelarSiPendiente === 'function') {
      window.PasarelaPago.cancelarSiPendiente();
    }
    const modalPago = document.getElementById('modal-pago-reserva');
    const errDiv = document.getElementById('pasarela-pago-errors');
    const avisoCupo = document.getElementById('modal-pago-cupo-agotado');
    const avisoMin = document.getElementById('modal-pago-minimo-aviso');
    const btnConfirmar = document.getElementById('btn-confirmar-pago-reserva');
    if (modalPago) modalPago.classList.add('hidden');
    if (errDiv) errDiv.textContent = '';
    if (avisoCupo) avisoCupo.classList.add('hidden');
    if (avisoMin) avisoMin.classList.add('hidden');
    if (btnConfirmar) {
      btnConfirmar.classList.remove('loading');
      btnConfirmar.disabled = false;
    }
  }

  async function cargarHistorialConductor() {
    const tbody = document.getElementById('tbody-historial-conductor');
    const selectEstado = document.getElementById('select-estado-historial-conductor');
    if (!tbody) return;

    const estado = selectEstado ? selectEstado.value : 'TODOS';
    const params = new URLSearchParams();
    if (estado && estado !== 'TODOS') params.set('estado', estado);
    const qs = params.toString();

    try {
      const data = await window.pedirApi(`/api/conductor/historial${qs ? `?${qs}` : ''}`);
      const estadias = data.estadias || [];

      if (estadias.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="caption" style="text-align:center;">Aún no registra estadías con ese criterio.</td></tr>';
        return;
      }

      const formatearCorta = formatearFechaCorta;

      tbody.innerHTML = estadias.map((e) => {
        const badge = e.estado === 'En cochera'
          ? '<span class="badge badge-success mono">EN COCHERA</span>'
          : '<span class="badge mono" style="background:#E2E8F0;color:#334155;">FINALIZADA</span>';
        const placaEsc = escaparHtml(e.placa);
        const tipoTexto = e.tipo && e.tipo.toLowerCase().includes('moto')
          ? 'Moto'
          : (e.tipo && e.tipo.toLowerCase().includes('auto') ? 'Auto' : (e.tipo || '—'));
        const tipoEsc = escaparHtml(tipoTexto);
        const codigoEsc = e.codigoReserva ? escaparHtml(e.codigoReserva) : '—';

        return `
          <tr>
            <td class="mono" style="font-weight:700;">${placaEsc}</td>
            <td>${tipoEsc}</td>
            <td class="mono">${formatearCorta(e.horaIngreso)}</td>
            <td class="mono">${e.horaSalida ? formatearCorta(e.horaSalida) : 'En cochera'}</td>
            <td class="mono">${codigoEsc}</td>
            <td class="text-right mono">${e.montoAdelanto > 0 ? formatearSoles(e.montoAdelanto) : 'S/ 0.00'}</td>
            <td class="text-right mono">${e.montoPagado !== null ? formatearSoles(e.montoPagado) : 'Pendiente'}</td>
            <td>${badge}</td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="8" class="caption" style="text-align:center;color:#EF4444;">${escaparHtml(err.message)}</td></tr>`;
    }
  }

  async function cargarGaritaReservas() {
    const tbody = document.getElementById('tbody-garita-reservas');
    const inputQ = document.getElementById('input-buscar-reserva-garita');
    const selectEstado = document.getElementById('select-estado-reserva-garita');
    const caption = document.getElementById('caption-resultados-garita');
    if (!tbody) return;

    const q = inputQ ? inputQ.value.trim() : '';
    const estado = selectEstado ? selectEstado.value : 'TODOS';

    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (estado && estado !== 'TODOS') params.set('estado', estado);

      const data = await window.pedirApi(`/api/reservas?${params.toString()}`);
      const reservas = data.reservas || [];

      if (caption) {
        caption.textContent = reservas.length === 0
          ? 'Sin resultados'
          : `${reservas.length} reserva(s)`;
      }

      if (reservas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" class="caption" style="text-align:center;">No se encontraron reservas.</td></tr>';
        return;
      }

      const formatearCorta = formatearFechaCorta;

      tbody.innerHTML = reservas.map((r) => {
        const puedeConfirmar = r.estado === 'VIGENTE';
        const nombreCond = escaparHtml(r.conductor ? r.conductor.nombre : '—');
        const dniCond = escaparHtml(r.conductor && r.conductor.dni ? r.conductor.dni : '—');
        const codigoEsc = escaparHtml(r.codigo);
        const placaEsc = escaparHtml(r.placa);
        const tipoTexto = r.tipo && r.tipo.toLowerCase().includes('moto')
          ? 'Moto'
          : (r.tipo && r.tipo.toLowerCase().includes('auto') ? 'Auto' : (r.tipo || '—'));
        const tipoEsc = escaparHtml(tipoTexto);
        return `
          <tr>
            <td class="mono" style="font-weight:700;">${codigoEsc}</td>
            <td class="mono" style="font-weight:700;">${placaEsc}</td>
            <td>${tipoEsc}${r.esPreferencial ? ` <span class="badge badge-primary" style="font-size:10px;">♿ Accesible</span>${r.verificacionConadis === 'VERIFICADO' ? ' <span class="badge badge-success" style="font-size:10px;">CONADIS verificado</span>' : ' <span class="badge badge-warning" style="font-size:10px;">Por verificar</span>'}` : ''}</td>
            <td class="celda-conductor" title="${nombreCond} (${dniCond})">${nombreCond} <span class="caption mono">(${dniCond})</span></td>
            <td class="mono">${formatearCorta(r.fechaReserva)}</td>
            <td class="mono">${formatearCorta(r.fechaLimite)}</td>
            <td class="text-right mono">${formatearSoles(r.montoAdelanto)}</td>
            <td>${badgeEstadoReserva(r.estado)}</td>
            <td class="text-right">
              ${puedeConfirmar ? `
                <button type="button" class="btn btn-primary btn-sm btn-confirmar-reserva-garita"
                  data-id="${Number(r.id)}"
                  data-codigo="${codigoEsc}"
                  data-placa="${placaEsc}"
                  data-preferencial="${r.esPreferencial ? '1' : '0'}"
                  data-dni-conadis="${escaparHtml(r.dniConadis || '')}"
                  data-codigo-conadis="${escaparHtml(r.codigoConadis || '')}">
                  Confirmar
                </button>
              ` : '<span class="caption">—</span>'}
            </td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('.btn-confirmar-reserva-garita').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const inputNotaGarita = document.getElementById('input-nota-garita');
          const notaValor = inputNotaGarita ? inputNotaGarita.value.trim() : '';
          if (notaValor.length > 250) {
            window.mostrarToast('La nota no debe superar los 250 caracteres.', true);
            return;
          }
          if (/[<>]/.test(notaValor)) {
            window.mostrarToast('La nota no puede contener los símbolos < ni >.', true);
            return;
          }

          const esPreferencial = btn.getAttribute('data-preferencial') === '1';
          if (esPreferencial) {
            abrirModalConadisGarita({
              id,
              codigo: btn.getAttribute('data-codigo') || '',
              placa: btn.getAttribute('data-placa') || '',
              dniConadis: btn.getAttribute('data-dni-conadis') || '',
              codigoConadis: btn.getAttribute('data-codigo-conadis') || '',
              nota: notaValor.length > 0 ? notaValor : null
            });
            return;
          }

          try {
            await confirmarReservaGarita(id, notaValor.length > 0 ? notaValor : null, null, btn);
          } catch (_) {
          }
        });
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="9" class="caption" style="text-align:center;color:#EF4444;">${escaparHtml(err.message)}</td></tr>`;
    }
  }

  let reservaConadisGaritaPendiente = null;

  function abrirModalConadisGarita(datos) {
    reservaConadisGaritaPendiente = datos;
    const modal = document.getElementById('modal-conadis-garita');
    const resumen = document.getElementById('conadis-garita-resumen');
    const dni = document.getElementById('input-conadis-dni-garita');
    const codigo = document.getElementById('input-conadis-codigo-garita');
    const fisica = document.getElementById('check-conadis-fisica-garita');
    const feedbacks = ['feedback-conadis-dni-garita', 'feedback-conadis-codigo-garita', 'feedback-conadis-fisica-garita'];
    feedbacks.forEach((id) => {
      const el = document.getElementById(id);
      if (el) { el.textContent = ''; el.classList.remove('visible'); }
    });
    if (resumen) resumen.textContent = `Reserva ${datos.codigo || '—'} · ${datos.placa || '—'} · Espacio accesible`;
    if (dni) dni.value = datos.dniConadis || '';
    if (codigo) codigo.value = datos.codigoConadis || '';
    if (fisica) fisica.checked = false;
    if (modal) modal.classList.remove('hidden');
    if (dni) dni.focus();
  }

  function cerrarModalConadisGarita() {
    const modal = document.getElementById('modal-conadis-garita');
    if (modal) modal.classList.add('hidden');
    reservaConadisGaritaPendiente = null;
  }

  function validarConadisGarita() {
    const dniEl = document.getElementById('input-conadis-dni-garita');
    const codigoEl = document.getElementById('input-conadis-codigo-garita');
    const fisicaEl = document.getElementById('check-conadis-fisica-garita');
    const dni = (dniEl?.value || '').replace(/\D/g, '').slice(0, 8);
    const codigoRaw = (codigoEl?.value || '').trim();
    const codigo = window.normalizarRuiConadis(codigoRaw);
    if (dniEl) dniEl.value = dni;
    if (codigoEl) codigoEl.value = codigo || codigoRaw.toUpperCase();

    const setFb = (inputId, feedbackId, mensaje) => {
      const input = document.getElementById(inputId);
      const fb = document.getElementById(feedbackId);
      if (input) input.classList.toggle('error', Boolean(mensaje));
      if (fb) { fb.textContent = mensaje || ''; fb.classList.toggle('visible', Boolean(mensaje)); }
    };
    setFb('input-conadis-dni-garita', 'feedback-conadis-dni-garita', '');
    setFb('input-conadis-codigo-garita', 'feedback-conadis-codigo-garita', '');
    setFb('check-conadis-fisica-garita', 'feedback-conadis-fisica-garita', '');

    let error = '';
    if (!window.esDniValido(dni)) {
      error = 'Ingrese el DNI real de 8 dígitos de la persona con discapacidad.';
      setFb('input-conadis-dni-garita', 'feedback-conadis-dni-garita', error);
    } else if (!codigoRaw) {
      error = 'Ingrese el RUI del carné CONADIS: el número que sigue a RD (ej. RD 390).';
      setFb('input-conadis-codigo-garita', 'feedback-conadis-codigo-garita', error);
    } else if (!codigo) {
      error = 'RUI CONADIS inválido. Use RD + 1 a 10 dígitos (ej. RD 390) o solo el número (390); no se aceptan letras, símbolos ni 0.';
      setFb('input-conadis-codigo-garita', 'feedback-conadis-codigo-garita', error);
    } else if (fisicaEl?.checked !== true) {
      error = 'Debe confirmar la verificación física del distintivo vehicular CONADIS y del DNI.';
      setFb('check-conadis-fisica-garita', 'feedback-conadis-fisica-garita', error);
    }
    if (error) {
      window.mostrarToast(error, true);
      return null;
    }
    return { dniConadis: dni, codigoConadis: codigo, verificacionConadisFisica: true };
  }

  async function confirmarReservaGarita(id, nota, datosConadis, btn) {
    if (btn) {
      btn.classList.add('loading');
      btn.disabled = true;
    }
    try {
      const res = await window.pedirApi(`/api/reservas/${id}/confirmar`, {
        method: 'POST',
        body: JSON.stringify({ nota, ...(datosConadis || {}) })
      });
      const inputNotaGarita = document.getElementById('input-nota-garita');
      const contadorNotaGarita = document.getElementById('contador-nota-garita');
      if (inputNotaGarita) inputNotaGarita.value = '';
      if (contadorNotaGarita) contadorNotaGarita.textContent = '0/250';
      window.mostrarToast(res.mensaje || 'Reserva confirmada e ingreso registrado.');
      if (res && res.codigoTicket && typeof window.mostrarTicketIngresoModal === 'function') {
        window.mostrarTicketIngresoModal({
          codigoTicket: res.codigoTicket,
          placa: res.placa,
          tipo: res.tipo,
          esPreferencial: Boolean(res.esPreferencial),
          horaIngreso: res.horaIngreso,
          nota: res.nota,
          codigoReserva: res.codigoReserva,
          adelantoReserva: res.adelantoReserva || 0
        });
      }
      await cargarGaritaReservas();
      return res;
    } catch (err) {
      window.mostrarToast(err.message, true);
      if (btn) {
        btn.classList.remove('loading');
        btn.disabled = false;
      }
      throw err;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    function setFeedbackCampo(inputId, feedbackId, mensaje) {
      const inputEl = document.getElementById(inputId);
      const fbEl = document.getElementById(feedbackId);
      if (inputEl) inputEl.classList.toggle('error', Boolean(mensaje));
      if (fbEl) {
        fbEl.textContent = mensaje || '';
        fbEl.classList.toggle('visible', Boolean(mensaje));
      }
    }

    function limpiarFeedbacksRegistro() {
      [
        ['reg-nombre', 'feedback-reg-nombre'],
        ['reg-dni', 'feedback-reg-dni'],
        ['reg-celular', 'feedback-reg-celular'],
        ['reg-correo', 'feedback-reg-correo'],
        ['reg-usuario', 'feedback-reg-usuario'],
        ['reg-password', 'feedback-reg-password']
      ].forEach(([inId, fbId]) => setFeedbackCampo(inId, fbId, ''));
    }

    // 1. Toggle Login <-> Registro de Conductor
    const btnIrRegistro = document.getElementById('btn-ir-registro-conductor');
    const btnVolverLogin = document.getElementById('btn-volver-login-desde-registro');
    const formLogin = document.getElementById('form-login');
    const formRegistro = document.getElementById('form-registro-conductor');

    if (btnIrRegistro && formLogin && formRegistro) {
      btnIrRegistro.addEventListener('click', () => {
        limpiarFeedbacksRegistro();
        formLogin.classList.add('hidden');
        formRegistro.classList.remove('hidden');
      });
    }

    if (btnVolverLogin && formLogin && formRegistro) {
      btnVolverLogin.addEventListener('click', () => {
        limpiarFeedbacksRegistro();
        formRegistro.classList.add('hidden');
        formLogin.classList.remove('hidden');
      });
    }

    [
      ['reg-nombre', 'feedback-reg-nombre'],
      ['reg-dni', 'feedback-reg-dni'],
      ['reg-celular', 'feedback-reg-celular'],
      ['reg-correo', 'feedback-reg-correo'],
      ['reg-usuario', 'feedback-reg-usuario'],
      ['reg-password', 'feedback-reg-password']
    ].forEach(([inId, fbId]) => {
      document.getElementById(inId)?.addEventListener('input', () => setFeedbackCampo(inId, fbId, ''));
    });

    // 2. Submit Registro de Conductor
    if (formRegistro) {
      formRegistro.addEventListener('submit', async (e) => {
        e.preventDefault();
        limpiarFeedbacksRegistro();
        const nombre = document.getElementById('reg-nombre').value.trim();
        const dni = document.getElementById('reg-dni').value.trim().toUpperCase();
        const celular = document.getElementById('reg-celular').value.trim();
        const correo = document.getElementById('reg-correo') ? document.getElementById('reg-correo').value.trim() : '';
        const usuario = document.getElementById('reg-usuario').value.trim();
        const contrasena = document.getElementById('reg-password').value;
        const aceptoTerminosEl = document.getElementById('reg-acepto-terminos');
        const btnSubmit = document.getElementById('btn-registro-conductor-submit');

        let primerError = '';
        const marcarError = (inId, fbId, msg) => {
          setFeedbackCampo(inId, fbId, msg);
          if (!primerError) primerError = msg;
        };

        const resNombreReg = typeof window.validarNombrePersona === 'function'
          ? window.validarNombrePersona(nombre, 100)
          : (/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:[ '-][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*$/.test(nombre.replace(/\s+/g, ' ')) && nombre.replace(/\s+/g, ' ').length >= 2 && nombre.replace(/\s+/g, ' ').length <= 100
            ? { ok: true, nombre: nombre.replace(/\s+/g, ' ') }
            : { ok: false, error: 'Ingrese un nombre válido (solo letras, sin números ni símbolos).' });
        if (!resNombreReg.ok) {
          marcarError('reg-nombre', 'feedback-reg-nombre', resNombreReg.error);
        }
        const docValido = (typeof window.esDniValido === 'function' ? window.esDniValido(dni) : (/^\d{8}$/.test(dni) && !/^(\d)\1{7}$/.test(dni)))
          || (/^\d{9,12}$/.test(dni) && !/^(\d)\1+$/.test(dni))
          || (/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,12}$/.test(dni) && !/^([A-Z0-9])\1+$/.test(dni));
        if (!docValido) {
          marcarError('reg-dni', 'feedback-reg-dni', 'Ingrese un documento válido (DNI 8 dígitos, CE o Pasaporte).');
        }
        if (typeof window.esCelularValido === 'function' ? !window.esCelularValido(celular) : !/^9\d{8}$/.test(celular)) {
          marcarError('reg-celular', 'feedback-reg-celular', 'Ingrese un celular peruano válido de 9 dígitos (inicia con 9, sin repeticiones falsas).');
        }
        if (!correo || (typeof window.esCorreoValido === 'function' ? !window.esCorreoValido(correo) : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))) {
          marcarError('reg-correo', 'feedback-reg-correo', 'Ingrese un correo válido (Gmail, Hotmail, Outlook, Yahoo, iCloud o dominio corporativo/institucional real como @upao.edu.pe).');
        }
        if (!/^[a-zA-ZñÑ0-9._-]{4,50}$/.test(usuario)) {
          marcarError('reg-usuario', 'feedback-reg-usuario', 'El usuario debe tener entre 4 y 50 caracteres alfanuméricos.');
        }
        if (contrasena.length < 6 || contrasena.length > 72 || /\s/.test(contrasena)) {
          marcarError('reg-password', 'feedback-reg-password', 'La contraseña debe tener entre 6 y 72 caracteres sin espacios.');
        }

        if (primerError) {
          window.mostrarToast(primerError, true);
          return;
        }
        if (aceptoTerminosEl && !aceptoTerminosEl.checked) {
          window.mostrarToast('Debe aceptar los Términos y Condiciones y la Política de Privacidad.', true);
          return;
        }

        btnSubmit.classList.add('loading');
        btnSubmit.disabled = true;

        try {
          const sesion = await window.pedirApi('/api/auth/registro-conductor', {
            method: 'POST',
            body: JSON.stringify({
              nombre,
              dni,
              celular,
              correo,
              usuario,
              contrasena,
              aceptoTerminos: true
            })
          });

          if (typeof window.activarSesion === 'function') {
            window.activarSesion(sesion);
          }
          formRegistro.reset();
          formRegistro.classList.add('hidden');
          if (formLogin) formLogin.classList.remove('hidden');

          window.mostrarToast(`Bienvenido, ${sesion.nombre}. Su cuenta de conductor fue creada.`);
          window.mostrarPantalla('conductor-reservas');
        } catch (err) {
          window.mostrarToast(err.message, true);
        } finally {
          btnSubmit.classList.remove('loading');
          btnSubmit.disabled = false;
        }
      });
    }

    // 3. Tarjetas del Dashboard y botones de navegación
    const cardConductorReservas = document.getElementById('card-modulo-conductor-reservas');
    if (cardConductorReservas) {
      cardConductorReservas.addEventListener('click', () => window.mostrarPantalla('conductor-reservas'));
    }

    const cardConductorHistorial = document.getElementById('card-modulo-conductor-historial');
    if (cardConductorHistorial) {
      cardConductorHistorial.addEventListener('click', () => window.mostrarPantalla('conductor-historial'));
    }

    const cardGaritaReservas = document.getElementById('card-modulo-garita-reservas');
    if (cardGaritaReservas) {
      cardGaritaReservas.addEventListener('click', () => window.mostrarPantalla('garita-reservas'));
    }

    const btnVolverMenuReservas = document.getElementById('btn-volver-menu-desde-conductor-reservas');
    if (btnVolverMenuReservas) {
      btnVolverMenuReservas.addEventListener('click', () => window.mostrarPantalla('dashboard'));
    }

    const btnIrHistorialDesdeReservas = document.getElementById('btn-ir-historial-desde-reservas');
    if (btnIrHistorialDesdeReservas) {
      btnIrHistorialDesdeReservas.addEventListener('click', () => window.mostrarPantalla('conductor-historial'));
    }

    const btnVolverMenuHistorial = document.getElementById('btn-volver-menu-desde-conductor-historial');
    if (btnVolverMenuHistorial) {
      btnVolverMenuHistorial.addEventListener('click', () => window.mostrarPantalla('dashboard'));
    }

    const btnIrReservasDesdeHistorial = document.getElementById('btn-ir-reservas-desde-historial');
    if (btnIrReservasDesdeHistorial) {
      btnIrReservasDesdeHistorial.addEventListener('click', () => window.mostrarPantalla('conductor-reservas'));
    }

    const btnVolverMenuGarita = document.getElementById('btn-volver-menu-desde-garita-reservas');
    if (btnVolverMenuGarita) {
      btnVolverMenuGarita.addEventListener('click', () => window.mostrarPantalla('dashboard'));
    }

    const btnToggleRegPwd = document.getElementById('btn-toggle-reg-password');
    const inpRegPwd = document.getElementById('reg-password');
    if (btnToggleRegPwd && inpRegPwd) {
      btnToggleRegPwd.addEventListener('click', () => {
        const esPwd = inpRegPwd.type === 'password';
        inpRegPwd.type = esPwd ? 'text' : 'password';
        btnToggleRegPwd.textContent = esPwd ? 'Ocultar' : 'Mostrar';
      });
    }

    // 4. Formulario Registrar Vehículo del Conductor
    const inputPlacaVehiculo = document.getElementById('vehiculo-placa');
    const selectTipoVehiculo = document.getElementById('vehiculo-tipo');
    const checkVehiculoExtranjera = document.getElementById('check-vehiculo-extranjera');
    const PLACA_REGEX_VEH = {
      auto: /^([A-Z][A-Z0-9]{2}-[0-9]{3}|(?:CD|CC|MI|TA|PL|KP|EP|EU)-[0-9]{4})$/,
      moto: /^([0-9]{4}-(?:[A-Z][A-Z0-9]|[0-9][A-Z])|[A-Z]{2}-[0-9]{4}|[A-Z][A-Z0-9][A-Z]-[0-9]{4})$/
    };

    function normalizarPlacaExtranjeraVeh(valor) {
      return String(valor || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/\s+/g, '').slice(0, 12);
    }

    function inferirTipoExtranjeraVeh(valor) {
      const limpio = String(valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (limpio.length < 4) return null;
      if (
        /^[A-Z]{3}\d{2}[A-Z]$/.test(limpio) ||
        /^[A-Z]\d{3}[A-Z]{3}$/.test(limpio) ||
        /^\d{3}[A-Z]{3}$/.test(limpio) ||
        /^[A-Z]{2}\d{3}[A-Z]$/.test(limpio) ||
        /^\d{4}[A-Z]{2}$/.test(limpio) ||
        /^[A-Z]{2,3}\d{2,3}$/.test(limpio)
      ) {
        return 'moto';
      }
      return 'auto';
    }

    let tipoVehiculoEditadoManual = false;

    function validarPlacaVehiculoConductor(mostrarMensaje) {
      const placa = inputPlacaVehiculo ? inputPlacaVehiculo.value.trim() : '';
      const tipo = selectTipoVehiculo ? selectTipoVehiculo.value : 'auto';
      if (!placa) {
        if (mostrarMensaje) setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', 'Ingrese la placa del vehículo.');
        return false;
      }
      if (checkVehiculoExtranjera?.checked) {
        const up = placa.toUpperCase();
        const alfanumExt = up.replace(/-/g, '');
        let errExt = '';
        if (/\s/.test(up)) errExt = 'La placa extranjera no debe contener espacios.';
        else if (/[^A-Z0-9-]/.test(up)) errExt = 'Solo se permiten letras (A-Z), números (0-9) y guiones.';
        else if (/^-|-$|--/.test(up)) errExt = 'Formato de guiones inválido en la placa.';
        else if (alfanumExt.length < 4 || alfanumExt.length > 10) errExt = 'La placa extranjera debe tener entre 4 y 10 caracteres alfanuméricos.';
        else if (!/[A-Z]/.test(alfanumExt) || !/\d/.test(alfanumExt)) errExt = 'Debe combinar letras y números.';
        else if (new Set(alfanumExt).size < 2 || /([A-Z])\1{3,}|0{4,}/.test(alfanumExt)) errExt = 'Secuencia repetida no válida.';
        if (errExt) {
          if (mostrarMensaje) setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', errExt);
          return false;
        }
        setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', '');
        return true;
      }
      const alfanum = placa.replace(/[^A-Z0-9]/g, '');
      if (/^\d+$/.test(alfanum) || /^[A-Z]+$/.test(alfanum)) {
        if (mostrarMensaje) {
          setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', 'Ingrese una placa peruana válida (ej. ABC-123, 1234-AB o ABC-1234).');
        }
        return false;
      }
      if (alfanum.length >= 6 && typeof window.inferirTipoPlacaMtc === 'function') {
        const tipoInf = window.inferirTipoPlacaMtc(placa);
        if (tipoInf && tipoInf !== tipo) {
          const msg = `La placa ${placa} corresponde a ${tipoInf === 'moto' ? 'Motocicleta' : 'Automóvil / Camioneta'} según formato MTC.`;
          if (mostrarMensaje) setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', msg);
          return false;
        }
      }
      if (!PLACA_REGEX_VEH[tipo].test(placa)) {
        if (mostrarMensaje) {
          setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', 'Ingrese una placa peruana válida (ej. ABC-123, 1234-AB o ABC-1234).');
        }
        return false;
      }
      setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', '');
      return true;
    }

    if (inputPlacaVehiculo) {
      inputPlacaVehiculo.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
        }
      });

      inputPlacaVehiculo.addEventListener('input', () => {
        const esExt = Boolean(checkVehiculoExtranjera?.checked);
        const sinEspacios = inputPlacaVehiculo.value.replace(/\s+/g, '');
        inputPlacaVehiculo.value = esExt ? normalizarPlacaExtranjeraVeh(sinEspacios) : normalizarPlacaInput(sinEspacios);
        const len = inputPlacaVehiculo.value.replace(/[^A-Z0-9]/g, '').length;
        if (len === 0) tipoVehiculoEditadoManual = false;
        if (selectTipoVehiculo) {
          if (esExt) {
            if (!tipoVehiculoEditadoManual) {
              const tipoExt = inferirTipoExtranjeraVeh(inputPlacaVehiculo.value);
              if (tipoExt) selectTipoVehiculo.value = tipoExt;
            }
          } else if (typeof window.inferirTipoPlacaMtc === 'function') {
            const tipoInferido = window.inferirTipoPlacaMtc(inputPlacaVehiculo.value);
            if (tipoInferido) {
              selectTipoVehiculo.value = tipoInferido;
            }
          }
        }
        if ((esExt && len >= 4) || (!esExt && len >= 6)) {
          validarPlacaVehiculoConductor(true);
        } else {
          setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', '');
        }
      });
    }

    checkVehiculoExtranjera?.addEventListener('change', () => {
      if (!inputPlacaVehiculo) return;
      const esExt = checkVehiculoExtranjera.checked;
      tipoVehiculoEditadoManual = false;
      inputPlacaVehiculo.maxLength = esExt ? 12 : 8;
      inputPlacaVehiculo.placeholder = esExt ? 'AA-123-BB / PBA-1234' : 'ABC-123 / 1234-AB';
      const sinEspacios = inputPlacaVehiculo.value.replace(/\s+/g, '');
      if (sinEspacios) {
        inputPlacaVehiculo.value = esExt ? normalizarPlacaExtranjeraVeh(sinEspacios) : normalizarPlacaInput(sinEspacios);
        if (selectTipoVehiculo) {
          const tipoAuto = esExt
            ? inferirTipoExtranjeraVeh(inputPlacaVehiculo.value)
            : (typeof window.inferirTipoPlacaMtc === 'function' ? window.inferirTipoPlacaMtc(inputPlacaVehiculo.value) : null);
          if (tipoAuto) selectTipoVehiculo.value = tipoAuto;
        }
        validarPlacaVehiculoConductor(true);
      } else {
        setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', '');
      }
    });

    selectTipoVehiculo?.addEventListener('change', () => {
      tipoVehiculoEditadoManual = true;
      if (inputPlacaVehiculo && inputPlacaVehiculo.value.trim()) {
        validarPlacaVehiculoConductor(true);
      }
    });

    const formVehiculo = document.getElementById('form-vehiculo-conductor');
    if (formVehiculo) {
      formVehiculo.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!validarPlacaVehiculoConductor(true)) {
          const fb = document.getElementById('feedback-vehiculo-placa')?.textContent?.trim();
          if (fb) window.mostrarToast(fb, true);
          inputPlacaVehiculo?.focus();
          return;
        }

        const placa = inputPlacaVehiculo ? inputPlacaVehiculo.value.trim() : '';
        const tipo = document.getElementById('vehiculo-tipo').value;
        const btn = document.getElementById('btn-guardar-vehiculo');

        btn.classList.add('loading');
        btn.disabled = true;

        try {
          const res = await window.pedirApi('/api/conductor/vehiculos', {
            method: 'POST',
            body: JSON.stringify({
              placa,
              tipo,
              esExtranjera: Boolean(checkVehiculoExtranjera?.checked)
            })
          });
          if (inputPlacaVehiculo) {
            inputPlacaVehiculo.value = '';
            inputPlacaVehiculo.maxLength = 8;
            inputPlacaVehiculo.placeholder = 'ABC-123 / 1234-AB';
          }
          if (checkVehiculoExtranjera) checkVehiculoExtranjera.checked = false;
          setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', '');
          window.mostrarToast(res.mensaje || 'Vehículo registrado.');
          await cargarVehiculosConductor();
        } catch (err) {
          setFeedbackCampo('vehiculo-placa', 'feedback-vehiculo-placa', err.message);
          window.mostrarToast(err.message, true);
        } finally {
          btn.classList.remove('loading');
          btn.disabled = false;
        }
      });
    }

    // 5. Preparar resumen de pago Culqi (UPAO-21)
    const selectVehiculoReserva = document.getElementById('reserva-vehiculo-select');
    if (selectVehiculoReserva) {
      selectVehiculoReserva.addEventListener('change', () => {
        ocultarCheckoutPasarela();
        actualizarVistaPreviaAdelanto();
        actualizarEstadoBotonReserva();
      });
    }

    const chkReservaPreferencial = document.getElementById('check-reserva-preferencial');
    if (chkReservaPreferencial) {
      chkReservaPreferencial.addEventListener('change', () => {
        sincronizarConadisReserva();
        actualizarEstadoBotonReserva();
      });
    }
    ['input-conadis-dni-reserva', 'input-conadis-codigo-reserva', 'check-conadis-declaracion-reserva'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => {
        if (id === 'input-conadis-dni-reserva') {
          el.value = el.value.replace(/\D/g, '').slice(0, 8);
          setFeedbackConadisReserva('input-conadis-dni-reserva', 'feedback-conadis-dni-reserva', '');
        } else if (id === 'input-conadis-codigo-reserva') {
          el.value = window.limpiarEntradaRuiConadis(el.value);
          setFeedbackConadisReserva('input-conadis-codigo-reserva', 'feedback-conadis-codigo-reserva', '');
        } else {
          setFeedbackConadisReserva('check-conadis-declaracion-reserva', 'feedback-conadis-declaracion-reserva', '');
        }
        actualizarEstadoBotonReserva();
      });
    });

    const btnIrARegistrarVehiculo = document.getElementById('btn-ir-a-registrar-vehiculo');
    if (btnIrARegistrarVehiculo) {
      btnIrARegistrarVehiculo.addEventListener('click', () => {
        const cardVeh = document.getElementById('card-mis-vehiculos');
        const inputPlaca = document.getElementById('vehiculo-placa');
        if (cardVeh) cardVeh.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (inputPlaca) setTimeout(() => inputPlaca.focus(), 250);
      });
    }

    const btnPrepararPago = document.getElementById('btn-preparar-pago');
    if (btnPrepararPago) {
      btnPrepararPago.addEventListener('click', async () => {
        const selectVehiculo = document.getElementById('reserva-vehiculo-select');
        const idVehiculo = selectVehiculo ? Number(selectVehiculo.value) : 0;

        if (!idVehiculo) {
          if (vehiculosConductor.length === 0) {
            window.mostrarToast('Primero registra tu placa en "2. Mis Vehículos" para poder reservar.', true);
            const cardVeh = document.getElementById('card-mis-vehiculos');
            const inputPlaca = document.getElementById('vehiculo-placa');
            if (cardVeh) cardVeh.scrollIntoView({ behavior: 'smooth', block: 'start' });
            if (inputPlaca) setTimeout(() => inputPlaca.focus(), 250);
            return;
          }
          window.mostrarToast('Seleccione primero uno de sus vehículos registrados.', true);
          return;
        }

        const chkPref = document.getElementById('check-reserva-preferencial');
        const esPreferencial = Boolean(chkPref && chkPref.checked);
        const datosConadis = esPreferencial ? validarConadisReserva(true) : null;
        if (esPreferencial && !datosConadis) {
          return;
        }
        datosConadisReservaActual = datosConadis;

        btnPrepararPago.classList.add('loading');
        btnPrepararPago.disabled = true;

        try {
          preparacionActual = await window.pedirApi('/api/reservas/preparar-pago', {
            method: 'POST',
            body: JSON.stringify({ idVehiculo, esPreferencial, ...(datosConadis || {}) })
          });

          const elMonto = document.getElementById('reserva-monto-adelanto');
          if (elMonto) elMonto.textContent = formatearSoles(preparacionActual.montoAdelanto);

          const modalPagoVeh = document.getElementById('modal-pago-vehiculo');
          const modalPagoMonto = document.getElementById('modal-pago-monto');
          const modalPagoMetodos = document.getElementById('modal-pago-metodos');
          const avisoMin = document.getElementById('modal-pago-minimo-aviso');
          const errDiv = document.getElementById('pasarela-pago-errors');
          const vehSel = vehiculosConductor.find((v) => v.id === idVehiculo);

          if (modalPagoVeh) {
            const prefTag = preparacionActual.esPreferencial ? ' · ♿ Accesible (CONADIS)' : '';
            modalPagoVeh.textContent = vehSel ? `${vehSel.placa} (${vehSel.tipo})${prefTag}` : 'Vehículo seleccionado';
          }
          if (modalPagoMonto) modalPagoMonto.textContent = formatearSoles(preparacionActual.montoAdelanto);
          if (modalPagoMetodos) {
            modalPagoMetodos.textContent = preparacionActual.yapeHabilitado
              ? 'Tarjetas de crédito o débito (Visa, Mastercard, Amex, Diners) y Yape.'
              : `Tarjetas de crédito o débito (Visa, Mastercard, Amex, Diners). Yape habilitado desde ${formatearSoles(preparacionActual.yapeMinimoSoles || 6)}.`;
          }
          if (avisoMin) {
            avisoMin.classList.toggle('hidden', !preparacionActual.montoMinimoAplicado);
          }
          if (errDiv) errDiv.textContent = '';

          const avisoModo = document.getElementById('modal-pago-modo-aviso');
          if (avisoModo) {
            if (preparacionActual.modo === 'PRODUCCION') {
              avisoModo.textContent = 'Modo producción de Culqi: use una tarjeta real. Las tarjetas de prueba son rechazadas.';
              avisoModo.classList.remove('hidden');
            } else if (preparacionActual.modo === 'PRUEBA') {
              avisoModo.textContent = 'Modo prueba de Culqi: use una tarjeta de prueba; no se realizarán cargos reales.';
              avisoModo.classList.remove('hidden');
            } else {
              avisoModo.classList.add('hidden');
            }
          }

          const modalPago = document.getElementById('modal-pago-reserva');
          if (modalPago) modalPago.classList.remove('hidden');
        } catch (err) {
          window.mostrarToast(err.message, true);
        } finally {
          btnPrepararPago.classList.remove('loading');
          btnPrepararPago.disabled = false;
          actualizarEstadoBotonReserva();
        }
      });
    }

    const btnCancelarCheckout = document.getElementById('btn-cancelar-checkout');
    if (btnCancelarCheckout) {
      btnCancelarCheckout.addEventListener('click', () => {
        ocultarCheckoutPasarela();
      });
    }

    // 6. Tokenizar en Culqi Checkout v4 y crear Reserva atómica (UPAO-21)
    const formCrearReserva = document.getElementById('form-crear-reserva');
    if (formCrearReserva) {
      formCrearReserva.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!preparacionActual || !window.PasarelaPago) {
          window.mostrarToast('Primero prepare el pago de la reserva.', true);
          return;
        }

        const btnConfirmar = document.getElementById('btn-confirmar-pago-reserva');
        const btnCancelar = document.getElementById('btn-cancelar-checkout');
        const errDiv = document.getElementById('pasarela-pago-errors');
        if (errDiv) errDiv.textContent = '';

        const placaSolicitada = preparacionActual.placa;

        try {
          const tokenRes = await window.PasarelaPago.iniciarPago({
            proveedor: preparacionActual.proveedor,
            publishableKey: preparacionActual.publishableKey,
            montoCentimos: preparacionActual.montoCentimos,
            titulo: `Reserva ${preparacionActual.placa}`,
            yapeHabilitado: preparacionActual.yapeHabilitado
          });

          btnConfirmar.classList.add('loading');
          btnConfirmar.disabled = true;
          if (btnCancelar) btnCancelar.disabled = true;

          const selectVehiculo = document.getElementById('reserva-vehiculo-select');
          const idVehiculo = Number(selectVehiculo.value);
          const idempotencyKey = window.crypto && typeof window.crypto.randomUUID === 'function'
            ? window.crypto.randomUUID()
            : `res-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

          let respuestaReserva = null;
          try {
            respuestaReserva = await window.pedirApi('/api/reservas', {
              method: 'POST',
              timeoutMs: 25000,
              body: JSON.stringify({
                idVehiculo,
                sourceToken: tokenRes.sourceToken,
                email: tokenRes.email || '',
                idempotencyKey,
                esPreferencial: Boolean(preparacionActual.esPreferencial),
                ...(datosConadisReservaActual || {})
              })
            });
          } catch (postErr) {
            if (postErr && (postErr.esTimeout || postErr.esErrorRed)) {
              const chequeo = await window.pedirApi('/api/reservas/mias', { timeoutMs: 12000 }).catch(() => null);
              const yaCreada = chequeo && Array.isArray(chequeo.reservas)
                ? chequeo.reservas.find((r) => r.estado === 'VIGENTE' && r.placa === placaSolicitada)
                : null;
              if (yaCreada) {
                respuestaReserva = {
                  reserva: yaCreada,
                  mensaje: `Reserva ${yaCreada.codigo} confirmada para ${yaCreada.placa}.`
                };
              } else {
                throw postErr;
              }
            } else {
              throw postErr;
            }
          }

          window.mostrarToast((respuestaReserva && respuestaReserva.mensaje) || 'Reserva creada exitosamente.');
          const chkPrefReset = document.getElementById('check-reserva-preferencial');
          if (chkPrefReset) chkPrefReset.checked = false;
          sincronizarConadisReserva();
          ocultarCheckoutPasarela();
          try {
            await Promise.all([cargarMisReservas(), cargarDisponibilidadEnReservas()]);
          } catch (_) {}
        } catch (err) {
          if (err && err.cancelado) return;
          const mensaje = mensajePagoAmigable(err);
          if (errDiv) errDiv.textContent = mensaje;
          const esErrorCupo = /cupo|aforo|espacio|disponible/i.test(mensaje);
          const avisoCupo = document.getElementById('modal-pago-cupo-agotado');
          const txtCupo = document.getElementById('texto-modal-cupo-agotado');
          if (esErrorCupo && avisoCupo) {
            if (txtCupo) txtCupo.textContent = mensaje;
            avisoCupo.classList.remove('hidden');
            cargarDisponibilidadEnReservas(false);
          }
          window.mostrarToast(mensaje, true);
        } finally {
          btnConfirmar.classList.remove('loading');
          btnConfirmar.disabled = false;
          if (btnCancelar) btnCancelar.disabled = false;
        }
      });
    }

    const btnRefrescarCuposReserva = document.getElementById('btn-refrescar-cupos-reserva');
    if (btnRefrescarCuposReserva) {
      btnRefrescarCuposReserva.addEventListener('click', async () => {
        await cargarDisponibilidadEnReservas(false);
        window.mostrarToast('Disponibilidad actualizada.');
      });
    }

    const btnActualizarCuposModal = document.getElementById('btn-actualizar-cupos-modal');
    if (btnActualizarCuposModal) {
      btnActualizarCuposModal.addEventListener('click', async () => {
        ocultarCheckoutPasarela();
        await cargarDisponibilidadEnReservas(false);
        window.mostrarToast('Cupos actualizados en tiempo real.');
      });
    }

    // 7. Modal de Anulación de Reserva (UPAO-22 - Sección 7.2 y 7.3)
    const btnsCerrarModal = [
      document.getElementById('btn-cancelar-anular'),
      document.getElementById('btn-cerrar-modal-anular')
    ].filter(Boolean);

    btnsCerrarModal.forEach((btn) => {
      btn.addEventListener('click', cerrarModalAnularReserva);
    });

    const btnsConfirmarAnular = [
      document.getElementById('btn-confirmar-anular'),
      document.getElementById('btn-confirmar-anular-reserva')
    ].filter(Boolean);

    btnsConfirmarAnular.forEach((btnConfirmar) => {
      btnConfirmar.addEventListener('click', async () => {
        if (!reservaParaAnular) return;
        const reservaObjetivo = { ...reservaParaAnular };
        btnConfirmar.classList.add('loading');
        btnConfirmar.disabled = true;
        btnsCerrarModal.forEach((b) => { b.disabled = true; });

        const refrescarTrasAnulacion = async () => {
          try {
            await Promise.all([cargarMisReservas(), cargarDisponibilidadEnReservas()]);
          } catch (_) {}
          if (window.disponibilidadModulo && typeof window.disponibilidadModulo.recargar === 'function') {
            window.disponibilidadModulo.recargar();
          }
        };

        try {
          let res = null;
          try {
            res = await window.pedirApi(`/api/reservas/${reservaObjetivo.id}`, {
              method: 'DELETE',
              timeoutMs: 25000
            });
          } catch (delErr) {
            if (delErr && (delErr.esTimeout || delErr.esErrorRed)) {
              const chequeo = await window.pedirApi('/api/reservas/mias', { timeoutMs: 12000 }).catch(() => null);
              const encontrada = chequeo && Array.isArray(chequeo.reservas)
                ? chequeo.reservas.find((r) => Number(r.id) === Number(reservaObjetivo.id))
                : null;
              if (encontrada && encontrada.estado === 'ANULADA') {
                res = {
                  reserva: encontrada,
                  mensaje: encontrada.pasarelaReembolsoId
                    ? 'Reserva anulada y reembolso procesado'
                    : 'Reserva anulada correctamente'
                };
              } else if (encontrada && encontrada.estado !== 'VIGENTE') {
                cerrarModalAnularReserva();
                window.mostrarToast(`La reserva ya cambió a estado ${encontrada.estado}.`, true);
                await refrescarTrasAnulacion();
                return;
              } else {
                throw delErr;
              }
            } else {
              throw delErr;
            }
          }

          cerrarModalAnularReserva();
          window.mostrarToast((res && res.mensaje) || 'Reserva anulada y reembolso procesado');
          await refrescarTrasAnulacion();
        } catch (err) {
          window.mostrarToast(err.message, true);
        } finally {
          btnConfirmar.classList.remove('loading');
          btnConfirmar.disabled = false;
          btnsCerrarModal.forEach((b) => { b.disabled = false; });
        }
      });
    });

    // 9. Aviso "RESERVADO" y botón unificado en el flujo normal de ingreso (UPAO-8)
    const inputPlacaIngreso = document.getElementById('input-placa');
    const avisoReserva = document.getElementById('aviso-reserva-ingreso');
    const btnSubmitIngresoNormal = document.getElementById('btn-registrar-ingreso')
      || document.querySelector('#form-registrar-ingreso button[type="submit"]');
    let reservaDetectada = null;
    let temporizadorAviso = null;
    let ultimaPlacaConsultada = '';

    function aplicarModoBotonIngreso(conReserva) {
      if (!btnSubmitIngresoNormal) return;
      if (conReserva) {
        btnSubmitIngresoNormal.classList.remove('btn-success');
        btnSubmitIngresoNormal.classList.add('btn-primary');
        btnSubmitIngresoNormal.textContent = 'Confirmar ingreso con reserva';
        btnSubmitIngresoNormal.disabled = false;
      } else {
        btnSubmitIngresoNormal.classList.remove('btn-primary');
        btnSubmitIngresoNormal.classList.add('btn-success');
        btnSubmitIngresoNormal.textContent = 'Registrar Ingreso';
        btnSubmitIngresoNormal.disabled = false;
      }
    }

    function ocultarAvisoReserva() {
      reservaDetectada = null;
      ultimaPlacaConsultada = '';
      if (avisoReserva) avisoReserva.classList.add('hidden');
      aplicarModoBotonIngreso(false);
    }

    async function consultarReservaPorPlaca() {
      if (!inputPlacaIngreso || !avisoReserva) return;
      const valor = inputPlacaIngreso.value.trim();
      const alfanumerico = valor.replace(/[^A-Za-z0-9]/g, '');
      if (alfanumerico.length < 6) {
        ocultarAvisoReserva();
        return;
      }
      if (valor === ultimaPlacaConsultada) return;
      ultimaPlacaConsultada = valor;

      try {
        const data = await window.pedirApi(`/api/reservas/por-placa/${encodeURIComponent(valor)}`);
        if (inputPlacaIngreso.value.trim() !== valor) return;
        if (!data.reserva) {
          reservaDetectada = null;
          avisoReserva.classList.add('hidden');
          aplicarModoBotonIngreso(false);
          return;
        }
        reservaDetectada = data.reserva;
        document.getElementById('aviso-reserva-codigo').textContent = data.reserva.codigo;
        const conductor = data.reserva.conductor ? data.reserva.conductor.nombre : '—';
        document.getElementById('aviso-reserva-detalle').textContent =
          `${conductor} · Adelanto: ${formatearSoles(data.reserva.montoAdelanto)} · Vence: ${formatearFechaHora(data.reserva.fechaLimite)}`;
        avisoReserva.classList.remove('hidden');
        aplicarModoBotonIngreso(true);
      } catch (err) {
        reservaDetectada = null;
        avisoReserva.classList.add('hidden');
        aplicarModoBotonIngreso(false);
      }
    }

    async function verificarReservaInmediata(placa) {
      if (!inputPlacaIngreso || !avisoReserva) return reservaDetectada;
      const valor = String(placa || inputPlacaIngreso.value || '').trim();
      if (!valor) return reservaDetectada;
      clearTimeout(temporizadorAviso);
      if (inputPlacaIngreso.value.trim() !== valor) inputPlacaIngreso.value = valor;
      ultimaPlacaConsultada = '';
      await consultarReservaPorPlaca();
      if (reservaDetectada && reservaDetectada.esPreferencial) {
        const chkPreferencialIngreso = document.getElementById('check-preferencial-ingreso');
        if (chkPreferencialIngreso) {
          chkPreferencialIngreso.checked = true;
          chkPreferencialIngreso.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      return reservaDetectada;
    }

    if (inputPlacaIngreso) {
      inputPlacaIngreso.addEventListener('input', () => {
        if (reservaDetectada && inputPlacaIngreso.value.trim() !== ultimaPlacaConsultada) {
          reservaDetectada = null;
          if (avisoReserva) avisoReserva.classList.add('hidden');
          aplicarModoBotonIngreso(false);
        }
        clearTimeout(temporizadorAviso);
        temporizadorAviso = setTimeout(consultarReservaPorPlaca, 300);
      });
      inputPlacaIngreso.addEventListener('blur', consultarReservaPorPlaca);
    }

    const btnLimpiarIngresoForm = document.getElementById('btn-limpiar-ingreso');
    if (btnLimpiarIngresoForm) {
      btnLimpiarIngresoForm.addEventListener('click', ocultarAvisoReserva);
    }

    window.reservasModulo.obtenerReservaDetectadaIngreso = () => reservaDetectada;
    window.reservasModulo.limpiarReservaDetectadaIngreso = ocultarAvisoReserva;
    window.reservasModulo.verificarReservaInmediata = verificarReservaInmediata;

    // 8. Botones de refresco y búsqueda en garita (UPAO-8 y UPAO-23)
    const btnRefrescarMisReservas = document.getElementById('btn-refrescar-mis-reservas');
    if (btnRefrescarMisReservas) {
      btnRefrescarMisReservas.addEventListener('click', cargarMisReservas);
    }

    const btnRefrescarHistorial = document.getElementById('btn-refrescar-historial-conductor');
    if (btnRefrescarHistorial) {
      btnRefrescarHistorial.addEventListener('click', cargarHistorialConductor);
    }

    const selectEstadoHistorial = document.getElementById('select-estado-historial-conductor');
    if (selectEstadoHistorial) {
      selectEstadoHistorial.addEventListener('change', cargarHistorialConductor);
    }

    const formBuscarGarita = document.getElementById('form-buscar-reservas-garita');
    if (formBuscarGarita) {
      formBuscarGarita.addEventListener('submit', (e) => {
        e.preventDefault();
        cargarGaritaReservas();
      });
    }

    const selectEstadoGarita = document.getElementById('select-estado-reserva-garita');
    if (selectEstadoGarita) {
      selectEstadoGarita.addEventListener('change', cargarGaritaReservas);
    }

    const inputNotaGarita = document.getElementById('input-nota-garita');
    const contadorNotaGarita = document.getElementById('contador-nota-garita');
    if (inputNotaGarita && contadorNotaGarita) {
      inputNotaGarita.addEventListener('input', () => {
        contadorNotaGarita.textContent = `${inputNotaGarita.value.length}/250`;
      });
    }

    const btnCerrarConadisGaritaX = document.getElementById('btn-cerrar-conadis-garita-x');
    const btnCancelarConadisGarita = document.getElementById('btn-cancelar-conadis-garita');
    const btnConfirmarConadisGarita = document.getElementById('btn-confirmar-conadis-garita');
    if (btnCerrarConadisGaritaX) btnCerrarConadisGaritaX.addEventListener('click', cerrarModalConadisGarita);
    if (btnCancelarConadisGarita) btnCancelarConadisGarita.addEventListener('click', cerrarModalConadisGarita);
    if (btnConfirmarConadisGarita) {
      btnConfirmarConadisGarita.addEventListener('click', async () => {
        if (!reservaConadisGaritaPendiente) return;
        const datos = validarConadisGarita();
        if (!datos) return;
        btnConfirmarConadisGarita.disabled = true;
        btnConfirmarConadisGarita.classList.add('loading');
        try {
          await confirmarReservaGarita(
            reservaConadisGaritaPendiente.id,
            reservaConadisGaritaPendiente.nota,
            datos,
            null
          );
          cerrarModalConadisGarita();
        } catch (_) {
        } finally {
          btnConfirmarConadisGarita.disabled = false;
          btnConfirmarConadisGarita.classList.remove('loading');
        }
      });
    }
    ['input-conadis-dni-garita', 'input-conadis-codigo-garita', 'check-conadis-fisica-garita'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => {
        if (id === 'input-conadis-dni-garita') {
          el.value = el.value.replace(/\D/g, '').slice(0, 8);
        } else if (id === 'input-conadis-codigo-garita') {
          el.value = window.limpiarEntradaRuiConadis(el.value);
        }
        const fb = document.getElementById(`feedback-${id.replace('input-', '').replace('check-', '')}`);
        if (fb) { fb.textContent = ''; fb.classList.remove('visible'); }
      });
    });

    const btnLimpiarGarita = document.getElementById('btn-limpiar-busqueda-garita');
    if (btnLimpiarGarita) {
      btnLimpiarGarita.addEventListener('click', () => {
        const inputQ = document.getElementById('input-buscar-reserva-garita');
        const selectEstado = document.getElementById('select-estado-reserva-garita');
        if (inputQ) inputQ.value = '';
        if (selectEstado) selectEstado.value = 'TODOS';
        cargarGaritaReservas();
      });
    }

    // 10. Configuración de Pasarela de Pagos Culqi Perú para el Dueño (UPAO-21)
    const cardPasarela = document.getElementById('card-modulo-pasarela');
    if (cardPasarela) {
      cardPasarela.addEventListener('click', () => window.mostrarPantalla('pasarela-pagos'));
    }

    const btnVolverMenuPasarela = document.getElementById('btn-volver-menu-desde-pasarela');
    if (btnVolverMenuPasarela) {
      btnVolverMenuPasarela.addEventListener('click', () => window.mostrarPantalla('dashboard'));
    }

    const formConfigPasarela = document.getElementById('form-config-pasarela-dueno');
    if (formConfigPasarela) {
      formConfigPasarela.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pk = document.getElementById('input-pasarela-pk').value.trim();
        const sk = document.getElementById('input-pasarela-sk').value.trim();
        const btnGuardar = document.getElementById('btn-guardar-pasarela');

        if (!pk || !sk) {
          window.mostrarToast('Ingrese tanto la llave pública (pk_) como la llave secreta (sk_) de Culqi.', true);
          return;
        }
        if (/\s/.test(pk) || /\s/.test(sk)) {
          window.mostrarToast('Las llaves de Culqi no deben contener espacios.', true);
          return;
        }
        if (!/^pk_(test|live)_[A-Za-z0-9_-]{8,}$/.test(pk)) {
          window.mostrarToast('La llave pública debe iniciar con pk_test_ o pk_live_ (no pegue la llave secreta aquí).', true);
          return;
        }
        if (!/^sk_(test|live)_[A-Za-z0-9_-]{8,}$/.test(sk)) {
          window.mostrarToast('La llave secreta debe iniciar con sk_test_ o sk_live_ (no pegue la llave pública aquí).', true);
          return;
        }
        if ((pk.startsWith('pk_test_') && sk.startsWith('sk_live_')) || (pk.startsWith('pk_live_') && sk.startsWith('sk_test_'))) {
          window.mostrarToast('No puede mezclar llaves de prueba (test) con llaves de producción (live).', true);
          return;
        }

        btnGuardar.classList.add('loading');
        btnGuardar.disabled = true;

        try {
          const res = await window.pedirApi('/api/reservas/config-pasarela', {
            method: 'PUT',
            body: JSON.stringify({ publishableKey: pk, secretKey: sk })
          });
          configPasarela = res;
          actualizarResumenPasarelaDueno(res);
          document.getElementById('input-pasarela-sk').value = '';
          window.mostrarToast(res.mensaje || 'Credenciales de pasarela actualizadas.');
        } catch (err) {
          window.mostrarToast(err.message, true);
        } finally {
          btnGuardar.classList.remove('loading');
          btnGuardar.disabled = false;
        }
      });
    }

    const btnRestaurarPasarela = document.getElementById('btn-restaurar-pasarela');
    if (btnRestaurarPasarela) {
      btnRestaurarPasarela.addEventListener('click', async () => {
        if (btnRestaurarPasarela.getAttribute('data-confirmando') !== '1') {
          btnRestaurarPasarela.setAttribute('data-confirmando', '1');
          const txtOrig = btnRestaurarPasarela.textContent;
          btnRestaurarPasarela.setAttribute('data-orig-text', txtOrig);
          btnRestaurarPasarela.textContent = '¿Confirmar desactivar Culqi?';
          btnRestaurarPasarela.style.borderColor = '#EF4444';
          btnRestaurarPasarela.style.color = '#DC2626';
          window.mostrarToast('Vuelva a presionar para confirmar. Esto desactivará las reservas online.', true);
          setTimeout(() => {
            if (btnRestaurarPasarela.getAttribute('data-confirmando') === '1' && !btnRestaurarPasarela.disabled) {
              btnRestaurarPasarela.removeAttribute('data-confirmando');
              btnRestaurarPasarela.textContent = btnRestaurarPasarela.getAttribute('data-orig-text') || 'Restaurar por defecto';
              btnRestaurarPasarela.style.borderColor = '';
              btnRestaurarPasarela.style.color = '';
            }
          }, 5000);
          return;
        }
        btnRestaurarPasarela.removeAttribute('data-confirmando');
        btnRestaurarPasarela.textContent = btnRestaurarPasarela.getAttribute('data-orig-text') || 'Restaurar por defecto';
        btnRestaurarPasarela.style.borderColor = '';
        btnRestaurarPasarela.style.color = '';
        btnRestaurarPasarela.classList.add('loading');
        btnRestaurarPasarela.disabled = true;
        try {
          const res = await window.pedirApi('/api/reservas/config-pasarela', {
            method: 'PUT',
            body: JSON.stringify({ restaurarPorDefecto: true })
          });
          configPasarela = res;
          document.getElementById('input-pasarela-pk').value = res.publishableKey || '';
          document.getElementById('input-pasarela-sk').value = '';
          actualizarResumenPasarelaDueno(res);
          window.mostrarToast(res.mensaje || 'Claves restauradas.');
        } catch (err) {
          window.mostrarToast(err.message, true);
        } finally {
          btnRestaurarPasarela.classList.remove('loading');
          btnRestaurarPasarela.disabled = false;
        }
      });
    }
  });

  window.reservasModulo = {
    cargarVistaConductor,
    cargarHistorialConductor,
    cargarGaritaReservas,
    cargarVistaPasarelaDueno
  };
})();
