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
  'El carné de inscripción en el Registro Nacional de la Persona con Discapacidad acredita la inscripción. El sistema no valida automáticamente el registro: el conductor declara bajo juramento y el personal de garita verifica físicamente el distintivo y el DNI antes de habilitar el espacio accesible.'
].join(' ');

function normalizarDniConadis(valor) {
  return typeof valor === 'string' ? valor.trim().replace(/\D/g, '') : '';
}

function normalizarCodigoConadis(valor) {
  return typeof valor === 'string'
    ? valor.trim().toUpperCase().replace(/\s+/g, '')
    : '';
}

function validarDatosConadis({ dniConadis, codigoConadis } = {}) {
  const dni = normalizarDniConadis(dniConadis);
  const codigo = normalizarCodigoConadis(codigoConadis);

  if (!esDniValido(dni)) {
    return { ok: false, error: 'Ingrese el DNI válido (8 dígitos) de la persona con discapacidad.' };
  }
  if (!/^[A-Z0-9-]{4,30}$/.test(codigo)) {
    return { ok: false, error: 'Ingrese el número del carné o distintivo vehicular CONADIS (4 a 30 caracteres alfanuméricos, sin espacios).' };
  }
  return { ok: true, dni, codigo };
}

module.exports = {
  ESTADOS_VERIFICACION_CONADIS,
  URL_CONSULTA_CONADIS,
  AVISO_LEGAL_CONADIS,
  normalizarDniConadis,
  normalizarCodigoConadis,
  validarDatosConadis
};
