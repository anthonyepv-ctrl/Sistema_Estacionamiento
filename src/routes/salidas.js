const express = require('express');

const prisma = require('../config/prisma');
const { posiblesPlacas } = require('../utils/placas');
const { parsearIdEntero, esDniValido, esRucValido } = require('../utils/validaciones');
const { validarDatosConadis, ESTADOS_VERIFICACION_CONADIS } = require('../utils/conadis');

const router = express.Router();

const METODOS_PERMITIDOS = ['Efectivo', 'Yape'];
const METODO_MIXTO = 'Mixto';
const VERIFICACIONES_PERMITIDAS = ['TICKET', 'SIN_TICKET_DNI'];
const CORTESIA_MAX_MS = 5 * 60 * 1000;
const MOTIVOS_CORTESIA = [
  'Desistimiento del cliente (<= 5 min)',
  'Error de digitación de placa en garita'
];

async function asegurarMetodoPago(nombre) {
  return prisma.metodoPago.upsert({
    where: { nombre },
    update: {},
    create: { nombre }
  });
}

function calcularTiempoYCobro(horaIngreso, horaSalida, precioHora, precioFraccion) {
  const diffMs = Math.max(0, horaSalida.getTime() - horaIngreso.getTime());
  const horasCompletas = Math.floor(diffMs / 3600000);
  const minutos = Math.floor((diffMs % 3600000) / 60000);
  const hayFraccion = (diffMs % 3600000) > 0 || horasCompletas === 0;

  const monto = (horasCompletas * precioHora) + (hayFraccion ? precioFraccion : 0);

  return {
    horasCompletas,
    minutos,
    tiempoHoras: horasCompletas,
    tiempoFraccion: hayFraccion ? Number((minutos / 60).toFixed(2)) : 0,
    monto: Number(monto.toFixed(2))
  };
}

// Endpoint para listar vehículos activos en cochera para el módulo de salida
router.get('/activos', async (req, res) => {
  try {
    const estadias = await prisma.estadia.findMany({
      where: { horaSalida: null },
      include: {
        tipoVehiculo: true,
        usuario: true,
        tarifa: true,
        reserva: { select: { codigo: true, montoAdelanto: true } }
      },
      orderBy: { horaIngreso: 'desc' }
    });

    return res.json(
      estadias.map((estadia) => ({
        id: estadia.id,
        codigoTicket: estadia.codigoTicket ?? null,
        placa: estadia.placa,
        tipo: estadia.tipoVehiculo.nombre,
        horaIngreso: estadia.horaIngreso,
        tarifaHora: estadia.tarifa ? Number(estadia.tarifa.precioHora).toFixed(2) : null,
        tarifaFraccion: estadia.tarifa ? Number(estadia.tarifa.precioFraccion).toFixed(2) : null,
        nota: estadia.nota ?? null,
        adelantoReserva: estadia.reserva ? Number(estadia.reserva.montoAdelanto) : 0,
        codigoReserva: estadia.reserva ? estadia.reserva.codigo : null,
        idUsuarioIngreso: estadia.idUsuario,
        usuarioIngreso: estadia.usuario ? estadia.usuario.nombre : null,
        rolUsuarioIngreso: estadia.usuario ? estadia.usuario.rol : null,
        esPreferencial: Boolean(estadia.esPreferencial),
        dniConadis: estadia.dniConadis ?? null,
        codigoConadis: estadia.codigoConadis ?? null,
        verificacionConadis: estadia.verificacionConadis || 'NO_APLICA'
      }))
    );
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudieron obtener los vehículos activos para salida.' });
  }
});

router.get('/metodos-pago', async (req, res) => {
  try {
    for (const nombre of METODOS_PERMITIDOS) {
      await asegurarMetodoPago(nombre);
    }

    const metodos = await prisma.metodoPago.findMany({
      where: { nombre: { in: METODOS_PERMITIDOS } },
      orderBy: { id: 'asc' }
    });
    return res.json(metodos.map((m) => ({ id: m.id, nombre: m.nombre })));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudieron obtener los métodos de pago.' });
  }
});

