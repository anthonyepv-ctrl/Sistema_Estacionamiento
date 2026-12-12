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
        const discLibres = Number(data.discapacidad.disponibles) || 0;
        const discCapacidad = Number(data.discapacidad.capacidad) || 0;
        dispDiscEl.textContent = discLibres === 0 && discCapacidad > 0
          ? `0 / ${discCapacidad}`
          : `${discLibres} libre(s)`;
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
          <p><strong>2. Tarifas y comprobantes SUNAT:</strong> Todos los precios incluyen tributos de ley (PEN S/) y se informan antes del ingreso. En ingresos presenciales sin reserva, se otorga una tolerancia de cortesía de hasta 5 minutos ante desistimiento inmediato o error de registro en garita (no aplica a reservas web confirmadas). Por cada servicio se emite constancia de ingreso y salida; conforme a la R.S. N.° 007-99/SUNAT y régimen Nuevo RUS, se emite boleta de venta física de manera obligatoria desde S/ 5.00 y a solicitud del consumidor en montos menores a S/ 5.00.</p>
          <p><strong>3. Reserva web y vigencia:</strong> El conductor puede reservar pagando por adelantado el equivalente a 1 hora de tarifa vigente (límite operativo de la pasarela Culqi: tarjeta desde S/ 3.00, Yape desde S/ 6.00). La reserva tiene 30 minutos de vigencia; al ingresar dentro del plazo, el adelanto se descuenta íntegramente del total calculado al registrar la salida.</p>
          <p><strong>4. Responsabilidad y custodia (Ley N.° 29461, Art. 6):</strong> Cochera SP asume responsabilidad civil por la vigilancia y seguridad del vehículo y sus autopartes durante la permanencia. Los bienes u objetos dejados dentro del vehículo solo quedan bajo custodia si son declarados expresamente al ingreso mediante el registro de observación o nota. Se prohíbe todo aviso eximente de responsabilidad.</p>
          <p><strong>5. Pérdida de constancia de ingreso:</strong> En caso de extravío del ticket o constancia, no se aplican multas ni penalidades abusivas; la entrega del vehículo procede previa verificación de identidad (DNI, Carné de Extranjería o Pasaporte) y Tarjeta de Identificación Vehicular contra el registro electrónico del sistema.</p>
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

    const ayudaRecNumDoc = document.getElementById('ayuda-rec-num-doc');
    const REGEX_NOMBRE_RECLAMO = /^[\p{L}\s.'’&-]+$/u;
    const REGEX_DOMICILIO_RECLAMO = /^[\p{L}\p{N}\s.,#°/-]+$/u;
    const REGEX_SERVICIO_RECLAMO = /^[\p{L}\p{N}\s.,#°()/-]+$/u;

    function esNombreReclamoValido(valor) {
      const limpio = String(valor || '').trim();
      if (limpio.length < 3 || limpio.length > 120) return false;
      if (/[<>]/.test(limpio) || /\d/.test(limpio)) return false;
      if (!REGEX_NOMBRE_RECLAMO.test(limpio)) return false;
      if (/(.)\1{4,}/i.test(limpio)) return false;
      return (limpio.match(/\p{L}/gu) || []).length >= 2;
    }

    function esDomicilioReclamoValido(valor) {
      const limpio = String(valor || '').trim();
      if (limpio.length < 5 || limpio.length > 200) return false;
      if (/[<>]/.test(limpio) || !REGEX_DOMICILIO_RECLAMO.test(limpio)) return false;
      if (/(.)\1{4,}/i.test(limpio)) return false;
      return (limpio.match(/\p{L}/gu) || []).length >= 3;
    }

    function esServicioReclamoValido(valor) {
      const limpio = String(valor || '').trim();
      if (limpio.length < 3 || limpio.length > 100) return false;
      if (/[<>]/.test(limpio) || !REGEX_SERVICIO_RECLAMO.test(limpio)) return false;
      if (/(.)\1{4,}/i.test(limpio)) return false;
      return (limpio.match(/\p{L}/gu) || []).length >= 2;
    }

    function esDocumentoReclamoValido(tipo, doc) {
      const tipoNorm = String(tipo || '').trim().toUpperCase();
      const valor = String(doc || '').trim().toUpperCase();
      if (!valor) return false;
      if (tipoNorm === 'DNI') return typeof window.esDniValido === 'function' ? window.esDniValido(valor) : /^\d{8}$/.test(valor);
      if (tipoNorm === 'RUC') return typeof window.esRucValido === 'function' ? window.esRucValido(valor) : /^(10|15|17|20)\d{9}$/.test(valor);
      if (tipoNorm === 'CE') return /^[A-Z0-9]{8,12}$/.test(valor) && !/^([A-Z0-9])\1+$/.test(valor);
      if (tipoNorm === 'PASAPORTE') return /^[A-Z0-9]{6,12}$/.test(valor) && !/^([A-Z0-9])\1+$/.test(valor);
      return false;
    }

    function esDocumentoApoderadoReclamoValido(doc) {
      const valor = String(doc || '').trim().toUpperCase();
      if (!valor) return false;
      if (typeof window.esRucValido === 'function' && window.esRucValido(valor)) return false;
      const esDni = typeof window.esDniValido === 'function' ? window.esDniValido(valor) : /^\d{8}$/.test(valor);
      return esDni
        || (/^[A-Z0-9]{8,12}$/.test(valor) && !/^([A-Z0-9])\1+$/.test(valor))
        || (/^[A-Z0-9]{6,12}$/.test(valor) && !/^([A-Z0-9])\1+$/.test(valor));
    }

    function sincronizarFormatoDocumento() {
      const tipo = document.getElementById('rec-tipo-doc')?.value || 'DNI';
      const input = document.getElementById('rec-num-doc');
      if (!input) return;
      if (tipo === 'DNI') {
        input.maxLength = 8;
        input.placeholder = '8 dígitos (ej. 72481593)';
        input.inputMode = 'numeric';
        input.value = input.value.replace(/\D/g, '').slice(0, 8);
        if (ayudaRecNumDoc) ayudaRecNumDoc.textContent = 'DNI: exactamente 8 dígitos, no secuenciales ni repetidos.';
      } else if (tipo === 'RUC') {
        input.maxLength = 11;
        input.placeholder = '11 dígitos (ej. 10607991664)';
        input.inputMode = 'numeric';
        input.value = input.value.replace(/\D/g, '').slice(0, 11);
        if (ayudaRecNumDoc) ayudaRecNumDoc.textContent = 'RUC: exactamente 11 dígitos, empieza con 10, 15, 17 o 20.';
      } else if (tipo === 'CE') {
        input.maxLength = 12;
        input.placeholder = '8 a 12 letras y números';
        input.inputMode = 'text';
        input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
        if (ayudaRecNumDoc) ayudaRecNumDoc.textContent = 'CE: de 8 a 12 caracteres alfanuméricos, sin espacios.';
      } else {
        input.maxLength = 12;
        input.placeholder = '6 a 12 letras y números';
        input.inputMode = 'text';
        input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
        if (ayudaRecNumDoc) ayudaRecNumDoc.textContent = 'Pasaporte: de 6 a 12 caracteres alfanuméricos, sin espacios.';
      }
    }

    function prefillDatosSesionEnReclamo() {
      if (!window.sesionActual) return;
      const nombreEl = document.getElementById('rec-nombre');
      const docEl = document.getElementById('rec-num-doc');
      const tipoEl = document.getElementById('rec-tipo-doc');
      const telEl = document.getElementById('rec-telefono');
      const correoEl = document.getElementById('rec-correo');
      if (nombreEl && !nombreEl.value.trim() && window.sesionActual.nombre) {
        nombreEl.value = window.sesionActual.nombre;
      }
      if (docEl && !docEl.value.trim() && window.sesionActual.dni) {
        const doc = String(window.sesionActual.dni).trim().toUpperCase();
        if (tipoEl) {
          if (/^\d{8}$/.test(doc)) tipoEl.value = 'DNI';
          else if (/^\d{9,12}$/.test(doc)) tipoEl.value = 'CE';
          else tipoEl.value = 'PASAPORTE';
        }
        docEl.value = doc;
      }
      if (telEl && !telEl.value.trim() && window.sesionActual.celular) {
        telEl.value = window.sesionActual.celular;
      }
      if (correoEl && !correoEl.value.trim() && window.sesionActual.correo) {
        correoEl.value = window.sesionActual.correo;
      }
      sincronizarFormatoDocumento();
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
      sincronizarFormatoDocumento();
      prefillDatosSesionEnReclamo();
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
        sincronizarFormatoDocumento();
        prefillDatosSesionEnReclamo();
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
    document.getElementById('rec-tipo-doc')?.addEventListener('change', () => {
      setFeedbackReclamo('rec-num-doc', 'feedback-rec-num-doc', '');
      sincronizarFormatoDocumento();
    });
    document.getElementById('rec-num-doc')?.addEventListener('input', () => {
      const tipo = document.getElementById('rec-tipo-doc')?.value || 'DNI';
      const input = document.getElementById('rec-num-doc');
      if (!input) return;
      if (tipo === 'DNI' || tipo === 'RUC') {
        input.value = input.value.replace(/\D/g, '').slice(0, tipo === 'DNI' ? 8 : 11);
      } else {
        input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
      }
    });
    document.getElementById('rec-telefono')?.addEventListener('input', () => {
      const input = document.getElementById('rec-telefono');
      if (input) input.value = input.value.replace(/\D/g, '').slice(0, 9);
    });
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

        if (!esServicioReclamoValido(servicio)) {
          marcarError('rec-servicio', 'feedback-rec-servicio', 'Indique el servicio relacionado (3 a 100 caracteres, con texto real; ej. Reserva web o Estacionamiento).');
        }
        if (!esNombreReclamoValido(nombreConsumidor)) {
          marcarError('rec-nombre', 'feedback-rec-nombre', 'Ingrese el nombre completo del consumidor (3 a 120 caracteres, solo letras y espacios, sin números).');
        }
        if (!esDocumentoReclamoValido(tipoDocumento, numeroDocumento)) {
          const mensajesDocumento = {
            DNI: 'DNI inválido: debe tener exactamente 8 dígitos, no secuenciales ni repetidos.',
            RUC: 'RUC inválido: debe tener exactamente 11 dígitos, empezar con 10, 15, 17 o 20 y tener dígito verificador válido.',
            CE: 'CE inválido: debe tener de 8 a 12 caracteres alfanuméricos, sin espacios.',
            PASAPORTE: 'Pasaporte inválido: debe tener de 6 a 12 caracteres alfanuméricos, sin espacios.'
          };
          marcarError('rec-num-doc', 'feedback-rec-num-doc', mensajesDocumento[tipoDocumento] || 'El número de documento no corresponde al formato seleccionado.');
        }
        const telefonoValido = typeof window.esCelularValido === 'function'
          ? window.esCelularValido(telefono)
          : (/^9\d{8}$/.test(telefono) && !/(\d)\1{5,}/.test(telefono) && new Set(telefono).size >= 3);
        if (!telefonoValido) {
          marcarError('rec-telefono', 'feedback-rec-telefono', 'Ingrese un celular peruano válido: exactamente 9 dígitos y debe empezar con 9.');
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
        if (!esDomicilioReclamoValido(domicilio)) {
          marcarError('rec-domicilio', 'feedback-rec-domicilio', 'Ingrese un domicilio válido (5 a 200 caracteres, con letras; puede incluir números, comas, puntos, # y guiones).');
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
          if (!esNombreReclamoValido(nombreApoderado)) {
            marcarError('rec-nombre-apoderado', 'feedback-rec-nombre-apoderado', 'Ingrese el nombre completo del padre, madre o apoderado (solo letras, sin números).');
          }
          if (!esDocumentoApoderadoReclamoValido(documentoApoderado)) {
            marcarError('rec-doc-apoderado', 'feedback-rec-doc-apoderado', 'Ingrese un documento válido del apoderado: DNI de 8 dígitos, CE de 8 a 12 caracteres o pasaporte de 6 a 12 caracteres.');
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
            const arr = (Array.isArray(listaRecs) ? listaRecs : []).filter((it) => it && it.codigo !== data.reclamo.codigo);
            arr.unshift({
              codigo: data.reclamo.codigo,
              estado: 'PENDIENTE',
              respuesta: null,
              vistoAtendido: false
            });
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
    const boxMisReclamos = document.getElementById('box-mis-reclamos');
    const listaMisReclamosEl = document.getElementById('lista-mis-reclamos');
    const listaMisReclamosPanel = document.getElementById('lista-mis-reclamos-panel');
    const boxSinReclamosPanel = document.getElementById('box-sin-reclamos-panel');
    const bannerRespuesta = document.getElementById('banner-respuesta-reclamo');
    const bannerRespuestaTexto = document.getElementById('banner-respuesta-texto');
    const bannerRespuestaDashboard = document.getElementById('banner-respuesta-reclamo-dashboard');
    const bannerRespuestaDashboardTexto = document.getElementById('banner-respuesta-reclamo-dashboard-texto');
    const bannerRespuestaPanel = document.getElementById('banner-respuesta-reclamo-panel');
    const bannerRespuestaPanelTexto = document.getElementById('banner-respuesta-reclamo-panel-texto');
    const btnVerRespuestaReclamo = document.getElementById('btn-ver-respuesta-reclamo');
    const btnVerRespuestaDashboard = document.getElementById('btn-ver-respuesta-reclamo-dashboard');
    const btnVerRespuestaPanel = document.getElementById('btn-ver-respuesta-reclamo-panel');
    const badgeCardReclamos = document.getElementById('badge-card-reclamos');
    const badgeSidebarReclamos = document.getElementById('badge-sidebar-reclamos');
    const btnVerReclamoRegistrado = document.getElementById('btn-ver-reclamo-registrado');
    const boxEditarReclamo = document.getElementById('box-editar-reclamo');
    const btnEditarReclamo = document.getElementById('btn-editar-reclamo');
    const btnEliminarReclamo = document.getElementById('btn-eliminar-reclamo');
    const btnQuitarReclamoLista = document.getElementById('btn-quitar-reclamo-lista');
    const btnGuardarEdicionReclamo = document.getElementById('btn-guardar-edicion-reclamo');
    const btnCancelarEdicionReclamo = document.getElementById('btn-cancelar-edicion-reclamo');
    const errEdicionReclamo = document.getElementById('edit-rec-error');

    const REGEX_CODIGO_RECLAMO = /^LR-\d{4}-\d{4,}$/;
    const REGEX_DOCUMENTO_RECLAMO = /^(?:\d{8}|\d{11}|[A-Z0-9]{6,12})$/;
    let reclamoConsultado = null;
    let reclamoConsultadoEsCuenta = false;
    let sincronizandoReclamos = false;

    function escaparTexto(valor) {
      return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function leerListaReclamos() {
      try {
        const lista = JSON.parse(localStorage.getItem('cochera_mis_reclamos') || '[]');
        const items = (Array.isArray(lista) ? lista : [])
          .filter((it) => it && typeof it.codigo === 'string' && it.codigo.trim())
          // El documento nunca debe persistir en el navegador: es el dato privado
          // que permitía abrir la hoja desde un dispositivo compartido.
          .map(({ doc, ...resto }) => resto);
        return items;
      } catch (_) {
        return [];
      }
    }

    function guardarListaReclamos(lista) {
      try {
        const limpia = (Array.isArray(lista) ? lista : [])
          .map(({ doc, ...resto }) => resto)
          .slice(0, 10);
        localStorage.setItem('cochera_mis_reclamos', JSON.stringify(limpia));
      } catch (_) {}
    }

    // Elimina documentos que hayan quedado guardados por versiones anteriores.
    function depurarDocumentosGuardados() {
      try {
        const crudo = localStorage.getItem('cochera_mis_reclamos');
        if (!crudo) return;
        const lista = JSON.parse(crudo);
        if (!Array.isArray(lista)) {
          localStorage.removeItem('cochera_mis_reclamos');
          return;
        }
        if (lista.some((it) => it && Object.prototype.hasOwnProperty.call(it, 'doc'))) {
          guardarListaReclamos(lista);
        }
      } catch (_) {
        try { localStorage.removeItem('cochera_mis_reclamos'); } catch (_e) {}
      }
    }

    function actualizarItemReclamo(codigo, cambios) {
      const lista = leerListaReclamos();
      const actualizada = lista.map((it) => (it.codigo === codigo ? { ...it, ...cambios } : it));
      guardarListaReclamos(actualizada);
      return actualizada;
    }

    function quitarReclamoDeLista(codigo) {
      const lista = leerListaReclamos().filter((it) => it.codigo !== codigo);
      guardarListaReclamos(lista);
      renderizarListaMisReclamos();
      actualizarBannerRespuestas();
    }

    function marcarReclamoVisto(codigo) {
      actualizarItemReclamo(codigo, { vistoAtendido: true });
      actualizarBannerRespuestas();
    }

    function contarReclamosNoVistos(lista = leerListaReclamos()) {
      return lista.filter((it) => it && it.estado === 'ATENDIDO' && !it.vistoAtendido).length;
    }

    function actualizarBadgesReclamos(cantidad = contarReclamosNoVistos()) {
      [badgeNotifRec, badgeCardReclamos, badgeSidebarReclamos].forEach((el) => {
        if (!el) return;
        if (cantidad > 0) {
          el.textContent = `+${cantidad}`;
          el.classList.remove('hidden');
        } else {
          el.classList.add('hidden');
        }
      });
    }

    function renderizarListaEn(contenedor, lista) {
      if (!contenedor) return;
      contenedor.innerHTML = lista.map((it) => {
        const atendido = it.estado === 'ATENDIDO';
        const badge = atendido
          ? '<span class="badge badge-success" style="font-size:10px;">ATENDIDO</span>'
          : '<span class="badge badge-warning" style="font-size:10px;">PENDIENTE</span>';
        const origen = it.origen === 'servidor'
          ? '<span class="badge badge-secondary" style="font-size:10px;">MI CUENTA</span>'
          : '';
        const resumen = atendido && it.respuesta
          ? `<div style="margin-top:4px; font-size:12px; color:#047857;"><strong>Respuesta:</strong> ${escaparTexto(String(it.respuesta).slice(0, 120))}${String(it.respuesta).length > 120 ? '…' : ''}</div>`
          : '';
        return `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:8px; padding:8px 10px;">
            <div style="min-width: 0;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <strong class="mono" style="font-size:13px;">${escaparTexto(it.codigo)}</strong>
                ${badge}
                ${origen}
                ${!it.vistoAtendido && atendido ? '<span class="badge badge-danger" style="font-size:10px;">NUEVO</span>' : ''}
              </div>
              ${resumen}
            </div>
            <button type="button" class="btn btn-primary btn-sm btn-ver-reclamo-guardado" data-codigo="${escaparTexto(it.codigo)}" data-origen="${it.origen === 'servidor' ? 'servidor' : 'local'}">${atendido ? 'Ver respuesta' : 'Ver estado'}</button>
          </div>
        `;
      }).join('');

      contenedor.querySelectorAll('.btn-ver-reclamo-guardado').forEach((btn) => {
        btn.addEventListener('click', () => {
          const codigo = btn.getAttribute('data-codigo') || '';
          const esCuenta = btn.getAttribute('data-origen') === 'servidor';
          const cEl = document.getElementById('cons-rec-codigo');
          const dEl = document.getElementById('cons-rec-doc');
          if (cEl) cEl.value = codigo;
          // Nunca se rellena el documento: debe escribirlo el consumidor.
          if (dEl) dEl.value = '';
          abrirModalConsultaReclamo({ conservarCampos: true });
          if (esCuenta) {
            cargarReclamoDeCuenta(codigo);
          } else if (dEl) {
            dEl.focus();
          }
        });
      });
    }

    function renderizarListaMisReclamos() {
      const lista = leerListaReclamos();
      if (lista.length === 0) {
        if (boxMisReclamos) boxMisReclamos.classList.add('hidden');
        if (listaMisReclamosEl) listaMisReclamosEl.innerHTML = '';
        if (listaMisReclamosPanel) listaMisReclamosPanel.innerHTML = '';
        if (boxSinReclamosPanel) boxSinReclamosPanel.classList.remove('hidden');
        return;
      }
      if (boxMisReclamos) boxMisReclamos.classList.remove('hidden');
      if (boxSinReclamosPanel) boxSinReclamosPanel.classList.add('hidden');
      renderizarListaEn(listaMisReclamosEl, lista);
      renderizarListaEn(listaMisReclamosPanel, lista);
    }

    function actualizarBannerRespuestas() {
      const rol = String(window.sesionActual?.rol || '').toUpperCase();
      const rolPermitido = !rol || rol === 'DUENO' || rol === 'DUEÑO' || rol === 'CONDUCTOR';
      if (!rolPermitido) {
        [bannerRespuesta, bannerRespuestaDashboard, bannerRespuestaPanel].forEach((box) => {
          if (box) box.classList.add('hidden');
        });
        actualizarBadgesReclamos(0);
        return;
      }
      const lista = leerListaReclamos();
      const pendiente = lista.find((it) => it && it.estado === 'ATENDIDO' && !it.vistoAtendido);
      const banners = [
        [bannerRespuesta, bannerRespuestaTexto],
        [bannerRespuestaDashboard, bannerRespuestaDashboardTexto],
        [bannerRespuestaPanel, bannerRespuestaPanelTexto]
      ];

      if (!pendiente) {
        banners.forEach(([box]) => { if (box) box.classList.add('hidden'); });
        actualizarBadgesReclamos(0);
        return;
      }

      const respuesta = String(pendiente.respuesta || '');
      const texto = respuesta
        ? `Reclamo ${pendiente.codigo}: “${respuesta.slice(0, 140)}${respuesta.length > 140 ? '…' : ''}”`
        : `El reclamo ${pendiente.codigo} ya tiene respuesta de Cochera SP.`;
      banners.forEach(([box, textoEl]) => {
        if (!box) return;
        box.classList.remove('hidden');
        if (textoEl) textoEl.textContent = texto;
      });
      actualizarBadgesReclamos(contarReclamosNoVistos(lista));
    }

    function abrirRespuestaPendiente() {
      const pendiente = leerListaReclamos().find((it) => it && it.estado === 'ATENDIDO' && !it.vistoAtendido);
      if (!pendiente) {
        abrirModalConsultaReclamo();
        return;
      }
      const cEl = document.getElementById('cons-rec-codigo');
      const dEl = document.getElementById('cons-rec-doc');
      if (cEl) cEl.value = pendiente.codigo;
      if (dEl) dEl.value = '';
      abrirModalConsultaReclamo({ conservarCampos: true });
      if (pendiente.origen === 'servidor') {
        cargarReclamoDeCuenta(pendiente.codigo);
      } else if (dEl) {
        dEl.focus();
      }
    }

    async function sincronizarReclamosServidor() {
      if (sincronizandoReclamos || !window.sesionActual || !window.sesionActual.rol) {
        actualizarBannerRespuestas();
        return;
      }
      const rol = String(window.sesionActual.rol).toUpperCase();
      // Recepción no participa del Libro de Reclamaciones: no sincroniza ni
      // muestra notificaciones de hojas.
      if (rol !== 'DUENO' && rol !== 'DUEÑO' && rol !== 'CONDUCTOR') {
        actualizarBannerRespuestas();
        return;
      }

      sincronizandoReclamos = true;
      try {
        const data = await window.pedirApi('/api/mis-reclamos');
        const remotos = Array.isArray(data?.reclamos) ? data.reclamos : [];
        const lista = leerListaReclamos();
        const porCodigo = new Map(lista.map((it) => [it.codigo, it]));

        for (const rec of remotos) {
          const existente = porCodigo.get(rec.codigo);
          porCodigo.set(rec.codigo, {
            codigo: rec.codigo,
            estado: rec.estado,
            respuesta: rec.respuestaProveedor || null,
            vistoAtendido: existente ? Boolean(existente.vistoAtendido) : false,
            origen: 'servidor'
          });
        }

        const fusionada = Array.from(porCodigo.values())
          .sort((a, b) => String(b.codigo).localeCompare(String(a.codigo)));
        guardarListaReclamos(fusionada);
      } catch (_) {
      } finally {
        sincronizandoReclamos = false;
      }

      actualizarBannerRespuestas();
      renderizarListaMisReclamos();
      avisarRespuestaNueva();
    }

    function avisarRespuestaNueva(lista = leerListaReclamos()) {
      const pendiente = lista.find((it) => it && it.estado === 'ATENDIDO' && !it.vistoAtendido);
      if (!pendiente || typeof window.mostrarToast !== 'function') return;
      try {
        const clave = `cochera_toast_reclamo_${pendiente.codigo}`;
        if (sessionStorage.getItem(clave)) return;
        sessionStorage.setItem(clave, '1');
        const respuesta = String(pendiente.respuesta || '').trim();
        window.mostrarToast(respuesta
          ? `Respuesta de Cochera SP: ${respuesta.slice(0, 180)}${respuesta.length > 180 ? '…' : ''}`
          : `Tienes una respuesta nueva en tu reclamo ${pendiente.codigo}.`);
      } catch (_) {}
    }

    async function verificarRespuestasReclamosGuardados() {
      // Solo se sincronizan las hojas de la cuenta autenticada. Las hojas
      // anónimas guardadas en el dispositivo ya no incluyen el documento, así
      // que se consultan manualmente ingresándolo cuando el consumidor lo desee.
      await sincronizarReclamosServidor();
    }

    function validarCamposConsulta(codigo, doc) {
      let valido = true;
      const fbCodigo = document.getElementById('cons-rec-error-codigo');
      const fbDoc = document.getElementById('cons-rec-error-doc');
      if (fbCodigo) {
        fbCodigo.textContent = '';
        fbCodigo.classList.remove('visible');
      }
      if (fbDoc) {
        fbDoc.textContent = '';
        fbDoc.classList.remove('visible');
      }
      if (!REGEX_CODIGO_RECLAMO.test(codigo)) {
        valido = false;
        if (fbCodigo) {
          fbCodigo.textContent = 'Formato: LR-2026-0001 (solo letras, números y guiones).';
          fbCodigo.classList.add('visible');
        }
      }
      if (!REGEX_DOCUMENTO_RECLAMO.test(doc)) {
        valido = false;
        if (fbDoc) {
          fbDoc.textContent = 'Use DNI de 8 dígitos, RUC de 11, CE de 8 a 12 o pasaporte de 6 a 12 caracteres. No se aceptan montos, espacios ni símbolos.';
          fbDoc.classList.add('visible');
        }
      }
      return valido;
    }

    function mostrarErrorConsulta(mensaje) {
      if (!errConsultaRec) return;
      errConsultaRec.textContent = mensaje || '';
      errConsultaRec.classList.toggle('hidden', !mensaje);
    }

    function pintarReclamoPublico(rec, esCuenta = false) {
      reclamoConsultado = rec;
      reclamoConsultadoEsCuenta = Boolean(esCuenta);
      const elCod = document.getElementById('res-cons-codigo');
      const elEst = document.getElementById('res-cons-estado');
      const elFec = document.getElementById('res-cons-fechas');
      const elResp = document.getElementById('res-cons-respuesta');
      const elRespBox = document.getElementById('res-cons-respuesta-box');
      const elRespFecha = document.getElementById('res-cons-fecha-respuesta');
      const elDet = document.getElementById('res-cons-detalle');
      const elPed = document.getElementById('res-cons-pedido');
      const elServ = document.getElementById('res-cons-servicio');
      const nota = document.getElementById('res-cons-nota-legal');
      const atendido = rec.estado === 'ATENDIDO';

      if (elCod) elCod.textContent = rec.codigo;
      if (elEst) {
        elEst.textContent = rec.estado;
        elEst.className = `badge ${atendido ? 'badge-success' : 'badge-warning'}`;
      }
      if (elFec) {
        const lim = /^\d{4}-\d{2}-\d{2}$/.test(rec.fechaLimiteRespuesta || '')
          ? rec.fechaLimiteRespuesta.split('-').reverse().join('/')
          : (rec.fechaLimiteRespuesta || '15 días hábiles');
        elFec.textContent = atendido
          ? `Atendido · Fecha límite legal: ${lim}`
          : `Fecha límite legal: ${lim} (${typeof rec.diasHabilesRestantes === 'number' ? `${rec.diasHabilesRestantes} días hábiles restantes` : '15 días hábiles'})`;
      }
      if (elRespBox) {
        elRespBox.style.background = atendido ? '#ECFDF5' : '#FFFBEB';
        elRespBox.style.borderColor = atendido ? '#10B981' : '#FDE68A';
        elRespBox.style.color = atendido ? '#065F46' : '#92400E';
      }
      if (elResp) {
        elResp.textContent = atendido
          ? (rec.respuestaProveedor || 'El proveedor marcó el reclamo como atendido. Si no visualiza el detalle, comuníquese al correo registrado.')
          : 'Su solicitud sigue en evaluación dentro del plazo legal de 15 días hábiles.';
      }
      if (elRespFecha) {
        elRespFecha.textContent = atendido && rec.fechaRespuesta
          ? `Respondido: ${typeof window.formatearFechaHoraPeru === 'function' ? window.formatearFechaHoraPeru(rec.fechaRespuesta) : new Date(rec.fechaRespuesta).toLocaleString('es-PE', { timeZone: 'America/Lima' })}`
          : '';
      }
      if (elDet) elDet.textContent = rec.detalle || '—';
      if (elPed) elPed.textContent = rec.pedido || '—';
      if (elServ) {
        const monto = rec.montoReclamado !== null && rec.montoReclamado !== undefined
          ? ` · Monto: S/ ${Number(rec.montoReclamado).toFixed(2)}`
          : '';
        elServ.textContent = `${rec.tipo || ''} · ${rec.servicio || ''}${monto}`;
      }

      if (btnEditarReclamo) btnEditarReclamo.classList.toggle('hidden', !rec.puedeEditar);
      if (btnEliminarReclamo) btnEliminarReclamo.classList.toggle('hidden', !rec.puedeEliminar);
      if (nota) {
        nota.textContent = rec.puedeEditar
          ? 'Mientras el reclamo esté pendiente puede modificar el detalle, el pedido o eliminarlo. También puede quitarlo de esta lista sin borrar la hoja.'
          : 'La hoja ya fue atendida y forma parte del registro legal; no se puede modificar ni eliminar. Puede quitarla de esta lista local.';
      }

      if (boxResConsultaRec) boxResConsultaRec.classList.remove('hidden');
      if (boxEditarReclamo) boxEditarReclamo.classList.add('hidden');

      actualizarItemReclamo(rec.codigo, {
        estado: rec.estado,
        respuesta: rec.respuestaProveedor || null
      });
      if (atendido) marcarReclamoVisto(rec.codigo);
      renderizarListaMisReclamos();
    }

    async function cargarReclamoPublico(codigo, doc) {
      const codigoNorm = String(codigo || '').trim().toUpperCase();
      const docNorm = String(doc || '').trim().toUpperCase();
      if (!validarCamposConsulta(codigoNorm, docNorm)) {
        mostrarErrorConsulta('Revise los campos marcados antes de consultar.');
        return;
      }
      mostrarErrorConsulta('');
      const btn = document.getElementById('btn-buscar-consulta-reclamo');
      if (btn) { btn.disabled = true; btn.classList.add('loading'); }
      try {
        const resp = await fetch(`/api/publico/reclamos/consultar?codigo=${encodeURIComponent(codigoNorm)}&doc=${encodeURIComponent(docNorm)}`);
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(data.error || 'No se encontró la hoja de reclamación.');
        pintarReclamoPublico(data.reclamo, false);
      } catch (err) {
        if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
        mostrarErrorConsulta(err.message);
      } finally {
        if (btn) { btn.disabled = false; btn.classList.remove('loading'); }
      }
    }

    // Consulta autenticada: el servidor valida que la hoja pertenezca al DNI
    // de la sesión, sin necesidad de guardar ni reescribir el documento.
    async function cargarReclamoDeCuenta(codigo) {
      const codigoNorm = String(codigo || '').trim().toUpperCase();
      if (!REGEX_CODIGO_RECLAMO.test(codigoNorm)) {
        mostrarErrorConsulta('Ingrese un código de reclamo válido (ej. LR-2026-0001).');
        return;
      }
      if (!window.sesionActual || !window.sesionActual.rol) {
        if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
        mostrarErrorConsulta('Inicie sesión para consultar las hojas registradas en su cuenta.');
        return;
      }
      mostrarErrorConsulta('');
      const btn = document.getElementById('btn-buscar-consulta-reclamo');
      if (btn) { btn.disabled = true; btn.classList.add('loading'); }
      try {
        const data = await window.pedirApi(`/api/mis-reclamos/${encodeURIComponent(codigoNorm)}`);
        pintarReclamoPublico(data.reclamo, true);
      } catch (err) {
        if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
        mostrarErrorConsulta(err.message);
      } finally {
        if (btn) { btn.disabled = false; btn.classList.remove('loading'); }
      }
    }

    function abrirModalConsultaReclamo(opciones = {}) {
      if (!modalConsultaRec) return;
      mostrarErrorConsulta('');
      if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
      if (boxEditarReclamo) boxEditarReclamo.classList.add('hidden');
      reclamoConsultado = null;
      reclamoConsultadoEsCuenta = false;
      if (!opciones.conservarCampos) {
        const cEl = document.getElementById('cons-rec-codigo');
        const dEl = document.getElementById('cons-rec-doc');
        if (cEl) cEl.value = '';
        if (dEl) dEl.value = '';
      }
      renderizarListaMisReclamos();
      modalConsultaRec.classList.remove('hidden');
    }

    if (btnAbrirConsultaRec) {
      btnAbrirConsultaRec.addEventListener('click', abrirModalConsultaReclamo);
    }
    if (btnVerRespuestaReclamo) {
      btnVerRespuestaReclamo.addEventListener('click', abrirRespuestaPendiente);
    }
    if (btnVerRespuestaDashboard) {
      btnVerRespuestaDashboard.addEventListener('click', abrirRespuestaPendiente);
    }
    if (btnVerRespuestaPanel) {
      btnVerRespuestaPanel.addEventListener('click', abrirRespuestaPendiente);
    }
    const cardReclamoNuevo = document.getElementById('card-reclamo-nuevo');
    if (cardReclamoNuevo) {
      cardReclamoNuevo.addEventListener('click', abrirModalReclamo);
    }
    const cardReclamoConsultar = document.getElementById('card-reclamo-consultar');
    if (cardReclamoConsultar) {
      cardReclamoConsultar.addEventListener('click', abrirModalConsultaReclamo);
    }
    if (btnCerrarConsultaRec && modalConsultaRec) {
      btnCerrarConsultaRec.addEventListener('click', () => modalConsultaRec.classList.add('hidden'));
    }

    if (btnVerReclamoRegistrado) {
      btnVerReclamoRegistrado.addEventListener('click', () => {
        const item = leerListaReclamos()[0];
        if (!item) return;
        const cEl = document.getElementById('cons-rec-codigo');
        const dEl = document.getElementById('cons-rec-doc');
        if (cEl) cEl.value = item.codigo;
        if (dEl) dEl.value = '';
        abrirModalConsultaReclamo({ conservarCampos: true });
        if (item.origen === 'servidor') {
          cargarReclamoDeCuenta(item.codigo);
        } else if (dEl) {
          dEl.focus();
        }
      });
    }

    const inputCodigoRec = document.getElementById('cons-rec-codigo');
    const inputDocRec = document.getElementById('cons-rec-doc');
    if (inputCodigoRec) {
      inputCodigoRec.addEventListener('input', () => {
        inputCodigoRec.value = inputCodigoRec.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
      });
    }
    if (inputDocRec) {
      inputDocRec.addEventListener('input', () => {
        inputDocRec.value = inputDocRec.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
      });
    }

    if (formConsultaRec) {
      formConsultaRec.addEventListener('submit', (e) => {
        e.preventDefault();
        const codigo = (document.getElementById('cons-rec-codigo')?.value || '').trim().toUpperCase();
        const doc = (document.getElementById('cons-rec-doc')?.value || '').trim().toUpperCase();
        cargarReclamoPublico(codigo, doc);
      });
    }

    if (btnEditarReclamo) {
      btnEditarReclamo.addEventListener('click', () => {
        if (!reclamoConsultado || !boxEditarReclamo) return;
        const detEl = document.getElementById('edit-rec-detalle');
        const pedEl = document.getElementById('edit-rec-pedido');
        if (detEl) detEl.value = reclamoConsultado.detalle || '';
        if (pedEl) pedEl.value = reclamoConsultado.pedido || '';
        if (errEdicionReclamo) { errEdicionReclamo.textContent = ''; errEdicionReclamo.classList.add('hidden'); }
        boxEditarReclamo.classList.remove('hidden');
        if (detEl) detEl.focus();
      });
    }
    if (btnCancelarEdicionReclamo && boxEditarReclamo) {
      btnCancelarEdicionReclamo.addEventListener('click', () => boxEditarReclamo.classList.add('hidden'));
    }
    if (btnGuardarEdicionReclamo) {
      btnGuardarEdicionReclamo.addEventListener('click', async () => {
        if (!reclamoConsultado) return;
        const detalle = (document.getElementById('edit-rec-detalle')?.value || '').trim();
        const pedido = (document.getElementById('edit-rec-pedido')?.value || '').trim();
        const mostrarErrorEdicion = (mensaje) => {
          if (!errEdicionReclamo) return;
          errEdicionReclamo.textContent = mensaje;
          errEdicionReclamo.classList.remove('hidden');
        };
        if (detalle.length < 10 || detalle.length > 1000 || /[<>]/.test(detalle)) {
          mostrarErrorEdicion('El detalle debe tener entre 10 y 1000 caracteres y no puede incluir < ni >.');
          return;
        }
        if (pedido.length < 5 || pedido.length > 500 || /[<>]/.test(pedido)) {
          mostrarErrorEdicion('El pedido debe tener entre 5 y 500 caracteres y no puede incluir < ni >.');
          return;
        }
        btnGuardarEdicionReclamo.disabled = true;
        btnGuardarEdicionReclamo.classList.add('loading');
        try {
          let data;
          if (reclamoConsultadoEsCuenta) {
            data = await window.pedirApi(`/api/mis-reclamos/${encodeURIComponent(reclamoConsultado.codigo)}`, {
              method: 'PATCH',
              body: JSON.stringify({ detalle, pedido })
            });
          } else {
            const doc = document.getElementById('cons-rec-doc')?.value || '';
            const resp = await fetch(`/api/publico/reclamos/${encodeURIComponent(reclamoConsultado.codigo)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ doc, detalle, pedido })
            });
            data = await resp.json().catch(() => ({}));
            if (!resp.ok) throw new Error(data.error || 'No se pudo modificar el reclamo.');
          }
          pintarReclamoPublico(data.reclamo, reclamoConsultadoEsCuenta);
          if (typeof window.mostrarToast === 'function') {
            window.mostrarToast(data.mensaje || 'Reclamo actualizado correctamente.');
          }
        } catch (err) {
          mostrarErrorEdicion(err.message);
        } finally {
          btnGuardarEdicionReclamo.disabled = false;
          btnGuardarEdicionReclamo.classList.remove('loading');
        }
      });
    }

    if (btnEliminarReclamo) {
      btnEliminarReclamo.addEventListener('click', async () => {
        if (!reclamoConsultado) return;
        const esCuenta = reclamoConsultadoEsCuenta;
        const doc = document.getElementById('cons-rec-doc')?.value || '';
        if (!window.confirm(`¿Eliminar definitivamente la hoja ${reclamoConsultado.codigo}? Esta acción no se puede deshacer.`)) return;
        btnEliminarReclamo.disabled = true;
        btnEliminarReclamo.classList.add('loading');
        try {
          let data;
          if (esCuenta) {
            data = await window.pedirApi(`/api/mis-reclamos/${encodeURIComponent(reclamoConsultado.codigo)}`, {
              method: 'DELETE'
            });
          } else {
            const resp = await fetch(`/api/publico/reclamos/${encodeURIComponent(reclamoConsultado.codigo)}?doc=${encodeURIComponent(doc)}`, { method: 'DELETE' });
            data = await resp.json().catch(() => ({}));
            if (!resp.ok) throw new Error(data.error || 'No se pudo eliminar el reclamo.');
          }
          quitarReclamoDeLista(reclamoConsultado.codigo);
          reclamoConsultado = null;
          reclamoConsultadoEsCuenta = false;
          if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
          if (typeof window.mostrarToast === 'function') {
            window.mostrarToast(data.mensaje || 'Hoja de reclamación eliminada.');
          }
        } catch (err) {
          mostrarErrorConsulta(err.message);
        } finally {
          btnEliminarReclamo.disabled = false;
          btnEliminarReclamo.classList.remove('loading');
        }
      });
    }

    if (btnQuitarReclamoLista) {
      btnQuitarReclamoLista.addEventListener('click', () => {
        if (!reclamoConsultado) return;
        quitarReclamoDeLista(reclamoConsultado.codigo);
        reclamoConsultado = null;
        if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
        if (typeof window.mostrarToast === 'function') {
          window.mostrarToast('Reclamo quitado de la lista de este dispositivo.');
        }
      });
    }

    let pollingReclamosTimer = null;
    function iniciarPollingReclamos() {
      if (pollingReclamosTimer) return;
      pollingReclamosTimer = setInterval(() => {
        if (document.visibilityState !== 'visible') return;
        verificarRespuestasReclamosGuardados();
      }, 30000);
    }

    window.reclamosModulo = {
      abrirRegistro: abrirModalReclamo,
      abrirConsulta: abrirModalConsultaReclamo,
      abrirRespuestaPendiente,
      iniciarPanel: () => {
        renderizarListaMisReclamos();
        actualizarBannerRespuestas();
        sincronizarReclamosServidor();
      },
      sincronizar: sincronizarReclamosServidor,
      limpiarSesion: () => {
        // Al cerrar sesión (o al vencer el token) no debe quedar ningún dato
        // del reclamo en el dispositivo: ni códigos ni documentos.
        try { localStorage.removeItem('cochera_mis_reclamos'); } catch (_) {}
        reclamoConsultado = null;
        reclamoConsultadoEsCuenta = false;
        if (boxResConsultaRec) boxResConsultaRec.classList.add('hidden');
        actualizarBannerRespuestas();
        renderizarListaMisReclamos();
      }
    };

    depurarDocumentosGuardados();
    verificarRespuestasReclamosGuardados();
    iniciarPollingReclamos();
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
