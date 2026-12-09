/**
 * Módulo de Vista Pública de Disponibilidad de Espacios (UPAO-20)
 * Permite a cualquier conductor consultar cupos libres para autos y motos en tiempo real.
 */

(function () {
  let pollingInterval = null;
  let datosDisponibilidad = null;

  const cardAutos = document.getElementById('card-disponibilidad-autos');
  const cardMotos = document.getElementById('card-disponibilidad-motos');

  const badgeEstadoAutos = document.getElementById('badge-estado-autos');
  const badgeEstadoMotos = document.getElementById('badge-estado-motos');

  const dispCapacidadAutos = document.getElementById('disp-capacidad-autos');
  const dispEnCocheraAutos = document.getElementById('disp-encochera-autos');
  const dispReservasAutos = document.getElementById('disp-reservas-autos');
  const dispCuposAutos = document.getElementById('disp-cupos-autos');
  const dispTextoAutos = document.getElementById('disp-texto-autos');
  const cuposBoxAutos = document.getElementById('cupos-box-autos');
  const btnReservarAutos = document.getElementById('btn-reservar-auto') || document.getElementById('btn-reservar-autos');
  const dispActualizadoAutos = document.getElementById('disp-actualizado-autos');

  const dispCapacidadMotos = document.getElementById('disp-capacidad-motos');
  const dispEnCocheraMotos = document.getElementById('disp-encochera-motos');
  const dispReservasMotos = document.getElementById('disp-reservas-motos');
  const dispCuposMotos = document.getElementById('disp-cupos-motos');
  const dispTextoMotos = document.getElementById('disp-texto-motos');
  const cuposBoxMotos = document.getElementById('cupos-box-motos');
  const btnReservarMotos = document.getElementById('btn-reservar-moto') || document.getElementById('btn-reservar-motos');
  const dispActualizadoMotos = document.getElementById('disp-actualizado-motos');

  const btnVolverDisponibilidad = document.getElementById('btn-volver-disponibilidad');
  const topBarDisponibilidad = document.getElementById('disponibilidad-top-bar');
  const btnHeaderLogin = document.getElementById('btn-header-login');

  function formatearHora(isoString) {
    if (!isoString) return '--:--:--';
    try {
      const fecha = new Date(isoString);
      return fecha.toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: 'America/Lima'
      });
    } catch (_) {
      return '--:--:--';
    }
  }

  function limpiarHashDisponibilidad() {
    if (window.location.hash === '#disponibilidad') {
      window.location.hash = '';
    }
  }

  function renderizarPanel(tipo, data, horaActualizacion) {
    const esAuto = tipo === 'autos';
    const card = esAuto ? cardAutos : cardMotos;
    const badge = esAuto ? badgeEstadoAutos : badgeEstadoMotos;
    const elCapacidad = esAuto ? dispCapacidadAutos : dispCapacidadMotos;
    const elEnCochera = esAuto ? dispEnCocheraAutos : dispEnCocheraMotos;
    const elReservas = esAuto ? dispReservasAutos : dispReservasMotos;
    const elCupos = esAuto ? dispCuposAutos : dispCuposMotos;
    const elTexto = esAuto ? dispTextoAutos : dispTextoMotos;
    const box = esAuto ? cuposBoxAutos : cuposBoxMotos;
    const btn = esAuto ? btnReservarAutos : btnReservarMotos;
    const elActualizado = esAuto ? dispActualizadoAutos : dispActualizadoMotos;
    const elPrecio = document.getElementById(esAuto ? 'disp-precio-autos' : 'disp-precio-motos');
    const elFraccion = document.getElementById(esAuto ? 'disp-fraccion-autos' : 'disp-fraccion-motos');

    if (!card) return;

    const capacidad = Number(data.capacidad) || 0;
    const enCochera = Number(data.enCochera) || 0;
    const reservas = Number(data.reservasVigentes) || 0;
    const disponibles = Math.max(0, Number(data.disponibles) || 0);

    if (elPrecio && data.precioHora !== undefined) {
      elPrecio.textContent = `S/ ${Number(data.precioHora).toFixed(2)}`;
    }
    if (elFraccion && data.precioFraccion !== undefined) {
      const baseFraccion = `Fracción: S/ ${Number(data.precioFraccion).toFixed(2)}`;
      elFraccion.textContent = Number(data.precioHora) < 3
        ? `${baseFraccion} · Adelanto mín. online: S/ 3.00`
        : baseFraccion;
    }

    if (elCapacidad) elCapacidad.textContent = capacidad;
    if (elEnCochera) elEnCochera.textContent = enCochera;
    if (elReservas) elReservas.textContent = reservas;
    if (elCupos) elCupos.textContent = disponibles;
    if (elActualizado) elActualizado.textContent = horaActualizacion;

    // Estado Crítico: cuando los cupos se agotan (disponibles === 0)
    if (disponibles === 0) {
      card.classList.add('aforo-lleno');
      if (box) box.classList.add('lleno');

      if (badge) {
        badge.className = 'badge badge-danger mono';
        badge.textContent = 'Aforo lleno';
      }

      if (elTexto) {
        elTexto.textContent = 'Aforo completo sin cupos';
      }

      if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
        btn.classList.add('btn-disabled');
        btn.title = 'No hay espacios disponibles para este tipo de vehículo';
      }
    } else {
      const regDisp = esAuto && data.regularesDisponibles !== undefined
        ? Math.max(0, Number(data.regularesDisponibles) || 0)
        : disponibles;
      const soloConadis = esAuto && regDisp === 0 && disponibles > 0;

      // Estado Normal o Solo CONADIS: con espacios disponibles
      card.classList.remove('aforo-lleno');
      if (box) box.classList.remove('lleno');

      if (badge) {
        badge.className = soloConadis ? 'badge badge-warning mono' : 'badge badge-success mono';
        badge.textContent = soloConadis ? 'SOLO CONADIS' : 'DISPONIBLE';
      }

      if (elTexto) {
        elTexto.textContent = soloConadis
          ? `0 regulares · ${disponibles} accesible(s) CONADIS`
          : (disponibles === 1 ? 'espacio disponible' : 'espacios disponibles');
      }

      if (btn) {
        btn.disabled = false;
        btn.removeAttribute('aria-disabled');
        btn.classList.remove('btn-disabled');
        btn.title = '';
        if (esAuto) {
          btn.textContent = soloConadis
            ? 'Reservar espacio accesible (CONADIS) →'
            : 'Reservar espacio para Auto →';
        }
      }
    }
  }

  async function cargarDisponibilidadPublica() {
    try {
      const res = await fetch('/api/publico/disponibilidad');
      if (!res.ok) {
        throw new Error('No se pudo cargar la disponibilidad.');
      }
      const data = await res.json();
      datosDisponibilidad = data;

      const horaStr = formatearHora(data.ultimaActualizacion);

      if (data.autos) {
        renderizarPanel('autos', data.autos, horaStr);
      }
      if (data.motos) {
        renderizarPanel('motos', data.motos, horaStr);
      }
      const dispRegAutosEl = document.getElementById('disp-regulares-autos');
      if (dispRegAutosEl && data.autos) {
        const regLibres = data.autos.regularesDisponibles !== undefined ? data.autos.regularesDisponibles : data.autos.disponibles;
        const regCap = data.autos.regularesCapacidad !== undefined ? data.autos.regularesCapacidad : data.autos.capacidad;
        dispRegAutosEl.textContent = `${regLibres} / ${regCap} libres`;
      }
      const dispDiscEl = document.getElementById('disp-discapacidad-info');
      if (dispDiscEl && data.discapacidad) {
        dispDiscEl.textContent = `${data.discapacidad.disponibles} libre(s)`;
      }

      const heroCuposTotales = document.getElementById('hero-cupos-totales');
      if (heroCuposTotales && data.total) {
        const libres = Math.max(0, Number(data.total.disponibles) || 0);
        heroCuposTotales.textContent = `${libres} ${libres === 1 ? 'espacio libre ahora' : 'espacios libres ahora'}`;
      }
    } catch (error) {
      console.error('Error al actualizar disponibilidad pública:', error);
      if (typeof window.mostrarToast === 'function') {
        window.mostrarToast('No se pudo actualizar la disponibilidad en tiempo real.', true);
      }
    }
  }

  /**
   * Sesión real del sistema: app.js la publica en window.sesionActual al iniciar sesión
   * y la limpia al cerrar sesión. No se consulta localStorage porque ni el login ni el
   * logout escriben ahí.
   */
  function haySesionActiva() {
    const sesion = window.sesionActual;
    return Boolean(sesion && sesion.rol);
  }

  function manejarAccionReservar(tipo) {
    const data = datosDisponibilidad ? datosDisponibilidad[tipo] : null;

    if (data) {
      const disponibles = Math.max(0, Number(data.disponibles) || 0);
      if (disponibles === 0) return;
    }

    // Regla CA-06: sin sesión, "Reservar espacio" lleva a Login y retorna directo a reservas tras autenticar
    if (!haySesionActiva()) {
      limpiarHashDisponibilidad();
      window.tipoReservaPreseleccionado = tipo === 'motos' ? 'moto' : 'auto';
      window.redirigirTrasLogin = 'conductor-reservas';
      if (typeof window.mostrarPantalla === 'function') {
        window.mostrarPantalla('login');
      }
      return;
    }

    if (window.sesionActual && window.sesionActual.rol === 'CONDUCTOR') {
      limpiarHashDisponibilidad();
      window.tipoReservaPreseleccionado = tipo === 'motos' ? 'moto' : 'auto';
      if (typeof window.mostrarPantalla === 'function') {
        window.mostrarPantalla('conductor-reservas');
      }
      return;
    }

    if (typeof window.mostrarToast === 'function') {
      window.mostrarToast('Las reservas web están destinadas a cuentas de Conductor.', true);
    }
  }

  function iniciarPolling() {
    cargarDisponibilidadPublica();
    if (!pollingInterval) {
      // CA-04: Polling cada 30 segundos
      pollingInterval = setInterval(cargarDisponibilidadPublica, 30000);
    }
  }

  function detenerPolling() {
    if (pollingInterval) {
      clearInterval(pollingInterval);
      pollingInterval = null;
    }
  }

  function inicializarEventos() {
    if (btnReservarAutos) {
      btnReservarAutos.addEventListener('click', () => manejarAccionReservar('autos'));
    }
    if (btnReservarMotos) {
      btnReservarMotos.addEventListener('click', () => manejarAccionReservar('motos'));
    }

    if (btnHeaderLogin) {
      btnHeaderLogin.addEventListener('click', () => {
        window.location.hash = '#login';
        if (typeof window.mostrarPantalla === 'function') {
          window.mostrarPantalla('login');
        }
      });
    }

    if (btnVolverDisponibilidad) {
      btnVolverDisponibilidad.addEventListener('click', () => {
        limpiarHashDisponibilidad();
        if (typeof window.mostrarPantalla === 'function') {
          window.mostrarPantalla(haySesionActiva() ? 'dashboard' : 'login');
        }
      });
    }

    const TEXTOS_LEGALES = {
      terminos: {
        titulo: 'Términos y Condiciones — Cochera SP (Ley N.° 29461)',
        html: `
          <p><strong>1. Titular del servicio y horario:</strong> FLORES LEONARDO ALBERTH JAIR (Cochera SP, RUC 10607991664), ubicado en Av. América Sur 3145, Urb. Monserrate, Trujillo, La Libertad. Atención continua las 24 horas de lunes a domingo; todas las permanencias se computan por hora o fracción conforme a la tarifa exhibida al ingreso.</p>
          <p><strong>2. Tarifas y comprobantes SUNAT:</strong> Todos los precios incluyen tributos de ley (PEN S/) y se informan antes del ingreso. En ingresos presenciales sin reserva, se otorga una tolerancia de cortesía de hasta 5 minutos ante desistimiento inmediato o error de registro en garita (no aplica a reservas web confirmadas). Por cada servicio se emite constancia de ingreso y salida; conforme a la R.S. N.° 007-99/SUNAT y régimen Nuevo RUS, se emite boleta de venta física de manera obligatoria en operaciones mayores a S/ 5.00 y a solicitud del consumidor en montos menores.</p>
          <p><strong>3. Reserva web y vigencia:</strong> El conductor puede reservar pagando por adelantado el equivalente a 1 hora de tarifa vigente (mínimo S/ 3.00 tarjeta / S/ 6.00 Yape). La reserva tiene 30 minutos de vigencia; al ingresar dentro del plazo, el adelanto se descuenta íntegramente del total calculado al registrar la salida.</p>
          <p><strong>4. Responsabilidad y custodia (Ley N.° 29461, Art. 6):</strong> Cochera SP asume responsabilidad civil por la vigilancia y seguridad del vehículo y sus autopartes durante la permanencia. Los bienes u objetos dejados dentro del vehículo solo quedan bajo custodia si son declarados expresamente al ingreso mediante el registro de observación o nota. Se prohíbe todo aviso eximente de responsabilidad.</p>
          <p><strong>5. Pérdida de constancia de ingreso:</strong> En caso de extravío del ticket o constancia, no se aplican multas ni penalidades abusivas; la entrega del vehículo procede previa verificación de identidad (DNI) y Tarjeta de Identificación Vehicular contra el registro electrónico del sistema.</p>
          <p><strong>6. Accesibilidad (Ley N.° 29973 y Norma A.120 RNE):</strong> El establecimiento cuenta con espacios reservados y señalizados para vehículos que transportan o son conducidos por personas con discapacidad.</p>
        `
      },
      privacidad: {
        titulo: 'Política de Privacidad (Ley N.° 29733)',
        html: `
          <p><strong>1. Protección de datos personales:</strong> En cumplimiento de la Ley N.° 29733 y su Reglamento (D.S. N.° 003-2013-JUS), FLORES LEONARDO ALBERTH JAIR (Cochera SP) recopila nombre, DNI, celular, correo electrónico y placa vehicular únicamente para gestionar reservas, constancias de ingreso/salida, Libro de Reclamaciones y emisión de comprobantes.</p>
          <p><strong>2. Encargados y transferencia:</strong> Cochera SP no almacena números de tarjeta ni códigos CVV; los pagos en línea son procesados por Culqi Perú como pasarela certificada y la información operativa se aloja en servidores en la nube bajo cifrado y acceso restringido.</p>
          <p><strong>3. Plazo de conservación y registro:</strong> Los datos se conservan mientras exista relación operativa o obligación legal tributaria/INDECOPI aplicable. El banco de datos personales del establecimiento se declara conforme a las disposiciones de la Autoridad Nacional de Protección de Datos Personales (MINJUSDH).</p>
          <p><strong>4. Derechos ARCO:</strong> El titular puede ejercer acceso, rectificación, cancelación u oposición escribiendo a alberthflores47@gmail.com o llamando al +51 988 940 558.</p>
        `
      },
      reembolsos: {
        titulo: 'Política de Cambios, Anulaciones y Reembolsos',
        html: `
          <p><strong>1. Anulación con reembolso:</strong> El conductor puede anular su reserva sin penalidad desde la sección Mis Reservas siempre que se encuentre vigente (dentro de los 30 minutos) y antes de registrar el ingreso en recepción.</p>
          <p><strong>2. Devolución del importe:</strong> La anulación elegible dispara el reembolso del 100% del adelanto pagado hacia el mismo medio de pago utilizado (tarjeta o Yape vía Culqi), sujeto a los plazos de acreditación de cada entidad emisora.</p>
          <p><strong>3. Reclamos y consultas:</strong> Conforme al D.S. N.° 011-2011-PCM y la Ley N.° 31435, toda hoja ingresada en nuestro Libro de Reclamaciones Virtual es respondida en un plazo máximo de 15 días hábiles improrrogables, sin impedir acudir ante el INDECOPI.</p>
        `
      }
    };

    const modalLegal = document.getElementById('modal-legal-publico');
    const modalLegalTitulo = document.getElementById('modal-legal-titulo');
    const modalLegalContenido = document.getElementById('modal-legal-contenido');
    const btnCerrarLegal = document.getElementById('btn-cerrar-modal-legal');

    document.querySelectorAll('.link-legal-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const clave = btn.getAttribute('data-legal');
        const info = TEXTOS_LEGALES[clave];
        if (!info || !modalLegal) return;
        modalLegalTitulo.textContent = info.titulo;
        modalLegalContenido.innerHTML = info.html;
        modalLegal.classList.remove('hidden');
      });
    });

    if (btnCerrarLegal && modalLegal) {
      btnCerrarLegal.addEventListener('click', () => modalLegal.classList.add('hidden'));
      modalLegal.addEventListener('click', (e) => {
        if (e.target === modalLegal) modalLegal.classList.add('hidden');
      });
    }

    const btnAbrirReclamo = document.getElementById('btn-abrir-libro-reclamaciones');
    const modalReclamo = document.getElementById('modal-libro-reclamaciones');
    const btnCerrarReclamo = document.getElementById('btn-cerrar-modal-reclamo');
    const btnCancelarReclamo = document.getElementById('btn-cancelar-reclamo');
    const formReclamo = document.getElementById('form-libro-reclamaciones');
    const boxConstancia = document.getElementById('box-constancia-reclamo');
    const btnImprimirConstancia = document.getElementById('btn-imprimir-constancia-reclamo');
    const btnNuevoReclamo = document.getElementById('btn-nuevo-reclamo');

    function setFeedbackReclamo(inputId, feedbackId, mensaje) {
      const inputEl = document.getElementById(inputId);
      const fbEl = document.getElementById(feedbackId);
      if (inputEl && inputEl.type !== 'checkbox') {
        inputEl.classList.toggle('error', Boolean(mensaje));
      }
      if (fbEl) {
        fbEl.textContent = mensaje || '';
        fbEl.classList.toggle('visible', Boolean(mensaje));
      }
    }

    function limpiarFeedbacksReclamo() {
      [
        ['rec-servicio', 'feedback-rec-servicio'],
        ['rec-nombre', 'feedback-rec-nombre'],
        ['rec-num-doc', 'feedback-rec-num-doc'],
        ['rec-telefono', 'feedback-rec-telefono'],
        ['rec-correo', 'feedback-rec-correo'],
        ['rec-monto', 'feedback-rec-monto'],
        ['rec-domicilio', 'feedback-rec-domicilio'],
        ['rec-detalle', 'feedback-rec-detalle'],
        ['rec-pedido', 'feedback-rec-pedido'],
        ['rec-nombre-apoderado', 'feedback-rec-nombre-apoderado'],
        ['rec-doc-apoderado', 'feedback-rec-doc-apoderado'],
        ['rec-acepto-privacidad', 'feedback-rec-privacidad']
      ].forEach(([inId, fbId]) => setFeedbackReclamo(inId, fbId, ''));
    }

    const chkRecMenor = document.getElementById('rec-es-menor');
    const boxRecApoderado = document.getElementById('box-rec-apoderado');
    function sincronizarBoxApoderado() {
      if (boxRecApoderado) {
        boxRecApoderado.classList.toggle('hidden', !Boolean(chkRecMenor?.checked));
      }
    }
    if (chkRecMenor) {
      chkRecMenor.addEventListener('change', sincronizarBoxApoderado);
    }

    function abrirModalReclamo() {
      if (!modalReclamo) return;
      limpiarFeedbacksReclamo();
      sincronizarBoxApoderado();
      if (formReclamo) formReclamo.classList.remove('hidden');
      if (boxConstancia) boxConstancia.classList.add('hidden');
      modalReclamo.classList.remove('hidden');
    }

    function cerrarModalReclamo() {
      if (modalReclamo) modalReclamo.classList.add('hidden');
    }

    if (btnAbrirReclamo) btnAbrirReclamo.addEventListener('click', abrirModalReclamo);
    if (btnCerrarReclamo) btnCerrarReclamo.addEventListener('click', cerrarModalReclamo);
    if (btnCancelarReclamo) btnCancelarReclamo.addEventListener('click', cerrarModalReclamo);
    if (btnImprimirConstancia) {
      btnImprimirConstancia.addEventListener('click', () => window.print());
    }
    if (btnNuevoReclamo) {
      btnNuevoReclamo.addEventListener('click', () => {
        limpiarFeedbacksReclamo();
        if (formReclamo) {
          formReclamo.reset();
          formReclamo.classList.remove('hidden');
        }
        sincronizarBoxApoderado();
        if (boxConstancia) boxConstancia.classList.add('hidden');
      });
    }

    [
      ['rec-servicio', 'feedback-rec-servicio'],
      ['rec-nombre', 'feedback-rec-nombre'],
      ['rec-num-doc', 'feedback-rec-num-doc'],
      ['rec-telefono', 'feedback-rec-telefono'],
      ['rec-correo', 'feedback-rec-correo'],
      ['rec-monto', 'feedback-rec-monto'],
      ['rec-domicilio', 'feedback-rec-domicilio'],
      ['rec-detalle', 'feedback-rec-detalle'],
      ['rec-pedido', 'feedback-rec-pedido'],
      ['rec-nombre-apoderado', 'feedback-rec-nombre-apoderado'],
      ['rec-doc-apoderado', 'feedback-rec-doc-apoderado']
    ].forEach(([inId, fbId]) => {
      document.getElementById(inId)?.addEventListener('input', () => setFeedbackReclamo(inId, fbId, ''));
    });
    document.getElementById('rec-tipo-doc')?.addEventListener('change', () => setFeedbackReclamo('rec-num-doc', 'feedback-rec-num-doc', ''));
    document.getElementById('rec-acepto-privacidad')?.addEventListener('change', () => setFeedbackReclamo('rec-acepto-privacidad', 'feedback-rec-privacidad', ''));

    if (formReclamo) {
      formReclamo.addEventListener('submit', async (e) => {
        e.preventDefault();
        limpiarFeedbacksReclamo();

        const tipo = (document.getElementById('rec-tipo')?.value || '').trim().toUpperCase();
        const tipoBien = (document.getElementById('rec-tipo-bien')?.value || 'SERVICIO').trim().toUpperCase();
        const servicio = (document.getElementById('rec-servicio')?.value || '').trim();
        const nombreConsumidor = (document.getElementById('rec-nombre')?.value || '').trim();
        const esMenorEdad = Boolean(document.getElementById('rec-es-menor')?.checked);
        const nombreApoderado = (document.getElementById('rec-nombre-apoderado')?.value || '').trim();
        const documentoApoderado = (document.getElementById('rec-doc-apoderado')?.value || '').trim().toUpperCase();
        const tipoDocumento = (document.getElementById('rec-tipo-doc')?.value || '').trim().toUpperCase();
        const numeroDocumento = (document.getElementById('rec-num-doc')?.value || '').trim().toUpperCase();
        const telefonoRaw = (document.getElementById('rec-telefono')?.value || '').trim();
        const telefono = telefonoRaw.replace(/[^\d+]/g, '');
        const correo = (document.getElementById('rec-correo')?.value || '').trim().toLowerCase();
        const montoRaw = (document.getElementById('rec-monto')?.value || '').trim();
        const domicilio = (document.getElementById('rec-domicilio')?.value || '').trim();
        const detalle = (document.getElementById('rec-detalle')?.value || '').trim();
        const pedido = (document.getElementById('rec-pedido')?.value || '').trim();
        const aceptoPrivacidad = Boolean(document.getElementById('rec-acepto-privacidad')?.checked);

        let primerError = '';
        const marcarError = (inId, fbId, msg) => {
          setFeedbackReclamo(inId, fbId, msg);
          if (!primerError) primerError = msg;
        };

        if (servicio.length < 3 || servicio.length > 100 || /[<>]/.test(servicio)) {
          marcarError('rec-servicio', 'feedback-rec-servicio', 'Indique el servicio relacionado (3 a 100 caracteres, sin símbolos < ni >).');
        }
        if (nombreConsumidor.length < 3 || nombreConsumidor.length > 120 || /[<>]/.test(nombreConsumidor)) {
          marcarError('rec-nombre', 'feedback-rec-nombre', 'Ingrese el nombre completo del consumidor (3 a 120 caracteres).');
        }
        const validarRucMod11 = (ruc) => {
          if (!/^(10|15|17|20)\d{9}$/.test(ruc)) return false;
          const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
          let suma = 0;
          for (let i = 0; i < 10; i++) suma += Number(ruc[i]) * pesos[i];
          const resto = 11 - (suma % 11);
          const digito = resto === 10 ? 0 : (resto === 11 ? 1 : resto);
          return Number(ruc[10]) === digito;
        };
        const docValido = (tipoDocumento === 'DNI' && (typeof window.esDniValido === 'function' ? window.esDniValido(numeroDocumento) : (/^\d{8}$/.test(numeroDocumento) && !/^(\d)\1{7}$/.test(numeroDocumento))))
          || (tipoDocumento === 'RUC' && validarRucMod11(numeroDocumento))
          || (tipoDocumento === 'CE' && /^[A-Z0-9]{8,12}$/.test(numeroDocumento) && !/^([A-Z0-9])\1+$/.test(numeroDocumento))
          || (tipoDocumento === 'PASAPORTE' && /^[A-Z0-9]{6,12}$/.test(numeroDocumento) && !/^([A-Z0-9])\1+$/.test(numeroDocumento));
        if (!docValido) {
          marcarError('rec-num-doc', 'feedback-rec-num-doc', 'El número de documento no corresponde al formato seleccionado.');
        }
        const digitosTel = telefono.replace(/\D/g, '');
        if (!/^\+?\d{7,15}$/.test(telefono) || /(\d)\1{5,}/.test(digitosTel) || new Set(digitosTel).size < 3) {
          marcarError('rec-telefono', 'feedback-rec-telefono', 'Ingrese un teléfono de contacto real y válido (7 a 15 dígitos).');
        }
        if (!correo || (typeof window.esCorreoValido === 'function' ? !window.esCorreoValido(correo) : (correo.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)))) {
          marcarError('rec-correo', 'feedback-rec-correo', 'Ingrese un correo electrónico real y válido (ej. nombre@gmail.com).');
        }
        if (montoRaw !== '') {
          const num = Number(montoRaw);
          if (!Number.isFinite(num) || num < 0 || num > 99999) {
            marcarError('rec-monto', 'feedback-rec-monto', 'El monto reclamado debe estar entre 0.00 y 99999.00.');
          }
        }
        const tieneTextoReal = (txt, minLetras = 3) => {
          const v = String(txt || '').trim();
          if (/(.)\1{4,}/i.test(v)) return false;
          return (v.match(/\p{L}/gu) || []).length >= minLetras;
        };
        if (domicilio.length < 5 || domicilio.length > 200 || /[<>]/.test(domicilio) || !tieneTextoReal(domicilio, 3)) {
          marcarError('rec-domicilio', 'feedback-rec-domicilio', 'Ingrese una dirección real (mínimo 5 caracteres con letras válidas).');
        }
        if (detalle.length < 10 || detalle.length > 1000 || /[<>]/.test(detalle) || !tieneTextoReal(detalle, 5)) {
          marcarError('rec-detalle', 'feedback-rec-detalle', 'Describa el detalle real del reclamo o queja (10 a 1000 caracteres sin repeticiones basura).');
        }
        if (pedido.length < 5 || pedido.length > 500 || /[<>]/.test(pedido) || !tieneTextoReal(pedido, 3)) {
          marcarError('rec-pedido', 'feedback-rec-pedido', 'Indique su solicitud o pedido concreto (5 a 500 caracteres con texto real).');
        }
        if (!aceptoPrivacidad) {
          marcarError('rec-acepto-privacidad', 'feedback-rec-privacidad', 'Debe declarar la veracidad de los datos y aceptar la Política de Privacidad.');
        }
        if (esMenorEdad) {
          if (nombreApoderado.length < 3 || nombreApoderado.length > 120 || /[<>]/.test(nombreApoderado) || !tieneTextoReal(nombreApoderado, 2)) {
            marcarError('rec-nombre-apoderado', 'feedback-rec-nombre-apoderado', 'Ingrese el nombre completo real del padre, madre o apoderado.');
          }
          const docApodOk = (typeof window.esDniValido === 'function' ? window.esDniValido(documentoApoderado) : (/^\d{8}$/.test(documentoApoderado) && !/^(\d)\1{7}$/.test(documentoApoderado)))
            || (/^[A-Z0-9]{6,12}$/.test(documentoApoderado) && !/^\d{8}$/.test(documentoApoderado) && !/^([A-Z0-9])\1+$/.test(documentoApoderado));
          if (!docApodOk) {
            marcarError('rec-doc-apoderado', 'feedback-rec-doc-apoderado', 'Ingrese un documento válido (DNI real, CE o Pasaporte) del apoderado.');
          }
        }

        if (primerError) {
          if (typeof window.mostrarToast === 'function') {
            window.mostrarToast(primerError, true);
          }
          return;
        }

        const btnEnviar = document.getElementById('btn-enviar-reclamo');
        if (btnEnviar) {
          btnEnviar.classList.add('loading');
          btnEnviar.disabled = true;
        }
        try {
          const payload = {
            tipo,
            tipoBien,
            servicio,
            nombreConsumidor,
            esMenorEdad,
            ...(esMenorEdad ? { nombreApoderado, documentoApoderado } : {}),
            tipoDocumento,
            numeroDocumento,
            telefono,
            correo,
            montoReclamado: montoRaw || null,
            domicilio,
            detalle,
            pedido,
            aceptoPrivacidad
          };

          const resp = await fetch('/api/publico/reclamos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok) {
            throw new Error(data.error || 'No se pudo registrar la hoja de reclamación.');
          }

          document.getElementById('rec-constancia-codigo').textContent = data.reclamo.codigo;
          document.getElementById('rec-constancia-nombre').textContent = data.reclamo.nombreConsumidor;
          document.getElementById('rec-constancia-fecha').textContent =
            typeof window.formatearFechaHoraPeru === 'function'
              ? window.formatearFechaHoraPeru(data.reclamo.creadoEn)
              : new Date(data.reclamo.creadoEn).toLocaleString('es-PE', { timeZone: 'America/Lima', hourCycle: 'h23' });
          const limiteEl = document.getElementById('rec-constancia-limite');
          if (limiteEl) {
            const isoLimite = data.reclamo.fechaLimiteRespuesta || '';
            limiteEl.textContent = /^\d{4}-\d{2}-\d{2}$/.test(isoLimite)
              ? isoLimite.split('-').reverse().join('/')
              : (isoLimite || '15 días hábiles');
          }

          formReclamo.classList.add('hidden');
          if (boxConstancia) boxConstancia.classList.remove('hidden');
          try {
            const listaRecs = JSON.parse(localStorage.getItem('cochera_mis_reclamos') || '[]');
            const arr = Array.isArray(listaRecs) ? listaRecs : [];
            arr.unshift({ codigo: data.reclamo.codigo, doc: numeroDocumento, vistoAtendido: false });
            localStorage.setItem('cochera_mis_reclamos', JSON.stringify(arr.slice(0, 10)));
          } catch (_) {}
          if (typeof window.mostrarToast === 'function') {
            window.mostrarToast(data.mensaje || `Reclamo ${data.reclamo.codigo} registrado.`);
          }
        } catch (err) {
          if (typeof window.mostrarToast === 'function') {
            window.mostrarToast(err.message, true);
          }
        } finally {
          if (btnEnviar) {
            btnEnviar.classList.remove('loading');
            btnEnviar.disabled = false;
          }
        }
      });
    }

    // Consulta pública de estado y respuesta del Libro de Reclamaciones (UPAO-4)
    const btnAbrirConsultaRec = document.getElementById('btn-abrir-consulta-reclamo');
    const badgeNotifRec = document.getElementById('badge-notificacion-reclamo');
    const modalConsultaRec = document.getElementById('modal-consultar-reclamo');
    const btnCerrarConsultaRec = document.getElementById('btn-cerrar-consulta-reclamo');
    const formConsultaRec = document.getElementById('form-consultar-reclamo');
    const errConsultaRec = document.getElementById('cons-rec-error');
    const boxResConsultaRec = document.getElementById('box-resultado-consulta-reclamo');

    async function verificarRespuestasReclamosGuardados() {
      let lista = [];
      try {
        lista = JSON.parse(localStorage.getItem('cochera_mis_reclamos') || '[]');
      } catch (_) { lista = []; }
      if (!Array.isArray(lista) || lista.length === 0) return;

      let nuevosAtendidos = 0;
      let ultimoAtendido = null;
      for (const item of lista.slice(0, 5)) {
        if (!item || !item.codigo || !item.doc || item.vistoAtendido) continue;
        try {
          const resp = await fetch(`/api/publico/reclamos/consultar?codigo=${encodeURIComponent(item.codigo)}&doc=${encodeURIComponent(item.doc)}`);
          if (!resp.ok) continue;
          const d = await resp.json();
          if (d?.reclamo?.estado === 'ATENDIDO') {
            nuevosAtendidos += 1;
            ultimoAtendido = d.reclamo.codigo;
          }
        } catch (_) {}
      }

      if (badgeNotifRec) {
        if (nuevosAtendidos > 0) {
          badgeNotifRec.textContent = `+${nuevosAtendidos}`;
          badgeNotifRec.classList.remove('hidden');
        } else {
          badgeNotifRec.classList.add('hidden');
        }
      }
      if (nuevosAtendidos > 0 && ultimoAtendido && typeof window.mostrarToast === 'function') {
        window.mostrarToast(`Tienes una respuesta nueva en tu reclamo ${ultimoAtendido}.`);
      }
    }

    if (btnAbrirConsultaRec && modalConsultaRec) {
      btnAbrirConsultaRec.addEventListener('click', () => {
        if (errConsultaRec) { errConsultaRec.textContent = ''; errConsultaRec.classList.add('hidden'); }
        if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
        try {
          const lista = JSON.parse(localStorage.getItem('cochera_mis_reclamos') || '[]');
          if (Array.isArray(lista) && lista.length > 0) {
            const cEl = document.getElementById('cons-rec-codigo');
            const dEl = document.getElementById('cons-rec-doc');
            if (cEl && !cEl.value) cEl.value = lista[0].codigo || '';
            if (dEl && !dEl.value) dEl.value = lista[0].doc || '';
          }
        } catch (_) {}
        modalConsultaRec.classList.remove('hidden');
      });
    }
    if (btnCerrarConsultaRec && modalConsultaRec) {
      btnCerrarConsultaRec.addEventListener('click', () => modalConsultaRec.classList.add('hidden'));
    }

    if (formConsultaRec) {
      formConsultaRec.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (errConsultaRec) { errConsultaRec.textContent = ''; errConsultaRec.classList.add('hidden'); }
        if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
        const codigo = (document.getElementById('cons-rec-codigo')?.value || '').trim().toUpperCase();
        const doc = (document.getElementById('cons-rec-doc')?.value || '').trim().toUpperCase();
        const btn = document.getElementById('btn-buscar-consulta-reclamo');

        if (!/^LR-\d{4}-\d{4,}$/.test(codigo) || !doc) {
          if (errConsultaRec) {
            errConsultaRec.textContent = 'Ingrese el código (ej. LR-2026-0001) y su número de documento.';
            errConsultaRec.classList.remove('hidden');
          }
          return;
        }
        if (btn) { btn.disabled = true; btn.classList.add('loading'); }
        try {
          const resp = await fetch(`/api/publico/reclamos/consultar?codigo=${encodeURIComponent(codigo)}&doc=${encodeURIComponent(doc)}`);
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok) throw new Error(data.error || 'No se encontró la hoja de reclamación.');

          const rec = data.reclamo;
          const elCod = document.getElementById('res-cons-codigo');
          const elEst = document.getElementById('res-cons-estado');
          const elFec = document.getElementById('res-cons-fechas');
          const elResp = document.getElementById('res-cons-respuesta');
          const elRespBox = document.getElementById('res-cons-respuesta-box');

          if (elCod) elCod.textContent = rec.codigo;
          if (elEst) {
            elEst.textContent = rec.estado;
            elEst.className = `badge ${rec.estado === 'ATENDIDO' ? 'badge-success' : 'badge-warning'}`;
          }
          if (elFec) {
            const lim = /^\d{4}-\d{2}-\d{2}$/.test(rec.fechaLimiteRespuesta || '')
              ? rec.fechaLimiteRespuesta.split('-').reverse().join('/')
              : (rec.fechaLimiteRespuesta || '15 días hábiles');
            elFec.textContent = rec.estado === 'ATENDIDO'
              ? `Atendido · Fecha límite legal: ${lim}`
              : `Fecha límite legal: ${lim} (${typeof rec.diasHabilesRestantes === 'number' ? `${rec.diasHabilesRestantes} días hábiles restantes` : '15 días hábiles'})`;
          }
          if (elResp && elRespBox) {
            if (rec.estado === 'ATENDIDO') {
              elRespBox.style.background = '#ECFDF5';
              elRespBox.style.borderColor = '#A7F3D0';
              elRespBox.style.color = '#065F46';
              elResp.textContent = rec.respuestaProveedor || 'Reclamo atendido por el proveedor.';
            } else {
              elRespBox.style.background = '#FFFBEB';
              elRespBox.style.borderColor = '#FDE68A';
              elRespBox.style.color = '#92400E';
              elResp.textContent = 'Su solicitud sigue en evaluación dentro del plazo legal de 15 días hábiles.';
            }
          }
          if (boxResConsultaRec) boxResConsultaRec.classList.remove('hidden');

          if (rec.estado === 'ATENDIDO') {
            try {
              const lista = JSON.parse(localStorage.getItem('cochera_mis_reclamos') || '[]');
              if (Array.isArray(lista)) {
                const actualizada = lista.map((it) => (it && it.codigo === rec.codigo ? { ...it, vistoAtendido: true } : it));
                localStorage.setItem('cochera_mis_reclamos', JSON.stringify(actualizada));
                verificarRespuestasReclamosGuardados();
              }
            } catch (_) {}
          }
        } catch (err) {
          if (errConsultaRec) {
            errConsultaRec.textContent = err.message;
            errConsultaRec.classList.remove('hidden');
          }
        } finally {
          if (btn) { btn.disabled = false; btn.classList.remove('loading'); }
        }
      });
    }

    verificarRespuestasReclamosGuardados();
  }

  // Exponer API del módulo para integración con el ciclo de vida de la aplicación
  window.disponibilidadModulo = {
    iniciar: () => {
      iniciarPolling();
      const autenticado = haySesionActiva();
      const viewDisp = document.getElementById('view-disponibilidad');
      const enModoPanel = Boolean(viewDisp && viewDisp.classList.contains('modo-panel-aforo'));
      if (topBarDisponibilidad) {
        topBarDisponibilidad.classList.toggle('hidden', !autenticado || !enModoPanel);
      }
      if (btnHeaderLogin) {
        btnHeaderLogin.classList.toggle('hidden', autenticado);
      }
    },
    detener: () => {
      detenerPolling();
      if (btnHeaderLogin) {
        btnHeaderLogin.classList.add('hidden');
      }
    },
    recargar: cargarDisponibilidadPublica
  };

  document.addEventListener('DOMContentLoaded', inicializarEventos);
})();
