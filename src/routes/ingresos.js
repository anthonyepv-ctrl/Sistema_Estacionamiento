const express = require('express');

const prisma = require('../config/prisma');
const { obtenerCapacidad } = require('../config/espacios');
const { validarPlacaYTipo, posiblesPlacas } = require('../utils/placas');
const { generarCodigoTicketUnico } = require('../utils/validaciones');
const { validarDatosConadis, ESTADOS_VERIFICACION_CONADIS } = require('../utils/conadis');

const router = express.Router();

// Base de la llave de bloqueo por aforo (PostgreSQL advisory lock). El id del tipo de
// vehículo se suma para que autos y motos no se bloqueen entre sí.
const LLAVE_LOCK_AFORO = 770000;

router.post('/', async (req, res) => {
  const { placa: placaRaw, tipo, nota, esPreferencial = false, esExtranjera = false, dniConadis, codigoConadis, verificacionConadisFisica } = req.body || {};
  const validacion = validarPlacaYTipo(placaRaw, tipo, { esExtranjera });

  if (!validacion.ok) {
    return res.status(400).json({ error: validacion.error });
  }

  if (typeof esPreferencial !== 'boolean') {
    return res.status(400).json({ error: 'El indicador de espacio preferencial debe ser verdadero o falso.' });
  }

  let conadis = { dni: null, codigo: null };
  let verificacionConadis = ESTADOS_VERIFICACION_CONADIS.NO_APLICA;
  if (esPreferencial) {
    if (verificacionConadisFisica !== true) {
      return res.status(400).json({
        error: 'Para usar un espacio accesible debe confirmar la verificación física del distintivo vehicular CONADIS y del DNI de la persona con discapacidad.'
      });
    }
    const validacionConadis = validarDatosConadis({ dniConadis, codigoConadis });
    if (!validacionConadis.ok) {
      return res.status(400).json({ error: validacionConadis.error });
    }
    conadis = { dni: validacionConadis.dni, codigo: validacionConadis.codigo };
    verificacionConadis = ESTADOS_VERIFICACION_CONADIS.VERIFICADO;
  }

  const { placa, config } = validacion;

  // Sanitización y validación del campo opcional nota (máx. 250 caracteres)
  let notaFinal = null;
  if (nota !== undefined && nota !== null) {
    if (typeof nota !== 'string') {
      return res.status(400).json({ error: 'La nota debe ser una cadena de texto válida.' });
    }
    const notaTrimmed = nota.trim();
    if (notaTrimmed.length > 250) {
      return res.status(400).json({ error: 'La nota no puede exceder los 250 caracteres.' });
    }
    notaFinal = notaTrimmed.length > 0 ? notaTrimmed : null;
  }

  try {
    const tipoVehiculo = await prisma.tipoVehiculo.findUnique({ where: { nombre: config.nombre } });

    if (!tipoVehiculo) {
      return res.status(500).json({ error: 'No está configurado el tipo de vehículo.' });
    }

    const tarifa = await prisma.tarifa.findFirst({
      where: { idTipoVehiculo: tipoVehiculo.id, estado: true }
    });

    if (!tarifa) {
      return res.status(500).json({ error: 'No hay una tarifa vigente para este tipo de vehículo.' });
    }

    const usuario = req.sesion && req.sesion.sub
      ? await prisma.usuario.findUnique({ where: { id: Number(req.sesion.sub) } })
      : null;

    if (!usuario) {
      return res.status(401).json({ error: 'Usuario de sesión no válido.' });
    }

    // Registro atómico dentro de una transacción para evitar sobrecupo por concurrencia (DEF-77-10)
    const estadia = await prisma.$transaction(async (tx) => {
      // Un lock de transacción por tipo de vehículo serializa los ingresos simultáneos:
      // sin él, dos peticiones leen el mismo aforo y ambas insertan (el aislamiento por
      // defecto de PostgreSQL no bloquea el conteo). Se libera al cerrar la transacción.
      const llaveAforo = LLAVE_LOCK_AFORO + tipoVehiculo.id;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${llaveAforo})`;
      if (esPreferencial) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LLAVE_LOCK_AFORO + 999})`;
      }

      const placasEquivalentes = posiblesPlacas(placa);
      const estadiaActiva = await tx.estadia.findFirst({ where: { placa: { in: placasEquivalentes }, horaSalida: null } });

      if (estadiaActiva) {
        const err = new Error(`El vehículo con placa ${estadiaActiva.placa} ya registra un ingreso activo.`);
        err.statusCode = 409;
        throw err;
      }

      const reservaVigente = await tx.reserva.findFirst({
        where: {
          estado: 'VIGENTE',
          fechaLimite: { gte: new Date() },
          vehiculo: { placa: { in: placasEquivalentes } }
        },
        select: { codigo: true }
      });

      if (reservaVigente) {
        const err = new Error(
          `La placa ${placa} tiene una reserva vigente (${reservaVigente.codigo}). Confirme el ingreso desde el aviso de reserva o en 'Buscar Reservas' para descontar su adelanto.`
        );
        err.statusCode = 409;
        throw err;
      }

      const capacidadConfig = obtenerCapacidad();
      const capacidadTipo = tipo === 'auto' ? capacidadConfig.capacidadAutos : capacidadConfig.capacidadMotos;
      const ahora = new Date();

      const [
        ocupadosTipo,
        reservasVigentesTipo,
        ocupadosTipoPref,
        reservasTipoPref,
        ocupadosDiscGlobal,
        reservasDiscGlobal
      ] = await Promise.all([
        tx.estadia.count({
          where: { idTipoVehiculo: tipoVehiculo.id, horaSalida: null }
        }),
        tx.reserva.count({
          where: {
            idTipoVehiculo: tipoVehiculo.id,
            estado: 'VIGENTE',
            fechaLimite: { gte: ahora }
          }
        }),
        tx.estadia.count({
          where: { idTipoVehiculo: tipoVehiculo.id, horaSalida: null, esPreferencial: true }
        }),
        tx.reserva.count({
          where: {
            idTipoVehiculo: tipoVehiculo.id,
            estado: 'VIGENTE',
            fechaLimite: { gte: ahora },
            esPreferencial: true
          }
        }),
        tx.estadia.count({
          where: { horaSalida: null, esPreferencial: true }
        }),
        tx.reserva.count({
          where: {
            estado: 'VIGENTE',
            fechaLimite: { gte: ahora },
            esPreferencial: true
          }
        })
      ]);

      const capDisc = Math.min(capacidadConfig.capacidadAutos, capacidadConfig.capacidadDiscapacidad || 0);
      const comprometidosDiscGlobal = ocupadosDiscGlobal + reservasDiscGlobal;

      if (esPreferencial) {
        if (comprometidosDiscGlobal >= capDisc) {
          const err = new Error('No hay espacios accesibles (Ley N.° 29973 / CONADIS) disponibles en este momento.');
          err.statusCode = 409;
          throw err;
        }
      } else if (tipo === 'auto') {
        const capRegulares = Math.max(0, capacidadTipo - capDisc);
        const comprometidosRegulares = Math.max(0, (ocupadosTipo - ocupadosTipoPref) + (reservasVigentesTipo - reservasTipoPref));
        if (comprometidosRegulares >= capRegulares) {
          const err = comprometidosDiscGlobal < capDisc
            ? new Error('Los espacios regulares para automóviles están completos. Los cupos restantes son exclusivos para personas con discapacidad (Ley N.° 29973 / CONADIS).')
            : new Error('No hay espacios disponibles para automóviles. Aforo completo.');
          err.statusCode = 409;
          throw err;
        }
      } else {
        const comprometidosMotosReg = Math.max(0, (ocupadosTipo - ocupadosTipoPref) + (reservasVigentesTipo - reservasTipoPref));
        if (comprometidosMotosReg >= capacidadTipo) {
          const err = new Error('No hay espacios disponibles para motocicletas. Aforo completo.');
          err.statusCode = 409;
          throw err;
        }
      }

      const codigoTicket = await generarCodigoTicketUnico(tx);

      return tx.estadia.create({
        data: {
          placa,
          idTipoVehiculo: tipoVehiculo.id,
          idTarifa: tarifa.id,
          idUsuario: usuario.id,
          horaIngreso: new Date(),
          nota: notaFinal,
          esPreferencial: Boolean(esPreferencial),
          dniConadis: conadis.dni,
          codigoConadis: conadis.codigo,
          verificacionConadis,
          verificadoPor: esPreferencial ? (req.sesion.usuario || req.sesion.nombre || null) : null,
          fechaVerificacion: esPreferencial ? new Date() : null,
          codigoTicket
        }
      });
    }, { maxWait: 10000, timeout: 15000 });

    return res.status(201).json({
      id: estadia.id,
      codigoTicket: estadia.codigoTicket,
      placa: estadia.placa,
      tipo: tipoVehiculo.nombre,
      esPreferencial: Boolean(estadia.esPreferencial),
      verificacionConadis: estadia.verificacionConadis || 'NO_APLICA',
      horaIngreso: estadia.horaIngreso,
      nota: estadia.nota,
      idUsuario: usuario.id,
      usuario: usuario.nombre,
      mensaje: `Ingreso registrado: Placa [${placa}] · Ticket ${estadia.codigoTicket}`
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message });
    }

    if (error.code === 'P2002') {
      return res.status(409).json({ error: `El vehículo con placa ${placa} ya registra un ingreso activo.` });
    }

    console.error(error);
    return res.status(500).json({ error: 'No se pudo registrar el ingreso.' });
  }
});

router.get('/activos', async (req, res) => {
  try {
    const estadias = await prisma.estadia.findMany({
      where: { horaSalida: null },
      include: {
        tipoVehiculo: true,
        usuario: true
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
        nota: estadia.nota ?? null,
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
    return res.status(500).json({ error: 'No se pudieron obtener los ingresos activos.' });
  }
});

module.exports = router;
