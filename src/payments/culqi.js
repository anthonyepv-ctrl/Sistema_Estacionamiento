function obtenerBaseUrl() {
  return (process.env.CULQI_API_BASE || 'https://api.culqi.com/v2').replace(/\/+$/, '');
}

async function llamarCulqi(ruta, bodyObj, { secretKey, idempotencyKey, errorStatus4xx = 402 }) {
  const headers = {
    Authorization: `Bearer ${secretKey}`,
    'Content-Type': 'application/json'
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), 20000);
  let res;
  try {
    res = await fetch(`${obtenerBaseUrl()}${ruta}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
      signal: controlador.signal
    });
  } catch (error) {
    const err = new Error(
      error && error.name === 'AbortError'
        ? 'Tiempo de espera agotado al comunicarse con Culqi. Intente nuevamente.'
        : 'No se pudo conectar con la pasarela de pagos Culqi.'
    );
    err.statusCode = 504;
    throw err;
  } finally {
    clearTimeout(temporizador);
  }

  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    data = null;
  }

  if (!res.ok) {
    const msg = (data && (data.user_message || data.merchant_message || data.message))
      || 'Error al procesar la operación en Culqi.';
    const detalles = [data && data.type, data && data.code, data && data.decline_code]
      .filter(Boolean)
      .join(' · ');
    console.error('[culqi] Error en operación:', {
      status: res.status,
      type: data && data.type,
      code: data && data.code,
      decline_code: data && data.decline_code,
      param: data && data.param,
      merchant_message: data && data.merchant_message,
      user_message: data && data.user_message
    });
    const err = new Error(detalles ? `${msg} (${detalles})` : msg);
    err.statusCode = res.status >= 400 && res.status < 500 ? errorStatus4xx : 502;
    err.codigoCulqi = (data && (data.code || data.decline_code || data.type)) || null;
    throw err;
  }

  return data;
}

async function cobrar({ secretKey, montoSoles, sourceToken, email, idempotencyKey, metadata }) {
  const amount = Math.round(Number(montoSoles) * 100);
  if (!Number.isFinite(amount) || amount < 300) {
    const err = new Error('El monto mínimo para pagos en línea es S/ 3.00.');
    err.statusCode = 400;
    throw err;
  }

  const payload = {
    amount,
    currency_code: 'PEN',
    email,
    source_id: sourceToken,
    capture: true
  };
  if (metadata && typeof metadata === 'object') {
    payload.metadata = metadata;
  }

  const data = await llamarCulqi('/charges', payload, { secretKey, idempotencyKey });
  return {
    id: data.id,
    proveedor: 'culqi',
    estado: 'PAGADO',
    raw: data
  };
}

async function reembolsar({
  secretKey,
  chargeId,
  montoSoles,
  reason = 'solicitud_comprador',
  idempotencyKey
}) {
  const amount = Math.round(Number(montoSoles) * 100);
  if (!Number.isFinite(amount) || amount <= 0) {
    const err = new Error('El monto a reembolsar en Culqi debe ser mayor a cero.');
    err.statusCode = 400;
    throw err;
  }

  const data = await llamarCulqi(
    '/refunds',
    {
      charge_id: chargeId,
      amount,
      reason
    },
    { secretKey, idempotencyKey, errorStatus4xx: 502 }
  );

  if (!data || !data.id) {
    const err = new Error('Culqi no devolvió un identificador de reembolso válido.');
    err.statusCode = 502;
    throw err;
  }

  return {
    id: data.id,
    proveedor: 'culqi',
    estado: 'REEMBOLSADO',
    raw: data
  };
}

module.exports = {
  cobrar,
  reembolsar
};
