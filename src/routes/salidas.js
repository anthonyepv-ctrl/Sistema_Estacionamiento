const express = require('express');

const prisma = require('../config/prisma');
const { normalizarPlaca } = require('../utils/placas');
const { parsearIdEntero } = require('../utils/validaciones');

const router = express.Router();

const METODOS_PERMITIDOS = ['Efectivo', 'Yape', 'POS'];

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
  const { estadiaId, placa, metodoPago = 'Efectivo' } = req.body || {};

  const tieneEstadiaId = estadiaId !== undefined && estadiaId !== null && estadiaId !== '';
  const tienePlaca = placa !== undefined && placa !== null && placa !== '';

  if (!tieneEstadiaId && !tienePlaca) {
    return res.status(400).json({ error: 'Debe especificar el vehículo para registrar la salida.' });
  }

  let whereCond;
  if (tieneEstadiaId) {
    const idValido = parsearIdEntero(estadiaId);
    if (!idValido) {
      return res.status(400).json({ error: 'Identificador de estadía inválido.' });
    }
    whereCond = { id: idValido, horaSalida: null };
  } else {
    if (typeof placa !== 'string') {
      return res.status(400).json({ error: 'La placa debe ser una cadena de texto válida.' });
    }
    const placaNormalizada = normalizarPlaca(placa);
    if (!placaNormalizada) {
      return res.status(400).json({ error: 'Debe especificar una placa válida para registrar la salida.' });
    }
    whereCond = { placa: placaNormalizada, horaSalida: null };
  }

  if (typeof metodoPago !== 'string' || !METODOS_PERMITIDOS.includes(metodoPago)) {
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
    const horaIngresoDate = new Date(estadia.horaIngreso);
    const horaSalida = new Date(Math.max(Date.now(), horaIngresoDate.getTime()));
    const cobroBase = calcularTiempoYCobro(
      horaIngresoDate,
      horaSalida,
      Number(tarifa.precioHora),
      Number(tarifa.precioFraccion)
    );
    const adelanto = estadia.reserva ? Number(estadia.reserva.montoAdelanto) : 0;
    const montoNetoExacto = Math.max(0, Number((cobroBase.monto - adelanto).toFixed(2)));
    const montoFinal = metodoPago === 'Efectivo'
      ? Number((Math.floor((montoNetoExacto * 10) + 1e-9) / 10).toFixed(2))
      : montoNetoExacto;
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
        data: { horaSalida }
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
        placa: resultado.estadiaActualizada.placa,
        tipo: resultado.estadiaActualizada.tipoVehiculo.nombre,
        horaIngreso: estadia.horaIngreso,
        horaSalida,
        tiempo: `${cobro.horasCompletas} h ${cobro.minutos} min`,
        montoBruto: cobroBase.monto,
        adelantoReserva: adelanto,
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
