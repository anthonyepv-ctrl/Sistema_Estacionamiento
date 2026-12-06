const TIPO_VEHICULO = {
  auto: { nombre: 'Automóvil / Camioneta', regex: /^([A-Z][A-Z0-9]{2}-?\d{3}|(?:CD|CC|MI|TA|PL|KP|EP|EU)-?\d{4})$/ },
  moto: { nombre: 'Motocicleta', regex: /^(\d{4}-?(?:[A-Z][A-Z0-9]|[0-9][A-Z])|[A-Z]{2}-?\d{4}|[A-Z][A-Z0-9][A-Z]-?\d{4})$/ }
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
  const limpio = String(valor ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (limpio.length === 0) return '';

  const { corte } = analizarPlaca(limpio);
  if (limpio.length <= corte) return limpio;

  const maxLen = limpio.length >= 7 ? 7 : 6;
  return `${limpio.slice(0, corte)}-${limpio.slice(corte, maxLen)}`;
}

function limpiarClavePlaca(valor) {
  return String(valor ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function posiblesPlacas(valor) {
  const clave = limpiarClavePlaca(valor);
  const norm = normalizarPlaca(valor);
  return [...new Set([clave, norm].filter(Boolean))];
}

/**
 * Valida formato peruano SUNARP/MTC (por defecto) o placa extranjera blindada (esExtranjera: true).
 * @returns {{ ok: true, placa: string, esExtranjera: boolean, config: { nombre: string, regex: RegExp } } | { ok: false, error: string }}
 */
function validarPlacaYTipo(placaRaw, tipo, opciones = {}) {
  const esExtranjera = opciones && opciones.esExtranjera !== undefined ? opciones.esExtranjera : false;
  if (typeof esExtranjera !== 'boolean') {
    return { ok: false, error: 'El indicador de placa extranjera debe ser verdadero o falso.' };
  }

  const config = typeof tipo === 'string' && Object.prototype.hasOwnProperty.call(TIPO_VEHICULO, tipo)
    ? TIPO_VEHICULO[tipo]
    : null;
  if (!config) {
    return { ok: false, error: 'Seleccione un tipo de vehículo válido (auto o moto).' };
  }

  if (typeof placaRaw !== 'string') {
    return { ok: false, error: 'Ingrese la placa del vehículo.' };
  }

  if (esExtranjera) {
    const rawTrim = placaRaw.trim().toUpperCase();
    if (!rawTrim) {
      return { ok: false, error: 'Ingrese la placa del vehículo.' };
    }
    if (/\s/.test(rawTrim)) {
      return { ok: false, error: 'La placa extranjera no debe contener espacios.' };
    }
    if (/[^A-Z0-9-]/.test(rawTrim)) {
      return { ok: false, error: 'La placa extranjera solo puede contener letras (A-Z), números (0-9) y guiones.' };
    }
    if (/^-|-$|--/.test(rawTrim)) {
      return { ok: false, error: 'Formato de guiones inválido en la placa extranjera.' };
    }

    const alfanumerico = rawTrim.replace(/-/g, '');
    if (alfanumerico.length < 4 || alfanumerico.length > 10) {
      return { ok: false, error: 'La placa extranjera debe tener entre 4 y 10 caracteres alfanuméricos.' };
    }
    if (!/[A-Z]/.test(alfanumerico) || !/\d/.test(alfanumerico)) {
      return { ok: false, error: 'La placa extranjera debe combinar letras y números (no solo letras ni solo números).' };
    }
    if (new Set(alfanumerico).size < 2 || /([A-Z])\1{3,}|0{4,}/.test(alfanumerico)) {
      return { ok: false, error: 'La placa extranjera contiene una secuencia repetida no válida.' };
    }

    return { ok: true, placa: alfanumerico, esExtranjera: true, config };
  }

  const alfanumerico = placaRaw.toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (!alfanumerico) {
    return { ok: false, error: 'Ingrese la placa del vehículo.' };
  }

  if (alfanumerico.length < 6 || alfanumerico.length > 7 || /^\d+$/.test(alfanumerico) || /^[A-Z]+$/.test(alfanumerico)) {
    return { ok: false, error: 'Ingrese una placa válida según el formato peruano (ej. ABC-123, 1234-AB o ABC-1234).' };
  }

  const placa = normalizarPlaca(alfanumerico);

  const analisis = analizarPlaca(alfanumerico);
  if (analisis.tipo && analisis.tipo !== tipo) {
    const esperado = analisis.tipo === 'auto' ? 'Automóvil / Camioneta' : 'Motocicleta';
    const seleccionado = tipo === 'auto' ? 'Automóvil / Camioneta' : 'Motocicleta';
    return {
      ok: false,
      error: `Incoherencia de vehículo: la placa ${placa} corresponde a ${esperado} según la norma oficial MTC, no puede registrarse como ${seleccionado}.`
    };
  }

  if (!config.regex.test(placa)) {
    return { ok: false, error: 'Ingrese una placa válida según el formato peruano (ej. ABC-123, 1234-AB o ABC-1234).' };
  }

  return { ok: true, placa, esExtranjera: false, config };
}

module.exports = {
  TIPO_VEHICULO,
  analizarPlaca,
  limpiarClavePlaca,
  posiblesPlacas,
  normalizarPlaca,
  validarPlacaYTipo
};