router.post('/', async (req, res) => {
  const {
    estadiaId,
    placa,
    codigoTicket,
    metodoPago = 'Efectivo',
    metodoPago2,
    montoPago1,
    esCortesia = false,
    motivoCortesia,
    verificacionSalida,
    dniRetiro,
    tivVerificada,
    documentoComprobante,
    esPreferencial,
    dniConadis,
    codigoConadis,
    verificacionConadisFisica
  } = req.body || {};

  if (typeof esCortesia !== 'boolean') {
    return res.status(400).json({ error: 'El indicador de salida de cortesía debe ser verdadero o falso.' });
  }

  if (esPreferencial !== undefined && typeof esPreferencial !== 'boolean') {
    return res.status(400).json({ error: 'El indicador de espacio accesible (CONADIS) debe ser verdadero o falso.' });
  }

  let conadisSolicitado = null;
  if (esPreferencial === true) {
    if (verificacionConadisFisica !== true) {
      return res.status(400).json({
        error: 'Para cerrar una estadía en espacio accesible debe confirmar la verificación física del distintivo vehicular CONADIS y del DNI de la persona con discapacidad.'
      });
    }
    const validacionConadis = validarDatosConadis({ dniConadis, codigoConadis });
    if (!validacionConadis.ok) {
      return res.status(400).json({ error: validacionConadis.error });
    }
    conadisSolicitado = {
      esPreferencial: true,
      dniConadis: validacionConadis.dni,
      codigoConadis: validacionConadis.codigo,
      verificacionConadis: ESTADOS_VERIFICACION_CONADIS.VERIFICADO,
      verificadoPor: req.sesion.usuario || req.sesion.nombre || null,
      fechaVerificacion: new Date()
    };
  } else if (esPreferencial === false) {
    conadisSolicitado = { esPreferencial: false };
  }

  const verificacionEnviada = typeof verificacionSalida === 'string' && verificacionSalida.trim() !== '';
  const verificacionNorm = verificacionEnviada
    ? verificacionSalida.trim().toUpperCase()
    : 'TICKET';
  if (!VERIFICACIONES_PERMITIDAS.includes(verificacionNorm)) {
    return res.status(400).json({ error: 'Tipo de verificación de salida inválido (use TICKET o SIN_TICKET_DNI).' });
  }

  let dniRetiroLimpio = null;
  if (verificacionNorm === 'SIN_TICKET_DNI') {
    const dniCand = typeof dniRetiro === 'string' || typeof dniRetiro === 'number'
      ? String(dniRetiro).trim()
      : '';
    if (!esDniValido(dniCand)) {
      return res.status(400).json({
        error: 'Protocolo Sin Ticket (Ley N.° 29461): ingrese un DNI peruano válido de 8 dígitos de quien retira el vehículo.'
      });
    }
    if (tivVerificada !== true) {
      return res.status(400).json({
        error: 'Protocolo Sin Ticket (Ley N.° 29461): confirme la verificación visual del DNI y la Tarjeta de Identificación Vehicular (TIV).'
      });
    }
    dniRetiroLimpio = dniCand;
  }

  const ticketIngresado = typeof codigoTicket === 'string' && codigoTicket.trim() !== ''
    ? codigoTicket.trim().toUpperCase()
    : null;

  const tieneEstadiaId = estadiaId !== undefined && estadiaId !== null && estadiaId !== '';
  const tienePlaca = placa !== undefined && placa !== null && placa !== '';
  const tieneTicket = Boolean(ticketIngresado);

  if (!tieneEstadiaId && !tienePlaca && !tieneTicket) {
    return res.status(400).json({ error: 'Debe especificar el vehículo (placa, ID o código de ticket) para registrar la salida.' });
  }

  let whereCond;
  if (tieneEstadiaId) {
    const idValido = parsearIdEntero(estadiaId);
    if (!idValido) {
      return res.status(400).json({ error: 'Identificador de estadía inválido.' });
    }
    whereCond = { id: idValido, horaSalida: null };
  } else if (tienePlaca) {
    if (typeof placa !== 'string') {
      return res.status(400).json({ error: 'La placa debe ser una cadena de texto válida.' });
    }
    const placasEquivalentes = posiblesPlacas(placa);
    if (placasEquivalentes.length === 0) {
      return res.status(400).json({ error: 'Debe especificar una placa válida para registrar la salida.' });
    }
    whereCond = { placa: { in: placasEquivalentes }, horaSalida: null };
  } else {
    whereCond = { codigoTicket: ticketIngresado, horaSalida: null };
  }

  let motivoCortesiaLimpio = null;
  let esPagoMixto = false;
  if (esCortesia) {
    if (typeof motivoCortesia !== 'string' || !MOTIVOS_CORTESIA.includes(motivoCortesia.trim())) {
      return res.status(400).json({
        error: 'Seleccione un motivo válido para la salida de cortesía.'
      });
    }
    motivoCortesiaLimpio = motivoCortesia.trim();
  } else {
    if (typeof metodoPago !== 'string' || !METODOS_PERMITIDOS.includes(metodoPago)) {
      return res.status(400).json({
        error: `Método de pago no válido. Permitidos: ${METODOS_PERMITIDOS.join(', ')}.`
      });
    }
    if (metodoPago2 !== undefined && metodoPago2 !== null && String(metodoPago2).trim() !== '') {
      if (typeof metodoPago2 !== 'string' || !METODOS_PERMITIDOS.includes(metodoPago2)) {
        return res.status(400).json({
          error: `Segundo método de pago no válido. Permitidos: ${METODOS_PERMITIDOS.join(', ')}.`
        });
      }
      if (metodoPago2 === metodoPago) {
        return res.status(400).json({
          error: 'En pago mixto, el segundo método debe ser distinto al método principal.'
        });
      }
      esPagoMixto = true;
    }
  }

  try {
    const estadia = await prisma.estadia.findFirst({
      where: whereCond,
      include: {
        tipoVehiculo: true,
        tarifa: true,
        reserva: { select: { montoAdelanto: true } }
      }
    });

    if (!estadia) {
      return res.status(404).json({ error: 'No se encontró una estadía activa para el vehículo especificado.' });
    }

    let datosConadisSalida = null;
    if (conadisSolicitado) {
      if (conadisSolicitado.esPreferencial) {
        if (/moto/i.test(estadia.tipoVehiculo.nombre)) {
          return res.status(400).json({
            error: 'Los espacios accesibles (Ley N.° 29973 / CONADIS) aplican solo a automóviles y camionetas.'
          });
        }
        datosConadisSalida = conadisSolicitado;
      } else if (estadia.esPreferencial) {
        // El vehículo había sido declarado en espacio accesible al ingreso y en la
        // salida no se pudo acreditar la condición: se conserva la trazabilidad.
        datosConadisSalida = {
          esPreferencial: false,
          verificacionConadis: ESTADOS_VERIFICACION_CONADIS.RECHAZADO,
          verificadoPor: req.sesion.usuario || req.sesion.nombre || null,
          fechaVerificacion: new Date()
        };
      } else {
        datosConadisSalida = {
          esPreferencial: false,
          dniConadis: null,
          codigoConadis: null,
          verificacionConadis: ESTADOS_VERIFICACION_CONADIS.NO_APLICA,
          verificadoPor: null,
          fechaVerificacion: null
        };
      }
    }

    const conadisFinal = datosConadisSalida || {
      esPreferencial: Boolean(estadia.esPreferencial),
      dniConadis: estadia.dniConadis ?? null,
      codigoConadis: estadia.codigoConadis ?? null,
      verificacionConadis: estadia.verificacionConadis || 'NO_APLICA'
    };

    if (verificacionEnviada && verificacionNorm === 'TICKET' && estadia.codigoTicket) {
      if (!ticketIngresado) {
        return res.status(400).json({
          error: `La estadía de la placa ${estadia.placa} tiene un ticket emitido. Ingrese el código del ticket para verificar la salida o use el protocolo Sin Ticket (DNI + TIV).`
        });
      }
      if (ticketIngresado !== estadia.codigoTicket.toUpperCase()) {
        return res.status(400).json({
          error: `El código de ticket ingresado (${ticketIngresado}) no coincide con el ticket de la placa ${estadia.placa}. Verifique el ticket o use el protocolo Sin Ticket (DNI + TIV).`
        });
      }
    }

    const horaIngresoDate = new Date(estadia.horaIngreso);
    const horaSalida = new Date(Math.max(Date.now(), horaIngresoDate.getTime()));

    if (esCortesia) {
      if (estadia.idReserva || estadia.reserva) {
        return res.status(409).json({
          error: 'La salida de cortesía no aplica para vehículos que ingresaron con reserva web pagada.'
        });
      }

      const diffMs = Math.max(0, horaSalida.getTime() - horaIngresoDate.getTime());
      if (diffMs > CORTESIA_MAX_MS) {
        return res.status(409).json({
          error: 'La tolerancia de cortesía (5 minutos) ha expirado. Debe registrar la salida con cobro normal.'
        });
      }

      const notaCortesia = estadia.nota
        ? `${estadia.nota} | Cortesía: ${motivoCortesiaLimpio}`.slice(0, 250)
        : `Cortesía: ${motivoCortesiaLimpio}`.slice(0, 250);

      const cierreCortesia = await prisma.estadia.updateMany({
        where: { id: estadia.id, horaSalida: null },
        data: {
          horaSalida,
          verificacionSalida: verificacionNorm,
          dniRetiro: dniRetiroLimpio,
          nota: notaCortesia,
          ...(datosConadisSalida || {})
        }
      });

      if (cierreCortesia.count === 0) {
        return res.status(409).json({
          error: 'La salida de este vehículo ya fue registrada por otra operación. Recargue la lista de vehículos activos.'
        });
      }

      const minutosCortesia = Math.floor(diffMs / 60000);
      return res.status(200).json({
        mensaje: `Salida de cortesía registrada: Placa [${estadia.placa}] · S/ 0.00`,
        salida: {
          idEstadia: estadia.id,
          codigoTicket: estadia.codigoTicket ?? null,
          verificacionSalida: verificacionNorm,
          dniRetiro: dniRetiroLimpio,
          placa: estadia.placa,
          tipo: estadia.tipoVehiculo.nombre,
          horaIngreso: estadia.horaIngreso,
          horaSalida,
          tiempo: `0 h ${minutosCortesia} min`,
          tiempoHoras: 0,
          tiempoMinutos: minutosCortesia,
          montoBruto: 0,
          adelantoReserva: 0,
          monto: 0,
          metodoPago: 'Cortesía (≤ 5 min)',
          esCortesia: true,
          motivoCortesia: motivoCortesiaLimpio,
          esPreferencial: conadisFinal.esPreferencial,
          dniConadis: conadisFinal.dniConadis,
          codigoConadis: conadisFinal.codigoConadis,
          verificacionConadis: conadisFinal.verificacionConadis,
          idPago: null
        }
      });
    }

    let tarifa = estadia.tarifa;
    if (!tarifa) {
      tarifa = await prisma.tarifa.findFirst({
        where: { idTipoVehiculo: estadia.idTipoVehiculo, estado: true }
      });
    }

    if (!tarifa) {
      return res.status(500).json({ error: 'No hay una tarifa vigente para procesar el cobro de este vehículo.' });
    }

    const cobroBase = calcularTiempoYCobro(
      horaIngresoDate,
      horaSalida,
      Number(tarifa.precioHora),
      Number(tarifa.precioFraccion)
    );
    const adelanto = estadia.reserva ? Number(estadia.reserva.montoAdelanto) : 0;
    const saldoAFavor = Number(Math.max(0, adelanto - cobroBase.monto).toFixed(2));
    const montoNetoExacto = Math.max(0, Number((cobroBase.monto - adelanto).toFixed(2)));

    let nombreMetodoRegistro = metodoPago;
    let nombreMetodoLegible = metodoPago;
    let montoFinal = 0;
    let redondeoBcrp = 0;
    let montoEfectivoTotal = 0;
    let desglosePago = null;
    let detalleMixto = null;

    if (esPagoMixto) {
      if (montoNetoExacto <= 0) {
        return res.status(400).json({ error: 'El saldo ya es S/ 0.00; no corresponde pago mixto.' });
      }
      const m1 = Number(montoPago1);
      if (!Number.isFinite(m1) || m1 <= 0 || m1 >= montoNetoExacto) {
        return res.status(400).json({
          error: `En pago mixto, el primer monto debe ser mayor a S/ 0.00 y menor al saldo total (S/ ${montoNetoExacto.toFixed(2)}).`
        });
      }
      const m1Red = Number(m1.toFixed(2));
      const m2Raw = Number((montoNetoExacto - m1Red).toFixed(2));

      const aplicarBcrp = (m, nom) => (nom === 'Efectivo'
        ? Number((Math.floor((m * 10) + 1e-9) / 10).toFixed(2))
        : m);

      const m1Final = aplicarBcrp(m1Red, metodoPago);
      const m2Final = aplicarBcrp(m2Raw, metodoPago2);
      redondeoBcrp = Number(Math.max(0, (m1Red - m1Final) + (m2Raw - m2Final)).toFixed(2));
      montoFinal = Number((m1Final + m2Final).toFixed(2));
      montoEfectivoTotal = (metodoPago === 'Efectivo' ? m1Final : 0) + (metodoPago2 === 'Efectivo' ? m2Final : 0);

      nombreMetodoRegistro = METODO_MIXTO;
      nombreMetodoLegible = `${metodoPago} (S/ ${m1Final.toFixed(2)}) + ${metodoPago2} (S/ ${m2Final.toFixed(2)})`;
      desglosePago = [
        { metodo: metodoPago, monto: m1Final },
        { metodo: metodoPago2, monto: m2Final }
      ];
      detalleMixto = JSON.stringify(desglosePago);
    } else {
      montoFinal = metodoPago === 'Efectivo'
        ? Number((Math.floor((montoNetoExacto * 10) + 1e-9) / 10).toFixed(2))
        : montoNetoExacto;
      redondeoBcrp = Number(Math.max(0, montoNetoExacto - montoFinal).toFixed(2));
      montoEfectivoTotal = metodoPago === 'Efectivo' ? montoFinal : 0;
    }

    const metodo = await asegurarMetodoPago(nombreMetodoRegistro);
    const cobro = {
      ...cobroBase,
      monto: montoFinal
    };

    if (montoEfectivoTotal >= 2000) {
      return res.status(400).json({
        error: 'Por Ley N.° 28194 (Bancarización), montos iguales o mayores a S/ 2,000.00 deben cobrarse mediante Yape, no en Efectivo.'
      });
    }

    const docSunatRaw = typeof documentoComprobante === 'string' || typeof documentoComprobante === 'number'
      ? String(documentoComprobante).trim()
      : '';
    const docSunatFinal = docSunatRaw || dniRetiroLimpio || null;
    if (cobro.monto >= 700) {
      if (!docSunatFinal || (!esDniValido(docSunatFinal) && !esRucValido(docSunatFinal))) {
        return res.status(400).json({
          error: 'Por norma SUNAT (R.S. N.° 007-99), en comprobantes desde S/ 700.00 es obligatorio ingresar un DNI (8 dígitos) o RUC (11 dígitos) válido del cliente.'
        });
      }
    }

    const resultado = await prisma.$transaction(async (tx) => {
      // Cierre condicional: únicamente la petición que encuentre la estadía todavía abierta
      // puede cerrarla. Un segundo envío simultáneo (doble clic) obtiene count = 0 y no
      // genera un segundo cobro, evitando duplicar la recaudación.
      const cierre = await tx.estadia.updateMany({
        where: { id: estadia.id, horaSalida: null },
        data: {
          horaSalida,
          verificacionSalida: verificacionNorm,
          dniRetiro: dniRetiroLimpio,
          ...(datosConadisSalida || {})
        }
      });

      if (cierre.count === 0) {
        return null;
      }

      const nuevoPago = await tx.pago.create({
        data: {
          idMetodoPago: metodo.id,
          monto: cobro.monto,
          tiempoHoras: cobro.tiempoHoras,
          tiempoFraccion: cobro.tiempoFraccion,
          fechaHora: horaSalida,
          detalleMixto
        }
      });

      const estadiaActualizada = await tx.estadia.update({
        where: { id: estadia.id },
        data: { idPago: nuevoPago.id },
        include: {
          tipoVehiculo: true
        }
      });

      return { nuevoPago, estadiaActualizada };
    }, { maxWait: 10000, timeout: 15000 });

    if (!resultado) {
      return res.status(409).json({
        error: 'La salida de este vehículo ya fue registrada por otra operación. Recargue la lista de vehículos activos.'
      });
    }

    return res.status(200).json({
      mensaje: `Salida registrada: Placa [${resultado.estadiaActualizada.placa}] · S/ ${cobro.monto.toFixed(2)} · ${nombreMetodoLegible}`,
      salida: {
        idEstadia: resultado.estadiaActualizada.id,
        codigoTicket: estadia.codigoTicket ?? null,
        verificacionSalida: verificacionNorm,
        dniRetiro: dniRetiroLimpio,
        documentoComprobante: docSunatFinal,
        placa: resultado.estadiaActualizada.placa,
        tipo: resultado.estadiaActualizada.tipoVehiculo.nombre,
        horaIngreso: estadia.horaIngreso,
        horaSalida,
        tiempo: `${cobro.horasCompletas} h ${cobro.minutos} min`,
        tiempoHoras: cobro.horasCompletas,
        tiempoMinutos: cobro.minutos,
        montoBruto: cobroBase.monto,
        adelantoReserva: adelanto,
        redondeoBcrp,
        saldoAFavor,
        monto: cobro.monto,
        metodoPago: nombreMetodoLegible,
        ...(desglosePago ? { desglosePago } : {}),
        esPreferencial: conadisFinal.esPreferencial,
        dniConadis: conadisFinal.dniConadis,
        codigoConadis: conadisFinal.codigoConadis,
        verificacionConadis: conadisFinal.verificacionConadis,
        idPago: resultado.nuevoPago.id
      }
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo registrar la salida y el cobro del vehículo.' });
  }
});

module.exports = router;
