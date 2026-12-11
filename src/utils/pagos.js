/**
 * Interpreta el método de pago de un cobro.
 * Los pagos nuevos guardan el desglose estructurado en `detalleMixto`.
 * Los pagos históricos codificaban el desglose en el nombre del método
 * (ej. "Efectivo S/5.00 + Yape S/5.00"), por lo que se mantiene ese fallback.
 */
function desglosarMetodoPago(nombreMetodo, montoTotal, detalleMixto = null) {
  const total = Number(Number(montoTotal || 0).toFixed(2));

  if (detalleMixto) {
    try {
      const crudo = typeof detalleMixto === 'string' ? JSON.parse(detalleMixto) : detalleMixto;
      if (Array.isArray(crudo)) {
        const partes = crudo
          .filter((parte) => parte && typeof parte.metodo === 'string' && Number.isFinite(Number(parte.monto)))
          .map((parte) => ({
            metodo: String(parte.metodo).trim(),
            monto: Number(Number(parte.monto).toFixed(2))
          }))
          .filter((parte) => parte.metodo && parte.monto >= 0);

        if (partes.length >= 2) {
          return {
            esMixto: true,
            etiqueta: partes.map((p) => `${p.metodo} (S/ ${p.monto.toFixed(2)})`).join(' + '),
            partes
          };
        }
      }
    } catch (_) {
      // Si el detalle está corrupto, se usa el fallback histórico.
    }
  }

  const texto = String(nombreMetodo || 'Efectivo').trim();
  if (!texto.includes('+')) {
    return {
      esMixto: false,
      etiqueta: texto,
      partes: [{ metodo: texto, monto: total }]
    };
  }

  const segmentos = texto.split('+').map((s) => s.trim()).filter(Boolean);
  const partes = [];
  for (const seg of segmentos) {
    const m = seg.match(/^([A-Za-zÁÉÍÓÚáéíóúÑñ]+)\s*\(?\s*S\/\s*(\d+(?:\.\d{1,2})?)\s*\)?$/i);
    if (m) {
      partes.push({ metodo: m[1].trim(), monto: Number(Number(m[2]).toFixed(2)) });
    }
  }

  if (partes.length >= 2) {
    return {
      esMixto: true,
      etiqueta: partes.map((p) => `${p.metodo} (S/ ${p.monto.toFixed(2)})`).join(' + '),
      partes
    };
  }

  return {
    esMixto: false,
    etiqueta: texto,
    partes: [{ metodo: texto, monto: total }]
  };
}

module.exports = {
  desglosarMetodoPago
};
