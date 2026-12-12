const express = require('express');

const prisma = require('../config/prisma');
const { obtenerCapacidad, guardarCapacidad } = require('../config/espacios');
const { autorizar } = require('../config/auth');
const { parsearEnteroRango, calcularMinimoEspaciosDiscapacidadA120 } = require('../utils/validaciones');
const { expirarReservasVencidas } = require('./reservas');

const router = express.Router();

const CAPACIDAD_MAXIMA = 5000;
const LLAVE_LOCK_AFORO = 770000;

async function sincronizarCapacidadDesdeBD() {
  try {
    const cfg = await prisma.configuracionEspacios.findUnique({ where: { id: 1 } });
    if (cfg) {
      guardarCapacidad({
        capacidadAutos: cfg.capacidadAutos,
        capacidadMotos: cfg.capacidadMotos,
        capacidadDiscapacidad: cfg.capacidadDiscapacidad
      });
    }
  } catch (error) {
    console.warn('[espacios] No se pudo sincronizar capacidad desde BD al iniciar:', error.message);
  }
}

async function obtenerEstadiasActivasPorTipo() {
  await expirarReservasVencidas();

  const [tipoAuto, tipoMoto] = await Promise.all([
    prisma.tipoVehiculo.findUnique({ where: { nombre: 'Automóvil / Camioneta' } }),
    prisma.tipoVehiculo.findUnique({ where: { nombre: 'Motocicleta' } })
  ]);

  const [
    ocupadosAutos,
    ocupadosMotos,
    ocupadosDiscapacidad,
    ocupadosAutosDisc,
    ocupadosMotosDisc,
    reservasVigentesAutos,
    reservasVigentesMotos,
    reservasVigentesDiscapacidad,
    reservasAutosDisc,
    reservasMotosDisc
  ] = await Promise.all([
    tipoAuto ? prisma.estadia.count({ where: { idTipoVehiculo: tipoAuto.id, horaSalida: null } }) : 0,
    tipoMoto ? prisma.estadia.count({ where: { idTipoVehiculo: tipoMoto.id, horaSalida: null } }) : 0,
    prisma.estadia.count({ where: { horaSalida: null, esPreferencial: true } }),
    tipoAuto ? prisma.estadia.count({ where: { idTipoVehiculo: tipoAuto.id, horaSalida: null, esPreferencial: true } }) : 0,
    tipoMoto ? prisma.estadia.count({ where: { idTipoVehiculo: tipoMoto.id, horaSalida: null, esPreferencial: true } }) : 0,
    tipoAuto ? prisma.reserva.count({ where: { idTipoVehiculo: tipoAuto.id, estado: 'VIGENTE' } }) : 0,
    tipoMoto ? prisma.reserva.count({ where: { idTipoVehiculo: tipoMoto.id, estado: 'VIGENTE' } }) : 0,
    prisma.reserva.count({ where: { estado: 'VIGENTE', esPreferencial: true } }),
    tipoAuto ? prisma.reserva.count({ where: { idTipoVehiculo: tipoAuto.id, estado: 'VIGENTE', esPreferencial: true } }) : 0,
    tipoMoto ? prisma.reserva.count({ where: { idTipoVehiculo: tipoMoto.id, estado: 'VIGENTE', esPreferencial: true } }) : 0
  ]);

  return {
    ocupadosAutos,
    ocupadosMotos,
    ocupadosDiscapacidad,
    ocupadosAutosDisc,
    ocupadosMotosDisc,
    reservasVigentesAutos,
    reservasVigentesMotos,
    reservasVigentesDiscapacidad,
    reservasAutosDisc,
    reservasMotosDisc
  };
}

