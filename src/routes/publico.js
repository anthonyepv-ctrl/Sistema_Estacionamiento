const express = require('express');
const prisma = require('../config/prisma');
const { obtenerCapacidad } = require('../config/espacios');
const { calcularMinimoEspaciosDiscapacidadA120 } = require('../utils/validaciones');
const { expirarReservasVencidas } = require('./reservas');

const router = express.Router();

/**
 * Consulta la cantidad de estadías activas (horaSalida IS NULL) y reservas vigentes
 * agrupadas por tipo de vehículo.
 */
async function obtenerEstadiasActivasPorTipo() {
  await expirarReservasVencidas();

  const [tipos, agrupado, reservasAgrupadas, tarifas] = await Promise.all([
    prisma.tipoVehiculo.findMany({ select: { id: true, nombre: true } }),
    prisma.estadia.groupBy({
      by: ['idTipoVehiculo'],
      where: { horaSalida: null },
      _count: { _all: true }
    }),
    prisma.reserva.groupBy({
      by: ['idTipoVehiculo'],
      where: { estado: 'VIGENTE' },
      _count: { _all: true }
    }),
    prisma.tarifa.findMany({
      where: { estado: true },
      select: { idTipoVehiculo: true, precioHora: true, precioFraccion: true }
    })
  ]);

  const idPorNombre = new Map(tipos.map((tipo) => [tipo.nombre, tipo.id]));
  const conteoPorId = new Map(agrupado.map((fila) => [fila.idTipoVehiculo, fila._count._all]));
  const reservasPorId = new Map(reservasAgrupadas.map((fila) => [fila.idTipoVehiculo, fila._count._all]));
  const tarifaPorId = new Map(tarifas.map((t) => [t.idTipoVehiculo, {
    precioHora: Number(t.precioHora),
    precioFraccion: Number(t.precioFraccion)
  }]));

  const idAutos = idPorNombre.get('Automóvil / Camioneta');
  const idMotos = idPorNombre.get('Motocicleta');

  const ocupadosAutos = conteoPorId.get(idAutos) || 0;
  const ocupadosMotos = conteoPorId.get(idMotos) || 0;
  const [
    ocupadosDiscapacidad,
    reservasVigentesDiscapacidad,
    ocupadosAutosDisc,
    reservasAutosDisc,
    ocupadosMotosDisc,
    reservasMotosDisc
  ] = await Promise.all([
    prisma.estadia.count({ where: { horaSalida: null, esPreferencial: true } }),
    prisma.reserva.count({ where: { estado: 'VIGENTE', esPreferencial: true } }),
    idAutos ? prisma.estadia.count({ where: { idTipoVehiculo: idAutos, horaSalida: null, esPreferencial: true } }) : 0,
    idAutos ? prisma.reserva.count({ where: { idTipoVehiculo: idAutos, estado: 'VIGENTE', esPreferencial: true } }) : 0,
    idMotos ? prisma.estadia.count({ where: { idTipoVehiculo: idMotos, horaSalida: null, esPreferencial: true } }) : 0,
    idMotos ? prisma.reserva.count({ where: { idTipoVehiculo: idMotos, estado: 'VIGENTE', esPreferencial: true } }) : 0
  ]);
  const reservasVigentesAutos = reservasPorId.get(idAutos) || 0;
  const reservasVigentesMotos = reservasPorId.get(idMotos) || 0;
  const totalActivas = agrupado.reduce((acumulado, fila) => acumulado + fila._count._all, 0);
  const otrosEnCochera = totalActivas - ocupadosAutos - ocupadosMotos;

  return {
    ocupadosAutos,
    ocupadosMotos,
    ocupadosDiscapacidad,
    reservasVigentesDiscapacidad,
    ocupadosAutosDisc,
    reservasAutosDisc,
    ocupadosMotosDisc,
    reservasMotosDisc,
    otrosEnCochera,
    reservasVigentesAutos,
    reservasVigentesMotos,
    tarifaAutos: tarifaPorId.get(idAutos) || { precioHora: 6, precioFraccion: 3 },
    tarifaMotos: tarifaPorId.get(idMotos) || { precioHora: 3, precioFraccion: 1.5 }
  };
}

/**
 * Fórmula formal de disponibilidad con piso matemático:
 * Disponibles = max(0, Capacidad - EnCochera - ReservasVigentes)
 */
function calcularDisponibles(capacidad, enCochera, reservasVigentes = 0) {
  return Math.max(0, capacidad - enCochera - reservasVigentes);
}

/**
 * GET /api/publico/disponibilidad
 * Endpoint público sin autenticación para que conductores consulten disponibilidad en tiempo real.
 */
