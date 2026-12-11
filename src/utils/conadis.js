const { esDniValido } = require('./validaciones');

const ESTADOS_VERIFICACION_CONADIS = Object.freeze({
  NO_APLICA: 'NO_APLICA',
  PENDIENTE: 'PENDIENTE',
  VERIFICADO: 'VERIFICADO',
  RECHAZADO: 'RECHAZADO'
});

const URL_CONSULTA_CONADIS = 'https://sirnpdpide.conadisperu.gob.pe/';

const AVISO_LEGAL_CONADIS = [
  'Ley N.° 29973, artículo 19: los estacionamientos públicos y privados reservan espacios para vehículos conducidos por personas con discapacidad o que las transporten.',
  'Ley N.° 28084, artículo 4 (modificado por el D.L. N.° 1310): el derecho se ejerce exhibiendo el distintivo vehicular emitido por el CONADIS, en un lugar visible del vehículo. El distintivo es personal, portátil e intransferible.',
  'El carné de inscripción en el Registro Nacional de la Persona con Discapacidad se identifica por su RUI, el número que sigue a "RD" (por ejemplo, RD 390). El sistema no valida automáticamente el registro: el conductor declara bajo juramento y el personal de garita verifica físicamente el distintivo y el DNI antes de habilitar el espacio accesible.'
].join(' ');

const REGEX_RUI_CONADIS = /^(?:RD[\s.:-]*)?(\d{1,15})$/;
const MAX_DIGITOS_RUI = 10;

function normalizarDniConadis(valor) {
  return typeof valor === 'string' ? valor.trim().replace(/\D/g, '') : '';
}

function parsearRuiConadis(valor) {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim().toUpperCase().replace(/\s+/g, ' ');
  const match = texto.match(REGEX_RUI_CONADIS);
  if (!match) return null;
  const numero = match[1].replace(/^0+/, '');
  if (!numero || numero.length > MAX_DIGITOS_RUI) return null;
  return numero;
}

function normalizarCodigoConadis(valor) {
  const numero = parsearRuiConadis(valor);
  return numero ? `RD ${numero}` : '';
}

function validarDatosConadis({ dniConadis, codigoConadis } = {}) {
  const dni = normalizarDniConadis(dniConadis);
  if (!esDniValido(dni)) {
    return { ok: false, error: 'Ingrese el DNI válido (8 dígitos) de la persona con discapacidad.' };
  }

  const codigoRaw = typeof codigoConadis === 'string' ? codigoConadis.trim() : '';
  if (!codigoRaw) {
    return {
      ok: false,
      error: 'Ingrese el RUI del carné CONADIS: el número que sigue a "RD" (por ejemplo, RD 390).'
    };
  }

  const codigo = normalizarCodigoConadis(codigoRaw);
  if (!codigo) {
    return {
      ok: false,
      error: 'RUI CONADIS inválido. Formato aceptado: RD seguido de 1 a 10 dígitos (ej. RD 390) o solo el número (390). No se aceptan letras distintas de RD, símbolos, decimales ni el número 0.'
    };
  }

  return { ok: true, dni, codigo };
}

module.exports = {
  ESTADOS_VERIFICACION_CONADIS,
  URL_CONSULTA_CONADIS,
  AVISO_LEGAL_CONADIS,
  normalizarDniConadis,
  parsearRuiConadis,
  normalizarCodigoConadis,
  validarDatosConadis
};
