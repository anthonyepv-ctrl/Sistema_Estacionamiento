const express = require('express');
const prisma = require('../config/prisma');
const { validarPlacaYTipo, limpiarClavePlaca, posiblesPlacas } = require('../utils/placas');
const { parsearIdEntero, esCelularValido, esCorreoValido } = require('../utils/validaciones');
const { calcularMontoAdelanto } = require('../payments');
const { desglosarMetodoPago } = require('../utils/pagos');

const router = express.Router();

router.get('/perfil', async (req, res) => {
  try {
    const usuario = await prisma.usuario.findUnique({
      where: { id: req.sesion.sub },
      select: { usuario: true, nombre: true, dni: true, celular: true, correo: true }
    });
    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    return res.json(usuario);
  } catch (error) {
    console.error('Error al obtener perfil del conductor:', error);
    return res.status(500).json({ error: 'No se pudo obtener su perfil.' });
  }
});

router.put('/perfil', async (req, res) => {
  const { celular, correo } = req.body || {};
  if (typeof celular !== 'string' && typeof celular !== 'number') {
    return res.status(400).json({ error: 'Ingrese un celular válido de 9 dígitos que inicie en 9.' });
  }
  const celularLimpio = String(celular).trim();
  if (!esCelularValido(celularLimpio)) {
    return res.status(400).json({ error: 'Ingrese un celular peruano válido de 9 dígitos (inicia con 9, sin repeticiones falsas).' });
  }

  let correoLimpio = null;
  if (correo !== undefined && correo !== null && String(correo).trim() !== '') {
    if (typeof correo !== 'string') {
      return res.status(400).json({ error: 'Ingrese un correo electrónico válido.' });
    }
    const candidate = correo.trim().toLowerCase();
    if (!esCorreoValido(candidate)) {
      return res.status(400).json({ error: 'Ingrese un correo válido (Gmail, Hotmail, Outlook, Yahoo, iCloud o dominio corporativo/institucional real como @upao.edu.pe).' });
    }
    correoLimpio = candidate;
  }

  try {
    if (correoLimpio) {
      const otroConCorreo = await prisma.usuario.findFirst({
        where: {
          id: { not: req.sesion.sub },
          correo: { equals: correoLimpio, mode: 'insensitive' }
        },
        select: { id: true }
      });
      if (otroConCorreo) {
        return res.status(409).json({ error: 'Ese correo electrónico ya está registrado en otra cuenta.' });
      }
    }
    const actualizado = await prisma.usuario.update({
      where: { id: req.sesion.sub },
      data: { celular: celularLimpio, correo: correoLimpio },
      select: { usuario: true, nombre: true, dni: true, celular: true, correo: true }
    });
    return res.json({
      mensaje: 'Datos de contacto actualizados correctamente.',
      perfil: actualizado
    });
  } catch (error) {
    console.error('Error al actualizar perfil del conductor:', error);
    return res.status(500).json({ error: 'No se pudieron actualizar sus datos de contacto.' });
  }
});

/**
 * GET /api/conductor/vehiculos
 * Lista los vehículos registrados por el conductor autenticado.
 */
router.get('/vehiculos', async (req, res) => {
  try {
    const [vehiculos, tarifas] = await Promise.all([
      prisma.vehiculoConductor.findMany({
        where: { idUsuario: req.sesion.sub, activo: true },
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
    const [tipoVehiculo, placaExistente, estadiaActiva, reservaVigente, previoPropio] = await Promise.all([
      prisma.tipoVehiculo.findUnique({
        where: { nombre: validacion.config.nombre }
      }),
      prisma.vehiculoConductor.findFirst({
        where: { placa: { in: placasEquivalentes }, activo: true },
        select: { idUsuario: true, placa: true }
      }),
      prisma.estadia.findFirst({
        where: { placa: { in: placasEquivalentes }, horaSalida: null },
        select: { id: true }
      }),
      prisma.reserva.findFirst({
        where: { estado: 'VIGENTE', fechaLimite: { gte: new Date() }, vehiculo: { placa: { in: placasEquivalentes } } },
        select: { id: true }
      }),
      prisma.vehiculoConductor.findFirst({
        where: { idUsuario: req.sesion.sub, placa: validacion.placa, activo: false }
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
    if (reservaVigente) {
      return res.status(409).json({ error: `La placa ${validacion.placa} tiene una reserva vigente y no puede vincularse en este momento.` });
    }

    const creado = previoPropio
      ? await prisma.vehiculoConductor.update({
          where: { id: previoPropio.id },
          data: {
            activo: true,
            desvinculadoEn: null,
            idTipoVehiculo: tipoVehiculo.id,
            creadoEn: new Date()
          },
          include: { tipoVehiculo: { select: { id: true, nombre: true } } }
        })
      : await prisma.vehiculoConductor.create({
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
    if (!vehiculo || vehiculo.idUsuario !== req.sesion.sub || !vehiculo.activo) {
      return res.status(404).json({ error: 'Vehículo no encontrado en su cuenta.' });
    }

    const [reservaActiva, estadiaActiva, totalReservas] = await Promise.all([
      prisma.reserva.findFirst({
        where: { idVehiculo: id, estado: 'VIGENTE' }
      }),
      prisma.estadia.findFirst({
        where: { placa: { in: posiblesPlacas(vehiculo.placa) }, horaSalida: null }
      }),
      prisma.reserva.count({
        where: { idVehiculo: id }
      })
    ]);

    if (reservaActiva) {
      return res.status(409).json({ error: 'No puede desvincular un vehículo con una reserva vigente.' });
    }
    if (estadiaActiva) {
      return res.status(409).json({ error: 'No puede desvincular un vehículo que se encuentra actualmente dentro de la cochera.' });
    }

    if (totalReservas > 0) {
      await prisma.vehiculoConductor.update({
        where: { id },
        data: { activo: false, desvinculadoEn: new Date() }
      });
      return res.json({
        mensaje: 'Vehículo desvinculado de su cuenta. Su historial anterior se conserva y la placa queda libre.',
        desvinculado: true
      });
    }

    await prisma.vehiculoConductor.delete({ where: { id } });
    return res.json({ mensaje: 'Vehículo eliminado de su cuenta.', desvinculado: false });
  } catch (error) {
    console.error('Error al desvincular vehículo:', error);
    return res.status(500).json({ error: 'No se pudo desvincular el vehículo.' });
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
      select: { placa: true, creadoEn: true, desvinculadoEn: true }
    });

    const placas = vehiculos.map((v) => v.placa);
    if (placas.length === 0) {
      return res.json({ estadias: [] });
    }

    const rangoPorPlaca = new Map(
      vehiculos.map((v) => [
        v.placa,
        {
          inicioMs: new Date(v.creadoEn).getTime(),
          finMs: v.desvinculadoEn ? new Date(v.desvinculadoEn).getTime() : null
        }
      ])
    );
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
      const rango = rangoPorPlaca.get(e.placa);
      if (!rango) return false;
      const ingMs = new Date(e.horaIngreso).getTime();
      if (ingMs < rango.inicioMs - 5000) return false;
      if (rango.finMs !== null && ingMs > rango.finMs) return false;
      return true;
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
          ? desglosarMetodoPago(e.pago.metodoPago.nombre, e.pago.monto, e.pago.detalleMixto).etiqueta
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
