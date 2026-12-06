const express = require('express');
const prisma = require('../config/prisma');
const { validarPlacaYTipo, limpiarClavePlaca, posiblesPlacas } = require('../utils/placas');
const { parsearIdEntero } = require('../utils/validaciones');
const { calcularMontoAdelanto } = require('../payments');

const router = express.Router();

/**
 * GET /api/conductor/vehiculos
 * Lista los vehículos registrados por el conductor autenticado.
 */
router.get('/vehiculos', async (req, res) => {
  try {
    const [vehiculos, tarifas] = await Promise.all([
      prisma.vehiculoConductor.findMany({
        where: { idUsuario: req.sesion.sub },
        include: { tipoVehiculo: { select: { id: true, nombre: true } } },
        orderBy: { creadoEn: 'desc' }
      }),
      prisma.tarifa.findMany({
        where: { estado: true },
        select: { idTipoVehiculo: true, precioHora: true }
      })
    ]);

    const mapaTarifas = new Map(tarifas.map((t) => [t.idTipoVehiculo, Number(t.precioHora)]));

    return res.json({
      vehiculos: vehiculos.map((v) => ({
        id: v.id,
        placa: v.placa,
        idTipoVehiculo: v.idTipoVehiculo,
        tipo: v.tipoVehiculo.nombre,
        tipoCodigo: v.tipoVehiculo.nombre === 'Motocicleta' ? 'moto' : 'auto',
        precioHoraTarifa: mapaTarifas.get(v.idTipoVehiculo) ?? null,
        precioAdelanto: mapaTarifas.has(v.idTipoVehiculo)
          ? calcularMontoAdelanto(mapaTarifas.get(v.idTipoVehiculo))
          : null,
        creadoEn: v.creadoEn
      }))
    });
  } catch (error) {
    console.error('Error al listar vehículos del conductor:', error);
    return res.status(500).json({ error: 'No se pudieron obtener sus vehículos.' });
  }
});

/**
 * POST /api/conductor/vehiculos
 * Registra un nuevo vehículo en la cuenta del conductor con validación SUNARP/MTC y Poka-Yoke.
 */
router.post('/vehiculos', async (req, res) => {
  const { placa: placaRaw, tipo, esExtranjera = false } = req.body || {};
  const validacion = validarPlacaYTipo(placaRaw, tipo, { esExtranjera });

  if (!validacion.ok) {
    return res.status(400).json({ error: validacion.error });
  }

  try {
    const placasEquivalentes = posiblesPlacas(validacion.placa);
    const [tipoVehiculo, placaExistente, estadiaActiva] = await Promise.all([
      prisma.tipoVehiculo.findUnique({
        where: { nombre: validacion.config.nombre }
      }),
      prisma.vehiculoConductor.findFirst({
        where: { placa: { in: placasEquivalentes } },
        select: { idUsuario: true, placa: true }
      }),
      prisma.estadia.findFirst({
        where: { placa: { in: placasEquivalentes }, horaSalida: null },
        select: { id: true }
      })
    ]);

    if (!tipoVehiculo) {
      return res.status(500).json({ error: 'Tipo de vehículo no configurado en el sistema.' });
    }

    if (placaExistente) {
      if (placaExistente.idUsuario !== req.sesion.sub) {
        return res.status(409).json({ error: `La placa ${validacion.placa} ya está registrada en otra cuenta de conductor.` });
      }
      return res.status(409).json({ error: `La placa ${validacion.placa} ya está registrada en tu cuenta.` });
    }

    if (estadiaActiva) {
      return res.status(409).json({ error: `La placa ${validacion.placa} tiene una estadía activa en cochera y no puede vincularse en este momento.` });
    }

    const creado = await prisma.vehiculoConductor.create({
      data: {
        idUsuario: req.sesion.sub,
        placa: validacion.placa,
        idTipoVehiculo: tipoVehiculo.id
      },
      include: { tipoVehiculo: { select: { id: true, nombre: true } } }
    });

    return res.status(201).json({
      id: creado.id,
      placa: creado.placa,
      idTipoVehiculo: creado.idTipoVehiculo,
      tipo: creado.tipoVehiculo.nombre,
      tipoCodigo: creado.tipoVehiculo.nombre === 'Motocicleta' ? 'moto' : 'auto',
      mensaje: `Vehículo ${creado.placa} registrado en tu cuenta.`
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: `La placa ${validacion.placa} ya está registrada en tu cuenta.` });
    }
    console.error('Error al registrar vehículo del conductor:', error);
    return res.status(500).json({ error: 'No se pudo registrar el vehículo.' });
  }
});

/**
 * DELETE /api/conductor/vehiculos/:id
 * Elimina un vehículo de la cuenta si no tiene reservas vigentes.
 */
