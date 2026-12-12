const crypto = require('crypto');

const MAX_INT4 = 2147483647;
const ALFABETO_TICKET_LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ALFABETO_TICKET_DIGITOS = '23456789';
const ALFABETO_TICKET_TODOS = ALFABETO_TICKET_LETRAS + ALFABETO_TICKET_DIGITOS;

function generarCodigoTicket() {
  const chars = [
    ALFABETO_TICKET_LETRAS[crypto.randomInt(ALFABETO_TICKET_LETRAS.length)],
    ALFABETO_TICKET_LETRAS[crypto.randomInt(ALFABETO_TICKET_LETRAS.length)],
    ALFABETO_TICKET_DIGITOS[crypto.randomInt(ALFABETO_TICKET_DIGITOS.length)],
    ALFABETO_TICKET_DIGITOS[crypto.randomInt(ALFABETO_TICKET_DIGITOS.length)],
    ALFABETO_TICKET_TODOS[crypto.randomInt(ALFABETO_TICKET_TODOS.length)],
    ALFABETO_TICKET_TODOS[crypto.randomInt(ALFABETO_TICKET_TODOS.length)]
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return `TK-${chars.join('')}`;
}

async function generarCodigoTicketUnico(tx) {
  for (let intento = 0; intento < 8; intento++) {
    const candidato = generarCodigoTicket();
    const existe = await tx.estadia.findUnique({
      where: { codigoTicket: candidato },
      select: { id: true }
    });
    if (!existe) return candidato;
  }
  return `TK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function parsearEnteroRango(valor, min = 1, max = MAX_INT4) {
  if (valor === null || valor === undefined || typeof valor === 'boolean' || typeof valor === 'object') {
    return null;
  }

  let numero;
  if (typeof valor === 'number') {
    numero = valor;
  } else if (typeof valor === 'string') {
    const limpio = valor.trim();
    if (!/^-?\d+$/.test(limpio)) return null;
    numero = Number(limpio);
  } else {
    return null;
  }

  if (!Number.isSafeInteger(numero) || numero < min || numero > max) {
    return null;
  }

  return numero;
}

function parsearIdEntero(valor) {
  return parsearEnteroRango(valor, 1, MAX_INT4);
}

function esFechaValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return false;
  }

  const [anio, mes, dia] = texto.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  return fecha.getUTCFullYear() === anio
    && fecha.getUTCMonth() === mes - 1
    && fecha.getUTCDate() === dia;
}

const FERIADOS_FIJOS_PERU = new Set([
  '01-01',
  '05-01',
  '06-07',
  '06-29',
  '07-23',
  '07-28',
  '07-29',
  '08-06',
  '08-30',
  '10-08',
  '11-01',
  '12-08',
  '12-09',
  '12-25'
]);

const DNIS_SECUENCIALES = new Set(['12345678', '87654321', '01234567', '76543210']);
const DOMINIOS_TYPO_CORREO = new Set([
  'gmial', 'gmal', 'gmall', 'gamil', 'gnail', 'gmaill',
  'hotmial', 'hotmal', 'hotmaill', 'outlok', 'outllok', 'outlokk',
  'yaho', 'yahooo', 'yhoo', 'iclud', 'icoud'
]);
const TLDS_VALIDOS_CORREO = new Set([
  'com', 'pe', 'edu', 'gob', 'org', 'net', 'gov', 'mil', 'info', 'biz',
  'me', 'io', 'co', 'es', 'us', 'mx', 'ar', 'cl', 'ec', 'bo', 'br', 'uy',
  'py', 've', 'uk', 'eu', 'dev', 'app', 'pro', 'lat', 'cloud', 'online',
  'store', 'site', 'tech', 'xyz'
]);
const PROVEEDORES_EXACTOS_CORREO = {
  gmail: new Set(['gmail.com']),
  hotmail: new Set(['hotmail.com', 'hotmail.es', 'hotmail.pe', 'hotmail.co.uk']),
  outlook: new Set(['outlook.com', 'outlook.es', 'outlook.pe']),
  yahoo: new Set(['yahoo.com', 'yahoo.es', 'yahoo.pe', 'yahoo.com.pe']),
  icloud: new Set(['icloud.com'])
};

function esDniValido(dni) {
  const valor = String(dni || '').trim();
  if (!/^\d{8}$/.test(valor)) return false;
  if (/^0{4,}/.test(valor)) return false;
  if (/(\d)\1{5,}/.test(valor)) return false;
  if (new Set(valor).size < 3) return false;
  if (DNIS_SECUENCIALES.has(valor)) return false;
  return true;
}

function esCelularValido(celular) {
  const valor = String(celular || '').trim();
  if (!/^9\d{8}$/.test(valor)) return false;
  if (/(\d)\1{5,}/.test(valor)) return false;
  if (new Set(valor).size < 3) return false;
  return true;
}

function esCorreoValido(correo) {
  const valor = String(correo || '').trim().toLowerCase();
  if (!valor || valor.length < 6 || valor.length > 120 || /\s/.test(valor)) return false;
  const partes = valor.split('@');
  if (partes.length !== 2) return false;
  const [local, dominio] = partes;

  if (local.length < 2 || local.length > 64) return false;
  if (!/^[a-z0-9._+-]+$/.test(local)) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/[a-z]/.test(local)) return false;
  if (/(.)\1{4,}/.test(local)) return false;

  if (dominio.length < 4 || dominio.length > 100 || !dominio.includes('.')) return false;
  if (dominio.startsWith('.') || dominio.endsWith('.') || dominio.includes('..')) return false;
  if (/(.)\1{4,}/.test(dominio)) return false;

  const etiquetas = dominio.split('.');
  if (etiquetas.length < 2) return false;
  const tld = etiquetas[etiquetas.length - 1];
  if (!TLDS_VALIDOS_CORREO.has(tld)) return false;

  if (Object.prototype.hasOwnProperty.call(PROVEEDORES_EXACTOS_CORREO, etiquetas[0])) {
    if (!PROVEEDORES_EXACTOS_CORREO[etiquetas[0]].has(dominio)) return false;
  }

  for (let i = 0; i < etiquetas.length - 1; i++) {
    const et = etiquetas[i];
    if (et.length < 2 || et.length > 40) return false;
    if (!/^[a-z0-9-]+$/.test(et) || et.startsWith('-') || et.endsWith('-')) return false;
    if (DOMINIOS_TYPO_CORREO.has(et)) return false;
    if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(et)) return false;
    if (et.length >= 5 && !/[aeiou]/.test(et)) return false;
  }

  return true;
}

function esRucValido(ruc) {
  const valor = String(ruc || '').trim();
  if (!/^(10|15|17|20)\d{9}$/.test(valor)) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let suma = 0;
  for (let i = 0; i < 10; i++) {
    suma += Number(valor[i]) * pesos[i];
  }
  const resto = 11 - (suma % 11);
  const digitoEsperado = resto === 10 ? 0 : (resto === 11 ? 1 : resto);
  return Number(valor[10]) === digitoEsperado;
}

function esPasaporteValido(pasaporte) {
  const valor = String(pasaporte || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(valor)) return false;
  return !/^([A-Z0-9])\1+$/.test(valor);
}

function esDocumentoIdentidadConductorValido(documento) {
  const valor = String(documento || '').trim().toUpperCase();
  if (esDniValido(valor)) return true;
  if (/^\d{9,12}$/.test(valor) && !/^(\d)\1+$/.test(valor)) return true;
  return /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,12}$/.test(valor) && !/^([A-Z0-9])\1+$/.test(valor);
}

const REGEX_NOMBRE_PERSONA = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:[ '-][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*$/;

function validarNombrePersona(valor, maxLen = 100) {
  const error = 'Ingrese un nombre válido (solo letras, sin números ni símbolos).';
  if (typeof valor !== 'string') {
    return { ok: false, error };
  }
  const normalizado = String(valor ?? '').trim().replace(/\s+/g, ' ');
  if (normalizado.length < 2 || normalizado.length > maxLen || !REGEX_NOMBRE_PERSONA.test(normalizado)) {
    return { ok: false, error };
  }
  return { ok: true, nombre: normalizado };
}

function tieneLetrasReales(texto, minimoLetras = 2) {
  const valor = String(texto || '').trim();
  if (!valor) return false;
  if (/(.)\1{4,}/i.test(valor)) return false;
  const letras = valor.match(/\p{L}/gu) || [];
  return letras.length >= minimoLetras;
}

function obtenerFechaLimaISO(fecha = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(fecha);
}

function obtenerAnioPeru(fecha = new Date()) {
  return Number(obtenerFechaLimaISO(fecha).slice(0, 4));
}

function calcularDomingoPascuaUTC(anio) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(anio, mes - 1, dia));
}

function obtenerFeriadosMovilesPeru(anio, cache) {
  if (!cache.has(anio)) {
    const pascua = calcularDomingoPascuaUTC(anio);
    const juevesSanto = new Date(pascua.getTime() - 3 * 86400000).toISOString().slice(0, 10);
    const viernesSanto = new Date(pascua.getTime() - 2 * 86400000).toISOString().slice(0, 10);
    cache.set(anio, new Set([juevesSanto, viernesSanto]));
  }
  return cache.get(anio);
}

function esFeriadoPeruUTC(fechaUTC, cacheMoviles) {
  const iso = fechaUTC.toISOString().slice(0, 10);
  const mmdd = iso.slice(5);
  if (FERIADOS_FIJOS_PERU.has(mmdd)) return true;
  const anio = fechaUTC.getUTCFullYear();
  return obtenerFeriadosMovilesPeru(anio, cacheMoviles).has(iso);
}

function calcularFechaLimiteHabilPeru(fechaBase = new Date(), diasHabiles = 15) {
  const [anio, mes, dia] = obtenerFechaLimaISO(fechaBase).split('-').map(Number);
  const cursor = new Date(Date.UTC(anio, mes - 1, dia));
  const cacheMoviles = new Map();
  let contados = 0;

  while (contados < diasHabiles) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const diaSemana = cursor.getUTCDay();
    if (diaSemana === 0 || diaSemana === 6) continue;
    if (esFeriadoPeruUTC(cursor, cacheMoviles)) continue;
    contados += 1;
  }

  return cursor.toISOString().slice(0, 10);
}

function contarDiasHabilesRestantesPeru(fechaLimiteISO, fechaBase = new Date()) {
  if (!fechaLimiteISO || !/^\d{4}-\d{2}-\d{2}$/.test(String(fechaLimiteISO))) return null;
  const hoyISO = obtenerFechaLimaISO(fechaBase);
  if (hoyISO === fechaLimiteISO) return 0;

  const cacheMoviles = new Map();
  const [a1, m1, d1] = hoyISO.split('-').map(Number);
  const [a2, m2, d2] = fechaLimiteISO.split('-').map(Number);
  const inicio = new Date(Date.UTC(a1, m1 - 1, d1));
  const fin = new Date(Date.UTC(a2, m2 - 1, d2));
  const signo = fin >= inicio ? 1 : -1;
  const cursor = new Date(signo > 0 ? inicio : fin);
  const meta = signo > 0 ? fin : inicio;
  let habiles = 0;

  while (cursor < meta) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const diaSemana = cursor.getUTCDay();
    if (diaSemana === 0 || diaSemana === 6) continue;
    if (esFeriadoPeruUTC(cursor, cacheMoviles)) continue;
    habiles += 1;
  }

  return signo * habiles;
}

function calcularMinimoEspaciosDiscapacidadA120(capacidadAutos) {
  const total = Number(capacidadAutos);
  if (!Number.isFinite(total) || total <= 0) return 0;
  const porcentaje = Math.ceil(total * 0.04);
  return Math.min(total, Math.max(1, porcentaje));
}

module.exports = {
  MAX_INT4,
  parsearEnteroRango,
  parsearIdEntero,
  esFechaValida,
  esDniValido,
  esCelularValido,
  esCorreoValido,
  esRucValido,
  esPasaporteValido,
  esDocumentoIdentidadConductorValido,
  validarNombrePersona,
  tieneLetrasReales,
  obtenerFechaLimaISO,
  obtenerAnioPeru,
  calcularFechaLimiteHabilPeru,
  contarDiasHabilesRestantesPeru,
  calcularMinimoEspaciosDiscapacidadA120,
  generarCodigoTicket,
  generarCodigoTicketUnico
};
