/**
 * Sistema de Gestión de Cochera — Lógica de Interfaz conectada a la API (UPAO-34)
 */

(function initUtilidadesGlobales() {
  const CLAVE_SESION_GLOBAL = 'cochera_sesion';

  function escaparHtml(valor) {
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function obtenerTokenSesion() {
    const storages = [window.localStorage, window.sessionStorage];
    for (const storage of storages) {
      try {
        const crudo = storage.getItem(CLAVE_SESION_GLOBAL);
        if (!crudo) continue;
        const sesion = JSON.parse(crudo);
        if (sesion && sesion.token) return sesion.token;
      } catch (_) {}
    }
    return null;
  }

  function obtenerPartesPeru(fecha = new Date()) {
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    if (Number.isNaN(d.getTime())) return null;
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(d);
    const val = (tipo) => partes.find((p) => p.type === tipo)?.value || '00';
    return {
      anio: val('year'),
      mes: val('month'),
      dia: val('day'),
      hora: val('hour'),
      minuto: val('minute'),
      segundo: val('second')
    };
  }

  function obtenerHoyPeruISO() {
    const p = obtenerPartesPeru(new Date());
    return `${p.anio}-${p.mes}-${p.dia}`;
  }

  function formatearHoraPeru(iso, conSegundos = false) {
    if (!iso) return '—';
    const p = obtenerPartesPeru(iso);
    if (!p) return '—';
    const hoy = obtenerPartesPeru(new Date());
    const horaStr = conSegundos ? `${p.hora}:${p.minuto}:${p.segundo}` : `${p.hora}:${p.minuto}`;
    if (p.anio === hoy.anio && p.mes === hoy.mes && p.dia === hoy.dia) {
      return horaStr;
    }
    return `${p.dia}/${p.mes} ${horaStr}`;
  }

  function formatearFechaHoraPeru(iso) {
    if (!iso) return '—';
    const p = obtenerPartesPeru(iso);
    if (!p) return '—';
    return `${p.dia}/${p.mes}/${p.anio} ${p.hora}:${p.minuto}`;
  }

  function formatearFechaCortaPeru(iso) {
    if (!iso) return '—';
    const p = obtenerPartesPeru(iso);
    if (!p) return '—';
    return `${p.dia}/${p.mes} ${p.hora}:${p.minuto}`;
  }

  function analizarPlacaMtc(limpio) {
    if (limpio.length >= 7) return { tipo: 'moto', corte: 3 };
    if (/^\d/.test(limpio)) return { tipo: 'moto', corte: 4 };
    if (limpio.length === 6 && /^(CD|CC|MI|TA|PL|KP|EP|EU)\d{4}$/.test(limpio)) return { tipo: 'auto', corte: 2 };
    if (limpio.length === 6 && /\d{4}$/.test(limpio)) return { tipo: 'moto', corte: 2 };
    if (limpio.length === 6) {
      if (/^[A-Z][A-Z0-9]{2}\d{3}$/.test(limpio)) return { tipo: 'auto', corte: 3 };
      return { tipo: null, corte: 3 };
    }
    return { tipo: 'auto', corte: 3 };
  }

  function normalizarPlacaMtc(valor) {
    const limpio = String(valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (limpio.length === 0) return '';
    const { corte } = analizarPlacaMtc(limpio);
    if (limpio.length <= corte) return limpio;
    const maxLen = limpio.length >= 7 ? 7 : 6;
    return `${limpio.slice(0, corte)}-${limpio.slice(corte, maxLen)}`;
  }

  function inferirTipoPlacaMtc(placa) {
    const limpio = String(placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (limpio.length === 0) return null;
    if (limpio.length < 6 && !/^\d/.test(limpio)) return null;
    return analizarPlacaMtc(limpio).tipo;
  }

  window.escaparHtml = escaparHtml;
  window.obtenerTokenSesion = obtenerTokenSesion;
  window.obtenerPartesPeru = obtenerPartesPeru;
  window.obtenerHoyPeruISO = obtenerHoyPeruISO;
  window.formatearHoraPeru = formatearHoraPeru;
  window.formatearFechaHoraPeru = formatearFechaHoraPeru;
  window.formatearFechaCortaPeru = formatearFechaCortaPeru;
  const DNIS_SECUENCIALES_UI = new Set(['12345678', '87654321', '01234567', '76543210']);
  const DOMINIOS_TYPO_UI = new Set([
    'gmial', 'gmal', 'gmall', 'gamil', 'gnail', 'gmaill',
    'hotmial', 'hotmal', 'hotmaill', 'outlok', 'outllok', 'outlokk',
    'yaho', 'yahooo', 'yhoo', 'iclud', 'icoud'
  ]);
  const TLDS_VALIDOS_UI = new Set([
    'com', 'pe', 'edu', 'gob', 'org', 'net', 'gov', 'mil', 'info', 'biz',
    'me', 'io', 'co', 'es', 'us', 'mx', 'ar', 'cl', 'ec', 'bo', 'br', 'uy',
    'py', 've', 'uk', 'eu', 'dev', 'app', 'pro', 'lat', 'cloud', 'online',
    'store', 'site', 'tech', 'xyz'
  ]);
  const PROVEEDORES_EXACTOS_UI = {
    gmail: new Set(['gmail.com']),
    hotmail: new Set(['hotmail.com', 'hotmail.es', 'hotmail.pe', 'hotmail.co.uk']),
    outlook: new Set(['outlook.com', 'outlook.es', 'outlook.pe']),
    yahoo: new Set(['yahoo.com', 'yahoo.es', 'yahoo.pe', 'yahoo.com.pe']),
    icloud: new Set(['icloud.com'])
  };

  function esDniValidoUi(dni) {
    const valor = String(dni || '').trim();
    if (!/^\d{8}$/.test(valor)) return false;
    if (/^0{4,}/.test(valor)) return false;
    if (/(\d)\1{5,}/.test(valor)) return false;
    if (new Set(valor).size < 3) return false;
    if (DNIS_SECUENCIALES_UI.has(valor)) return false;
    return true;
  }

  const REGEX_RUI_CONADIS_UI = /^(?:RD[\s.:-]*)?(\d{1,15})$/;
  const MAX_DIGITOS_RUI_UI = 10;

  function parsearRuiConadisUi(valor) {
    const texto = String(valor || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const match = texto.match(REGEX_RUI_CONADIS_UI);
    if (!match) return null;
    const numero = match[1].replace(/^0+/, '');
    if (!numero || numero.length > MAX_DIGITOS_RUI_UI) return null;
    return numero;
  }

  function normalizarRuiConadisUi(valor) {
    const numero = parsearRuiConadisUi(valor);
    return numero ? `RD ${numero}` : '';
  }

  function esRuiConadisValidoUi(valor) {
    return Boolean(parsearRuiConadisUi(valor));
  }

  function limpiarEntradaRuiConadisUi(valor) {
    return String(valor || '')
      .toUpperCase()
      .replace(/\s+/g, ' ')
      .replace(/^\s+/, '')
      .slice(0, 13);
  }

  function esCelularValidoUi(celular) {
    const valor = String(celular || '').trim();
    if (!/^9\d{8}$/.test(valor)) return false;
    if (/(\d)\1{5,}/.test(valor)) return false;
    if (new Set(valor).size < 3) return false;
    return true;
  }

  function esRucValidoUi(ruc) {
    const valor = String(ruc || '').trim();
    if (!/^(10|15|17|20)\d{9}$/.test(valor)) return false;
    const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    let suma = 0;
    for (let i = 0; i < 10; i += 1) suma += Number(valor[i]) * pesos[i];
    const resto = 11 - (suma % 11);
    const digitoEsperado = resto === 10 ? 0 : (resto === 11 ? 1 : resto);
    return Number(valor[10]) === digitoEsperado;
  }

  function esCorreoValidoUi(correo) {
    const valor = String(correo || '').trim().toLowerCase();
    if (!valor || valor.length < 6 || valor.length > 120 || /\s/.test(valor)) return false;
    const partes = valor.split('@');
    if (partes.length !== 2) return false;
    const [local, dominio] = partes;
    if (local.length < 2 || local.length > 64) return false;
    if (!/^[a-z0-9._+-]+$/.test(local)) return false;
    if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
    if (!/[a-z]/.test(local) || /(.)\1{4,}/.test(local)) return false;
    if (dominio.length < 4 || dominio.length > 100 || !dominio.includes('.')) return false;
    if (dominio.startsWith('.') || dominio.endsWith('.') || dominio.includes('..') || /(.)\1{4,}/.test(dominio)) return false;
    const etiquetas = dominio.split('.');
    if (etiquetas.length < 2) return false;
    const tld = etiquetas[etiquetas.length - 1];
    if (!TLDS_VALIDOS_UI.has(tld)) return false;
    if (Object.prototype.hasOwnProperty.call(PROVEEDORES_EXACTOS_UI, etiquetas[0])) {
      if (!PROVEEDORES_EXACTOS_UI[etiquetas[0]].has(dominio)) return false;
    }
    for (let i = 0; i < etiquetas.length - 1; i++) {
      const et = etiquetas[i];
      if (et.length < 2 || et.length > 40) return false;
      if (!/^[a-z0-9-]+$/.test(et) || et.startsWith('-') || et.endsWith('-')) return false;
      if (DOMINIOS_TYPO_UI.has(et) || /[bcdfghjklmnpqrstvwxyz]{5,}/.test(et)) return false;
      if (et.length >= 5 && !/[aeiou]/.test(et)) return false;
    }
    return true;
  }

  const REGEX_NOMBRE_PERSONA_UI = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:[ '-][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*$/;

  function validarNombrePersonaUi(valor, maxLen = 100) {
    const error = 'Ingrese un nombre válido (solo letras, sin números ni símbolos).';
    if (typeof valor !== 'string') return { ok: false, error };
    const normalizado = String(valor ?? '').trim().replace(/\s+/g, ' ');
    if (normalizado.length < 2 || normalizado.length > maxLen || !REGEX_NOMBRE_PERSONA_UI.test(normalizado)) {
      return { ok: false, error };
    }
    return { ok: true, nombre: normalizado };
  }

  window.normalizarPlacaMtc = normalizarPlacaMtc;
  window.inferirTipoPlacaMtc = inferirTipoPlacaMtc;
  window.esDniValido = esDniValidoUi;
  window.esRuiConadisValido = esRuiConadisValidoUi;
  window.normalizarRuiConadis = normalizarRuiConadisUi;
  window.limpiarEntradaRuiConadis = limpiarEntradaRuiConadisUi;
  window.esCelularValido = esCelularValidoUi;
  window.esRucValido = esRucValidoUi;
  window.esCorreoValido = esCorreoValidoUi;
  window.validarNombrePersona = validarNombrePersonaUi;
})();

document.addEventListener('DOMContentLoaded', () => {
  let tarifas = [];
  let rolActual = '';
  let desfaseRelojMs = 0;

  const viewLogin = document.getElementById('view-login');
  const viewDashboard = document.getElementById('view-dashboard');
  const viewTarifas = document.getElementById('view-tarifas');
  const viewIngreso = document.getElementById('view-ingreso');
  const viewSalida = document.getElementById('view-salida');
  const headerUserSection = document.getElementById('header-user-section');
  const toastContainer = document.getElementById('toast-container');
  const sessionUserName = document.getElementById('session-user-name');
  const sessionUserRole = document.getElementById('session-user-role');
  const sessionUserBadge = document.getElementById('session-user-badge');
  const userAvatar = document.querySelector('.user-avatar');

  function actualizarAvatarUsuario(nombre) {
    if (!userAvatar) return;
    const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length >= 2) {
      userAvatar.textContent = (partes[0][0] + partes[1][0]).toUpperCase();
    } else if (partes.length === 1) {
      userAvatar.textContent = partes[0].slice(0, 2).toUpperCase();
    } else {
      userAvatar.textContent = 'US';
    }
  }

  function formatearRolLegible(rol) {
    if (rol === 'DUENO' || rol === 'DUEÑO') return 'Dueño';
    if (rol === 'RECEPCIONISTA') return 'Recepcionista';
    if (rol === 'CONDUCTOR') return 'Conductor';
    return rol || '';
  }

  function cerrarMenuUsuario() {
    const dropdown = document.getElementById('user-menu-dropdown');
    const trigger = document.getElementById('btn-user-menu');
    if (dropdown) dropdown.classList.add('hidden');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  const ROLES_POR_VISTA = {
    dashboard: ['DUENO', 'RECEPCIONISTA', 'CONDUCTOR'],
    tarifas: ['DUENO'],
    reportes: ['DUENO'],
    estadisticas: ['DUENO'],
    ocupacion: ['DUENO'],
    'pasarela-pagos': ['DUENO'],
    usuarios: ['DUENO'],
    ingreso: ['RECEPCIONISTA'],
    salida: ['RECEPCIONISTA'],
    aforo: ['DUENO', 'RECEPCIONISTA'],
    'garita-reservas': ['DUENO', 'RECEPCIONISTA'],
    'conductor-reservas': ['CONDUCTOR'],
    'conductor-historial': ['CONDUCTOR'],
    reclamos: ['DUENO', 'CONDUCTOR']
  };

  function mostrarPantalla(nombre, opciones = {}) {
    cerrarMenuUsuario();
    const esModoPanelAforo = Boolean(opciones && opciones.modoPanel);

    if (ROLES_POR_VISTA[nombre]) {
      const rolNorm = rolActual === 'DUEÑO' ? 'DUENO' : rolActual;
      if (!rolNorm) {
        mostrarPantalla('login');
        return;
      }
      if (!ROLES_POR_VISTA[nombre].includes(rolNorm)) {
        mostrarToast('No tiene permisos para acceder a este módulo.', true);
        if (nombre !== 'dashboard') {
          mostrarPantalla('dashboard');
        }
        return;
      }
    }

    if (nombre !== 'disponibilidad' && window.disponibilidadModulo && typeof window.disponibilidadModulo.detener === 'function') {
      window.disponibilidadModulo.detener();
    }

    const yaEstabaEnLogin = Boolean(viewLogin && viewLogin.classList.contains('active'));

    document.querySelectorAll('.view-section').forEach((section) => {
      section.classList.remove('active');
    });

    const headerLandingNav = document.getElementById('header-landing-nav');
    if (headerLandingNav) {
      headerLandingNav.classList.toggle('hidden', nombre !== 'disponibilidad' || esModoPanelAforo);
    }

    const btnHeaderPortal = document.getElementById('btn-header-portal');
    if (btnHeaderPortal) {
      const mostrarMiPanel = nombre === 'disponibilidad' && !esModoPanelAforo && Boolean(rolActual);
      btnHeaderPortal.classList.toggle('hidden', !mostrarMiPanel);
    }

    const btnMenuMiPanel = document.getElementById('btn-menu-mi-panel');
    if (btnMenuMiPanel) {
      btnMenuMiPanel.classList.toggle('hidden', nombre === 'dashboard');
    }

    const btnMenuMiPerfil = document.getElementById('btn-menu-mi-perfil');
    if (btnMenuMiPerfil) {
      btnMenuMiPerfil.classList.toggle('hidden', rolActual !== 'CONDUCTOR');
    }

    const bannerSoporteConductor = document.getElementById('banner-soporte-conductor');
    if (bannerSoporteConductor) {
      bannerSoporteConductor.classList.toggle('hidden', rolActual !== 'CONDUCTOR');
    }

    if (nombre === 'login') {
      viewLogin.classList.add('active');
      headerUserSection.style.display = 'none';
      if (!yaEstabaEnLogin) {
        const errLoginEl = document.getElementById('login-error');
        if (errLoginEl) {
          errLoginEl.textContent = '';
          errLoginEl.classList.add('hidden');
        }
        const userInput = document.getElementById('login-usuario');
        const passInput = document.getElementById('login-password');
        const togglePassBtn = document.getElementById('btn-toggle-password');
        if (userInput) userInput.value = '';
        if (passInput) {
          passInput.value = '';
          passInput.type = 'password';
        }
        if (togglePassBtn) togglePassBtn.textContent = 'Mostrar';
        if (userInput) userInput.focus();
      }
    } else if (nombre === 'dashboard') {
      viewDashboard.classList.add('active');
      headerUserSection.style.display = 'flex';
      aplicarMenuPorRol(rolActual);
    } else if (nombre === 'tarifas') {
      viewTarifas.classList.add('active');
      headerUserSection.style.display = 'flex';
      const inputHora = document.getElementById('input-precio-hora');
      if (inputHora) inputHora.focus();
    } else if (nombre === 'ingreso') {
      viewIngreso.classList.add('active');
      headerUserSection.style.display = 'flex';
      const inputPlaca = document.getElementById('input-placa');
      if (inputPlaca) inputPlaca.focus();
    } else if (nombre === 'salida') {
      viewSalida.classList.add('active');
      headerUserSection.style.display = 'flex';
      const inputBuscar = document.getElementById('input-buscar-placa');
      if (inputBuscar) inputBuscar.focus();
    } else if (nombre === 'aforo') {
      const viewAforo = document.getElementById('view-aforo');
      if (viewAforo) viewAforo.classList.add('active');
      headerUserSection.style.display = 'flex';
    } else if (nombre === 'reportes') {
      const viewReportes = document.getElementById('view-reportes');
      if (viewReportes) viewReportes.classList.add('active');
      headerUserSection.style.display = 'flex';
    } else if (nombre === 'estadisticas') {
      const viewEstadisticas = document.getElementById('view-estadisticas');
      if (viewEstadisticas) viewEstadisticas.classList.add('active');
      headerUserSection.style.display = 'flex';
    } else if (nombre === 'ocupacion') {
      const viewOcupacion = document.getElementById('view-ocupacion');
      if (viewOcupacion) viewOcupacion.classList.add('active');
      headerUserSection.style.display = 'flex';
    } else if (nombre === 'disponibilidad') {
      const viewDisponibilidad = document.getElementById('view-disponibilidad');
      if (viewDisponibilidad) {
        viewDisponibilidad.classList.add('active');
        viewDisponibilidad.classList.toggle('modo-panel-aforo', esModoPanelAforo);
      }
      headerUserSection.style.display = rolActual ? 'flex' : 'none';
      if (window.disponibilidadModulo && typeof window.disponibilidadModulo.iniciar === 'function') {
        window.disponibilidadModulo.iniciar();
      }
    } else if (nombre === 'conductor-reservas') {
      const viewConductorReservas = document.getElementById('view-conductor-reservas');
      if (viewConductorReservas) viewConductorReservas.classList.add('active');
      headerUserSection.style.display = 'flex';
      if (window.reservasModulo && typeof window.reservasModulo.cargarVistaConductor === 'function') {
        window.reservasModulo.cargarVistaConductor();
      }
    } else if (nombre === 'conductor-historial') {
      const viewConductorHistorial = document.getElementById('view-conductor-historial');
      if (viewConductorHistorial) viewConductorHistorial.classList.add('active');
      headerUserSection.style.display = 'flex';
      if (window.reservasModulo && typeof window.reservasModulo.cargarHistorialConductor === 'function') {
        window.reservasModulo.cargarHistorialConductor();
      }
    } else if (nombre === 'reclamos') {
      const viewReclamos = document.getElementById('view-reclamos');
      if (viewReclamos) viewReclamos.classList.add('active');
      headerUserSection.style.display = 'flex';
      if (window.reclamosModulo && typeof window.reclamosModulo.iniciarPanel === 'function') {
        window.reclamosModulo.iniciarPanel();
      }
    } else if (nombre === 'garita-reservas') {
      const viewGaritaReservas = document.getElementById('view-garita-reservas');
      if (viewGaritaReservas) viewGaritaReservas.classList.add('active');
      headerUserSection.style.display = 'flex';
      if (window.reservasModulo && typeof window.reservasModulo.cargarGaritaReservas === 'function') {
        window.reservasModulo.cargarGaritaReservas();
      }
    } else if (nombre === 'pasarela-pagos') {
      const viewPasarela = document.getElementById('view-pasarela-pagos');
      if (viewPasarela) viewPasarela.classList.add('active');
      headerUserSection.style.display = 'flex';
      if (window.reservasModulo && typeof window.reservasModulo.cargarVistaPasarelaDueno === 'function') {
        window.reservasModulo.cargarVistaPasarelaDueno();
      }
    } else if (nombre === 'usuarios') {
      const viewUsuarios = document.getElementById('view-usuarios');
      if (viewUsuarios) viewUsuarios.classList.add('active');
      headerUserSection.style.display = 'flex';
      cargarModuloUsuarios();
    }

    actualizarSidebar(nombre, rolActual, esModoPanelAforo);

    if (nombre && nombre !== 'login') {
      try { localStorage.setItem('cochera_vista_activa', nombre); } catch (_) {}
    }
  }

  function actualizarSidebar(vistaActiva, rol, esModoPanelAforo = false) {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar) return;

    const rolNormalizado = rol === 'DUEÑO' ? 'DUENO' : rol;
    if (!rolNormalizado || vistaActiva === 'login' || vistaActiva === 'dashboard' || (vistaActiva === 'disponibilidad' && !esModoPanelAforo)) {
      sidebar.classList.add('hidden');
      return;
    }

    sidebar.classList.remove('hidden');
    sidebar.querySelectorAll('.sidebar-link').forEach((link) => {
      const roles = (link.getAttribute('data-roles') || '').split(',');
      const permitido = roles.includes(rolNormalizado);
      link.classList.toggle('hidden', !permitido);
      link.style.display = permitido ? '' : 'none';
      link.setAttribute('aria-hidden', permitido ? 'false' : 'true');
      link.classList.toggle('active', permitido && link.getAttribute('data-view') === vistaActiva);
    });
  }

  function aplicarMenuPorRol(rol) {
    const esDueno = rol === 'DUENO' || rol === 'DUEÑO';
    const esRecepcionista = rol === 'RECEPCIONISTA';
    const esConductor = rol === 'CONDUCTOR';

    const cardTarifas = document.getElementById('card-modulo-tarifas');
    const cardIngreso = document.getElementById('card-modulo-ingreso');
    const cardSalida = document.getElementById('card-modulo-salida');
    const cardAforo = document.getElementById('card-modulo-aforo');
    const cardReportes = document.getElementById('card-modulo-reportes');
    const cardEstadisticas = document.getElementById('card-modulo-estadisticas');
    const cardOcupacion = document.getElementById('card-modulo-ocupacion');
    const cardGaritaReservas = document.getElementById('card-modulo-garita-reservas');
    const cardConductorReservas = document.getElementById('card-modulo-conductor-reservas');
    const cardConductorHistorial = document.getElementById('card-modulo-conductor-historial');
    const cardPasarela = document.getElementById('card-modulo-pasarela');
    const cardUsuarios = document.getElementById('card-modulo-usuarios');
    const cardReclamos = document.getElementById('card-modulo-reclamos');

    if (cardTarifas) cardTarifas.style.display = esDueno ? '' : 'none';
    if (cardPasarela) cardPasarela.style.display = esDueno ? '' : 'none';
    if (cardUsuarios) cardUsuarios.style.display = esDueno ? '' : 'none';
    if (cardIngreso) cardIngreso.style.display = esRecepcionista ? '' : 'none';
    if (cardSalida) cardSalida.style.display = esRecepcionista ? '' : 'none';
    if (cardAforo) cardAforo.style.display = (esDueno || esRecepcionista) ? '' : 'none';
    if (cardReportes) cardReportes.style.display = esDueno ? '' : 'none';
    if (cardEstadisticas) cardEstadisticas.style.display = esDueno ? '' : 'none';
    if (cardOcupacion) cardOcupacion.style.display = esDueno ? '' : 'none';
    if (cardGaritaReservas) cardGaritaReservas.style.display = (esDueno || esRecepcionista) ? '' : 'none';
    if (cardConductorReservas) cardConductorReservas.style.display = esConductor ? '' : 'none';
    if (cardConductorHistorial) cardConductorHistorial.style.display = esConductor ? '' : 'none';
    const cardDisponibilidad = document.getElementById('card-modulo-disponibilidad');
    if (cardDisponibilidad) cardDisponibilidad.style.display = '';
    if (cardReclamos) {
      cardReclamos.style.display = (esDueno || esConductor) ? '' : 'none';
      const titulo = cardReclamos.querySelector('h2');
      const descripcion = cardReclamos.querySelector('p');
      if (esDueno) {
        if (titulo) titulo.textContent = 'Reclamos Recibidos';
        if (descripcion) descripcion.textContent = 'Revise, responda y dé seguimiento a las hojas del Libro de Reclamaciones.';
      } else {
        if (titulo) titulo.textContent = 'Libro de Reclamaciones';
        if (descripcion) descripcion.textContent = 'Registre una hoja, consulte su estado y revise la respuesta del proveedor desde su cuenta.';
      }
    }
  }

  let ultimoToastSesionExpiradaMs = 0;

  function mostrarToast(mensaje, esError = false) {
    if (!toastContainer) return;

    const texto = String(mensaje ?? '').trim();
    if (!texto) return;

    if (texto === 'Sesión expirada.' && (Date.now() - ultimoToastSesionExpiradaMs) < 5000) {
      return;
    }

    const yaVisible = Array.from(toastContainer.querySelectorAll('.toast'))
      .some((el) => el.textContent === texto);
    if (yaVisible) return;

    const toast = document.createElement('div');
    toast.className = `toast ${esError ? 'toast-error' : ''}`;
    toast.textContent = texto;
    toastContainer.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 3800);
  }

  const CLAVE_SESION = 'cochera_sesion';

  function leerSesionGuardada() {
    try {
      const crudo = localStorage.getItem(CLAVE_SESION);
      if (!crudo) return null;
      const sesion = JSON.parse(crudo);
      return sesion && sesion.token ? sesion : null;
    } catch (error) {
      return null;
    }
  }

  function guardarSesion(sesion) {
    if (!sesion || !sesion.token) return;
    try { localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion)); } catch (error) { /* modo privado */ }
  }

  function olvidarSesion() {
    try { localStorage.removeItem(CLAVE_SESION); } catch (error) { /* modo privado */ }
  }

  function manejarSesionExpirada() {
    olvidarSesion();
    window.sesionActual = null;
    rolActual = '';
    if (window.reclamosModulo && typeof window.reclamosModulo.limpiarSesion === 'function') {
      window.reclamosModulo.limpiarSesion();
    }
    if (sessionUserName) sessionUserName.textContent = '';
    if (sessionUserRole) sessionUserRole.textContent = '';
    if (sessionUserBadge) sessionUserBadge.textContent = '';
    mostrarPantalla('login');
    const ahoraMs = Date.now();
    if ((ahoraMs - ultimoToastSesionExpiradaMs) >= 4000) {
      ultimoToastSesionExpiradaMs = ahoraMs;
      mostrarToast('Su sesión venció o fue cerrada por una actualización de seguridad. Inicie sesión nuevamente.', true);
    }
  }

  async function pedirApi(url, opciones = {}) {
    let respuesta;
    const { timeoutMs = 25000, ...opcionesFetch } = opciones;

    const sesion = leerSesionGuardada();
    const cabeceras = {
      'Content-Type': 'application/json',
      ...(sesion && sesion.token ? { Authorization: `Bearer ${sesion.token}` } : {})
    };

    const controlador = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const temporizador = controlador && timeoutMs > 0
      ? setTimeout(() => controlador.abort(), timeoutMs)
      : null;

    try {
      respuesta = await fetch(url, {
        ...opcionesFetch,
        headers: { ...cabeceras, ...(opcionesFetch.headers || {}) },
        ...(controlador && !opcionesFetch.signal ? { signal: controlador.signal } : {})
      });
      const fechaServidor = respuesta.headers.get('Date');
      if (fechaServidor) {
        const msServidor = Date.parse(fechaServidor);
        if (!Number.isNaN(msServidor)) {
          desfaseRelojMs = msServidor - Date.now();
        }
      }
    } catch (error) {
      if (error && error.name === 'AbortError') {
        const timeoutErr = new Error('El servidor tardó demasiado en responder. Verificando el estado de la operación...');
        timeoutErr.esTimeout = true;
        throw timeoutErr;
      }
      const redErr = new Error('No se pudo conectar con el servidor. Verifica tu conexión o recarga la página.');
      redErr.esErrorRed = true;
      throw redErr;
    } finally {
      if (temporizador) clearTimeout(temporizador);
    }

    // Sesión vencida o token inválido: se limpia y se vuelve al login.
    // Los endpoints de credenciales (login, registro, cambio de clave) devuelven 401/400
    // por datos incorrectos del usuario, no por sesión vencida: ahí solo se informa el motivo.
    const esRutaDeCredenciales = /^\/api\/auth\/(login|registro-conductor|cambiar-contrasena)$/.test(url);
    if (respuesta.status === 401 && !esRutaDeCredenciales) {
      manejarSesionExpirada();
      const errSesion = new Error('Sesión expirada.');
      errSesion.esSesionExpirada = true;
      throw errSesion;
    }

    const datos = await respuesta.json().catch(() => ({}));

    if (!respuesta.ok) {
      throw new Error(datos.error || 'No se pudo completar la operación. Intente nuevamente.');
    }

    return datos;
  }

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async function fetchConReintento(url, opciones = {}) {
    const urlTexto = typeof url === 'string' ? url : '';
    const esApi = urlTexto.includes('/api/');
    const esCredenciales = /\/api\/auth\//.test(urlTexto);
    const metodo = String(opciones.method || 'GET').toUpperCase();
    const puedeReintentar = metodo === 'GET' && esApi && !esCredenciales && !opciones.signal;
    const intentos = puedeReintentar ? 2 : 1;
    let respuesta = null;
    let ultimoError = null;

    for (let intento = 0; intento < intentos; intento += 1) {
      try {
        respuesta = await fetchOriginal(url, opciones);
        break;
      } catch (error) {
        ultimoError = error;
        if (intento === intentos - 1) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
    }

    if (respuesta && respuesta.status === 401 && esApi && !esCredenciales) {
      manejarSesionExpirada();
    }
    if (!respuesta && ultimoError) throw ultimoError;
    return respuesta;
  };
  window.manejarSesionExpirada = manejarSesionExpirada;

  const formLogin = document.getElementById('form-login');
  const inputUsuario = document.getElementById('login-usuario');
  const inputPassword = document.getElementById('login-password');
  const btnTogglePassword = document.getElementById('btn-toggle-password');
  const btnLoginSubmit = document.getElementById('btn-login-submit');

  if (btnTogglePassword && inputPassword) {
    btnTogglePassword.addEventListener('click', () => {
      const esPassword = inputPassword.type === 'password';
      inputPassword.type = esPassword ? 'text' : 'password';
      btnTogglePassword.textContent = esPassword ? 'Ocultar' : 'Mostrar';
    });
  }

  const loginError = document.getElementById('login-error');

  function mostrarErrorLogin(mensaje) {
    if (!loginError) return;
    loginError.textContent = mensaje;
    loginError.classList.remove('hidden');
  }

  function limpiarErrorLogin() {
    if (!loginError) return;
    loginError.textContent = '';
    loginError.classList.add('hidden');
  }

  [inputUsuario, inputPassword].forEach((campo) => {
    if (campo) campo.addEventListener('input', limpiarErrorLogin);
  });

  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault();
      limpiarErrorLogin();

      const usuario = inputUsuario.value.trim();
      const password = inputPassword.value;

      if (!usuario && !password) {
        mostrarErrorLogin('Ingrese su usuario y su contraseña.');
        return;
      }
      if (!usuario) {
        mostrarErrorLogin('Ingrese su usuario.');
        return;
      }
      if (!password) {
        mostrarErrorLogin('Ingrese su contraseña.');
        return;
      }

      btnLoginSubmit.classList.add('loading');
      btnLoginSubmit.disabled = true;

      try {
        const sesion = await pedirApi('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ usuario, contrasena: password })
        });

        rolActual = sesion.rol;
        window.sesionActual = { usuario: sesion.usuario, nombre: sesion.nombre, rol: sesion.rol, dni: sesion.dni || null };
        guardarSesion({
          token: sesion.token,
          usuario: sesion.usuario,
          nombre: sesion.nombre,
          rol: sesion.rol,
          dni: sesion.dni || null
        });

        if (sessionUserName) sessionUserName.textContent = sesion.nombre;
        if (sessionUserRole) sessionUserRole.textContent = formatearRolLegible(sesion.rol);
        if (sessionUserBadge) sessionUserBadge.textContent = sesion.rol;
        actualizarAvatarUsuario(sesion.nombre);

        const destinoPendiente = window.redirigirTrasLogin;
        window.redirigirTrasLogin = null;
        if (sesion.rol === 'CONDUCTOR' && destinoPendiente === 'conductor-reservas') {
          mostrarPantalla('conductor-reservas');
        } else {
          mostrarPantalla('dashboard');
        }
        if (window.reclamosModulo && typeof window.reclamosModulo.sincronizar === 'function') {
          window.reclamosModulo.sincronizar();
        }
      } catch (error) {
        mostrarErrorLogin(error.message);
        mostrarToast(error.message, true);
      } finally {
        btnLoginSubmit.classList.remove('loading');
        btnLoginSubmit.disabled = false;
      }
    });
  }

  const btnLogout = document.getElementById('btn-logout');
  if (btnLogout) {
    btnLogout.addEventListener('click', () => {
      const sesionPrevia = leerSesionGuardada();
      const tokenPrevio = sesionPrevia && sesionPrevia.token ? sesionPrevia.token : null;
      if (tokenPrevio) {
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenPrevio}` }
        }).catch(() => {});
      }
      rolActual = '';
      window.sesionActual = null;
      if (window.reclamosModulo && typeof window.reclamosModulo.limpiarSesion === 'function') {
        window.reclamosModulo.limpiarSesion();
      }
      olvidarSesion();
      try { localStorage.removeItem('cochera_vista_activa'); } catch (_) {}
      if (sessionUserName) sessionUserName.textContent = '';
      if (sessionUserRole) sessionUserRole.textContent = '';
      if (sessionUserBadge) sessionUserBadge.textContent = '';
      if (window.location.hash) {
        window.location.hash = '';
      }
      mostrarPantalla('disponibilidad');
    });
  }

  const cardModuloTarifas = document.getElementById('card-modulo-tarifas');
  if (cardModuloTarifas) {
    cardModuloTarifas.addEventListener('click', async () => {
      mostrarPantalla('tarifas');

      try {
        await cargarTarifas();
        if (tarifas.length > 0) {
          cargarTarifaEnFormulario(tarifas[0].id);
        }
      } catch (error) {
        mostrarToast(error.message, true);
      }
    });
  }

  const btnBackToMenu = document.getElementById('btn-back-to-menu');
  if (btnBackToMenu) {
    btnBackToMenu.addEventListener('click', () => {
      mostrarPantalla('dashboard');
    });
  }

  const tablaBody = document.getElementById('tabla-tarifas-body');
  const formTarifa = document.getElementById('form-modificar-tarifa');
  const inputPrecioHora = document.getElementById('input-precio-hora');
  const inputPrecioFraccion = document.getElementById('input-precio-fraccion');
  const btnGuardarTarifa = document.getElementById('btn-guardar-tarifa');
  const btnCancelarEdicion = document.getElementById('btn-cancelar-edicion');
  const formTitle = document.getElementById('form-tarifa-title');
  let tarifaSeleccionadaId = null;

  async function cargarTarifas() {
    tarifas = await pedirApi('/api/tarifas');
    if (tarifas.length > 0 && !tarifas.some((t) => String(t.id) === String(tarifaSeleccionadaId))) {
      tarifaSeleccionadaId = tarifas[0].id;
    }
    renderTablaTarifas();
    if (tarifaSeleccionadaId !== null) {
      cargarTarifaEnFormulario(tarifaSeleccionadaId, false);
    }
  }

  function renderTablaTarifas() {
    if (!tablaBody) return;

    tablaBody.innerHTML = tarifas.map((item) => {
      const esSeleccionada = String(item.id) === String(tarifaSeleccionadaId);
      return `
      <tr class="fila-activo ${esSeleccionada ? 'seleccionada' : ''}" data-id="${Number(item.id)}">
        <td style="font-weight: 500;">${window.escaparHtml(item.tipo)}</td>
        <td class="mono" style="font-weight: 700; color: var(--primary);">S/ ${item.precioHora.toFixed(2)}</td>
        <td class="mono" style="font-weight: 600;">S/ ${item.precioFraccion.toFixed(2)}</td>
        <td><span class="badge ${item.estado ? 'badge-success' : 'badge-danger'}">${item.estado ? 'ACTIVA' : 'INACTIVA'}</span></td>
        <td>
          <button type="button" class="btn btn-secondary btn-sm btn-editar-fila" data-id="${Number(item.id)}">
            Modificar
          </button>
        </td>
      </tr>
    `;
    }).join('');

    tablaBody.querySelectorAll('.btn-editar-fila').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        cargarTarifaEnFormulario(e.currentTarget.getAttribute('data-id'), true);
      });
    });
  }

  function cargarTarifaEnFormulario(id, enfocar = true) {
    const tarifa = tarifas.find((t) => String(t.id) === String(id));
    if (!tarifa) return;

    tarifaSeleccionadaId = tarifa.id;
    if (tablaBody) {
      tablaBody.querySelectorAll('tr[data-id]').forEach((fila) => {
        fila.classList.toggle('seleccionada', String(fila.getAttribute('data-id')) === String(tarifa.id));
      });
    }
    inputPrecioHora.value = tarifa.precioHora.toFixed(2);
    inputPrecioFraccion.value = tarifa.precioFraccion.toFixed(2);
    formTitle.textContent = `Modificar Tarifa: ${tarifa.tipo}`;

    limpiarErrores(inputPrecioHora);
    limpiarErrores(inputPrecioFraccion);
    if (enfocar) {
      inputPrecioHora.focus();
    }
  }

  if (btnCancelarEdicion) {
    btnCancelarEdicion.addEventListener('click', () => {
      cargarTarifaEnFormulario(tarifaSeleccionadaId, true);
    });
  }

  function validarMonto(input) {
    const val = input.value.trim();
    const regex = /^\d+(\.\d{1,2})?$/;
    const num = parseFloat(val);

    if (!val || !regex.test(val) || isNaN(num) || num < 0.01 || num > 999.99) {
      mostrarErrorCampo(input, 'Ingrese un monto válido mayor a 0.00 (ej. 4.50).');
      return false;
    }

    limpiarErrores(input);
    return true;
  }

  function mostrarErrorCampo(input, mensaje) {
    input.classList.add('error');
    const feedback = input.closest('.form-group')?.querySelector('.input-feedback');
    if (feedback) {
      feedback.textContent = mensaje;
      feedback.classList.add('visible');
    }
  }

  function limpiarErrores(input) {
    input.classList.remove('error');
    const feedback = input.closest('.form-group')?.querySelector('.input-feedback');
    if (feedback) {
      feedback.textContent = '';
      feedback.classList.remove('visible');
    }
  }

  function validarCoherenciaTarifa() {
    const horaVal = parseFloat(inputPrecioHora?.value?.trim() || '');
    const fracVal = parseFloat(inputPrecioFraccion?.value?.trim() || '');
    if (!isNaN(horaVal) && !isNaN(fracVal) && fracVal > horaVal) {
      mostrarErrorCampo(inputPrecioFraccion, 'La tarifa por fracción no puede ser mayor que la tarifa por hora.');
      return false;
    }
    return true;
  }

  inputPrecioHora?.addEventListener('input', () => {
    if (validarMonto(inputPrecioHora) && inputPrecioFraccion?.value?.trim()) {
      if (validarMonto(inputPrecioFraccion)) validarCoherenciaTarifa();
    }
  });
  inputPrecioFraccion?.addEventListener('input', () => {
    if (validarMonto(inputPrecioFraccion)) validarCoherenciaTarifa();
  });

  if (formTarifa) {
    formTarifa.addEventListener('submit', async (e) => {
      e.preventDefault();

      const esHoraValida = validarMonto(inputPrecioHora);
      const esFraccionValida = validarMonto(inputPrecioFraccion);
      const esCoherente = esHoraValida && esFraccionValida && validarCoherenciaTarifa();

      if (!esHoraValida || !esFraccionValida || !esCoherente || !tarifaSeleccionadaId) {
        return;
      }

      const idTarifaEditada = tarifaSeleccionadaId;
      btnGuardarTarifa.classList.add('loading');
      btnGuardarTarifa.disabled = true;

      try {
        await pedirApi(`/api/tarifas/${idTarifaEditada}`, {
          method: 'PUT',
          body: JSON.stringify({
            precioHora: inputPrecioHora.value.trim(),
            precioFraccion: inputPrecioFraccion.value.trim()
          })
        });

        tarifaSeleccionadaId = idTarifaEditada;
        await cargarTarifas();
        cargarTarifaEnFormulario(idTarifaEditada, false);

        mostrarToast('Tarifa actualizada correctamente');
      } catch (error) {
        mostrarToast(error.message, true);
      } finally {
        btnGuardarTarifa.classList.remove('loading');
        btnGuardarTarifa.disabled = false;
      }
    });
  }

  const cardModuloIngreso = document.getElementById('card-modulo-ingreso');
  const btnBackToMenuIngreso = document.getElementById('btn-back-to-menu-ingreso');
  const formIngreso = document.getElementById('form-registrar-ingreso');
  const inputPlaca = document.getElementById('input-placa');
  const selectTipoIngreso = document.getElementById('select-tipo-ingreso');
  const btnLimpiarIngreso = document.getElementById('btn-limpiar-ingreso');
  const btnRegistrarIngreso = document.getElementById('btn-registrar-ingreso');
  const previewPlaca = document.getElementById('preview-placa');
  const previewTipo = document.getElementById('preview-tipo');
  const inputNotaIngreso = document.getElementById('input-nota-ingreso');
  const contadorNota = document.getElementById('contador-nota');
  const checkPreferencialIngreso = document.getElementById('check-preferencial-ingreso');
  const checkExtranjeraIngreso = document.getElementById('check-placa-extranjera');
  const grupoPreferencialIngreso = document.getElementById('grupo-preferencial-ingreso');
  const boxConadisIngreso = document.getElementById('box-conadis-ingreso');
  const inputConadisDniIngreso = document.getElementById('input-conadis-dni-ingreso');
  const inputConadisCodigoIngreso = document.getElementById('input-conadis-codigo-ingreso');
  const checkConadisFisicaIngreso = document.getElementById('check-conadis-fisica-ingreso');

  function setFeedbackConadisIngreso(inputId, feedbackId, mensaje) {
    const input = document.getElementById(inputId);
    const feedback = document.getElementById(feedbackId);
    if (input) input.classList.toggle('error', Boolean(mensaje));
    if (feedback) {
      feedback.textContent = mensaje || '';
      feedback.classList.toggle('visible', Boolean(mensaje));
    }
  }

  function limpiarFeedbackConadisIngreso() {
    [
      ['input-conadis-dni-ingreso', 'feedback-conadis-dni-ingreso'],
      ['input-conadis-codigo-ingreso', 'feedback-conadis-codigo-ingreso'],
      ['check-conadis-fisica-ingreso', 'feedback-conadis-fisica-ingreso']
    ].forEach(([inputId, feedbackId]) => setFeedbackConadisIngreso(inputId, feedbackId, ''));
  }

  function sincronizarConadisIngreso() {
    const activo = Boolean(checkPreferencialIngreso?.checked);
    if (boxConadisIngreso) boxConadisIngreso.classList.toggle('hidden', !activo);
    if (!activo) {
      limpiarFeedbackConadisIngreso();
      if (inputConadisDniIngreso) inputConadisDniIngreso.value = '';
      if (inputConadisCodigoIngreso) inputConadisCodigoIngreso.value = '';
      if (checkConadisFisicaIngreso) checkConadisFisicaIngreso.checked = false;
    }
  }

  function validarConadisIngreso() {
    limpiarFeedbackConadisIngreso();
    let primerError = '';
    const marcar = (inputId, feedbackId, mensaje) => {
      setFeedbackConadisIngreso(inputId, feedbackId, mensaje);
      if (!primerError) primerError = mensaje;
    };

    const dni = (inputConadisDniIngreso?.value || '').replace(/\D/g, '').slice(0, 8);
    if (inputConadisDniIngreso) inputConadisDniIngreso.value = dni;
    if (!window.esDniValido(dni)) {
      marcar('input-conadis-dni-ingreso', 'feedback-conadis-dni-ingreso', 'Ingrese el DNI real de 8 dígitos de la persona con discapacidad.');
    }

    const codigoRaw = (inputConadisCodigoIngreso?.value || '').trim();
    const codigo = window.normalizarRuiConadis(codigoRaw);
    if (inputConadisCodigoIngreso) {
      inputConadisCodigoIngreso.value = codigo || codigoRaw.toUpperCase();
    }
    if (!codigoRaw) {
      marcar('input-conadis-codigo-ingreso', 'feedback-conadis-codigo-ingreso', 'Ingrese el RUI del carné CONADIS: el número que sigue a RD (ej. RD 390).');
    } else if (!codigo) {
      marcar('input-conadis-codigo-ingreso', 'feedback-conadis-codigo-ingreso', 'RUI CONADIS inválido. Use RD + 1 a 10 dígitos (ej. RD 390) o solo el número (390); no se aceptan letras, símbolos ni 0.');
    }

    if (checkConadisFisicaIngreso?.checked !== true) {
      marcar('check-conadis-fisica-ingreso', 'feedback-conadis-fisica-ingreso', 'Debe confirmar la verificación física del distintivo vehicular CONADIS y del DNI.');
    }

    if (primerError) {
      mostrarToast(primerError, true);
      return null;
    }
    return { dniConadis: dni, codigoConadis: codigo, verificacionConadisFisica: true };
  }

  if (checkPreferencialIngreso) {
    checkPreferencialIngreso.addEventListener('change', sincronizarConadisIngreso);
  }
  [inputConadisDniIngreso, inputConadisCodigoIngreso].forEach((input) => {
    if (!input) return;
    input.addEventListener('input', () => {
      if (input === inputConadisDniIngreso) {
        input.value = input.value.replace(/\D/g, '').slice(0, 8);
        setFeedbackConadisIngreso('input-conadis-dni-ingreso', 'feedback-conadis-dni-ingreso', '');
      } else {
        input.value = window.limpiarEntradaRuiConadis(input.value);
        setFeedbackConadisIngreso('input-conadis-codigo-ingreso', 'feedback-conadis-codigo-ingreso', '');
      }
    });
  });
  if (checkConadisFisicaIngreso) {
    checkConadisFisicaIngreso.addEventListener('change', () => {
      setFeedbackConadisIngreso('check-conadis-fisica-ingreso', 'feedback-conadis-fisica-ingreso', '');
    });
  }

  function actualizarContadorNota() {
    if (!inputNotaIngreso || !contadorNota) return;
    const largo = inputNotaIngreso.value.length;
    contadorNota.textContent = `${largo}/250`;
    contadorNota.classList.toggle('limite', largo >= 250);
  }

  if (inputNotaIngreso) {
    inputNotaIngreso.addEventListener('input', actualizarContadorNota);
  }

  const PLACA_REGEX = {
    auto: /^([A-Z][A-Z0-9]{2}-?\d{3}|(?:CD|CC|MI|TA|PL|KP|EP|EU)-?\d{4})$/,
    moto: /^(\d{4}-?(?:[A-Z][A-Z0-9]|[0-9][A-Z])|[A-Z]{2}-?\d{4}|[A-Z][A-Z0-9][A-Z]-?\d{4})$/
  };

  const ETIQUETA_TIPO = {
    auto: 'Automóvil',
    moto: 'Motocicleta'
  };

  function analizarPlaca(limpio) {
    if (limpio.length >= 7) {
      return { tipo: 'moto', corte: 3 };
    }

    if (/^\d/.test(limpio)) {
      return { tipo: 'moto', corte: 4 };
    }

    if (limpio.length === 6 && /^(CD|CC|MI|TA|PL|KP|EP|EU)\d{4}$/.test(limpio)) {
      return { tipo: 'auto', corte: 2 };
    }

    if (limpio.length === 6 && /\d{4}$/.test(limpio)) {
      return { tipo: 'moto', corte: 2 };
    }

    if (limpio.length === 6) {
      if (/^[A-Z][A-Z0-9]{2}\d{3}$/.test(limpio)) {
        return { tipo: 'auto', corte: 3 };
      }
      return { tipo: null, corte: 3 };
    }

    return { tipo: 'auto', corte: 3 };
  }

  function normalizarPlaca(valor) {
    const limpio = valor.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (limpio.length === 0) return '';

    const { corte } = analizarPlaca(limpio);
    if (limpio.length <= corte) return limpio;

    const maxLen = limpio.length >= 7 ? 7 : 6;
    return `${limpio.slice(0, corte)}-${limpio.slice(corte, maxLen)}`;
  }

  function inferirTipo(placa) {
    const limpio = placa.replace(/[^A-Z0-9]/g, '');
    return analizarPlaca(limpio).tipo;
  }

  function inferirTipoExtranjera(placa) {
    const limpio = String(placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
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

  let tipoIngresoEditadoManual = false;

  function sincronizarPreferencialConTipo() {
    if (grupoPreferencialIngreso) {
      grupoPreferencialIngreso.classList.remove('hidden');
    }
  }

  function normalizarPlacaExtranjera(valor) {
    return String(valor || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/\s+/g, '').slice(0, 12);
  }

  function validarFormatoPlacaExtranjera(valor) {
    const rawTrim = String(valor || '').trim().toUpperCase();
    if (!rawTrim) return 'Ingrese la placa del vehículo.';
    if (/\s/.test(rawTrim)) return 'La placa extranjera no debe contener espacios.';
    if (/[^A-Z0-9-]/.test(rawTrim)) return 'La placa extranjera solo puede contener letras (A-Z), números (0-9) y guiones.';
    if (/^-|-$|--/.test(rawTrim)) return 'Formato de guiones inválido en la placa extranjera.';
    const alfanum = rawTrim.replace(/-/g, '');
    if (alfanum.length < 4 || alfanum.length > 10) return 'La placa extranjera debe tener entre 4 y 10 caracteres alfanuméricos.';
    if (!/[A-Z]/.test(alfanum) || !/\d/.test(alfanum)) return 'La placa extranjera debe combinar letras y números (no solo letras ni solo números).';
    if (new Set(alfanum).size < 2 || /([A-Z])\1{3,}|0{4,}/.test(alfanum)) return 'La placa extranjera contiene una secuencia repetida no válida.';
    return null;
  }

  function obtenerClasificacionEspecialPlaca(placa) {
    if (checkExtranjeraIngreso?.checked) {
      return String(placa || '').trim() ? 'Placa Extranjera (turista · tarifa estándar)' : null;
    }
    const limpia = String(placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/^(PL|KP)\d{4}$/.test(limpia)) return 'Vehículo Policial (PNP · tarifa estándar)';
    if (/^(EP|EU)\d{4}$/.test(limpia)) return 'Vehículo Oficial / Emergencia (tarifa estándar)';
    if (/^(CD|CC|MI|TA)\d{4}$/.test(limpia)) return 'Placa Diplomática / Misión (tarifa estándar)';
    return null;
  }

  function actualizarVistaPrevia() {
    const valorPlaca = inputPlaca.value.trim();
    if (previewPlaca) previewPlaca.textContent = valorPlaca || '—';
    if (previewTipo) previewTipo.textContent = ETIQUETA_TIPO[selectTipoIngreso.value] || '—';
    const especialRow = document.getElementById('preview-especial-row');
    const especialTxt = document.getElementById('preview-especial-texto');
    const clasif = obtenerClasificacionEspecialPlaca(valorPlaca);
    if (especialRow && especialTxt) {
      especialTxt.textContent = clasif || '—';
      especialRow.classList.toggle('hidden', !clasif);
    }
  }

  function validarPlaca(mostrarMensaje) {
    const valor = inputPlaca.value.trim();
    const tipo = selectTipoIngreso.value;

    if (!valor) {
      if (mostrarMensaje) mostrarErrorCampo(inputPlaca, 'Ingrese la placa del vehículo.');
      return false;
    }

    if (checkExtranjeraIngreso?.checked) {
      const errExt = validarFormatoPlacaExtranjera(valor);
      if (errExt) {
        if (mostrarMensaje) mostrarErrorCampo(inputPlaca, errExt);
        return false;
      }
      limpiarErrores(inputPlaca);
      return true;
    }

    const alfanumerico = valor.replace(/[^A-Z0-9]/g, '');
    if (/^\d+$/.test(alfanumerico) || /^[A-Z]+$/.test(alfanumerico)) {
      if (mostrarMensaje) {
        mostrarErrorCampo(inputPlaca, 'Ingrese una placa válida según el formato peruano (ej. ABC-123, 1234-AB o ABC-1234).');
      }
      return false;
    }
    if (alfanumerico.length >= 6) {
      const tipoInferido = inferirTipo(valor);
      if (tipoInferido && tipo !== tipoInferido) {
        if (mostrarMensaje) {
          const esperado = ETIQUETA_TIPO[tipoInferido];
          const seleccionado = ETIQUETA_TIPO[tipo];
          mostrarErrorCampo(
            inputPlaca,
            `Incoherencia: La placa ${valor} corresponde a ${esperado} según norma MTC, no puede registrarse como ${seleccionado}.`
          );
        }
        return false;
      }
    }

    if (!PLACA_REGEX[tipo].test(valor)) {
      if (mostrarMensaje) {
        mostrarErrorCampo(inputPlaca, 'Ingrese una placa válida según el formato peruano (ej. ABC-123, 1234-AB o ABC-1234).');
      }
      return false;
    }

    limpiarErrores(inputPlaca);
    return true;
  }

  function limpiarFormularioIngreso() {
    inputPlaca.value = '';
    tipoIngresoEditadoManual = false;
    if (checkExtranjeraIngreso) {
      checkExtranjeraIngreso.checked = false;
      inputPlaca.maxLength = 8;
      inputPlaca.placeholder = 'ABC-123 / 1234-AB';
    }
    selectTipoIngreso.value = 'auto';
    sincronizarPreferencialConTipo();
    if (grupoPreferencialIngreso) grupoPreferencialIngreso.classList.remove('hidden');
    if (checkPreferencialIngreso) checkPreferencialIngreso.checked = false;
    sincronizarConadisIngreso();
    if (inputNotaIngreso) inputNotaIngreso.value = '';
    actualizarContadorNota();
    limpiarErrores(inputPlaca);
    if (window.reservasModulo && typeof window.reservasModulo.limpiarReservaDetectadaIngreso === 'function') {
      window.reservasModulo.limpiarReservaDetectadaIngreso();
    }
    actualizarVistaPrevia();
    inputPlaca.focus();
  }

  if (cardModuloIngreso) {
    cardModuloIngreso.addEventListener('click', () => {
      mostrarPantalla('ingreso');
      limpiarFormularioIngreso();
    });
  }

  if (btnBackToMenuIngreso) {
    btnBackToMenuIngreso.addEventListener('click', () => {
      mostrarPantalla('dashboard');
    });
  }

  if (inputPlaca) {
    // Bloqueo instantáneo de la tecla espacio y atajo con ENTER
    inputPlaca.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (formIngreso) formIngreso.requestSubmit();
      }
    });

    inputPlaca.addEventListener('input', () => {
      const sinEspacios = inputPlaca.value.replace(/\s+/g, '');
      const esExt = Boolean(checkExtranjeraIngreso?.checked);
      inputPlaca.value = esExt ? normalizarPlacaExtranjera(sinEspacios) : normalizarPlaca(sinEspacios);
      const alfanumerico = inputPlaca.value.replace(/[^A-Z0-9]/g, '');
      if (alfanumerico.length === 0) {
        tipoIngresoEditadoManual = false;
      }
      if (esExt) {
        if (!tipoIngresoEditadoManual) {
          const tipoExt = inferirTipoExtranjera(alfanumerico);
          if (tipoExt) {
            selectTipoIngreso.value = tipoExt;
            sincronizarPreferencialConTipo();
          }
        }
      } else {
        const tipoInferido = inferirTipo(inputPlaca.value);
        if (tipoInferido) {
          selectTipoIngreso.value = tipoInferido;
          sincronizarPreferencialConTipo();
        }
      }
      actualizarVistaPrevia();

      if (alfanumerico.length === 0) {
        mostrarErrorCampo(inputPlaca, 'Ingrese la placa del vehículo.');
      } else if ((esExt && alfanumerico.length >= 4) || (!esExt && alfanumerico.length >= 6)) {
        validarPlaca(true);
      } else {
        limpiarErrores(inputPlaca);
      }
    });

    if (checkExtranjeraIngreso) {
      checkExtranjeraIngreso.addEventListener('change', () => {
        const esExt = checkExtranjeraIngreso.checked;
        tipoIngresoEditadoManual = false;
        inputPlaca.maxLength = esExt ? 12 : 8;
        inputPlaca.placeholder = esExt ? 'Ej. AA-123-BB o PBA-1234' : 'ABC-123 / 1234-AB';
        const sinEspacios = inputPlaca.value.replace(/\s+/g, '');
        if (sinEspacios) {
          inputPlaca.value = esExt ? normalizarPlacaExtranjera(sinEspacios) : normalizarPlaca(sinEspacios);
          const tipoAuto = esExt ? inferirTipoExtranjera(inputPlaca.value) : inferirTipo(inputPlaca.value);
          if (tipoAuto) {
            selectTipoIngreso.value = tipoAuto;
            sincronizarPreferencialConTipo();
          }
          validarPlaca(true);
        } else {
          limpiarErrores(inputPlaca);
        }
        actualizarVistaPrevia();
      });
    }

    inputPlaca.addEventListener('blur', () => {
      validarPlaca(true);
    });
  }

  if (selectTipoIngreso) {
    selectTipoIngreso.addEventListener('change', () => {
      tipoIngresoEditadoManual = true;
      sincronizarPreferencialConTipo();
      actualizarVistaPrevia();
      if (inputPlaca.value.trim()) validarPlaca(true);
    });
  }

  if (btnLimpiarIngreso) {
    btnLimpiarIngreso.addEventListener('click', limpiarFormularioIngreso);
  }

  const modalTicketIngreso = document.getElementById('modal-ticket-ingreso');
  const modalTicketCodigo = document.getElementById('modal-ticket-codigo');
  const modalTicketCuerpo = document.getElementById('modal-ticket-cuerpo');
  const btnModalImprimirTicket = document.getElementById('btn-modal-imprimir-ticket');
  const btnModalCopiarTicket = document.getElementById('btn-modal-copiar-ticket');
  const btnCerrarModalTicket = document.getElementById('btn-cerrar-modal-ticket');
  const btnCerrarModalTicketX = document.getElementById('btn-cerrar-modal-ticket-x');
  let ultimoTicketGenerado = null;

  function cerrarModalTicketIngreso() {
    if (modalTicketIngreso) modalTicketIngreso.classList.add('hidden');
  }

  function construirHtmlImpresionTicket(datos) {
    const esc = window.escaparHtml;
    const fechaTxt = formatearFechaHoraLima(datos.horaIngreso || new Date().toISOString());
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ticket ${esc(datos.codigoTicket || '')} — Cochera SP</title>
      <style>
        body{font-family:'Segoe UI',sans-serif;max-width:300px;margin:0 auto;padding:14px;color:#111827;font-size:12px;line-height:1.45;}
        .hdr{text-align:center;border-bottom:2px dashed #1E3A8A;padding-bottom:8px;margin-bottom:10px;}
        .hdr h3{margin:0;color:#1E3A8A;font-size:15px;}
        .code-box{border:2px dashed #1E3A8A;background:#EFF6FF;border-radius:8px;padding:10px;text-align:center;margin:10px 0;}
        .code-val{font-family:monospace;font-size:22px;font-weight:800;letter-spacing:2px;color:#1E3A8A;}
        .row{display:flex;justify-content:space-between;margin:4px 0;}
        .mono{font-family:monospace;font-weight:700;}
        .foot{margin-top:10px;padding-top:8px;border-top:1px dashed #94A3B8;font-size:10px;color:#334155;}
      </style></head><body>
      <div class="hdr">
        <h3>COCHERA SP</h3>
        <div>RUC 10607991664 · Av. América Sur 3145, Trujillo</div>
        <div>Constancia / Ticket de Ingreso Vehicular</div>
      </div>
      <div class="code-box">
        <div style="font-size:10px;text-transform:uppercase;">Código Único de Verificación</div>
        <div class="code-val">${esc(datos.codigoTicket || '—')}</div>
      </div>
      <div class="row"><span>Placa:</span><span class="mono">${esc(datos.placa)}</span></div>
      <div class="row"><span>Vehículo:</span><span>${esc(datos.tipo || 'Automóvil')}${datos.esPreferencial ? ' (Accesible)' : ''}</span></div>
      <div class="row"><span>Ingreso:</span><span class="mono">${esc(fechaTxt)}</span></div>
      ${datos.codigoReserva ? `<div class="row"><span>Reserva web:</span><span class="mono">${esc(datos.codigoReserva)}</span></div>` : ''}
      ${datos.adelantoReserva > 0 ? `<div class="row"><span>Adelanto pagado:</span><span class="mono">S/ ${Number(datos.adelantoReserva).toFixed(2)}</span></div>` : ''}
      ${datos.nota ? `<div style="margin-top:6px;"><strong>Observaciones:</strong> ${esc(datos.nota)}</div>` : ''}
      <div class="foot"><strong>Ley N.° 29461:</strong> El establecimiento responde por la custodia del vehículo. En caso de extravío del ticket, el retiro procede previa verificación de DNI y Tarjeta de Identificación Vehicular (TIV) sin multas arbitrarias.</div>
    </body></html>`;
  }

  function imprimirTicketIngreso(datos) {
    if (!datos) return;
    const win = window.open('', '_blank', 'width=380,height=560');
    if (!win) { window.print(); return; }
    win.document.write(construirHtmlImpresionTicket(datos));
    win.document.close();
    win.focus();
    win.print();
  }

  function mostrarTicketIngresoModal(datos) {
    if (!datos) return;
    ultimoTicketGenerado = datos;
    const esc = window.escaparHtml;
    const fechaTxt = formatearFechaHoraLima(datos.horaIngreso || new Date().toISOString());
    if (modalTicketCodigo) modalTicketCodigo.textContent = datos.codigoTicket || '—';
    if (modalTicketCuerpo) {
      modalTicketCuerpo.innerHTML = `
        <div style="display:flex;justify-content:space-between;"><span>Placa:</span><strong class="mono">${esc(datos.placa)}</strong></div>
        <div style="display:flex;justify-content:space-between;"><span>Vehículo:</span><span>${esc(datos.tipo || 'Automóvil')}${datos.esPreferencial ? ' <span class="badge badge-primary" style="font-size:10px;">♿ Accesible</span>' : ''}</span></div>
        <div style="display:flex;justify-content:space-between;"><span>Ingreso (Perú):</span><span class="mono">${esc(fechaTxt)}</span></div>
        ${datos.codigoReserva ? `<div style="display:flex;justify-content:space-between;"><span>Reserva web:</span><span class="mono" style="color:#1E3A8A;font-weight:700;">${esc(datos.codigoReserva)}</span></div>` : ''}
        ${datos.adelantoReserva > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Adelanto pagado:</span><span class="mono" style="color:#065F46;font-weight:700;">S/ ${Number(datos.adelantoReserva).toFixed(2)}</span></div>` : ''}
        ${datos.nota ? `<div style="margin-top:6px;background:#FFFBEB;padding:6px 8px;border-radius:6px;font-size:12px;color:#92400E;"><strong>Nota:</strong> ${esc(datos.nota)}</div>` : ''}
      `;
    }
    if (modalTicketIngreso) modalTicketIngreso.classList.remove('hidden');
  }

  window.mostrarTicketIngresoModal = mostrarTicketIngresoModal;

  if (btnCerrarModalTicket) btnCerrarModalTicket.addEventListener('click', cerrarModalTicketIngreso);
  if (btnCerrarModalTicketX) btnCerrarModalTicketX.addEventListener('click', cerrarModalTicketIngreso);
  if (btnModalImprimirTicket) {
    btnModalImprimirTicket.addEventListener('click', () => imprimirTicketIngreso(ultimoTicketGenerado));
  }
  if (btnModalCopiarTicket) {
    btnModalCopiarTicket.addEventListener('click', async () => {
      const code = ultimoTicketGenerado?.codigoTicket;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        mostrarToast(`Código ${code} copiado.`);
      } catch (_) {
        mostrarToast(`Código de ticket: ${code}`);
      }
    });
  }

  function mostrarConstanciaIngreso({ codigoTicket, placa, tipo, nota, esPreferencial, horaIngreso, codigoReserva, adelantoReserva }) {
    const box = document.getElementById('box-ticket-ingreso');
    const det = document.getElementById('ticket-ingreso-detalle');
    const datosTicket = { codigoTicket, placa, tipo, nota, esPreferencial, horaIngreso, codigoReserva, adelantoReserva };
    ultimoTicketGenerado = datosTicket;
    if (box && det) {
      const fechaTxt = formatearFechaHoraLima(horaIngreso || new Date().toISOString());
      const esc = window.escaparHtml;
      const htmlInterno = `
        <div><strong>Cochera SP</strong> · RUC 10607991664 · Av. América Sur 3145, Trujillo</div>
        ${codigoTicket ? `<div style="margin:4px 0;"><strong>Código de Ticket:</strong> <span class="badge badge-primary mono" style="font-size:0.85rem;">${esc(codigoTicket)}</span></div>` : ''}
        <div><strong>Placa:</strong> <span class="mono">${esc(placa)}</span> · <strong>Vehículo:</strong> ${esc(tipo || 'Automóvil')}${esPreferencial ? ' (Espacio Accesible Ley 29973)' : ''}</div>
        <div><strong>Ingreso:</strong> <span class="mono">${esc(fechaTxt)}</span>${codigoReserva ? ` · <strong>Reserva:</strong> ${esc(codigoReserva)}` : ''}</div>
        ${nota ? `<div><strong>Bienes / Observaciones declaradas:</strong> ${esc(nota)}</div>` : ''}
        <div style="margin-top:4px;font-size:11px;">Ley N.° 29461: el establecimiento responde por la custodia del vehículo. En caso de extravío del ticket, se verifica con DNI, Carné de Extranjería o Pasaporte y Tarjeta de Identificación Vehicular (TIV) sin multas arbitrarias.</div>
      `;
      det.innerHTML = htmlInterno;
      box.classList.remove('hidden');
    }
    if (codigoTicket) {
      mostrarTicketIngresoModal(datosTicket);
    }
  }

  document.getElementById('btn-imprimir-ticket-ingreso')?.addEventListener('click', () => {
    if (ultimoTicketGenerado) {
      imprimirTicketIngreso(ultimoTicketGenerado);
      return;
    }
    const det = document.getElementById('ticket-ingreso-detalle');
    if (!det) return;
    const win = window.open('', '_blank', 'width=420,height=520');
    if (!win) { window.print(); return; }
    win.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Constancia de Ingreso — Cochera SP</title><style>body{font-family:sans-serif;padding:18px;font-size:13px;line-height:1.5;}</style></head><body><h3>Constancia de Ingreso Vehicular</h3>${det.innerHTML}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
  });

  function mostrarConstanciaSalida(salida) {
    const box = document.getElementById('box-comprobante-salida');
    const det = document.getElementById('comprobante-salida-detalle');
    if (!box || !det || !salida) return;
    const esc = window.escaparHtml;
    const monto = Number(salida.monto || 0).toFixed(2);
    const adelanto = Number(salida.adelantoReserva || 0);
    const saldoAFavor = Number(salida.saldoAFavor || 0);
    const totalOperacion = Number(salida.monto || 0) + adelanto;
    const notaSunat = salida.esCortesia
      ? `Salida de cortesía sin cobro (≤ 5 min)${salida.motivoCortesia ? ` · Motivo: ${salida.motivoCortesia}` : ''}.`
      : (totalOperacion >= 5
        ? 'Emitir boleta de venta obligatoria (desde S/ 5.00 · R.S. N.° 007-99/SUNAT · Nuevo RUS).'
        : 'Boleta de venta a solicitud del consumidor (operación menor a S/ 5.00 · Nuevo RUS).');
    const permanenciaTxt = salida.tiempo
      || `${Number(salida.tiempoHoras ?? 0)} h ${Number(salida.tiempoMinutos ?? 0)} min`;
    const ingresoTxt = salida.horaIngreso ? formatearFechaHoraLima(salida.horaIngreso) : null;
    const salidaTxt = salida.horaSalida ? formatearFechaHoraLima(salida.horaSalida) : null;
    const verificacionTxt = salida.verificacionSalida === 'SIN_TICKET_DNI'
      ? `Retiro sin ticket · Doc. ${salida.dniRetiro || '—'} + TIV verificados (Ley N.° 29461)`
      : `Ticket ${salida.codigoTicket || 'verificado'}`;
    const redondeoBcrp = Number(salida.redondeoBcrp || 0);
    const docComprobanteTxt = salida.documentoComprobante
      ? `<div><strong>Doc. Cliente (SUNAT):</strong> <span class="mono">${esc(salida.documentoComprobante)}</span></div>`
      : '';
    const conadisTxt = salida.esPreferencial
      ? `Espacio accesible CONADIS · DNI ${salida.dniConadis || '—'} · RUI ${salida.codigoConadis || '—'} (verificado en garita)`
      : (salida.verificacionConadis === 'RECHAZADO'
        ? 'Espacio accesible no acreditado en la salida: se registró como espacio regular.'
        : '');
    det.innerHTML = `
      <div><strong>Cochera SP</strong> · RUC 10607991664 · Av. América Sur 3145, Trujillo</div>
      <div><strong>Placa:</strong> <span class="mono">${esc(salida.placa)}</span> · <strong>Método:</strong> ${esc(salida.metodoPago)}</div>
      ${docComprobanteTxt}
      <div><strong>Verificación:</strong> <span class="mono">${esc(verificacionTxt)}</span></div>
      ${conadisTxt ? `<div><strong>Accesibilidad:</strong> <span class="mono">${esc(conadisTxt)}</span></div>` : ''}
      ${ingresoTxt && salidaTxt ? `<div><strong>Ingreso:</strong> <span class="mono">${esc(ingresoTxt)}</span> · <strong>Salida:</strong> <span class="mono">${esc(salidaTxt)}</span></div>` : ''}
      <div><strong>Permanencia:</strong> ${esc(permanenciaTxt)} · <strong>Total pagado:</strong> S/ ${esc(monto)}${adelanto > 0 ? ` (Adelanto descontado: S/ ${esc(adelanto.toFixed(2))})` : ''}${redondeoBcrp > 0 ? ` · Redondeo BCRP: -S/ ${esc(redondeoBcrp.toFixed(2))}` : ''}</div>
      ${saldoAFavor > 0 ? `<div style="margin-top:4px;color:#065F46;"><strong>Saldo a favor del cliente (devolución en garita):</strong> S/ ${esc(saldoAFavor.toFixed(2))}</div>` : ''}
      <div style="margin-top:4px;font-size:11px;">${esc(notaSunat)}</div>
    `;
    box.classList.remove('hidden');
  }

  document.getElementById('btn-imprimir-comprobante-salida')?.addEventListener('click', () => {
    const det = document.getElementById('comprobante-salida-detalle');
    if (!det) return;
    const win = window.open('', '_blank', 'width=420,height=520');
    if (!win) { window.print(); return; }
    win.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Constancia de Salida — Cochera SP</title><style>body{font-family:sans-serif;padding:18px;font-size:13px;line-height:1.5;}</style></head><body><h3>Constancia de Salida y Pago</h3>${det.innerHTML}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
  });

  if (formIngreso) {
    formIngreso.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (!validarPlaca(true)) {
        inputPlaca.focus();
        return;
      }

      const placa = inputPlaca.value.trim();
      const tipo = selectTipoIngreso.value;
      const notaValor = inputNotaIngreso ? inputNotaIngreso.value.trim() : '';
      if (/[<>]/.test(notaValor)) {
        mostrarToast('Las observaciones no pueden contener los símbolos < ni >.', true);
        if (inputNotaIngreso) inputNotaIngreso.focus();
        return;
      }

      const datosIngresoBase = {
        placa,
        tipo,
        nota: notaValor.length > 0 ? notaValor : null,
        esExtranjera: Boolean(checkExtranjeraIngreso?.checked)
      };

      if (window.reservasModulo && typeof window.reservasModulo.verificarReservaInmediata === 'function') {
        await window.reservasModulo.verificarReservaInmediata(placa);
      }

      const reservaActiva = window.reservasModulo
        && typeof window.reservasModulo.obtenerReservaDetectadaIngreso === 'function'
        ? window.reservasModulo.obtenerReservaDetectadaIngreso()
        : null;

      if (reservaActiva && reservaActiva.esPreferencial) {
        if (checkPreferencialIngreso && !checkPreferencialIngreso.checked) {
          checkPreferencialIngreso.checked = true;
          sincronizarConadisIngreso();
        }
        if (inputConadisDniIngreso && !inputConadisDniIngreso.value.trim() && reservaActiva.dniConadis) {
          inputConadisDniIngreso.value = reservaActiva.dniConadis;
        }
        if (inputConadisCodigoIngreso && !inputConadisCodigoIngreso.value.trim() && reservaActiva.codigoConadis) {
          inputConadisCodigoIngreso.value = reservaActiva.codigoConadis;
        }
      }

      const esPreferencial = Boolean(
        checkPreferencialIngreso?.checked
        || reservaActiva?.esPreferencial
      );
      const datosConadis = esPreferencial ? validarConadisIngreso() : null;
      if (esPreferencial && !datosConadis) {
        return;
      }

      const datosIngreso = {
        ...datosIngresoBase,
        esPreferencial,
        ...(datosConadis || {})
      };

      if (btnRegistrarIngreso) {
        btnRegistrarIngreso.classList.add('loading');
        btnRegistrarIngreso.disabled = true;
      }

      try {
        let ingreso;
        if (reservaActiva) {
          ingreso = await pedirApi(`/api/reservas/${reservaActiva.id}/confirmar`, {
            method: 'POST',
            body: JSON.stringify({
              nota: notaValor.length > 0 ? notaValor : null,
              ...(datosConadis || {})
            })
          });
        } else {
          ingreso = await pedirApi('/api/ingresos', {
            method: 'POST',
            body: JSON.stringify(datosIngreso)
          });
        }

        if (notaValor.length > 0) {
          guardarNotaLocal(placa, notaValor);
        } else {
          eliminarNotaLocal(placa);
        }

        mostrarToast(
          ingreso.mensaje || (reservaActiva ? 'Reserva confirmada e ingreso registrado.' : `Ingreso registrado: Placa [${placa}]`)
        );
        mostrarConstanciaIngreso({
          codigoTicket: ingreso.codigoTicket || null,
          placa: ingreso.placa || placa,
          tipo: ingreso.tipo || (tipo === 'auto' ? 'Automóvil / Camioneta' : 'Motocicleta'),
          nota: ingreso.nota ?? (notaValor || ''),
          esPreferencial: Boolean(ingreso.esPreferencial ?? datosIngreso.esPreferencial),
          horaIngreso: ingreso.horaIngreso,
          codigoReserva: ingreso.codigoReserva || reservaActiva?.codigo || null,
          adelantoReserva: ingreso.adelantoReserva || reservaActiva?.montoAdelanto || 0
        });
        limpiarFormularioIngreso();
      } catch (error) {
        mostrarToast(error.message, true);
      } finally {
        if (btnRegistrarIngreso) {
          btnRegistrarIngreso.classList.remove('loading');
          btnRegistrarIngreso.disabled = false;
        }
      }
    });
  }

  const cardModuloSalida = document.getElementById('card-modulo-salida');
  const btnBackToMenuSalida = document.getElementById('btn-back-to-menu-salida');
  const inputBuscarPlaca = document.getElementById('input-buscar-placa');
  const tablaActivosBody = document.getElementById('tabla-activos-body');
  const listaActivosVacia = document.getElementById('lista-activos-vacia');
  const salidaVacio = document.getElementById('salida-vacio');
  const salidaResumen = document.getElementById('salida-resumen');
  const salidaPlaca = document.getElementById('salida-placa');
  const salidaTicket = document.getElementById('salida-ticket');
  const salidaTipo = document.getElementById('salida-tipo');
  const salidaHoraEntrada = document.getElementById('salida-hora-entrada');
  const salidaTiempo = document.getElementById('salida-tiempo');
  const salidaTarifa = document.getElementById('salida-tarifa');
  const salidaAdelantoRow = document.getElementById('salida-adelanto-row');
  const salidaAdelanto = document.getElementById('salida-adelanto');
  const salidaRedondeoRow = document.getElementById('salida-redondeo-row');
  const salidaRedondeo = document.getElementById('salida-redondeo');
  const salidaAdelantoNota = document.getElementById('salida-adelanto-nota');
  const salidaMonto = document.getElementById('salida-monto');
  const selectVerificacionSalida = document.getElementById('select-verificacion-salida');
  const grupoVerificarTicket = document.getElementById('grupo-verificar-ticket');
  const inputVerificarTicket = document.getElementById('input-verificar-ticket');
  const grupoSinTicketDni = document.getElementById('grupo-sin-ticket-dni');
  const inputDniRetiro = document.getElementById('input-dni-retiro');
  const checkTivVerificada = document.getElementById('check-tiv-verificada');
  const selectMetodoPago = document.getElementById('select-metodo-pago');
  const avisoTopeEfectivo = document.getElementById('aviso-tope-efectivo');
  const wrapTogglePagoMixto = document.getElementById('wrap-toggle-pago-mixto');
  const btnTogglePagoMixto = document.getElementById('btn-toggle-pago-mixto');
  const boxPagoMixto = document.getElementById('box-pago-mixto');
  const inputMontoPago1 = document.getElementById('input-monto-pago-1');
  const selectMetodoPago2 = document.getElementById('select-metodo-pago-2');
  const resumenPagoMixto = document.getElementById('resumen-pago-mixto');
  const btnRegistrarSalida = document.getElementById('btn-registrar-salida');
  const btnCancelarSalida = document.getElementById('btn-cancelar-salida');
  const salidaNotaContainer = document.getElementById('salida-nota-container');
  const boxCortesiaSalida = document.getElementById('box-cortesia-salida');
  const badgeCortesiaRestante = document.getElementById('badge-cortesia-restante');
  const selectMotivoCortesia = document.getElementById('select-motivo-cortesia');
  const btnSalidaCortesia = document.getElementById('btn-salida-cortesia');
  const selectEspacioAccesibleSalida = document.getElementById('select-espacio-accesible-salida');
  const grupoConadisSalida = document.getElementById('grupo-conadis-salida');
  const avisoConadisIngreso = document.getElementById('aviso-conadis-ingreso');
  const inputDniConadisSalida = document.getElementById('input-dni-conadis-salida');
  const inputCodigoConadisSalida = document.getElementById('input-codigo-conadis-salida');
  const checkVerificacionConadisSalida = document.getElementById('check-verificacion-conadis-salida');

  let activos = [];
  let tarifasSalida = [];
  let activoSeleccionado = null;
  let pagoMixtoActivo = false;
  let saldoNetoExactoActual = 0;
  let timerCortesiaSalida = null;

  function detenerTimerCortesia() {
    if (timerCortesiaSalida) {
      clearInterval(timerCortesiaSalida);
      timerCortesiaSalida = null;
    }
  }

  function actualizarOpcionesMetodo2() {
    if (!selectMetodoPago || !selectMetodoPago2) return;
    const m1 = selectMetodoPago.value;
    Array.from(selectMetodoPago2.options).forEach((opt) => {
      opt.disabled = opt.value === m1;
    });
    if (selectMetodoPago2.value === m1) {
      const alt = Array.from(selectMetodoPago2.options).find((opt) => !opt.disabled);
      if (alt) selectMetodoPago2.value = alt.value;
    }
  }

  function actualizarResumenPagoMixto() {
    if (!pagoMixtoActivo || !resumenPagoMixto || !selectMetodoPago || !selectMetodoPago2) return;
    const m1Nombre = selectMetodoPago.value;
    const m2Nombre = selectMetodoPago2.value;
    const m1Val = Number(inputMontoPago1?.value || 0);
    if (!Number.isFinite(m1Val) || m1Val <= 0 || m1Val >= saldoNetoExactoActual) {
      resumenPagoMixto.textContent = `Ingrese un monto mayor a S/ 0.00 y menor a S/ ${saldoNetoExactoActual.toFixed(2)}.`;
      resumenPagoMixto.style.color = '#DC2626';
      return;
    }
    const m1Red = Number(m1Val.toFixed(2));
    const m2Raw = Number((saldoNetoExactoActual - m1Red).toFixed(2));
    const aplicarBcrp = (m, nom) => (nom === 'Efectivo' ? Number((Math.floor((m * 10) + 1e-9) / 10).toFixed(2)) : m);
    const m1Final = aplicarBcrp(m1Red, m1Nombre);
    const m2Final = aplicarBcrp(m2Raw, m2Nombre);
    const redondeoMix = Number(Math.max(0, (m1Red - m1Final) + (m2Raw - m2Final)).toFixed(2));
    const totalMix = Number((m1Final + m2Final).toFixed(2));
    const efectivoMix = (m1Nombre === 'Efectivo' ? m1Final : 0) + (m2Nombre === 'Efectivo' ? m2Final : 0);

    if (efectivoMix >= 2000) {
      resumenPagoMixto.textContent = 'La parte en Efectivo no puede ser igual o mayor a S/ 2,000.00 (Ley N.° 28194).';
      resumenPagoMixto.style.color = '#DC2626';
      return;
    }

    resumenPagoMixto.style.color = '#0F172A';
    resumenPagoMixto.textContent = `${m1Nombre}: S/ ${m1Final.toFixed(2)} + ${m2Nombre}: S/ ${m2Final.toFixed(2)} = Total S/ ${totalMix.toFixed(2)}${redondeoMix > 0 ? ` (Redondeo BCRP -S/ ${redondeoMix.toFixed(2)})` : ''}`;
    if (salidaMonto) salidaMonto.textContent = `S/ ${totalMix.toFixed(2)}`;
  }

  function resetearPagoMixto() {
    pagoMixtoActivo = false;
    if (boxPagoMixto) boxPagoMixto.classList.add('hidden');
    if (inputMontoPago1) inputMontoPago1.value = '';
    if (btnTogglePagoMixto) btnTogglePagoMixto.textContent = '+ Complementar con otro método de pago';
    actualizarOpcionesMetodo2();
  }

  function formatearHora(fechaISO) {
    return window.formatearHoraPeru(fechaISO, false);
  }

  function calcularCobro(horaIngreso) {
    const ahoraMs = Date.now() + desfaseRelojMs;
    const diffMs = Math.max(0, ahoraMs - new Date(horaIngreso).getTime());
    const horas = Math.floor(diffMs / 3600000);
    const minutos = Math.floor((diffMs % 3600000) / 60000);
    const hayFraccion = (diffMs % 3600000 > 0) || horas === 0;
    return { horas, minutos, hayFraccion, diffMs };
  }

  function tarifaDeTipo(tipo) {
    return tarifasSalida.find((t) => t.tipo === tipo);
  }

  function montoDeCobro(tarifa, cobro) {
    return cobro.horas * tarifa.precioHora + (cobro.hayFraccion ? tarifa.precioFraccion : 0);
  }

  async function cargarSalida() {
    try {
      activos = await pedirApi('/api/salidas/activos');
    } catch (_) {
      activos = await pedirApi('/api/ingresos/activos');
    }
    tarifasSalida = await pedirApi('/api/tarifas');
    activoSeleccionado = null;
    if (inputBuscarPlaca) inputBuscarPlaca.value = '';
    renderListaActivos();
    mostrarResumen(null);
  }

  function coincideBusquedaSalida(activo, busqueda) {
    const filtro = busqueda.replace(/[^A-Z0-9]/g, '');
    if (!filtro) return true;
    const placaLimpia = String(activo.placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const ticketLimpio = String(activo.codigoTicket || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return placaLimpia.includes(filtro) || ticketLimpio.includes(filtro);
  }

  function renderListaActivos() {
    if (!tablaActivosBody) return;

    const busqueda = (inputBuscarPlaca?.value || '').trim().toUpperCase();
    const filtrados = activos.filter((a) => coincideBusquedaSalida(a, busqueda));

    tablaActivosBody.innerHTML = filtrados.map((a) => `
      <tr class="fila-activo ${activoSeleccionado && String(activoSeleccionado.id) === String(a.id) ? 'seleccionada' : ''}" data-id="${Number(a.id)}">
        <td class="mono" style="font-weight: 700;">
          ${window.escaparHtml(a.placa)}
          ${a.codigoTicket ? `<div style="font-size: 11px; color: #1E3A8A; font-weight: 600;">${window.escaparHtml(a.codigoTicket)}</div>` : ''}
        </td>
        <td>${window.escaparHtml(a.tipo)}${a.esPreferencial ? ' <span class="badge badge-primary" style="font-size: 10px;">Accesible</span>' : ''}</td>
        <td class="mono">${window.escaparHtml(formatearHora(a.horaIngreso))}</td>
        <td>
          <button type="button" class="btn btn-secondary btn-sm btn-seleccionar-activo" data-id="${Number(a.id)}">
            Seleccionar
          </button>
        </td>
      </tr>
    `).join('');

    tablaActivosBody.querySelectorAll('.fila-activo').forEach((fila) => {
      fila.addEventListener('click', () => seleccionarActivo(fila.getAttribute('data-id')));
    });

    if (listaActivosVacia) {
      listaActivosVacia.textContent = activos.length > 0
        ? 'Sin resultados para esa placa o código de ticket.'
        : 'No hay vehículos en cochera.';
      listaActivosVacia.style.display = filtrados.length === 0 ? '' : 'none';
    }
  }

  function guardarNotaLocal(placa, nota) {
    try {
      const limpia = String(placa || '').replace(/[^A-Z0-9]/g, '');
      if (!limpia) return;
      if (nota && nota.trim().length > 0) {
        localStorage.setItem(`cochera_nota_${limpia}`, nota.trim());
      } else {
        localStorage.removeItem(`cochera_nota_${limpia}`);
      }
    } catch (_) {}
  }

  function obtenerNotaLocal(placa) {
    try {
      const limpia = String(placa || '').replace(/[^A-Z0-9]/g, '');
      if (!limpia) return '';
      return localStorage.getItem(`cochera_nota_${limpia}`) || '';
    } catch (_) {
      return '';
    }
  }

  function eliminarNotaLocal(placa) {
    try {
      const limpia = String(placa || '').replace(/[^A-Z0-9]/g, '');
      if (limpia) localStorage.removeItem(`cochera_nota_${limpia}`);
    } catch (_) {}
  }

  function renderNotaSalida(activo) {
    if (!salidaNotaContainer) return;

    salidaNotaContainer.innerHTML = '';
    if (!activo) return;

    const notaApi = typeof activo.nota === 'string' ? activo.nota.trim() : '';
    const notaLocal = obtenerNotaLocal(activo.placa);
    const nota = notaApi || notaLocal;

    if (nota.length > 0) {
      const card = document.createElement('div');
      card.className = 'callout-nota callout-nota-alerta';

      const header = document.createElement('div');
      header.className = 'callout-nota-header';

      const titulo = document.createElement('span');
      titulo.className = 'callout-nota-titulo';
      titulo.textContent = 'Observación registrada al ingreso:';

      header.appendChild(titulo);

      const texto = document.createElement('p');
      texto.className = 'callout-nota-texto';
      texto.textContent = nota;

      const meta = document.createElement('div');
      meta.className = 'callout-nota-meta';
      meta.style.fontSize = '11px';
      meta.style.marginTop = '6px';
      meta.style.color = '#92400E';
      meta.style.display = 'flex';
      meta.style.alignItems = 'center';
      meta.style.gap = '6px';
      meta.style.fontWeight = '500';

      const nombreUsuario = activo.usuarioIngreso || 'Recepcionista';
      const idUsuario = Number(activo.idUsuarioIngreso || activo.idUsuario || 2);
      const horaTexto = formatearHora(activo.horaIngreso);

      meta.innerHTML = `<span aria-hidden="true">👤</span> Registrado por: <strong>${window.escaparHtml(nombreUsuario)}</strong> (ID: #${idUsuario}) · ${window.escaparHtml(horaTexto)}`;

      card.appendChild(header);
      card.appendChild(texto);
      card.appendChild(meta);
      salidaNotaContainer.appendChild(card);
    } else {
      const neutro = document.createElement('div');
      neutro.className = 'callout-nota-neutro';

      const texto = document.createElement('span');
      texto.className = 'callout-nota-texto-neutro';
      texto.textContent = 'Sin observaciones registradas';

      neutro.appendChild(texto);
      salidaNotaContainer.appendChild(neutro);
    }
  }

  function mostrarResumen(activo) {
    if (!salidaResumen || !salidaVacio) return;
    detenerTimerCortesia();

    if (!activo) {
      salidaResumen.style.display = 'none';
      salidaVacio.style.display = '';
      if (salidaNotaContainer) salidaNotaContainer.innerHTML = '';
      if (boxCortesiaSalida) boxCortesiaSalida.classList.add('hidden');
      if (selectMotivoCortesia) selectMotivoCortesia.value = '';
      if (avisoTopeEfectivo) avisoTopeEfectivo.classList.add('hidden');
      resetearPagoMixto();
      resetearVerificacionSalida();
      resetearConadisSalida();
      return;
    }

    const cobro = calcularCobro(activo.horaIngreso);
    const tarifaActual = tarifaDeTipo(activo.tipo);
    const tarifaAplicada = (activo.tarifaHora !== null && activo.tarifaHora !== undefined && activo.tarifaFraccion !== null && activo.tarifaFraccion !== undefined)
      ? { precioHora: Number(activo.tarifaHora), precioFraccion: Number(activo.tarifaFraccion) }
      : tarifaActual;

    salidaPlaca.textContent = activo.placa;
    if (salidaTicket) salidaTicket.textContent = activo.codigoTicket || 'Sin código';
    salidaTipo.textContent = activo.tipo;
    salidaHoraEntrada.textContent = formatearHora(activo.horaIngreso);
    salidaTiempo.textContent = `${cobro.horas} h ${cobro.minutos} min`;

    renderNotaSalida(activo);

    const adelanto = Number(activo.adelantoReserva || 0);
    if (salidaAdelantoRow && salidaAdelanto) {
      if (adelanto > 0) {
        const sufijoCod = activo.codigoReserva ? ` (${activo.codigoReserva})` : '';
        salidaAdelanto.textContent = `-S/ ${adelanto.toFixed(2)}${sufijoCod}`;
        salidaAdelantoRow.style.display = '';
      } else {
        salidaAdelantoRow.style.display = 'none';
      }
    }

    if (tarifaAplicada) {
      const bruto = montoDeCobro(tarifaAplicada, cobro);
      const netoExacto = Math.max(0, Number((bruto - adelanto).toFixed(2)));
      saldoNetoExactoActual = netoExacto;

      const optEfectivo = selectMetodoPago
        ? Array.from(selectMetodoPago.options).find((o) => o.value === 'Efectivo')
        : null;
      const superaTopeEfectivo = netoExacto >= 2000;
      if (optEfectivo) {
        optEfectivo.disabled = superaTopeEfectivo && !pagoMixtoActivo;
      }
      if (superaTopeEfectivo && !pagoMixtoActivo && selectMetodoPago && selectMetodoPago.value === 'Efectivo') {
        selectMetodoPago.value = 'Yape';
      }
      if (avisoTopeEfectivo) {
        avisoTopeEfectivo.classList.toggle('hidden', !superaTopeEfectivo);
      }
      actualizarOpcionesMetodo2();

      const metodoActual = selectMetodoPago?.value || 'Efectivo';
      const neto = metodoActual === 'Efectivo'
        ? Number((Math.floor((netoExacto * 10) + 1e-9) / 10).toFixed(2))
        : netoExacto;
      const redondeoAplicado = Number(Math.max(0, netoExacto - neto).toFixed(2));
      if (salidaRedondeoRow && salidaRedondeo) {
        if (!pagoMixtoActivo && redondeoAplicado > 0) {
          salidaRedondeo.textContent = `-S/ ${redondeoAplicado.toFixed(2)}`;
          salidaRedondeoRow.style.display = '';
        } else {
          salidaRedondeoRow.style.display = 'none';
        }
      }
      const cubiertoPorAdelanto = adelanto > 0 && neto === 0;
      if (salidaAdelantoNota) {
        salidaAdelantoNota.textContent = 'Saldo cubierto por adelanto web (S/ 0.00) — no requiere cobro adicional en garita.';
        salidaAdelantoNota.classList.toggle('hidden', !cubiertoPorAdelanto);
      }
      const grupoMetodoPago = selectMetodoPago ? selectMetodoPago.closest('.form-group') : null;
      if (grupoMetodoPago) {
        grupoMetodoPago.classList.toggle('hidden', cubiertoPorAdelanto);
      }
      if (wrapTogglePagoMixto) {
        wrapTogglePagoMixto.classList.toggle('hidden', cubiertoPorAdelanto || netoExacto <= 0.10);
      }
      const grupoDocSunat = document.getElementById('grupo-doc-sunat');
      if (grupoDocSunat) {
        grupoDocSunat.classList.toggle('hidden', neto < 700);
      }
      salidaTarifa.textContent = `S/ ${tarifaAplicada.precioHora.toFixed(2)} /h + S/ ${tarifaAplicada.precioFraccion.toFixed(2)} fracción`;
      salidaMonto.textContent = `S/ ${neto.toFixed(2)}`;
      if (pagoMixtoActivo) actualizarResumenPagoMixto();
    } else {
      saldoNetoExactoActual = 0;
      const grupoDocSunat = document.getElementById('grupo-doc-sunat');
      if (grupoDocSunat) grupoDocSunat.classList.add('hidden');
      if (salidaRedondeoRow) salidaRedondeoRow.style.display = 'none';
      if (salidaAdelantoNota) salidaAdelantoNota.classList.add('hidden');
      if (avisoTopeEfectivo) avisoTopeEfectivo.classList.add('hidden');
      if (wrapTogglePagoMixto) wrapTogglePagoMixto.classList.add('hidden');
      salidaTarifa.textContent = 'Sin tarifa vigente';
      salidaMonto.textContent = 'S/ —';
    }

    const actualizarEstadoCortesiaEnVivo = () => {
      if (!boxCortesiaSalida || !activoSeleccionado || activoSeleccionado.id !== activo.id) {
        detenerTimerCortesia();
        return;
      }
      const cActual = calcularCobro(activo.horaIngreso);
      if (salidaTiempo) salidaTiempo.textContent = `${cActual.horas} h ${cActual.minutos} min`;
      const restanteMs = Math.max(0, (5 * 60 * 1000) - cActual.diffMs);
      const elegible = !activo.codigoReserva && adelanto <= 0 && restanteMs > 0;
      boxCortesiaSalida.classList.toggle('hidden', !elegible);
      if (elegible && badgeCortesiaRestante) {
        const segTot = Math.ceil(restanteMs / 1000);
        const mm = String(Math.floor(segTot / 60)).padStart(2, '0');
        const ss = String(segTot % 60).padStart(2, '0');
        badgeCortesiaRestante.textContent = `S/ 0.00 · Quedan ${mm}:${ss}`;
      } else if (!elegible) {
        if (selectMotivoCortesia) selectMotivoCortesia.value = '';
        detenerTimerCortesia();
      }
    };

    actualizarEstadoCortesiaEnVivo();
    if (!activo.codigoReserva && adelanto <= 0 && cobro.diffMs <= 5 * 60 * 1000) {
      timerCortesiaSalida = setInterval(actualizarEstadoCortesiaEnVivo, 1000);
    }

    salidaVacio.style.display = 'none';
    salidaResumen.style.display = '';
    if (selectMetodoPago) selectMetodoPago.focus();
  }

  function actualizarControlesConadisSalida() {
    const esAccesible = selectEspacioAccesibleSalida?.value === 'SI';
    if (grupoConadisSalida) grupoConadisSalida.classList.toggle('hidden', !esAccesible);
    if (!esAccesible) {
      if (inputDniConadisSalida) inputDniConadisSalida.value = '';
      if (inputCodigoConadisSalida) inputCodigoConadisSalida.value = '';
      if (checkVerificacionConadisSalida) checkVerificacionConadisSalida.checked = false;
      if (avisoConadisIngreso) avisoConadisIngreso.classList.add('hidden');
    }
  }

  function resetearConadisSalida() {
    if (selectEspacioAccesibleSalida) selectEspacioAccesibleSalida.value = 'NO';
    if (inputDniConadisSalida) inputDniConadisSalida.value = '';
    if (inputCodigoConadisSalida) inputCodigoConadisSalida.value = '';
    if (checkVerificacionConadisSalida) checkVerificacionConadisSalida.checked = false;
    if (avisoConadisIngreso) avisoConadisIngreso.classList.add('hidden');
    actualizarControlesConadisSalida();
  }

  function precargarConadisDesdeActivo(activo) {
    if (!activo || !activo.esPreferencial) return;
    if (selectEspacioAccesibleSalida) selectEspacioAccesibleSalida.value = 'SI';
    if (inputDniConadisSalida) inputDniConadisSalida.value = activo.dniConadis || '';
    if (inputCodigoConadisSalida) inputCodigoConadisSalida.value = activo.codigoConadis || '';
    if (checkVerificacionConadisSalida) checkVerificacionConadisSalida.checked = false;
    if (avisoConadisIngreso) {
      avisoConadisIngreso.textContent = 'Este vehículo fue registrado al ingreso en un espacio accesible. Verifique nuevamente el distintivo y el DNI antes de cerrar la salida.';
      avisoConadisIngreso.classList.remove('hidden');
    }
    actualizarControlesConadisSalida();
  }

  function construirPayloadConadisSalida() {
    const esAccesible = selectEspacioAccesibleSalida?.value === 'SI';
    if (!esAccesible) return { esPreferencial: false };

    const dni = (inputDniConadisSalida?.value || '').trim().replace(/\D/g, '');
    if (!window.esDniValido(dni)) {
      mostrarToast('Ingrese el DNI válido (8 dígitos) de la persona con discapacidad.', true);
      inputDniConadisSalida?.focus();
      return null;
    }

    const codigoRaw = (inputCodigoConadisSalida?.value || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const matchRui = codigoRaw.match(/^(?:RD[\s.:-]*)?(\d{1,10})$/);
    const numeroRui = matchRui ? matchRui[1].replace(/^0+/, '') : '';
    if (!numeroRui) {
      mostrarToast('Ingrese el RUI del carné CONADIS (ej. RD 390 o 390). No se aceptan letras distintas de RD ni el número 0.', true);
      inputCodigoConadisSalida?.focus();
      return null;
    }

    if (!checkVerificacionConadisSalida?.checked) {
      mostrarToast('Confirme haber verificado físicamente el distintivo vehicular CONADIS y el DNI de la persona con discapacidad.', true);
      checkVerificacionConadisSalida?.focus();
      return null;
    }

    return {
      esPreferencial: true,
      dniConadis: dni,
      codigoConadis: `RD ${numeroRui}`,
      verificacionConadisFisica: true
    };
  }

  if (selectEspacioAccesibleSalida) {
    selectEspacioAccesibleSalida.addEventListener('change', actualizarControlesConadisSalida);
  }
  if (inputDniConadisSalida) {
    inputDniConadisSalida.addEventListener('input', () => {
      inputDniConadisSalida.value = inputDniConadisSalida.value.replace(/\D/g, '').slice(0, 8);
    });
  }
  if (inputCodigoConadisSalida) {
    inputCodigoConadisSalida.addEventListener('input', () => {
      inputCodigoConadisSalida.value = inputCodigoConadisSalida.value.toUpperCase();
    });
  }

  function actualizarControlesVerificacionSalida() {
    const modo = selectVerificacionSalida?.value || 'TICKET';
    const sinTicket = modo === 'SIN_TICKET_DNI';
    if (grupoVerificarTicket) grupoVerificarTicket.classList.toggle('hidden', sinTicket);
    if (grupoSinTicketDni) grupoSinTicketDni.classList.toggle('hidden', !sinTicket);
  }

  function resetearVerificacionSalida() {
    if (selectVerificacionSalida) selectVerificacionSalida.value = 'TICKET';
    if (inputVerificarTicket) inputVerificarTicket.value = '';
    if (inputDniRetiro) inputDniRetiro.value = '';
    if (checkTivVerificada) checkTivVerificada.checked = false;
    actualizarControlesVerificacionSalida();
  }

  function construirPayloadVerificacionSalida() {
    const verificacionSalida = selectVerificacionSalida?.value || 'TICKET';
    if (verificacionSalida === 'SIN_TICKET_DNI') {
      const dniRetiro = (inputDniRetiro?.value || '').trim();
      if (!window.esDniValido(dniRetiro)) {
        mostrarToast('Protocolo Sin Ticket (Ley 29461): ingrese un DNI peruano real de 8 dígitos (no secuencial ni repetido).', true);
        inputDniRetiro?.focus();
        return null;
      }
      if (!checkTivVerificada?.checked) {
        mostrarToast('Confirme haber verificado físicamente el DNI y la Tarjeta de Identificación Vehicular (TIV).', true);
        checkTivVerificada?.focus();
        return null;
      }
      return { verificacionSalida, dniRetiro, tivVerificada: true };
    }

    const codigoIngresado = (inputVerificarTicket?.value || '').trim().toUpperCase();
    if (!codigoIngresado && activoSeleccionado?.codigoTicket) {
      mostrarToast('Ingrese el código del ticket para verificar la salida o use el protocolo Sin Ticket (DNI + TIV).', true);
      inputVerificarTicket?.focus();
      return null;
    }
    if (codigoIngresado && activoSeleccionado?.codigoTicket && codigoIngresado !== activoSeleccionado.codigoTicket.toUpperCase()) {
      mostrarToast(`El código ingresado (${codigoIngresado}) no coincide con el ticket ${activoSeleccionado.codigoTicket} de esta placa.`, true);
      inputVerificarTicket?.focus();
      return null;
    }
    return {
      verificacionSalida: 'TICKET',
      ...(codigoIngresado ? { codigoTicket: codigoIngresado } : {})
    };
  }

  if (selectVerificacionSalida) {
    selectVerificacionSalida.addEventListener('change', actualizarControlesVerificacionSalida);
  }
  if (inputVerificarTicket) {
    inputVerificarTicket.addEventListener('input', () => {
      inputVerificarTicket.value = inputVerificarTicket.value.toUpperCase().replace(/\s+/g, '');
    });
  }

  function seleccionarActivo(id) {
    const activo = activos.find((a) => String(a.id) === String(id));
    if (!activo) return;

    activoSeleccionado = activo;
    resetearVerificacionSalida();
    resetearConadisSalida();
    precargarConadisDesdeActivo(activo);

    tablaActivosBody?.querySelectorAll('.fila-activo').forEach((fila) => {
      fila.classList.toggle('seleccionada', fila.getAttribute('data-id') === String(id));
    });

    mostrarResumen(activo);
  }

  function limpiarSalida() {
    activoSeleccionado = null;
    if (inputBuscarPlaca) inputBuscarPlaca.value = '';
    renderListaActivos();
    mostrarResumen(null);
    if (inputBuscarPlaca) inputBuscarPlaca.focus();
  }

  if (cardModuloSalida) {
    cardModuloSalida.addEventListener('click', async () => {
      mostrarPantalla('salida');

      try {
        await cargarSalida();
      } catch (error) {
        mostrarToast(error.message, true);
      }
    });
  }

  if (btnBackToMenuSalida) {
    btnBackToMenuSalida.addEventListener('click', () => {
      mostrarPantalla('dashboard');
    });
  }

  if (inputBuscarPlaca) {
    inputBuscarPlaca.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const primera = tablaActivosBody?.querySelector('.fila-activo');
        if (primera) seleccionarActivo(primera.getAttribute('data-id'));
      }
    });

    inputBuscarPlaca.addEventListener('input', () => {
      inputBuscarPlaca.value = inputBuscarPlaca.value.toUpperCase().replace(/\s+/g, '');
      renderListaActivos();
    });
  }

  if (btnCancelarSalida) {
    btnCancelarSalida.addEventListener('click', limpiarSalida);
  }

  if (selectMetodoPago) {
    selectMetodoPago.addEventListener('change', () => {
      actualizarOpcionesMetodo2();
      if (activoSeleccionado) mostrarResumen(activoSeleccionado);
    });
  }

  if (btnTogglePagoMixto) {
    btnTogglePagoMixto.addEventListener('click', () => {
      pagoMixtoActivo = !pagoMixtoActivo;
      if (boxPagoMixto) boxPagoMixto.classList.toggle('hidden', !pagoMixtoActivo);
      btnTogglePagoMixto.textContent = pagoMixtoActivo
        ? '− Quitar segundo método de pago'
        : '+ Complementar con otro método de pago';
      if (pagoMixtoActivo && inputMontoPago1 && !inputMontoPago1.value && saldoNetoExactoActual > 0.20) {
        inputMontoPago1.value = (saldoNetoExactoActual / 2).toFixed(2);
      }
      actualizarOpcionesMetodo2();
      if (activoSeleccionado) mostrarResumen(activoSeleccionado);
    });
  }

  if (inputMontoPago1) {
    inputMontoPago1.addEventListener('input', actualizarResumenPagoMixto);
  }
  if (selectMetodoPago2) {
    selectMetodoPago2.addEventListener('change', actualizarResumenPagoMixto);
  }

  if (btnRegistrarSalida) {
    btnRegistrarSalida.addEventListener('click', async () => {
      if (!activoSeleccionado) {
        mostrarToast('Seleccione un vehículo de la lista.', true);
        return;
      }

      const datosVerif = construirPayloadVerificacionSalida();
      if (!datosVerif) return;

      const datosConadis = construirPayloadConadisSalida();
      if (!datosConadis) return;

      const metodo = selectMetodoPago?.value || 'Efectivo';
      const payloadCobro = {
        estadiaId: activoSeleccionado.id,
        metodoPago: metodo,
        ...datosVerif,
        ...datosConadis
      };

      if (pagoMixtoActivo && saldoNetoExactoActual > 0) {
        const m1 = Number(inputMontoPago1?.value || 0);
        const m2 = selectMetodoPago2?.value || '';
        if (!Number.isFinite(m1) || m1 <= 0 || m1 >= saldoNetoExactoActual) {
          mostrarToast(`En pago mixto, ingrese un primer monto entre S/ 0.01 y S/ ${(saldoNetoExactoActual - 0.01).toFixed(2)}.`, true);
          inputMontoPago1?.focus();
          return;
        }
        if (!m2 || m2 === metodo) {
          mostrarToast('Seleccione un segundo método de pago distinto al principal.', true);
          return;
        }
        payloadCobro.metodoPago2 = m2;
        payloadCobro.montoPago1 = Number(m1.toFixed(2));
      }

      const inputDocSunat = document.getElementById('input-doc-sunat');
      const docSunatVal = (inputDocSunat?.value || '').trim();
      if (saldoNetoExactoActual >= 700) {
        const docFinal = docSunatVal || datosVerif.dniRetiro || '';
        const esDniOk = window.esDniValido ? window.esDniValido(docFinal) : /^\d{8}$/.test(docFinal);
        const esRucOk = /^(10|15|17|20)\d{9}$/.test(docFinal);
        if (!esDniOk && !esRucOk) {
          mostrarToast('Por norma SUNAT, desde S/ 700.00 debe ingresar un DNI (8 dígitos) o RUC (11 dígitos) válido.', true);
          inputDocSunat?.focus();
          return;
        }
        payloadCobro.documentoComprobante = docFinal;
      } else if (docSunatVal) {
        payloadCobro.documentoComprobante = docSunatVal;
      }

      btnRegistrarSalida.classList.add('loading');
      btnRegistrarSalida.disabled = true;

      try {
        const respuesta = await pedirApi('/api/salidas', {
          method: 'POST',
          body: JSON.stringify(payloadCobro)
        });

        eliminarNotaLocal(activoSeleccionado.placa);

        mostrarToast(respuesta.mensaje || 'Salida registrada exitosamente.');
        if (respuesta?.salida) {
          mostrarConstanciaSalida(respuesta.salida);
        }
        await cargarSalida();
      } catch (error) {
        mostrarToast(error.message, true);
      } finally {
        btnRegistrarSalida.classList.remove('loading');
        btnRegistrarSalida.disabled = false;
      }
    });
  }

  if (btnSalidaCortesia) {
    btnSalidaCortesia.addEventListener('click', async () => {
      if (!activoSeleccionado) {
        mostrarToast('Seleccione un vehículo de la lista.', true);
        return;
      }

      const datosVerif = construirPayloadVerificacionSalida();
      if (!datosVerif) return;

      const datosConadis = construirPayloadConadisSalida();
      if (!datosConadis) return;

      const motivoCortesia = (selectMotivoCortesia?.value || '').trim();
      if (!motivoCortesia) {
        mostrarToast('Seleccione el motivo de la salida de cortesía.', true);
        if (selectMotivoCortesia) selectMotivoCortesia.focus();
        return;
      }

      btnSalidaCortesia.classList.add('loading');
      btnSalidaCortesia.disabled = true;
      if (btnRegistrarSalida) btnRegistrarSalida.disabled = true;

      try {
        const respuesta = await pedirApi('/api/salidas', {
          method: 'POST',
          body: JSON.stringify({
            estadiaId: activoSeleccionado.id,
            esCortesia: true,
            motivoCortesia,
            ...datosVerif,
            ...datosConadis
          })
        });

        eliminarNotaLocal(activoSeleccionado.placa);
        mostrarToast(respuesta.mensaje || 'Salida de cortesía registrada (S/ 0.00).');
        if (respuesta?.salida) {
          mostrarConstanciaSalida(respuesta.salida);
        }
        await cargarSalida();
      } catch (error) {
        mostrarToast(error.message, true);
      } finally {
        btnSalidaCortesia.classList.remove('loading');
        btnSalidaCortesia.disabled = false;
        if (btnRegistrarSalida) btnRegistrarSalida.disabled = false;
      }
    });
  }

  const btnVolverADispLogin = document.getElementById('btn-volver-a-disponibilidad-desde-login');
  if (btnVolverADispLogin) {
    btnVolverADispLogin.addEventListener('click', () => {
      window.location.hash = '#disponibilidad';
      mostrarPantalla('disponibilidad');
    });
  }

  const cardModuloDisponibilidad = document.getElementById('card-modulo-disponibilidad');
  if (cardModuloDisponibilidad) {
    cardModuloDisponibilidad.addEventListener('click', () => {
      mostrarPantalla('disponibilidad', { modoPanel: true });
    });
  }

  function irAPortadaPublica() {
    mostrarPantalla('disponibilidad');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const btnBrandInicio = document.getElementById('btn-brand-inicio');
  if (btnBrandInicio) {
    btnBrandInicio.addEventListener('click', irAPortadaPublica);
    btnBrandInicio.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        irAPortadaPublica();
      }
    });
  }

  const btnHeaderPortal = document.getElementById('btn-header-portal');
  if (btnHeaderPortal) {
    btnHeaderPortal.addEventListener('click', () => {
      if (window.sesionActual && window.sesionActual.rol) {
        mostrarPantalla('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  const btnUserMenu = document.getElementById('btn-user-menu');
  const userMenuDropdown = document.getElementById('user-menu-dropdown');
  const btnMenuMiPanel = document.getElementById('btn-menu-mi-panel');

  if (btnUserMenu && userMenuDropdown) {
    btnUserMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      const cerrado = userMenuDropdown.classList.toggle('hidden');
      btnUserMenu.setAttribute('aria-expanded', cerrado ? 'false' : 'true');
    });

    document.addEventListener('click', (e) => {
      if (!userMenuDropdown.classList.contains('hidden') && !e.target.closest('.user-menu-wrapper')) {
        cerrarMenuUsuario();
      }
    });
  }

  if (btnMenuMiPanel) {
    btnMenuMiPanel.addEventListener('click', () => {
      cerrarMenuUsuario();
      if (window.sesionActual && window.sesionActual.rol) {
        mostrarPantalla('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  function activarSesion(sesion) {
    rolActual = sesion.rol;
    window.sesionActual = { usuario: sesion.usuario, nombre: sesion.nombre, rol: sesion.rol, dni: sesion.dni || null };
    guardarSesion({
      token: sesion.token,
      usuario: sesion.usuario,
      nombre: sesion.nombre,
      rol: sesion.rol,
      dni: sesion.dni || null
    });
    if (sessionUserName) sessionUserName.textContent = sesion.nombre;
    if (sessionUserRole) sessionUserRole.textContent = formatearRolLegible(sesion.rol);
    if (sessionUserBadge) sessionUserBadge.textContent = sesion.rol;
    actualizarAvatarUsuario(sesion.nombre);
    if (window.reclamosModulo && typeof window.reclamosModulo.sincronizar === 'function') {
      window.reclamosModulo.sincronizar();
    }
  }

  document.querySelectorAll('#app-sidebar .sidebar-link').forEach((link) => {
    link.addEventListener('click', () => {
      const rolNorm = rolActual === 'DUEÑO' ? 'DUENO' : rolActual;
      const rolesPermitidos = (link.getAttribute('data-roles') || '').split(',');
      if (!rolNorm || !rolesPermitidos.includes(rolNorm)) {
        mostrarToast('No tiene permisos para acceder a este módulo.', true);
        return;
      }
      const triggerId = link.getAttribute('data-trigger');
      const vista = link.getAttribute('data-view');
      document.querySelectorAll('#app-sidebar .sidebar-link').forEach((b) => b.classList.remove('active'));
      link.classList.add('active');
      if (triggerId) {
        const targetCard = document.getElementById(triggerId);
        if (targetCard) {
          targetCard.click();
          return;
        }
      }
      if (vista) {
        mostrarPantalla(vista);
      }
    });
  });

  window.mostrarPantalla = mostrarPantalla;
  window.mostrarToast = mostrarToast;
  window.pedirApi = pedirApi;
  window.activarSesion = activarSesion;

  const cardModuloUsuarios = document.getElementById('card-modulo-usuarios');
  const cardModuloReclamos = document.getElementById('card-modulo-reclamos');
  const btnVolverDesdeReclamos = document.getElementById('btn-volver-menu-desde-reclamos');

  function alternarModoVistaUsuariosAdmin(soloReclamos) {
    const vista = document.getElementById('view-usuarios');
    if (!vista) return;
    const headerUsuarios = vista.querySelector(':scope > .page-title-group');
    const gridUsuarios = vista.querySelector(':scope > .tarifas-layout');
    const tablaRec = document.getElementById('tabla-reclamos-admin');
    if (headerUsuarios) headerUsuarios.style.display = soloReclamos ? 'none' : '';
    if (gridUsuarios) gridUsuarios.style.display = soloReclamos ? 'none' : '';
    if (tablaRec) {
      tablaRec.style.display = soloReclamos ? '' : 'none';
      tablaRec.style.marginTop = soloReclamos ? '0' : '24px';
    }
    if (soloReclamos) {
      document.querySelectorAll('#app-sidebar .sidebar-link').forEach((b) => b.classList.remove('active'));
      document.querySelector('#app-sidebar .sidebar-link[data-view="reclamos"]')?.classList.add('active');
    }
  }

  if (cardModuloReclamos) {
    cardModuloReclamos.addEventListener('click', () => {
      const esDueno = rolActual === 'DUENO' || rolActual === 'DUEÑO';
      if (esDueno) {
        mostrarPantalla('usuarios');
        alternarModoVistaUsuariosAdmin(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        mostrarPantalla('reclamos');
      }
    });
  }

  if (btnVolverDesdeReclamos) {
    btnVolverDesdeReclamos.addEventListener('click', () => {
      mostrarPantalla('dashboard');
    });
  }

  const btnVolverDesdeUsuarios = document.getElementById('btn-volver-menu-desde-usuarios');
  const tbodyUsuariosAdmin = document.getElementById('tbody-usuarios-admin');
  const filtroUsuariosAdmin = document.getElementById('filtro-usuarios-admin');

  filtroUsuariosAdmin?.addEventListener('input', () => {
    if (!tbodyUsuariosAdmin) return;
    const q = (filtroUsuariosAdmin.value || '').trim().toLowerCase();
    tbodyUsuariosAdmin.querySelectorAll('tr').forEach((tr) => {
      const texto = (tr.textContent || '').toLowerCase();
      tr.style.display = !q || texto.includes(q) ? '' : 'none';
    });
  });
  const formUsuarioAdmin = document.getElementById('form-usuario-admin');
  const formCambiarContrasena = document.getElementById('form-cambiar-contrasena');
  const tbodyReclamosAdmin = document.getElementById('tbody-reclamos-admin');
  const filtroReclamoCodigo = document.getElementById('filtro-reclamo-codigo');
  const filtroReclamoFecha = document.getElementById('filtro-reclamo-fecha');
  const btnLimpiarFiltroReclamos = document.getElementById('btn-limpiar-filtro-reclamos');
  const contadorReclamosAdmin = document.getElementById('contador-reclamos-admin');
  let reclamosAdminCache = [];

  function obtenerFechaIsoLima(valorFecha) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Lima',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date(valorFecha));
    } catch {
      return '';
    }
  }

  function renderizarReclamosAdmin() {
    if (!tbodyReclamosAdmin) return;
    const texto = (filtroReclamoCodigo?.value || '').trim().toUpperCase();
    const fecha = (filtroReclamoFecha?.value || '').trim();

    const filtrados = reclamosAdminCache.filter((r) => {
      if (texto) {
        const codigo = String(r.codigo || '').toUpperCase();
        const nombre = String(r.nombreConsumidor || '').toUpperCase();
        const doc = String(r.numeroDocumento || '').toUpperCase();
        if (!codigo.includes(texto) && !nombre.includes(texto) && !doc.includes(texto)) {
          return false;
        }
      }
      if (fecha && obtenerFechaIsoLima(r.creadoEn) !== fecha) {
        return false;
      }
      return true;
    });

    if (contadorReclamosAdmin) {
      contadorReclamosAdmin.textContent = reclamosAdminCache.length > 0
        ? `Mostrando ${filtrados.length} de ${reclamosAdminCache.length}`
        : '';
    }

    if (reclamosAdminCache.length === 0) {
      tbodyReclamosAdmin.innerHTML = '<tr><td colspan="6">Sin reclamos ni quejas registrados.</td></tr>';
      return;
    }

    if (filtrados.length === 0) {
      tbodyReclamosAdmin.innerHTML = '<tr><td colspan="6" class="caption" style="text-align:center;">No se encontraron reclamos con los filtros aplicados.</td></tr>';
      return;
    }

    tbodyReclamosAdmin.innerHTML = filtrados.map((r) => {
      let badgePlazoHtml = '';
      if (r.estado !== 'ATENDIDO' && typeof r.diasHabilesRestantes === 'number') {
        if (r.diasHabilesRestantes < 0) {
          badgePlazoHtml = `<br><span class="badge badge-danger" style="font-size:10px; margin-top:3px;">Vencido (${Math.abs(r.diasHabilesRestantes)} d.h.)</span>`;
        } else if (r.diasHabilesRestantes === 0) {
          badgePlazoHtml = `<br><span class="badge badge-warning" style="font-size:10px; margin-top:3px;">Vence hoy</span>`;
        } else if (r.diasHabilesRestantes <= 3) {
          badgePlazoHtml = `<br><span class="badge badge-warning" style="font-size:10px; margin-top:3px;">Quedan ${r.diasHabilesRestantes} d.h.</span>`;
        } else {
          badgePlazoHtml = `<br><span class="badge badge-primary" style="font-size:10px; margin-top:3px;">Quedan ${r.diasHabilesRestantes} d.h.</span>`;
        }
      }
      return `
        <tr>
          <td class="mono">${window.escaparHtml(r.codigo)}<br><small>Límite: ${window.escaparHtml(r.fechaLimiteRespuesta || '15 días hábiles')}</small>${badgePlazoHtml}</td>
          <td class="mono">${window.escaparHtml(formatearFechaHoraLima(r.creadoEn))}</td>
          <td>${window.escaparHtml(r.nombreConsumidor)}<br><small>${window.escaparHtml(`${r.tipoDocumento} ${r.numeroDocumento}`)}</small>${r.esMenorEdad && r.nombreApoderado ? `<br><small>Apoderado: ${window.escaparHtml(r.nombreApoderado)} (${window.escaparHtml(r.documentoApoderado || '')})</small>` : ''}</td>
          <td><span class="badge ${r.tipo === 'RECLAMO' ? 'badge-warning' : 'badge-secondary'}">${window.escaparHtml(r.tipo)}</span><br><small>${window.escaparHtml(r.tipoBien || 'SERVICIO')}</small></td>
          <td style="white-space: normal; min-width: 260px;">
            <div style="font-size: 12px; color: #475569;"><strong>Mensaje:</strong> <span style="color: #0F172A;">${window.escaparHtml(r.detalle)}</span></div>
            <div style="font-size: 12px; color: #475569; margin-top: 4px;"><strong>Pedido:</strong> <span style="color: #0F172A;">${window.escaparHtml(r.pedido || '—')}</span></div>
            ${r.respuestaProveedor ? `<div style="font-size: 12px; color: #065F46; margin-top: 6px; background: #ECFDF5; border-radius: 6px; padding: 5px 7px;"><strong>Respuesta:</strong> ${window.escaparHtml(r.respuestaProveedor)}</div>` : ''}
          </td>
          <td>
            <div style="display:flex; flex-direction:column; gap:6px; align-items:flex-start;">
              <span class="badge ${r.estado === 'ATENDIDO' ? 'badge-success' : 'badge-danger'}">${window.escaparHtml(r.estado)}</span>
              <button type="button" class="btn btn-secondary btn-sm btn-ver-hoja-reclamo" data-id="${Number(r.id)}">Ver hoja completa</button>
              <button type="button" class="btn btn-secondary btn-sm btn-estado-reclamo"
                data-id="${Number(r.id)}" data-codigo="${window.escaparHtml(r.codigo)}" data-estado="${window.escaparHtml(r.estado)}" data-respuesta="${window.escaparHtml(r.respuestaProveedor || '')}">
                ${r.estado === 'ATENDIDO' ? 'Reabrir' : 'Marcar atendido'}
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbodyReclamosAdmin.querySelectorAll('.btn-estado-reclamo').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const boton = e.currentTarget;
        const id = Number(boton.getAttribute('data-id'));
        const codigo = boton.getAttribute('data-codigo') || '';
        const estadoActual = boton.getAttribute('data-estado');
        const respPrevia = boton.getAttribute('data-respuesta') || '';
        const nuevoEstado = estadoActual === 'ATENDIDO' ? 'PENDIENTE' : 'ATENDIDO';

        if (nuevoEstado === 'ATENDIDO' && typeof abrirModalResponderReclamo === 'function') {
          abrirModalResponderReclamo({ id, codigo, respuestaProveedor: respPrevia });
          return;
        }

        boton.disabled = true;
        try {
          await pedirApi(`/api/reclamos/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ estado: nuevoEstado })
          });
          mostrarToast(`Reclamo actualizado a ${nuevoEstado}`);
          await cargarModuloUsuarios();
        } catch (err) {
          mostrarToast(err.message, true);
          boton.disabled = false;
        }
      });
    });

    tbodyReclamosAdmin.querySelectorAll('.btn-ver-hoja-reclamo').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = Number(e.currentTarget.getAttribute('data-id'));
        const rec = reclamosAdminCache.find((x) => Number(x.id) === id);
        if (rec) abrirModalDetalleReclamo(rec);
      });
    });
  }

  filtroReclamoCodigo?.addEventListener('input', renderizarReclamosAdmin);
  filtroReclamoFecha?.addEventListener('change', renderizarReclamosAdmin);
  btnLimpiarFiltroReclamos?.addEventListener('click', () => {
    if (filtroReclamoCodigo) filtroReclamoCodigo.value = '';
    if (filtroReclamoFecha) filtroReclamoFecha.value = '';
    renderizarReclamosAdmin();
  });

  if (cardModuloUsuarios) {
    cardModuloUsuarios.addEventListener('click', () => {
      alternarModoVistaUsuariosAdmin(false);
      mostrarPantalla('usuarios');
    });
  }

  if (btnVolverDesdeUsuarios) {
    btnVolverDesdeUsuarios.addEventListener('click', () => {
      mostrarPantalla('dashboard');
    });
  }

  function formatearFechaHoraLima(valor) {
    if (!valor) return '-';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '-';
    return fecha.toLocaleString('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  async function cargarModuloUsuarios() {
    if (tbodyUsuariosAdmin) {
      tbodyUsuariosAdmin.innerHTML = '<tr><td colspan="5">Cargando usuarios...</td></tr>';
    }
    if (tbodyReclamosAdmin) {
      tbodyReclamosAdmin.innerHTML = '<tr><td colspan="6">Cargando reclamos...</td></tr>';
    }

    try {
      const [resUsuarios, resReclamos] = await Promise.all([
        pedirApi('/api/usuarios'),
        pedirApi('/api/reclamos')
      ]);

      const listaUsuarios = Array.isArray(resUsuarios?.usuarios) ? resUsuarios.usuarios : [];
      if (tbodyUsuariosAdmin) {
        if (listaUsuarios.length === 0) {
          tbodyUsuariosAdmin.innerHTML = '<tr><td colspan="5">No hay usuarios registrados.</td></tr>';
        } else {
          tbodyUsuariosAdmin.innerHTML = listaUsuarios.map((u) => {
            const esMismoUsuario = window.sesionActual && u.usuario === window.sesionActual.usuario;
            const esConductor = u.rol === 'CONDUCTOR';
            return `
              <tr>
                <td>${window.escaparHtml(u.nombre)}</td>
                <td class="mono">${window.escaparHtml(u.usuario)}</td>
                <td><span class="badge ${u.rol === 'DUENO' ? 'badge-primary' : 'badge-secondary'}">${window.escaparHtml(u.rol)}</span></td>
                <td><span class="badge ${u.activo ? 'badge-success' : 'badge-danger'}">${u.activo ? 'ACTIVO' : 'INACTIVO'}</span></td>
                <td>
                  <div style="display:flex; gap:6px; justify-content:flex-end; flex-wrap:wrap;">
                    <button type="button" class="btn btn-secondary btn-sm btn-editar-usuario"
                      data-id="${Number(u.id)}"
                      data-usuario="${window.escaparHtml(u.usuario)}"
                      data-nombre="${window.escaparHtml(u.nombre)}"
                      data-rol="${window.escaparHtml(u.rol)}"
                      data-celular="${window.escaparHtml(u.celular || '')}"
                      data-correo="${window.escaparHtml(u.correo || '')}">
                      ${esConductor ? 'Editar / Clave' : 'Editar'}
                    </button>
                    <button type="button" class="btn btn-secondary btn-sm btn-toggle-usuario"
                      data-id="${Number(u.id)}" data-activo="${u.activo ? '1' : '0'}"
                      ${esMismoUsuario ? 'disabled title="No puede desactivar su propia cuenta"' : ''}>
                      ${u.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </div>
                </td>
              </tr>
            `;
          }).join('');

          tbodyUsuariosAdmin.querySelectorAll('.btn-editar-usuario').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              const b = e.currentTarget;
              abrirModalEditarUsuario({
                id: b.getAttribute('data-id'),
                usuario: b.getAttribute('data-usuario'),
                nombre: b.getAttribute('data-nombre'),
                rol: b.getAttribute('data-rol'),
                celular: b.getAttribute('data-celular') || '',
                correo: b.getAttribute('data-correo') || ''
              });
            });
          });

          tbodyUsuariosAdmin.querySelectorAll('.btn-toggle-usuario').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
              const boton = e.currentTarget;
              const id = Number(boton.getAttribute('data-id'));
              const activoActual = boton.getAttribute('data-activo') === '1';
              boton.disabled = true;
              try {
                await pedirApi(`/api/usuarios/${id}`, {
                  method: 'PUT',
                  body: JSON.stringify({ activo: !activoActual })
                });
                mostrarToast(!activoActual ? 'Usuario activado correctamente' : 'Usuario desactivado correctamente');
                await cargarModuloUsuarios();
              } catch (err) {
                mostrarToast(err.message, true);
                boton.disabled = false;
              }
            });
          });
        }
      }

      const listaReclamos = Array.isArray(resReclamos?.reclamos) ? resReclamos.reclamos : [];
      reclamosAdminCache = listaReclamos;
      renderizarReclamosAdmin();
    } catch (error) {
      mostrarToast(error.message, true);
    }
  }

  if (formUsuarioAdmin) {
    formUsuarioAdmin.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputNombre = document.getElementById('usr-nombre');
      const inputUsuario = document.getElementById('usr-usuario');
      const selectRol = document.getElementById('usr-rol');
      const inputPassword = document.getElementById('usr-password');
      const btnCrear = document.getElementById('btn-crear-usuario-admin');

      const nombre = (inputNombre?.value || '').trim();
      const usuario = (inputUsuario?.value || '').trim();
      const rol = (selectRol?.value || 'RECEPCIONISTA').trim();
      const contrasena = inputPassword?.value || '';

      if (nombre.length < 3 || nombre.length > 100 || /[<>]/.test(nombre) || /(.)\1{4,}/i.test(nombre) || (nombre.match(/\p{L}/gu) || []).length < 2) {
        mostrarToast('Ingrese un nombre válido (3 a 100 caracteres, mínimo 2 letras y sin repeticiones falsas).', true);
        return;
      }
      if (!/^[a-zA-ZñÑ0-9._-]{4,50}$/.test(usuario)) {
        mostrarToast('El usuario debe tener entre 4 y 50 caracteres alfanuméricos.', true);
        return;
      }
      if (contrasena.length < 6 || contrasena.length > 72 || /\s/.test(contrasena)) {
        mostrarToast('La contraseña debe tener entre 6 y 72 caracteres sin espacios.', true);
        return;
      }

      if (btnCrear) {
        btnCrear.disabled = true;
        btnCrear.classList.add('loading');
      }

      try {
        await pedirApi('/api/usuarios', {
          method: 'POST',
          body: JSON.stringify({ nombre, usuario, rol, contrasena })
        });
        formUsuarioAdmin.reset();
        mostrarToast('Usuario creado correctamente');
        await cargarModuloUsuarios();
      } catch (error) {
        mostrarToast(error.message, true);
      } finally {
        if (btnCrear) {
          btnCrear.disabled = false;
          btnCrear.classList.remove('loading');
        }
      }
    });
  }

  const modalEditarUsuario = document.getElementById('modal-editar-usuario');
  const formEditarUsuario = document.getElementById('form-editar-usuario');
  const editUsrErrorEl = document.getElementById('edit-usr-error');
  const btnCancelarEditUsr = document.getElementById('btn-cancelar-edit-usr');

  function limpiarErrorEditUsr() {
    if (editUsrErrorEl) {
      editUsrErrorEl.textContent = '';
      editUsrErrorEl.classList.add('hidden');
    }
  }

  function mostrarErrorEditUsr(mensaje) {
    if (!editUsrErrorEl) return;
    editUsrErrorEl.textContent = mensaje;
    editUsrErrorEl.classList.remove('hidden');
  }

  let editUsrOriginal = null;

  function abrirModalEditarUsuario({ id, usuario, nombre, rol, celular, correo }) {
    if (!modalEditarUsuario) return;
    limpiarErrorEditUsr();
    const idEl = document.getElementById('edit-usr-id');
    const lblEl = document.getElementById('edit-usr-usuario-label');
    const titEl = document.getElementById('titulo-editar-usuario');
    const nomEl = document.getElementById('edit-usr-nombre');
    const grpRol = document.getElementById('grupo-edit-usr-rol');
    const rolEl = document.getElementById('edit-usr-rol');
    const celEl = document.getElementById('edit-usr-celular');
    const corEl = document.getElementById('edit-usr-correo');
    const pwdEl = document.getElementById('edit-usr-password');
    const esMismo = window.sesionActual && usuario === window.sesionActual.usuario;
    const esConductor = rol === 'CONDUCTOR';

    editUsrOriginal = {
      nombre: (nombre || '').trim(),
      rol: rol || 'RECEPCIONISTA',
      celular: (celular || '').trim(),
      correo: (correo || '').trim().toLowerCase()
    };

    if (idEl) idEl.value = String(id || '');
    if (titEl) titEl.textContent = esConductor ? 'Gestionar Cuenta de Cliente' : 'Editar Cuenta de Personal';
    if (lblEl) lblEl.textContent = `Usuario: ${usuario || '—'} · Rol: ${rol || '—'}`;
    if (nomEl) nomEl.value = nombre || '';
    if (grpRol) grpRol.classList.toggle('hidden', esConductor);
    if (rolEl) {
      if (!esConductor) rolEl.value = rol === 'DUENO' ? 'DUENO' : 'RECEPCIONISTA';
      rolEl.disabled = Boolean(esMismo || esConductor);
    }
    if (celEl) celEl.value = celular || '';
    if (corEl) corEl.value = correo || '';
    if (pwdEl) pwdEl.value = '';
    modalEditarUsuario.classList.remove('hidden');
    if (nomEl) nomEl.focus();
  }

  function cerrarModalEditarUsuario() {
    if (modalEditarUsuario) modalEditarUsuario.classList.add('hidden');
    limpiarErrorEditUsr();
  }

  const modalResponderReclamo = document.getElementById('modal-responder-reclamo');
  const formResponderReclamo = document.getElementById('form-responder-reclamo');
  const respRecErrorEl = document.getElementById('resp-rec-error');
  const respRecResumenEl = document.getElementById('resp-rec-resumen');
  const btnCancelarRespRec = document.getElementById('btn-cancelar-resp-rec');
  const modalDetalleReclamo = document.getElementById('modal-detalle-reclamo');
  const detRecContenido = document.getElementById('det-rec-contenido');
  const detRecCodigoLabel = document.getElementById('det-rec-codigo-label');
  const btnCerrarDetalleReclamo = document.getElementById('btn-cerrar-detalle-reclamo');
  const btnCerrarDetalleReclamoX = document.getElementById('btn-cerrar-detalle-reclamo-x');

  function abrirModalDetalleReclamo(rec) {
    if (!modalDetalleReclamo || !detRecContenido || !rec) return;
    const esc = window.escaparHtml;
    const monto = rec.montoReclamado !== null && rec.montoReclamado !== undefined
      ? `S/ ${Number(rec.montoReclamado).toFixed(2)}`
      : '—';
    if (detRecCodigoLabel) {
      detRecCodigoLabel.textContent = `Hoja ${rec.codigo || '—'} · ${rec.tipo || ''}`;
    }
    detRecContenido.innerHTML = `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; margin-bottom: 10px;">
        <div><strong>Estado:</strong> ${esc(rec.estado || '—')}</div>
        <div><strong>Fecha:</strong> ${esc(formatearFechaHoraLima(rec.creadoEn))}</div>
        <div><strong>Consumidor:</strong> ${esc(rec.nombreConsumidor || '—')}</div>
        <div><strong>Documento:</strong> ${esc(`${rec.tipoDocumento || ''} ${rec.numeroDocumento || ''}`)}</div>
        <div><strong>Correo:</strong> ${esc(rec.correo || '—')}</div>
        <div><strong>Teléfono:</strong> ${esc(rec.telefono || '—')}</div>
        <div><strong>Servicio:</strong> ${esc(rec.servicio || '—')}</div>
        <div><strong>Monto reclamado:</strong> ${esc(monto)}</div>
        <div style="grid-column: 1 / -1;"><strong>Domicilio:</strong> ${esc(rec.domicilio || '—')}</div>
      </div>
      <div style="background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px; margin-top: 8px;">
        <strong>Mensaje del usuario</strong>
        <p style="margin: 6px 0 0 0; white-space: pre-wrap;">${esc(rec.detalle || '—')}</p>
      </div>
      <div style="background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px; margin-top: 8px;">
        <strong>Pedido concreto</strong>
        <p style="margin: 6px 0 0 0; white-space: pre-wrap;">${esc(rec.pedido || '—')}</p>
      </div>
      <div style="background: ${rec.respuestaProveedor ? '#ECFDF5' : '#FFFBEB'}; border: 1px solid ${rec.respuestaProveedor ? '#A7F3D0' : '#FDE68A'}; border-radius: 8px; padding: 10px; margin-top: 8px;">
        <strong>Respuesta del proveedor</strong>
        <p style="margin: 6px 0 0 0; white-space: pre-wrap;">${esc(rec.respuestaProveedor || 'Aún pendiente de respuesta.')}</p>
      </div>
    `;
    modalDetalleReclamo.classList.remove('hidden');
  }

  function cerrarModalDetalleReclamo() {
    if (modalDetalleReclamo) modalDetalleReclamo.classList.add('hidden');
  }

  if (btnCerrarDetalleReclamo) {
    btnCerrarDetalleReclamo.addEventListener('click', cerrarModalDetalleReclamo);
  }
  if (btnCerrarDetalleReclamoX) {
    btnCerrarDetalleReclamoX.addEventListener('click', cerrarModalDetalleReclamo);
  }

  function limpiarErrorRespRec() {
    if (respRecErrorEl) {
      respRecErrorEl.textContent = '';
      respRecErrorEl.classList.add('hidden');
    }
  }

  function mostrarErrorRespRec(mensaje) {
    if (!respRecErrorEl) return;
    respRecErrorEl.textContent = mensaje;
    respRecErrorEl.classList.remove('hidden');
  }

  function abrirModalResponderReclamo({ id, codigo, respuestaProveedor }) {
    if (!modalResponderReclamo) return;
    limpiarErrorRespRec();
    const idEl = document.getElementById('resp-rec-id');
    const lblEl = document.getElementById('resp-rec-codigo-label');
    const txtEl = document.getElementById('resp-rec-texto');
    const rec = reclamosAdminCache.find((x) => Number(x.id) === Number(id));
    if (idEl) idEl.value = String(id || '');
    if (lblEl) {
      lblEl.textContent = rec
        ? `Hoja ${rec.codigo} · ${rec.nombreConsumidor} · ${rec.tipo || ''}`
        : `Hoja de reclamación: ${codigo || '—'}`;
    }
    if (respRecResumenEl) {
      if (rec) {
        const esc = window.escaparHtml;
        respRecResumenEl.innerHTML = `
          <div style="font-weight: 700; color: #1E3A8A; margin-bottom: 6px;">Mensaje que escribió el usuario</div>
          <p style="margin: 0; white-space: pre-wrap;">${esc(rec.detalle || '—')}</p>
          <div style="font-weight: 700; color: #1E3A8A; margin: 8px 0 4px 0;">Pedido concreto</div>
          <p style="margin: 0; white-space: pre-wrap;">${esc(rec.pedido || '—')}</p>
          <div class="caption" style="margin-top: 8px;">${esc(`${rec.servicio || ''} · ${rec.correo || ''} · ${rec.telefono || ''}`)}</div>
        `;
      } else {
        respRecResumenEl.textContent = 'No se pudo cargar el mensaje del usuario. Cierre el modal y vuelva a abrirlo desde la tabla.';
      }
    }
    if (txtEl) txtEl.value = respuestaProveedor || '';
    modalResponderReclamo.classList.remove('hidden');
    if (txtEl) txtEl.focus();
  }

  function cerrarModalResponderReclamo() {
    if (modalResponderReclamo) modalResponderReclamo.classList.add('hidden');
    limpiarErrorRespRec();
  }

  const btnCerrarModalRespRecX = document.getElementById('btn-cerrar-modal-resp-rec-x');
  if (btnCancelarRespRec) {
    btnCancelarRespRec.addEventListener('click', cerrarModalResponderReclamo);
  }
  if (btnCerrarModalRespRecX) {
    btnCerrarModalRespRecX.addEventListener('click', cerrarModalResponderReclamo);
  }
  if (formResponderReclamo) {
    formResponderReclamo.addEventListener('submit', async (e) => {
      e.preventDefault();
      limpiarErrorRespRec();
      const id = Number(document.getElementById('resp-rec-id')?.value || 0);
      const respuestaProveedor = (document.getElementById('resp-rec-texto')?.value || '').trim();
      const btnGuardar = document.getElementById('btn-guardar-resp-rec');
      if (!id) return;
      if (!respuestaProveedor || /[<>]/.test(respuestaProveedor)) {
        mostrarErrorRespRec('Ingrese una respuesta válida para el consumidor (sin símbolos < ni >).');
        return;
      }
      if (btnGuardar) {
        btnGuardar.disabled = true;
        btnGuardar.classList.add('loading');
      }
      try {
        await pedirApi(`/api/reclamos/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ estado: 'ATENDIDO', respuestaProveedor })
        });
        cerrarModalResponderReclamo();
        mostrarToast('Reclamo atendido y respuesta registrada');
        await cargarModuloUsuarios();
      } catch (err) {
        mostrarErrorRespRec(err.message);
        mostrarToast(err.message, true);
      } finally {
        if (btnGuardar) {
          btnGuardar.disabled = false;
          btnGuardar.classList.remove('loading');
        }
      }
    });
  }

  const btnAyudaLogin = document.getElementById('btn-ayuda-login');
  const boxAyudaLogin = document.getElementById('box-ayuda-login');
  if (btnAyudaLogin && boxAyudaLogin) {
    btnAyudaLogin.addEventListener('click', () => {
      boxAyudaLogin.classList.toggle('hidden');
    });
  }

  const btnCerrarModalEditUsrX = document.getElementById('btn-cerrar-modal-edit-usr-x');
  if (btnCancelarEditUsr) {
    btnCancelarEditUsr.addEventListener('click', cerrarModalEditarUsuario);
  }
  if (btnCerrarModalEditUsrX) {
    btnCerrarModalEditUsrX.addEventListener('click', cerrarModalEditarUsuario);
  }

  if (formEditarUsuario) {
    formEditarUsuario.addEventListener('submit', async (e) => {
      e.preventDefault();
      limpiarErrorEditUsr();
      const id = Number(document.getElementById('edit-usr-id')?.value || 0);
      const nombre = (document.getElementById('edit-usr-nombre')?.value || '').trim();
      const rolSelect = document.getElementById('edit-usr-rol');
      const rol = rolSelect ? rolSelect.value : 'RECEPCIONISTA';
      const celular = (document.getElementById('edit-usr-celular')?.value || '').trim();
      const correo = (document.getElementById('edit-usr-correo')?.value || '').trim().toLowerCase();
      const contrasena = document.getElementById('edit-usr-password')?.value || '';
      const btnGuardar = document.getElementById('btn-guardar-edit-usr');
      const orig = editUsrOriginal || { nombre: '', rol: '', celular: '', correo: '' };

      if (!id) return;
      if (nombre.length < 3 || nombre.length > 100 || /[<>]/.test(nombre) || /(.)\1{4,}/i.test(nombre) || (nombre.match(/\p{L}/gu) || []).length < 2) {
        const msg = 'Ingrese un nombre válido (3 a 100 caracteres, mínimo 2 letras y sin repeticiones falsas).';
        mostrarErrorEditUsr(msg);
        mostrarToast(msg, true);
        return;
      }

      const payload = {};
      if (nombre !== orig.nombre) {
        payload.nombre = nombre;
      }
      if (rolSelect && !rolSelect.disabled && rol !== orig.rol) {
        payload.rol = rol;
      }
      if (celular !== orig.celular) {
        if (celular && !window.esCelularValido(celular)) {
          const msg = 'El celular debe tener 9 dígitos, iniciar con 9 y no ser un número repetido.';
          mostrarErrorEditUsr(msg);
          mostrarToast(msg, true);
          return;
        }
        payload.celular = celular || null;
      }
      if (correo !== orig.correo) {
        if (correo && !window.esCorreoValido(correo)) {
          const msg = 'Ingrese un correo válido (Gmail, Hotmail, Outlook, Yahoo, iCloud o dominio corporativo/institucional real).';
          mostrarErrorEditUsr(msg);
          mostrarToast(msg, true);
          return;
        }
        payload.correo = correo || null;
      }
      if (contrasena) {
        if (contrasena.length < 6 || contrasena.length > 72 || /\s/.test(contrasena)) {
          const msg = 'La nueva contraseña debe tener entre 6 y 72 caracteres sin espacios.';
          mostrarErrorEditUsr(msg);
          mostrarToast(msg, true);
          return;
        }
        payload.contrasena = contrasena;
      }

      if (Object.keys(payload).length === 0) {
        const msg = 'No realizó ningún cambio para guardar.';
        mostrarErrorEditUsr(msg);
        mostrarToast(msg, true);
        return;
      }

      if (btnGuardar) {
        btnGuardar.disabled = true;
        btnGuardar.classList.add('loading');
      }
      try {
        const resp = await pedirApi(`/api/usuarios/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        if (window.sesionActual && resp?.usuario && resp.usuario.usuario === window.sesionActual.usuario) {
          if (resp.token) {
            window.sesionActual.token = resp.token;
          }
          window.sesionActual.nombre = resp.usuario.nombre;
          guardarSesion(window.sesionActual);
          if (sessionUserName) sessionUserName.textContent = resp.usuario.nombre;
          actualizarAvatarUsuario(resp.usuario.nombre);
        }
        cerrarModalEditarUsuario();
        mostrarToast(resp?.mensaje || 'Usuario actualizado correctamente.');
        await cargarModuloUsuarios();
      } catch (error) {
        mostrarErrorEditUsr(error.message);
        mostrarToast(error.message, true);
      } finally {
        if (btnGuardar) {
          btnGuardar.disabled = false;
          btnGuardar.classList.remove('loading');
        }
      }
    });
  }

  const modalCambiarContrasena = document.getElementById('modal-cambiar-contrasena');
  const btnMenuCambiarClave = document.getElementById('btn-menu-cambiar-clave');
  const btnCancelarCambioPwd = document.getElementById('btn-cancelar-cambio-pwd');
  const pwdErrorEl = document.getElementById('pwd-error');

  function mostrarErrorPwd(mensaje) {
    if (!pwdErrorEl) return;
    pwdErrorEl.textContent = mensaje;
    pwdErrorEl.classList.remove('hidden');
  }

  function limpiarErrorPwd() {
    if (!pwdErrorEl) return;
    pwdErrorEl.textContent = '';
    pwdErrorEl.classList.add('hidden');
  }

  function abrirModalCambiarContrasena() {
    cerrarMenuUsuario();
    limpiarErrorPwd();
    if (formCambiarContrasena) formCambiarContrasena.reset();
    if (modalCambiarContrasena) {
      modalCambiarContrasena.classList.remove('hidden');
      const inp = document.getElementById('pwd-actual');
      if (inp) inp.focus();
    }
  }

  function cerrarModalCambiarContrasena() {
    if (modalCambiarContrasena) modalCambiarContrasena.classList.add('hidden');
    limpiarErrorPwd();
  }

  const btnCerrarModalPwdX = document.getElementById('btn-cerrar-modal-pwd-x');
  if (btnMenuCambiarClave) {
    btnMenuCambiarClave.addEventListener('click', abrirModalCambiarContrasena);
  }
  if (btnCancelarCambioPwd) {
    btnCancelarCambioPwd.addEventListener('click', cerrarModalCambiarContrasena);
  }
  if (btnCerrarModalPwdX) {
    btnCerrarModalPwdX.addEventListener('click', cerrarModalCambiarContrasena);
  }

  if (formCambiarContrasena) {
    formCambiarContrasena.addEventListener('submit', async (e) => {
      e.preventDefault();
      limpiarErrorPwd();
      const inputActual = document.getElementById('pwd-actual');
      const inputNueva = document.getElementById('pwd-nueva');
      const inputConfirmar = document.getElementById('pwd-confirmar');
      const btnCambiar = document.getElementById('btn-cambiar-contrasena');

      const contrasenaActual = inputActual?.value || '';
      const contrasenaNueva = inputNueva?.value || '';
      const contrasenaConfirmar = inputConfirmar?.value || '';

      if (!contrasenaActual || contrasenaNueva.length < 6 || /\s/.test(contrasenaNueva)) {
        const msg = 'Ingrese su contraseña actual y una nueva de mínimo 6 caracteres sin espacios.';
        mostrarErrorPwd(msg);
        mostrarToast(msg, true);
        return;
      }
      if (contrasenaNueva !== contrasenaConfirmar) {
        const msg = 'La confirmación no coincide con la nueva contraseña.';
        mostrarErrorPwd(msg);
        mostrarToast(msg, true);
        return;
      }

      if (btnCambiar) {
        btnCambiar.disabled = true;
        btnCambiar.classList.add('loading');
      }

      try {
        const resp = await pedirApi('/api/auth/cambiar-contrasena', {
          method: 'PUT',
          body: JSON.stringify({ contrasenaActual, contrasenaNueva })
        });
        if (resp?.token && window.sesionActual) {
          window.sesionActual.token = resp.token;
          guardarSesion(window.sesionActual);
        }
        formCambiarContrasena.reset();
        cerrarModalCambiarContrasena();
        mostrarToast('Contraseña actualizada correctamente');
      } catch (error) {
        mostrarErrorPwd(error.message);
        mostrarToast(error.message, true);
      } finally {
        if (btnCambiar) {
          btnCambiar.disabled = false;
          btnCambiar.classList.remove('loading');
        }
      }
    });
  }

  const modalMiPerfil = document.getElementById('modal-mi-perfil');
  const formMiPerfil = document.getElementById('form-mi-perfil');
  const btnMenuMiPerfil = document.getElementById('btn-menu-mi-perfil');
  const btnCancelarMiPerfil = document.getElementById('btn-cancelar-mi-perfil');
  const perfilErrorEl = document.getElementById('perfil-error');

  function mostrarErrorPerfil(mensaje) {
    if (!perfilErrorEl) return;
    perfilErrorEl.textContent = mensaje;
    perfilErrorEl.classList.remove('hidden');
  }

  function limpiarErrorPerfil() {
    if (!perfilErrorEl) return;
    perfilErrorEl.textContent = '';
    perfilErrorEl.classList.add('hidden');
  }

  async function abrirModalMiPerfil() {
    cerrarMenuUsuario();
    limpiarErrorPerfil();
    if (!modalMiPerfil) return;
    modalMiPerfil.classList.remove('hidden');
    const inpCel = document.getElementById('perfil-celular');
    const inpCor = document.getElementById('perfil-correo');
    try {
      const perfil = await pedirApi('/api/conductor/perfil');
      if (inpCel) inpCel.value = perfil.celular || '';
      if (inpCor) inpCor.value = perfil.correo || '';
      if (inpCel) inpCel.focus();
    } catch (error) {
      mostrarErrorPerfil(error.message);
    }
  }

  function cerrarModalMiPerfil() {
    if (modalMiPerfil) modalMiPerfil.classList.add('hidden');
    limpiarErrorPerfil();
  }

  const btnCerrarModalPerfilX = document.getElementById('btn-cerrar-modal-perfil-x');
  if (btnMenuMiPerfil) {
    btnMenuMiPerfil.addEventListener('click', abrirModalMiPerfil);
  }
  if (btnCancelarMiPerfil) {
    btnCancelarMiPerfil.addEventListener('click', cerrarModalMiPerfil);
  }
  if (btnCerrarModalPerfilX) {
    btnCerrarModalPerfilX.addEventListener('click', cerrarModalMiPerfil);
  }

  const inpPerfilCelular = document.getElementById('perfil-celular');
  if (inpPerfilCelular) {
    inpPerfilCelular.addEventListener('input', () => {
      inpPerfilCelular.value = inpPerfilCelular.value.replace(/\D/g, '').slice(0, 9);
    });
  }

  [
    ['edit-usr-celular', 9],
    ['input-dni-retiro', 8],
    ['reg-dni', 8],
    ['reg-celular', 9]
  ].forEach(([idCampo, maxDig]) => {
    const el = document.getElementById(idCampo);
    if (el) {
      el.addEventListener('input', () => {
        el.value = el.value.replace(/\D/g, '').slice(0, maxDig);
      });
    }
  });

  ['login-usuario', 'reg-usuario', 'usr-usuario'].forEach((idUsr) => {
    const el = document.getElementById(idUsr);
    if (!el) return;
    el.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.code === 'Space') e.preventDefault();
    });
    el.addEventListener('input', () => {
      const sinEsp = el.value.replace(/\s+/g, '');
      if (el.value !== sinEsp) el.value = sinEsp;
    });
  });

  ['input-cap-autos', 'input-cap-motos', 'input-cap-discapacidad'].forEach((idCap) => {
    const el = document.getElementById(idCap);
    if (el) {
      el.addEventListener('keydown', (e) => {
        if (['e', 'E', '+', '-', '.', ','].includes(e.key)) {
          e.preventDefault();
        }
      });
    }
  });

  const inpOcupInicio = document.getElementById('ocupacion-fecha-inicio');
  const inpOcupFin = document.getElementById('ocupacion-fecha-fin');
  if (inpOcupInicio && inpOcupFin) {
    const hoyIso = window.obtenerHoyPeruISO();
    inpOcupInicio.max = hoyIso;
    inpOcupFin.max = hoyIso;
    const validarRangoOcupacion = () => {
      if (inpOcupInicio.value && inpOcupFin.value && inpOcupInicio.value > inpOcupFin.value) {
        mostrarToast('La fecha de inicio no puede ser posterior a la fecha fin.', true);
        inpOcupInicio.value = inpOcupFin.value;
      }
    };
    inpOcupInicio.addEventListener('change', validarRangoOcupacion);
    inpOcupFin.addEventListener('change', validarRangoOcupacion);
  }

  if (formMiPerfil) {
    formMiPerfil.addEventListener('submit', async (e) => {
      e.preventDefault();
      limpiarErrorPerfil();
      const inpCel = document.getElementById('perfil-celular');
      const inpCor = document.getElementById('perfil-correo');
      const btnGuardar = document.getElementById('btn-guardar-mi-perfil');
      const celular = (inpCel?.value || '').trim();
      const correo = (inpCor?.value || '').trim();

      if (!window.esCelularValido(celular)) {
        const msg = 'Ingrese un celular peruano válido de 9 dígitos (inicia con 9, sin repeticiones falsas).';
        mostrarErrorPerfil(msg);
        mostrarToast(msg, true);
        inpCel?.focus();
        return;
      }
      if (correo && !window.esCorreoValido(correo)) {
        const msg = 'Ingrese un correo válido (Gmail, Hotmail, Outlook, Yahoo, iCloud o dominio corporativo/institucional real como @upao.edu.pe).';
        mostrarErrorPerfil(msg);
        mostrarToast(msg, true);
        inpCor?.focus();
        return;
      }

      if (btnGuardar) {
        btnGuardar.disabled = true;
        btnGuardar.classList.add('loading');
      }
      try {
        const resp = await pedirApi('/api/conductor/perfil', {
          method: 'PUT',
          body: JSON.stringify({ celular, correo })
        });
        cerrarModalMiPerfil();
        mostrarToast(resp.mensaje || 'Datos de contacto actualizados correctamente.');
      } catch (error) {
        mostrarErrorPerfil(error.message);
        mostrarToast(error.message, true);
      } finally {
        if (btnGuardar) {
          btnGuardar.disabled = false;
          btnGuardar.classList.remove('loading');
        }
      }
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cerrarMenuUsuario();
      cerrarModalCambiarContrasena();
      cerrarModalMiPerfil();
      cerrarModalEditarUsuario();
      cerrarModalTicketIngreso();
    }
    if (e.key === 'Escape' && viewTarifas.classList.contains('active')) {
      cargarTarifaEnFormulario(tarifaSeleccionadaId, true);
    }
    if (e.key === 'Escape' && viewIngreso.classList.contains('active')) {
      limpiarFormularioIngreso();
    }
    if (e.key === 'Escape' && viewSalida.classList.contains('active')) {
      limpiarSalida();
    }
  });

  // Restaurar la sesión de la pestaña (si existe) antes de decidir la pantalla inicial.
  const sesionRestaurada = leerSesionGuardada();
  if (sesionRestaurada) {
    rolActual = sesionRestaurada.rol || '';
    window.sesionActual = {
      usuario: sesionRestaurada.usuario,
      nombre: sesionRestaurada.nombre,
      rol: sesionRestaurada.rol,
      dni: sesionRestaurada.dni || null
    };
    if (sessionUserName) sessionUserName.textContent = sesionRestaurada.nombre || '';
    if (sessionUserRole) sessionUserRole.textContent = formatearRolLegible(sesionRestaurada.rol || '');
    if (sessionUserBadge) sessionUserBadge.textContent = sesionRestaurada.rol || '';
    actualizarAvatarUsuario(sesionRestaurada.nombre || '');
  }

  if (sesionRestaurada) {
    let vistaGuardada = null;
    try { vistaGuardada = localStorage.getItem('cochera_vista_activa'); } catch (_) {}
    const rolNorm = rolActual === 'DUEÑO' ? 'DUENO' : rolActual;
    const linkGuardado = vistaGuardada && vistaGuardada !== 'dashboard' && vistaGuardada !== 'login'
      ? document.querySelector(`#app-sidebar .sidebar-link[data-view="${vistaGuardada}"]`)
      : null;
    const permitido = linkGuardado && (linkGuardado.getAttribute('data-roles') || '').split(',').includes(rolNorm);

    if (permitido) {
      mostrarPantalla(vistaGuardada);
      setTimeout(() => linkGuardado.click(), 0);
    } else {
      mostrarPantalla('dashboard');
    }
  } else if (window.location.hash === '#login') {
    mostrarPantalla('login');
  } else {
    // Por defecto para todo el público conductor: Vista de Disponibilidad (UPAO-20)
    mostrarPantalla('disponibilidad');
  }

  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#login') {
      mostrarPantalla('login');
    } else if (window.location.hash === '#disponibilidad') {
      mostrarPantalla('disponibilidad');
    }
  });

  // Monitor global cada 7s para notificar cambios de cupos/movimientos entre múltiples cuentas o pestañas
  const bannerCambiosTR = document.getElementById('banner-cambios-tiempo-real');
  const textoBannerTR = document.getElementById('texto-banner-cambios-tr');
  const btnRefrescarTR = document.getElementById('btn-refrescar-vista-tr');
  const btnCerrarBannerTR = document.getElementById('btn-cerrar-banner-tr');
  let snapshotGlobalTR = null;

  async function verificarCambiosTiempoReal() {
    if (document.visibilityState !== 'visible') return;
    if (!window.sesionActual || !window.sesionActual.rol) return;
    try {
      const resp = await fetch('/api/publico/disponibilidad');
      if (!resp.ok) return;
      const d = await resp.json();
      const firma = [
        d.autos?.enCochera,
        d.autos?.reservasVigentes,
        d.autos?.disponibles,
        d.discapacidad?.ocupados,
        d.discapacidad?.reservasVigentes,
        d.discapacidad?.disponibles,
        d.motos?.enCochera,
        d.motos?.reservasVigentes,
        d.motos?.disponibles,
        d.autos?.capacidad,
        d.motos?.capacidad
      ].join('|');

      if (snapshotGlobalTR !== null && snapshotGlobalTR !== firma && bannerCambiosTR) {
        if (textoBannerTR) {
          textoBannerTR.textContent = 'Hubo cambios recientes en los cupos o movimientos. Refresque para ver los nuevos datos.';
        }
        bannerCambiosTR.classList.remove('hidden');
      }
      snapshotGlobalTR = firma;
    } catch (_) {}
  }

  if (btnCerrarBannerTR && bannerCambiosTR) {
    btnCerrarBannerTR.addEventListener('click', () => {
      bannerCambiosTR.classList.add('hidden');
    });
  }

  if (btnRefrescarTR) {
    btnRefrescarTR.addEventListener('click', async () => {
      if (bannerCambiosTR) bannerCambiosTR.classList.add('hidden');
      const activa = document.querySelector('.view-section.active')?.id || '';
      try {
        if (activa === 'view-salida') {
          await cargarSalida();
        } else if (activa === 'view-aforo') {
          document.getElementById('card-modulo-aforo')?.click();
        } else if (activa === 'view-conductor-reservas' && window.reservasModulo?.cargarVistaConductor) {
          await window.reservasModulo.cargarVistaConductor();
        } else if (activa === 'view-garita-reservas' && window.reservasModulo?.cargarGaritaReservas) {
          await window.reservasModulo.cargarGaritaReservas();
        } else if (activa === 'view-disponibilidad' && window.disponibilidadModulo?.recargar) {
          await window.disponibilidadModulo.recargar();
        } else {
          window.location.reload();
          return;
        }
        mostrarToast('Datos actualizados en tiempo real.');
      } catch (_) {
        window.location.reload();
      }
    });
  }

  setInterval(verificarCambiosTiempoReal, 7000);
});