router.delete('/vehiculos/:id', async (req, res) => {
  const id = parsearIdEntero(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Identificador de vehículo inválido.' });
  }

  try {
    const vehiculo = await prisma.vehiculoConductor.findUnique({ where: { id } });
    if (!vehiculo || vehiculo.idUsuario !== req.sesion.sub) {
      return res.status(404).json({ error: 'Vehículo no encontrado en su cuenta.' });
    }

    const [reservaActiva, estadiaActiva] = await Promise.all([
      prisma.reserva.findFirst({
        where: { idVehiculo: id, estado: 'VIGENTE' }
      }),
      prisma.estadia.findFirst({
        where: { placa: vehiculo.placa, horaSalida: null }
      })
    ]);

    if (reservaActiva) {
      return res.status(409).json({ error: 'No puede eliminar un vehículo con una reserva vigente.' });
    }
    if (estadiaActiva) {
      return res.status(409).json({ error: 'No puede eliminar un vehículo que se encuentra actualmente dentro de la cochera.' });
    }

    await prisma.vehiculoConductor.delete({ where: { id } });
    return res.json({ mensaje: 'Vehículo eliminado de su cuenta.' });
  } catch (error) {
    if (error.code === 'P2003') {
      return res.status(409).json({ error: 'El vehículo tiene historial de reservas y no puede eliminarse.' });
    }
    console.error('Error al eliminar vehículo:', error);
    return res.status(500).json({ error: 'No se pudo eliminar el vehículo.' });
  }
});

/**
 * GET /api/conductor/historial (UPAO-23)
 * Historial de estadías (activas y finalizadas) únicamente de las placas del conductor autenticado.
 */
router.get('/historial', async (req, res) => {
  try {
    const claveFiltro = typeof req.query.placa === 'string' && req.query.placa.trim()
      ? limpiarClavePlaca(req.query.placa.trim())
      : null;
    const estadoFiltro = typeof req.query.estado === 'string' && req.query.estado.trim()
      ? req.query.estado.trim().toUpperCase()
      : null;

    const vehiculos = await prisma.vehiculoConductor.findMany({
      where: { idUsuario: req.sesion.sub },
      select: { placa: true, creadoEn: true }
    });

    const placas = vehiculos.map((v) => v.placa);
    if (placas.length === 0) {
      return res.json({ estadias: [] });
    }

    const creadoEnPorPlaca = new Map(vehiculos.map((v) => [v.placa, new Date(v.creadoEn).getTime()]));
    const placasBuscadas = claveFiltro
      ? placas.filter((p) => limpiarClavePlaca(p) === claveFiltro)
      : placas;

    if (placasBuscadas.length === 0) {
      return res.json({ estadias: [] });
    }

    const where = { placa: { in: placasBuscadas } };
    if (estadoFiltro === 'EN_COCHERA' || estadoFiltro === 'ACTIVA') {
      where.horaSalida = null;
    } else if (estadoFiltro === 'FINALIZADA') {
      where.horaSalida = { not: null };
    }

    const estadiasRaw = await prisma.estadia.findMany({
      where,
      include: {
        tipoVehiculo: { select: { nombre: true } },
        pago: { include: { metodoPago: { select: { nombre: true } } } },
        reserva: { select: { codigo: true, montoAdelanto: true, idUsuario: true } }
      },
      orderBy: { horaIngreso: 'desc' }
    });

    const estadias = estadiasRaw.filter((e) => {
      if (e.reserva && e.reserva.idUsuario === req.sesion.sub) return true;
      if (e.reserva && e.reserva.idUsuario !== req.sesion.sub) return false;
      const creadoMs = creadoEnPorPlaca.get(e.placa) || 0;
      return new Date(e.horaIngreso).getTime() >= (creadoMs - 5000);
    });

    return res.json({
      estadias: estadias.map((e) => ({
        id: e.id,
        codigoTicket: e.codigoTicket ?? null,
        placa: e.placa,
        tipo: e.tipoVehiculo.nombre,
        horaIngreso: e.horaIngreso,
        horaSalida: e.horaSalida,
        estado: e.horaSalida ? 'Finalizada' : 'En cochera',
        montoAdelanto: e.reserva ? Number(e.reserva.montoAdelanto) : 0,
        montoPagado: e.pago ? Number(e.pago.monto) : (e.horaSalida ? 0 : null),
        metodoPago: e.pago && e.pago.metodoPago
          ? e.pago.metodoPago.nombre
          : (e.horaSalida ? 'Cortesía (≤ 5 min)' : null),
        codigoReserva: e.reserva ? e.reserva.codigo : null
      }))
    });
  } catch (error) {
    console.error('Error al consultar historial del conductor:', error);
    return res.status(500).json({ error: 'No se pudo consultar su historial de estadías.' });
  }
});

module.exports = router;