router.get('/disponibilidad', async (req, res) => {
  try {
    const capacidad = obtenerCapacidad();
    const {
      ocupadosAutos,
      ocupadosMotos,
      ocupadosDiscapacidad,
      reservasVigentesDiscapacidad,
      ocupadosAutosDisc,
      reservasAutosDisc,
      ocupadosMotosDisc,
      reservasMotosDisc,
      otrosEnCochera,
      reservasVigentesAutos,
      reservasVigentesMotos,
      tarifaAutos,
      tarifaMotos
    } = await obtenerEstadiasActivasPorTipo();

    const minimoLegalA120 = Math.min(capacidad.capacidadAutos, calcularMinimoEspaciosDiscapacidadA120(capacidad.capacidadAutos));
    const capDiscapacidad = Math.min(capacidad.capacidadAutos, capacidad.capacidadDiscapacidad !== undefined ? capacidad.capacidadDiscapacidad : minimoLegalA120);
    const disponiblesDiscapacidad = Math.max(0, capDiscapacidad - ocupadosDiscapacidad - reservasVigentesDiscapacidad);
    const capRegularesAutos = Math.max(0, capacidad.capacidadAutos - capDiscapacidad);
    const ocupadosRegularesAutos = Math.max(0, ocupadosAutos - ocupadosAutosDisc);
    const reservasRegularesAutos = Math.max(0, reservasVigentesAutos - reservasAutosDisc);
    const disponiblesRegularesAutos = Math.max(0, capRegularesAutos - ocupadosRegularesAutos - reservasRegularesAutos);
    const disponiblesAutos = Math.max(
      0,
      Math.min(
        capacidad.capacidadAutos - ocupadosAutos - reservasVigentesAutos,
        disponiblesRegularesAutos + disponiblesDiscapacidad
      )
    );
    const ocupadosRegularesMotos = Math.max(0, ocupadosMotos - ocupadosMotosDisc);
    const reservasRegularesMotos = Math.max(0, reservasVigentesMotos - reservasMotosDisc);
    const disponiblesMotos = calcularDisponibles(capacidad.capacidadMotos, ocupadosRegularesMotos, reservasRegularesMotos);

    const totalCapacidad = capacidad.capacidadAutos + capacidad.capacidadMotos;
    const totalEnCochera = ocupadosAutos + ocupadosMotos + otrosEnCochera;
    const totalReservas = reservasVigentesAutos + reservasVigentesMotos;
    const totalDisponibles = disponiblesAutos + disponiblesMotos;

    if (otrosEnCochera > 0) {
      console.warn(
        `[disponibilidad] ${otrosEnCochera} estadía(s) activa(s) de un tipo distinto de "Automóvil / Camioneta" y "Motocicleta". ` +
        'No se descuentan de los cupos por tipo; revisar la política de aforo (DEF-77-02 del plan de pruebas UPAO-77).'
      );
    }

    // Los cupos cambian en segundos: ninguna caché intermedia debe servirlos.
    res.set('Cache-Control', 'no-store, max-age=0');

    return res.json({
      autos: {
        capacidad: capacidad.capacidadAutos,
        enCochera: ocupadosAutos,
        reservasVigentes: reservasVigentesAutos,
        disponibles: disponiblesAutos,
        regularesCapacidad: capRegularesAutos,
        regularesDisponibles: disponiblesRegularesAutos,
        precioHora: tarifaAutos.precioHora,
        precioFraccion: tarifaAutos.precioFraccion
      },
      motos: {
        capacidad: capacidad.capacidadMotos,
        enCochera: ocupadosMotos,
        reservasVigentes: reservasVigentesMotos,
        disponibles: disponiblesMotos,
        precioHora: tarifaMotos.precioHora,
        precioFraccion: tarifaMotos.precioFraccion
      },
      discapacidad: {
        capacidad: capDiscapacidad,
        enCochera: ocupadosDiscapacidad,
        reservasVigentes: reservasVigentesDiscapacidad,
        disponibles: disponiblesDiscapacidad,
        minimoLegalA120
      },
      total: {
        capacidad: totalCapacidad,
        enCochera: totalEnCochera,
        reservasVigentes: totalReservas,
        disponibles: totalDisponibles,
        otrosEnCochera
      },
      ultimaActualizacion: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error al consultar disponibilidad pública de espacios:', error);
    return res.status(500).json({ error: 'No se pudo consultar la disponibilidad de espacios.' });
  }
});

/**
 * GET /api/publico/health
 * Verificación de despliegue: permite a CI/CD comprobar que Render levantó
 * exactamente el commit esperado. No expone secretos.
 */
router.get('/health', (req, res) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  return res.json({
    ok: true,
    commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'local',
    entorno: process.env.RENDER ? 'render' : 'local',
    authSecretConfigurado: Boolean(process.env.AUTH_SECRET),
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
