const { assert, iniciarEntorno } = require('./historias/_helper');

(async () => {
  const env = await iniciarEntorno(3610);
  const suf = String((Date.now() % 8999) + 1000);

  try {
    console.log('=== Pagos mixtos: reportes y catálogo ===');
    const dueno = await env.login('admin', '123456');
    const recep = await env.login('recepcion', '123456');
    const hdrDueno = { Authorization: dueno.Authorization };
    const hdrRecep = { Authorization: recep.Authorization };

    const placa = `PMA-${suf.slice(-3)}`;
    const rIngreso = await env.req('/api/ingresos', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({ placa, tipo: 'auto' })
    });
    assert.strictEqual(rIngreso.status, 201, `Ingreso falló: ${JSON.stringify(rIngreso.data)}`);
    env.limpiar.estadiaIds.push(rIngreso.data.id);

    const rSalida = await env.req('/api/salidas', {
      method: 'POST',
      headers: hdrRecep,
      body: JSON.stringify({
        estadiaId: rIngreso.data.id,
        metodoPago: 'Efectivo',
        metodoPago2: 'Yape',
        montoPago1: 1.00,
        verificacionSalida: 'TICKET',
        codigoTicket: rIngreso.data.codigoTicket
      })
    });
    assert.strictEqual(rSalida.status, 200, `Salida mixta falló: ${JSON.stringify(rSalida.data)}`);
    assert.ok(Array.isArray(rSalida.data.salida.desglosePago), 'La salida debe devolver el desglose mixto');
    assert.strictEqual(rSalida.data.salida.desglosePago.length, 2);

    const pago = await env.prisma.pago.findUnique({
      where: { id: rSalida.data.salida.idPago },
      include: { metodoPago: true }
    });
    assert.ok(pago, 'El pago mixto debe existir en la base');
    assert.strictEqual(pago.metodoPago.nombre, 'Mixto', 'El método base debe ser Mixto');
    const detalle = JSON.parse(pago.detalleMixto || '[]');
    assert.strictEqual(detalle.length, 2, 'El detalle estructurado debe tener dos partes');
    const totalDetalle = detalle.reduce((acc, parte) => acc + Number(parte.monto), 0);
    assert.ok(Math.abs(totalDetalle - Number(pago.monto)) < 0.001, 'El desglose debe sumar el total del pago');

    const metodos = await env.req('/api/salidas/metodos-pago', { headers: hdrRecep });
    assert.strictEqual(metodos.status, 200);
    const nombres = metodos.data.map((m) => m.nombre).sort();
    assert.deepStrictEqual(nombres, ['Efectivo', 'Yape'], 'El catálogo solo debe exponer los métodos base activos');

    const hoyLima = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
    const [anio, mes] = hoyLima.split('-').map(Number);

    const rGraficos = await env.req(`/api/reportes/graficos?periodo=mensual&anio=${anio}&mes=${mes}`, { headers: hdrDueno });
    assert.strictEqual(rGraficos.status, 200, `Gráficos falló: ${JSON.stringify(rGraficos.data)}`);
    const filaHoy = rGraficos.data.serieDiaria.find((fila) => fila.dia === Number(hoyLima.slice(8, 10)));
    assert.ok(filaHoy, 'La serie diaria debe incluir el día actual');
    const sumaMetodos = Number((filaHoy.efectivo + filaHoy.yape + filaHoy.pos).toFixed(2));
    assert.ok(
      Math.abs(sumaMetodos - filaHoy.monto) < 0.01,
      `La suma por método (${sumaMetodos}) debe coincidir con el total del día (${filaHoy.monto})`
    );

    const rCsv = await env.req(`/api/reportes/exportar?periodo=mensual&anio=${anio}&mes=${mes}`, { headers: hdrDueno });
    assert.strictEqual(rCsv.status, 200);
    const lineas = String(rCsv.data).split(/\r?\n/);
    const leerTotal = (etiqueta) => {
      const fila = lineas.find((linea) => linea.includes(etiqueta));
      if (!fila) return null;
      const celdas = (fila.match(/"([^"]*)"/g) || []).map((c) => c.slice(1, -1));
      return Number(String(celdas[celdas.length - 1]).replace(/[^\d.-]/g, ''));
    };
    const totalRecaudado = leerTotal('TOTAL RECAUDADO');
    const totalEfectivo = leerTotal('TOTAL EFECTIVO');
    const totalYape = leerTotal('TOTAL YAPE');
    const totalPos = leerTotal('TOTAL POS');
    const totalCulqi = leerTotal('TOTAL CULQI ONLINE');
    assert.ok(Number.isFinite(totalRecaudado) && Number.isFinite(totalEfectivo) && Number.isFinite(totalYape));
    const sumaCsv = Number(((totalEfectivo || 0) + (totalYape || 0) + (totalPos || 0) + (totalCulqi || 0)).toFixed(2));
    assert.ok(
      Math.abs(sumaCsv - totalRecaudado) < 0.01,
      `El CSV no debe duplicar pagos mixtos: métodos ${sumaCsv} vs total ${totalRecaudado}`
    );

    console.log('✅ [Pagos mixtos] Reportes, CSV y catálogo sin doble conteo');
  } finally {
    await env.cerrar();
  }
})();