function calcularEstadoAforo(capacidad, ocupados) {
  const reservasAutos = ocupados.reservasVigentesAutos || 0;
  const reservasMotos = ocupados.reservasVigentesMotos || 0;

  const minimoLegalA120 = Math.min(capacidad.capacidadAutos, calcularMinimoEspaciosDiscapacidadA120(capacidad.capacidadAutos));
  const capDisc = Math.min(capacidad.capacidadAutos, capacidad.capacidadDiscapacidad !== undefined ? capacidad.capacidadDiscapacidad : minimoLegalA120);
  const ocupadosDisc = ocupados.ocupadosDiscapacidad || 0;
  const reservasDisc = ocupados.reservasVigentesDiscapacidad || 0;
  const disponiblesDisc = Math.max(0, capDisc - ocupadosDisc - reservasDisc);

  const ocupadosAutosDisc = ocupados.ocupadosAutosDisc !== undefined ? ocupados.ocupadosAutosDisc : ocupadosDisc;
  const reservasAutosDisc = ocupados.reservasAutosDisc !== undefined ? ocupados.reservasAutosDisc : reservasDisc;
  const ocupadosMotosDisc = ocupados.ocupadosMotosDisc || 0;
  const reservasMotosDisc = ocupados.reservasMotosDisc || 0;

  const capRegulares = Math.max(0, capacidad.capacidadAutos - capDisc);
  const ocupadosRegulares = Math.max(0, ocupados.ocupadosAutos - ocupadosAutosDisc);
  const reservasRegulares = Math.max(0, reservasAutos - reservasAutosDisc);
  const disponiblesRegulares = Math.max(0, capRegulares - ocupadosRegulares - reservasRegulares);
  const disponiblesAutos = Math.max(
    0,
    Math.min(
      capacidad.capacidadAutos - ocupados.ocupadosAutos - reservasAutos,
      disponiblesRegulares + disponiblesDisc
    )
  );

  const ocupadosMotosReg = Math.max(0, ocupados.ocupadosMotos - ocupadosMotosDisc);
  const reservasMotosReg = Math.max(0, reservasMotos - reservasMotosDisc);
  const disponiblesMotos = Math.max(0, capacidad.capacidadMotos - ocupadosMotosReg - reservasMotosReg);

  const totalCapacidad = capacidad.capacidadAutos + capacidad.capacidadMotos;
  const totalOcupados = ocupados.ocupadosAutos + ocupados.ocupadosMotos;
  const totalReservas = reservasAutos + reservasMotos;
  const totalDisponibles = disponiblesAutos + disponiblesMotos;

  const porcentajeAutos = capacidad.capacidadAutos > 0
    ? Math.min(100, Math.round(((capacidad.capacidadAutos - disponiblesAutos) / capacidad.capacidadAutos) * 100))
    : 0;

  const porcentajeMotos = capacidad.capacidadMotos > 0
    ? Math.min(100, Math.round(((ocupadosMotosReg + reservasMotosReg) / capacidad.capacidadMotos) * 100))
    : 0;

  const porcentajeTotal = totalCapacidad > 0
    ? Math.min(100, Math.round(((totalCapacidad - totalDisponibles) / totalCapacidad) * 100))
    : 0;

  let nivelAforo = 'DISPONIBLE';
  if (totalDisponibles === 0 || porcentajeTotal >= 100) {
    nivelAforo = 'LLENO';
  } else if (porcentajeTotal >= 80) {
    nivelAforo = 'MEDIO';
  }

  return {
    autos: {
      capacidad: capacidad.capacidadAutos,
      ocupados: ocupados.ocupadosAutos,
      reservasVigentes: reservasAutos,
      disponibles: disponiblesAutos,
      regularesCapacidad: capRegulares,
      regularesDisponibles: disponiblesRegulares,
      porcentaje: porcentajeAutos
    },
    motos: {
      capacidad: capacidad.capacidadMotos,
      ocupados: ocupados.ocupadosMotos,
      reservasVigentes: reservasMotos,
      disponibles: disponiblesMotos,
      porcentaje: porcentajeMotos
    },
    discapacidad: {
      capacidad: capDisc,
      ocupados: ocupadosDisc,
      reservasVigentes: reservasDisc,
      disponibles: disponiblesDisc,
      minimoLegalA120
    },
    total: {
      capacidad: totalCapacidad,
      ocupados: totalOcupados,
      reservasVigentes: totalReservas,
      disponibles: totalDisponibles,
      porcentaje: porcentajeTotal
    },
    nivelAforo
  };
}

