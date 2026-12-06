const express = require('express');

const prisma = require('../config/prisma');
const { autorizar } = require('../config/auth');
const { parsearIdEntero } = require('../utils/validaciones');

const router = express.Router();

const REGEX_MONTO = /^\d+(\.\d{1,2})?$/;

function validarMonto(valor) {
  const texto = String(valor ?? '').trim();

  if (!REGEX_MONTO.test(texto)) {
    return false;
  }

  const numero = Number(texto);

  return numero >= 0.01 && numero <= 999.99;
}

router.get('/', async (req, res) => {
  try {
    const tarifas = await prisma.tarifa.findMany({
      where: {
        estado: true,
        tipoVehiculo: {
          nombre: { not: 'Reserva Web' }
        }
      },
      include: { tipoVehiculo: true },
      orderBy: { id: 'asc' }
    });

    return res.json(
      tarifas.map((tarifa) => ({
        id: tarifa.id,
        tipo: tarifa.tipoVehiculo.nombre,
        precioHora: Number(tarifa.precioHora),
        precioFraccion: Number(tarifa.precioFraccion),
        estado: tarifa.estado
      }))
    );
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudieron obtener las tarifas.' });
  }
});

// Modificar precios es una función exclusiva del DUEÑO (DEF-77-07).
router.put('/:id', autorizar('DUENO'), async (req, res) => {
  const id = parsearIdEntero(req.params.id);
  const { precioHora, precioFraccion } = req.body || {};

  if (!id) {
    return res.status(400).json({ error: 'Identificador de tarifa inválido.' });
  }

  if (!validarMonto(precioHora) || !validarMonto(precioFraccion)) {
    return res.status(400).json({ error: 'Ingrese un monto numérico válido mayor a 0.00 (ej. 4.50).' });
  }
  if (Number(precioFraccion) > Number(precioHora)) {
    return res.status(400).json({ error: 'La tarifa por fracción no puede ser mayor que la tarifa por hora.' });
  }

  try {
    const tarifa = await prisma.$transaction(async (tx) => {
      const actual = await tx.tarifa.findUnique({ where: { id } });
      if (!actual) {
        const err = new Error('Tarifa no encontrada.');
        err.code = 'P2025';
        throw err;
      }

      const [estadiasActivas, reservasVigentes] = await Promise.all([
        tx.estadia.count({
          where: { idTarifa: id, horaSalida: null }
        }),
        tx.reserva.count({
          where: { idTarifa: id, estado: 'VIGENTE' }
        })
      ]);

      if (estadiasActivas > 0 || reservasVigentes > 0) {
        await tx.tarifa.updateMany({
          where: { idTipoVehiculo: actual.idTipoVehiculo, estado: true },
          data: { estado: false }
        });
        return tx.tarifa.create({
          data: {
            idTipoVehiculo: actual.idTipoVehiculo,
            precioHora: Number(precioHora),
            precioFraccion: Number(precioFraccion),
            estado: true
          }
        });
      }

      return tx.tarifa.update({
        where: { id },
        data: {
          precioHora: Number(precioHora),
          precioFraccion: Number(precioFraccion)
        }
      });
    });

    return res.json({
      id: tarifa.id,
      precioHora: Number(tarifa.precioHora),
      precioFraccion: Number(tarifa.precioFraccion),
      mensaje: 'Tarifa actualizada correctamente'
    });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Tarifa no encontrada.' });
    }

    console.error(error);
    return res.status(500).json({ error: 'No se pudo actualizar la tarifa.' });
  }
});

module.exports = router;
