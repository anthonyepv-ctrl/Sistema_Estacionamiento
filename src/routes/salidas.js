const express = require('express');

const prisma = require('../config/prisma');
const { posiblesPlacas } = require('../utils/placas');
const { parsearIdEntero, esDniValido } = require('../utils/validaciones');

const router = express.Router();

const METODOS_PERMITIDOS = ['Efectivo', 'Yape', 'POS'];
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
        rolUsuarioIngreso: estadia.usuario ? estadia.usuario.rol : null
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

    const metodos = await prisma.metodoPago.findMany({ orderBy: { id: 'asc' } });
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
    esCortesia = false,
    motivoCortesia,
    verificacionSalida = 'TICKET',
    dniRetiro,
    tivVerificada
  } = req.body || {};

  if (typeof esCortesia !== 'boolean') {
    return res.status(400).json({ error: 'El indicador de salida de cortesía debe ser verdadero o falso.' });
  }

  const verificacionNorm = typeof verificacionSalida === 'string'
    ? verificacionSalida.trim().toUpperCase()
    : '';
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
  if (esCortesia) {
    if (typeof motivoCortesia !== 'string' || !MOTIVOS_CORTESIA.includes(motivoCortesia.trim())) {
      return res.status(400).json({
        error: 'Seleccione un motivo válido para la salida de cortesía.'
      });
    }
    motivoCortesiaLimpio = motivoCortesia.trim();
  } else if (typeof metodoPago !== 'string' || !METODOS_PERMITIDOS.includes(metodoPago)) {
    return res.status(400).json({
      error: `Método de pago no válido. Permitidos: ${METODOS_PERMITIDOS.join(', ')}.`
    });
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

    if (
      verificacionNorm === 'TICKET'
      && ticketIngresado
      && estadia.codigoTicket
      && ticketIngresado !== estadia.codigoTicket.toUpperCase()
    ) {
      return res.status(400).json({
        error: `El código de ticket ingresado (${ticketIngresado}) no coincide con el ticket de la placa ${estadia.placa}. Verifique el ticket o use el protocolo Sin Ticket (DNI + TIV).`
      });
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

      const cierreCortesia = await prisma.estadia.updateMany({
        where: { id: estadia.id, horaSalida: null },
        data: {
          horaSalida,
          verificacionSalida: verificacionNorm,
          dniRetiro: dniRetiroLimpio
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

    const metodo = await asegurarMetodoPago(metodoPago);
    const cobroBase = calcularTiempoYCobro(
      horaIngresoDate,
      horaSalida,
      Number(tarifa.precioHora),
      Number(tarifa.precioFraccion)
    );
    const adelanto = estadia.reserva ? Number(estadia.reserva.montoAdelanto) : 0;
    const saldoAFavor = Number(Math.max(0, adelanto - cobroBase.monto).toFixed(2));
    const montoNetoExacto = Math.max(0, Number((cobroBase.monto - adelanto).toFixed(2)));
    const montoFinal = metodoPago === 'Efectivo'
      ? Number((Math.floor((montoNetoExacto * 10) + 1e-9) / 10).toFixed(2))
      : montoNetoExacto;
    const redondeoBcrp = Number(Math.max(0, montoNetoExacto - montoFinal).toFixed(2));
    const cobro = {
      ...cobroBase,
      monto: montoFinal
    };

    if (metodoPago === 'Efectivo' && cobro.monto >= 2000) {
      return res.status(400).json({
        error: 'Por Ley N.° 28194 (Bancarización), montos iguales o mayores a S/ 2,000.00 deben cobrarse mediante Yape o POS, no en Efectivo.'
      });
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
          dniRetiro: dniRetiroLimpio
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
          fechaHora: horaSalida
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
    });

    if (!resultado) {
      return res.status(409).json({
        error: 'La salida de este vehículo ya fue registrada por otra operación. Recargue la lista de vehículos activos.'
      });
    }

    return res.status(200).json({
      mensaje: `Salida registrada: Placa [${resultado.estadiaActualizada.placa}] · S/ ${cobro.monto.toFixed(2)} · ${metodo.nombre}`,
      salida: {
        idEstadia: resultado.estadiaActualizada.id,
        codigoTicket: estadia.codigoTicket ?? null,
        verificacionSalida: verificacionNorm,
        dniRetiro: dniRetiroLimpio,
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
        metodoPago: metodo.nombre,
        idPago: resultado.nuevoPago.id
      }
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo registrar la salida y el cobro del vehículo.' });
  }
});

module.exports = router;