router.get('/', async (req, res) => {
  try {
    const capacidad = obtenerCapacidad();
    const ocupados = await obtenerEstadiasActivasPorTipo();
    const estado = calcularEstadoAforo(capacidad, ocupados);

    const estadiasActivas = await prisma.estadia.findMany({
      where: { horaSalida: null },
      include: { tipoVehiculo: true },
      orderBy: { horaIngreso: 'desc' }
    });

    return res.json({
      ...estado,
      vehiculosActivos: estadiasActivas.map((estadia) => ({
        id: estadia.id,
        codigoTicket: estadia.codigoTicket ?? null,
        placa: estadia.placa,
        tipo: estadia.tipoVehiculo.nombre,
        esPreferencial: Boolean(estadia.esPreferencial),
        verificacionConadis: estadia.verificacionConadis || 'NO_APLICA',
        dniConadis: estadia.dniConadis || null,
        codigoConadis: estadia.codigoConadis || null,
        horaIngreso: estadia.horaIngreso,
        nota: estadia.nota ?? null
      }))
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo consultar el estado de espacios.' });
  }
});

// Cambiar la capacidad es una función exclusiva del DUEÑO (DEF-77-07).
router.put('/capacidad', autorizar('DUENO'), async (req, res) => {
  const { capacidadAutos, capacidadMotos, capacidadDiscapacidad } = req.body || {};

  if (capacidadAutos === undefined && capacidadMotos === undefined && capacidadDiscapacidad === undefined) {
    return res.status(400).json({
      error: 'Debe especificar al menos una capacidad a actualizar (capacidadAutos, capacidadMotos o capacidadDiscapacidad).'
    });
  }

  const autosVal = capacidadAutos !== undefined ? parsearEnteroRango(capacidadAutos, 1, CAPACIDAD_MAXIMA) : undefined;
  const motosVal = capacidadMotos !== undefined ? parsearEnteroRango(capacidadMotos, 1, CAPACIDAD_MAXIMA) : undefined;
  const discVal = capacidadDiscapacidad !== undefined ? parsearEnteroRango(capacidadDiscapacidad, 0, CAPACIDAD_MAXIMA) : undefined;

  if (capacidadAutos !== undefined && autosVal === null) {
    return res.status(400).json({ error: `La capacidad de autos debe ser un número entero entre 1 y ${CAPACIDAD_MAXIMA}.` });
  }

  if (capacidadMotos !== undefined && motosVal === null) {
    return res.status(400).json({ error: `La capacidad de motos debe ser un número entero entre 1 y ${CAPACIDAD_MAXIMA}.` });
  }

  if (capacidadDiscapacidad !== undefined && discVal === null) {
    return res.status(400).json({ error: `La capacidad para personas con discapacidad debe ser un entero entre 0 y ${CAPACIDAD_MAXIMA}.` });
  }

  try {
    await expirarReservasVencidas();

    const [tipoAuto, tipoMoto] = await Promise.all([
      prisma.tipoVehiculo.findUnique({ where: { nombre: 'Automóvil / Camioneta' } }),
      prisma.tipoVehiculo.findUnique({ where: { nombre: 'Motocicleta' } })
    ]);

    const idsOrdenados = [tipoAuto?.id, tipoMoto?.id]
      .filter((v) => Number.isInteger(v))
      .sort((a, b) => a - b);

    const txResultado = await prisma.$transaction(async (tx) => {
      for (const idTipo of idsOrdenados) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LLAVE_LOCK_AFORO + idTipo})`;
      }

      const [
        ocupadosAutos,
        ocupadosMotos,
        ocupadosDiscapacidad,
        ocupadosAutosDisc,
        ocupadosMotosDisc,
        reservasVigentesAutos,
        reservasVigentesMotos,
        reservasVigentesDiscapacidad,
        reservasAutosDisc,
        reservasMotosDisc
      ] = await Promise.all([
        tipoAuto ? tx.estadia.count({ where: { idTipoVehiculo: tipoAuto.id, horaSalida: null } }) : 0,
        tipoMoto ? tx.estadia.count({ where: { idTipoVehiculo: tipoMoto.id, horaSalida: null } }) : 0,
        tx.estadia.count({ where: { horaSalida: null, esPreferencial: true } }),
        tipoAuto ? tx.estadia.count({ where: { idTipoVehiculo: tipoAuto.id, horaSalida: null, esPreferencial: true } }) : 0,
        tipoMoto ? tx.estadia.count({ where: { idTipoVehiculo: tipoMoto.id, horaSalida: null, esPreferencial: true } }) : 0,
        tipoAuto ? tx.reserva.count({ where: { idTipoVehiculo: tipoAuto.id, estado: 'VIGENTE' } }) : 0,
        tipoMoto ? tx.reserva.count({ where: { idTipoVehiculo: tipoMoto.id, estado: 'VIGENTE' } }) : 0,
        tx.reserva.count({ where: { estado: 'VIGENTE', esPreferencial: true } }),
        tipoAuto ? tx.reserva.count({ where: { idTipoVehiculo: tipoAuto.id, estado: 'VIGENTE', esPreferencial: true } }) : 0,
        tipoMoto ? tx.reserva.count({ where: { idTipoVehiculo: tipoMoto.id, estado: 'VIGENTE', esPreferencial: true } }) : 0
      ]);

      const ocupados = {
        ocupadosAutos,
        ocupadosMotos,
        ocupadosDiscapacidad,
        ocupadosAutosDisc,
        ocupadosMotosDisc,
        reservasVigentesAutos,
        reservasVigentesMotos,
        reservasVigentesDiscapacidad,
        reservasAutosDisc,
        reservasMotosDisc
      };
      const comprometidosAutos = ocupadosAutos + reservasVigentesAutos;
      const comprometidosMotos = Math.max(0, (ocupadosMotos - ocupadosMotosDisc) + (reservasVigentesMotos - reservasMotosDisc));
      const comprometidosDisc = ocupadosDiscapacidad + reservasVigentesDiscapacidad;
      const comprometidosRegulares = Math.max(0, comprometidosAutos - (ocupadosAutosDisc + reservasAutosDisc));

      if (autosVal !== undefined && autosVal < comprometidosAutos) {
        return {
          errorStatus: 400,
          errorMsg: `La capacidad de autos (${autosVal}) no puede ser menor a los espacios comprometidos (${comprometidosAutos}: en cochera + reservas vigentes).`
        };
      }

      if (motosVal !== undefined && motosVal < comprometidosMotos) {
        return {
          errorStatus: 400,
          errorMsg: `La capacidad de motos (${motosVal}) no puede ser menor a los espacios comprometidos (${comprometidosMotos}: en cochera + reservas vigentes).`
        };
      }

      const capActual = obtenerCapacidad();
      const capAutosFinal = autosVal !== undefined ? autosVal : capActual.capacidadAutos;
      const capMotosFinal = motosVal !== undefined ? motosVal : capActual.capacidadMotos;
      const minimoLegalA120 = Math.min(capAutosFinal, calcularMinimoEspaciosDiscapacidadA120(capAutosFinal));

      let capDiscFinal;
      if (discVal !== undefined) {
        if (discVal > capAutosFinal) {
          return {
            errorStatus: 400,
            errorMsg: `Los espacios accesibles (${discVal}) no pueden superar la capacidad total de autos (${capAutosFinal}).`
          };
        }
        if (discVal < minimoLegalA120) {
          return {
            errorStatus: 400,
            errorMsg: `Conforme a la Ley N.° 29973 y la Norma Técnica A.120 del RNE, para ${capAutosFinal} espacios de autos se requiere mínimo ${minimoLegalA120} espacio(s) accesible(s).`
          };
        }
        if (discVal < comprometidosDisc) {
          return {
            errorStatus: 400,
            errorMsg: `No puede reducir los espacios accesibles por debajo de los ocupados o reservados actualmente (${comprometidosDisc}).`
          };
        }
        if (capAutosFinal - discVal < comprometidosRegulares) {
          return {
            errorStatus: 400,
            errorMsg: `No puede asignar ${discVal} espacios accesibles porque ya existen ${comprometidosRegulares} autos regulares ocupando o reservando cupos.`
          };
        }
        capDiscFinal = discVal;
      } else {
        capDiscFinal = Math.max(
          comprometidosDisc,
          Math.min(capAutosFinal, Math.max(capActual.capacidadDiscapacidad || 0, minimoLegalA120))
        );
      }

      await tx.configuracionEspacios.upsert({
        where: { id: 1 },
        update: {
          capacidadAutos: capAutosFinal,
          capacidadMotos: capMotosFinal,
          capacidadDiscapacidad: capDiscFinal
        },
        create: {
          id: 1,
          capacidadAutos: capAutosFinal,
          capacidadMotos: capMotosFinal,
          capacidadDiscapacidad: capDiscFinal
        }
      });

      return {
        capacidadAutos: capAutosFinal,
        capacidadMotos: capMotosFinal,
        capacidadDiscapacidad: capDiscFinal,
        ocupados
      };
    }, { maxWait: 10000, timeout: 15000 });

    if (txResultado.errorStatus) {
      return res.status(txResultado.errorStatus).json({ error: txResultado.errorMsg });
    }

    const nuevaCapacidad = guardarCapacidad({
      capacidadAutos: txResultado.capacidadAutos,
      capacidadMotos: txResultado.capacidadMotos,
      capacidadDiscapacidad: txResultado.capacidadDiscapacidad
    });

    const estadoActualizado = calcularEstadoAforo(nuevaCapacidad, txResultado.ocupados);

    return res.json({
      mensaje: 'Capacidad de espacios actualizada correctamente.',
      capacidad: nuevaCapacidad,
      estado: estadoActualizado
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo actualizar la capacidad de espacios.' });
  }
});

module.exports = router;
module.exports.sincronizarCapacidadDesdeBD = sincronizarCapacidadDesdeBD;
