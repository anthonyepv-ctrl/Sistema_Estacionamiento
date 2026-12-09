const express = require('express');
const prisma = require('../config/prisma');
const {
  parsearIdEntero,
  esDniValido,
  esCorreoValido,
  esRucValido,
  esPasaporteValido,
  tieneLetrasReales,
  obtenerAnioPeru,
  calcularFechaLimiteHabilPeru,
  contarDiasHabilesRestantesPeru
} = require('../utils/validaciones');

const publicoReclamosRouter = express.Router();
const adminReclamosRouter = express.Router();

const LLAVE_LOCK_RECLAMO = 790001;
const AVISO_LEGAL_INDECOPI = 'La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI. El proveedor debe dar respuesta al reclamo o queja en un plazo no mayor a quince (15) días hábiles improrrogables (Ley N.° 31435).';

function textoLimpio(valor, min, max) {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  if (limpio.length < min || limpio.length > max || /[<>]/.test(limpio)) return null;
  return limpio;
}

publicoReclamosRouter.post('/', async (req, res) => {
  const body = req.body || {};
  const tipo = typeof body.tipo === 'string' ? body.tipo.trim().toUpperCase() : '';
  const tipoBien = body.tipoBien !== undefined && body.tipoBien !== null && String(body.tipoBien).trim() !== ''
    ? String(body.tipoBien).trim().toUpperCase()
    : 'SERVICIO';
  const esMenorEdad = Boolean(body.esMenorEdad);
  const nombreApoderado = esMenorEdad ? textoLimpio(body.nombreApoderado, 3, 120) : null;
  const documentoApoderado = esMenorEdad && typeof body.documentoApoderado === 'string'
    ? body.documentoApoderado.trim().toUpperCase()
    : null;
  const nombreConsumidor = textoLimpio(body.nombreConsumidor, 3, 120);
  const tipoDocumento = typeof body.tipoDocumento === 'string' ? body.tipoDocumento.trim().toUpperCase() : '';
  const numeroDocumento = typeof body.numeroDocumento === 'string' ? body.numeroDocumento.trim().toUpperCase() : '';
  const correo = typeof body.correo === 'string' ? body.correo.trim().toLowerCase() : '';
  const telefono = typeof body.telefono === 'string' ? body.telefono.trim().replace(/[^\d+]/g, '') : '';
  const domicilio = textoLimpio(body.domicilio, 5, 200);
  const servicio = textoLimpio(body.servicio, 3, 100);
  const detalle = textoLimpio(body.detalle, 10, 1000);
  const pedido = textoLimpio(body.pedido, 5, 500);

  if (!['RECLAMO', 'QUEJA'].includes(tipo)) {
    return res.status(400).json({ error: 'Seleccione tipo válido: RECLAMO o QUEJA.' });
  }
  if (!['PRODUCTO', 'SERVICIO'].includes(tipoBien)) {
    return res.status(400).json({ error: 'Seleccione tipo de bien contratado válido: PRODUCTO o SERVICIO.' });
  }
  if (esMenorEdad) {
    if (!nombreApoderado || !tieneLetrasReales(nombreApoderado, 2)) {
      return res.status(400).json({ error: 'Al registrar por un menor de edad, ingrese el nombre completo del padre, madre o apoderado.' });
    }
    const docApodValido = Boolean(documentoApoderado) && (
      esDniValido(documentoApoderado)
      || (/^[A-Z0-9]{8,12}$/.test(documentoApoderado) && !/^([A-Z0-9])\1+$/.test(documentoApoderado))
      || esPasaporteValido(documentoApoderado)
    );
    if (!docApodValido) {
      return res.status(400).json({ error: 'Ingrese un documento válido (DNI, CE o Pasaporte) del padre, madre o apoderado.' });
    }
  }
  if (!nombreConsumidor || !tieneLetrasReales(nombreConsumidor, 2)) {
    return res.status(400).json({ error: 'Ingrese el nombre completo del consumidor (3 a 120 caracteres, mínimo 2 letras).' });
  }
  if (!['DNI', 'CE', 'RUC', 'PASAPORTE'].includes(tipoDocumento)) {
    return res.status(400).json({ error: 'Tipo de documento inválido (DNI, CE, RUC o PASAPORTE).' });
  }
  const docValido = (tipoDocumento === 'DNI' && esDniValido(numeroDocumento))
    || (tipoDocumento === 'RUC' && esRucValido(numeroDocumento))
    || (tipoDocumento === 'CE' && /^[A-Z0-9]{8,12}$/.test(numeroDocumento) && !/^([A-Z0-9])\1+$/.test(numeroDocumento))
    || (tipoDocumento === 'PASAPORTE' && esPasaporteValido(numeroDocumento));
  if (!docValido) {
    return res.status(400).json({ error: 'El número de documento no es válido para el tipo seleccionado.' });
  }
  if (!esCorreoValido(correo)) {
    return res.status(400).json({ error: 'Ingrese un correo electrónico real y válido (ej. nombre@gmail.com).' });
  }
  const digitosTelefono = telefono.replace(/\D/g, '');
  if (!/^\+?\d{7,15}$/.test(telefono) || /(\d)\1{5,}/.test(digitosTelefono) || new Set(digitosTelefono).size < 3) {
    return res.status(400).json({ error: 'Ingrese un teléfono de contacto real y válido (7 a 15 dígitos).' });
  }
  if (body.aceptoPrivacidad === false) {
    return res.status(400).json({ error: 'Debe declarar la veracidad de los datos y aceptar la Política de Privacidad.' });
  }
  if (!domicilio || !tieneLetrasReales(domicilio, 2)) {
    return res.status(400).json({ error: 'Ingrese su dirección o domicilio válido (mínimo 5 caracteres).' });
  }
  if (!servicio || !tieneLetrasReales(servicio, 2)) {
    return res.status(400).json({ error: 'Indique el servicio relacionado (ej. Reserva web o Estacionamiento).' });
  }
  if (!detalle || !tieneLetrasReales(detalle, 3)) {
    return res.status(400).json({ error: 'Describa el detalle del reclamo o queja (10 a 1000 caracteres).' });
  }
  if (!pedido || !tieneLetrasReales(pedido, 2)) {
    return res.status(400).json({ error: 'Indique su solicitud o pedido concreto (5 a 500 caracteres).' });
  }

  let montoReclamado = null;
  if (body.montoReclamado !== undefined && body.montoReclamado !== null && String(body.montoReclamado).trim() !== '') {
    const num = Number(body.montoReclamado);
    if (!Number.isFinite(num) || num < 0 || num > 99999) {
      return res.status(400).json({ error: 'El monto reclamado debe estar entre 0.00 y 99999.00.' });
    }
    montoReclamado = Number(num.toFixed(2));
  }

  try {
    const creado = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LLAVE_LOCK_RECLAMO})`;
      const anio = obtenerAnioPeru();
      const totalAnio = await tx.reclamo.count({
        where: { codigo: { startsWith: `LR-${anio}-` } }
      });
      const correlativo = String(totalAnio + 1).padStart(4, '0');
      const codigo = `LR-${anio}-${correlativo}`;

      return tx.reclamo.create({
        data: {
          codigo,
          tipo,
          tipoBien,
          nombreConsumidor,
          tipoDocumento,
          numeroDocumento,
          esMenorEdad,
          nombreApoderado,
          documentoApoderado,
          correo,
          telefono,
          domicilio,
          servicio,
          montoReclamado,
          detalle,
          pedido,
          estado: 'PENDIENTE'
        }
      });
    });

    const fechaLimiteRespuesta = calcularFechaLimiteHabilPeru(creado.creadoEn, 15);

    return res.status(201).json({
      reclamo: {
        id: creado.id,
        codigo: creado.codigo,
        tipo: creado.tipo,
        tipoBien: creado.tipoBien,
        nombreConsumidor: creado.nombreConsumidor,
        tipoDocumento: creado.tipoDocumento,
        numeroDocumento: creado.numeroDocumento,
        esMenorEdad: Boolean(creado.esMenorEdad),
        nombreApoderado: creado.nombreApoderado,
        documentoApoderado: creado.documentoApoderado,
        correo: creado.correo,
        servicio: creado.servicio,
        montoReclamado: creado.montoReclamado !== null ? Number(creado.montoReclamado) : null,
        estado: creado.estado,
        creadoEn: creado.creadoEn,
        fechaLimiteRespuesta
      },
      plazoRespuesta: '15 días hábiles improrrogables (Ley N.° 31435)',
      avisoLegalIndecopi: AVISO_LEGAL_INDECOPI,
      mensaje: `Hoja de reclamación ${creado.codigo} registrada correctamente.`
    });
  } catch (error) {
    console.error('Error al registrar reclamo:', error);
    return res.status(500).json({ error: 'No se pudo registrar la hoja de reclamación.' });
  }
});

publicoReclamosRouter.get('/consultar', async (req, res) => {
  const codigo = typeof req.query.codigo === 'string' ? req.query.codigo.trim().toUpperCase() : '';
  const doc = typeof req.query.doc === 'string' ? req.query.doc.trim().toUpperCase() : '';

  if (!/^LR-\d{4}-\d{4,}$/.test(codigo)) {
    return res.status(400).json({ error: 'Ingrese un código de reclamo válido (ej. LR-2026-0001).' });
  }
  if (!doc || doc.length < 6 || doc.length > 15) {
    return res.status(400).json({ error: 'Ingrese el número de documento registrado en la hoja de reclamación.' });
  }

  try {
    const reclamo = await prisma.reclamo.findUnique({ where: { codigo } });
    if (!reclamo) {
      return res.status(404).json({ error: 'No se encontró ninguna hoja de reclamación con ese código y documento.' });
    }
    const docCons = String(reclamo.numeroDocumento || '').trim().toUpperCase();
    const docApod = String(reclamo.documentoApoderado || '').trim().toUpperCase();
    if (doc !== docCons && (!reclamo.esMenorEdad || doc !== docApod)) {
      return res.status(404).json({ error: 'No se encontró ninguna hoja de reclamación con ese código y documento.' });
    }

    const fechaLimiteRespuesta = calcularFechaLimiteHabilPeru(reclamo.creadoEn, 15);
    return res.json({
      reclamo: {
        codigo: reclamo.codigo,
        tipo: reclamo.tipo,
        tipoBien: reclamo.tipoBien,
        servicio: reclamo.servicio,
        estado: reclamo.estado,
        creadoEn: reclamo.creadoEn,
        fechaLimiteRespuesta,
        diasHabilesRestantes: reclamo.estado === 'ATENDIDO' ? 0 : contarDiasHabilesRestantesPeru(fechaLimiteRespuesta),
        respuestaProveedor: reclamo.respuestaProveedor || null,
        fechaRespuesta: reclamo.fechaRespuesta || null
      }
    });
  } catch (error) {
    console.error('Error al consultar reclamo público:', error);
    return res.status(500).json({ error: 'No se pudo consultar el estado de la hoja de reclamación.' });
  }
});

adminReclamosRouter.get('/', async (req, res) => {
  try {
    const reclamos = await prisma.reclamo.findMany({
      orderBy: { creadoEn: 'desc' },
      take: 100
    });
    return res.json({
      reclamos: reclamos.map((r) => {
        const fechaLimiteRespuesta = calcularFechaLimiteHabilPeru(r.creadoEn, 15);
        return {
          ...r,
          montoReclamado: r.montoReclamado !== null ? Number(r.montoReclamado) : null,
          fechaLimiteRespuesta,
          diasHabilesRestantes: r.estado === 'ATENDIDO' ? 0 : contarDiasHabilesRestantesPeru(fechaLimiteRespuesta)
        };
      })
    });
  } catch (error) {
    console.error('Error al listar reclamos:', error);
    return res.status(500).json({ error: 'No se pudieron consultar los reclamos.' });
  }
});

adminReclamosRouter.patch('/:id', async (req, res) => {
  const id = parsearIdEntero(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Identificador de reclamo inválido.' });
  }
  const body = req.body || {};
  const estado = typeof body.estado === 'string' ? body.estado.trim().toUpperCase() : '';
  if (!['PENDIENTE', 'ATENDIDO'].includes(estado)) {
    return res.status(400).json({ error: 'Estado inválido. Use PENDIENTE o ATENDIDO.' });
  }

  let respuestaProveedor = undefined;
  if (body.respuestaProveedor !== undefined && body.respuestaProveedor !== null) {
    if (typeof body.respuestaProveedor !== 'string' || /[<>]/.test(body.respuestaProveedor)) {
      return res.status(400).json({ error: 'La respuesta del proveedor contiene caracteres no permitidos.' });
    }
    const respLimpia = body.respuestaProveedor.trim();
    if (respLimpia.length > 1000) {
      return res.status(400).json({ error: 'La respuesta del proveedor no puede exceder los 1000 caracteres.' });
    }
    respuestaProveedor = respLimpia.length > 0 ? respLimpia : null;
  }

  try {
    const dataUpdate = {
      estado,
      fechaRespuesta: estado === 'ATENDIDO' ? new Date() : null
    };
    if (respuestaProveedor !== undefined) {
      dataUpdate.respuestaProveedor = respuestaProveedor;
    }

    const actualizado = await prisma.reclamo.update({
      where: { id },
      data: dataUpdate
    });
    return res.json({
      reclamo: {
        ...actualizado,
        montoReclamado: actualizado.montoReclamado !== null ? Number(actualizado.montoReclamado) : null,
        fechaLimiteRespuesta: calcularFechaLimiteHabilPeru(actualizado.creadoEn, 15)
      },
      mensaje: `Reclamo ${actualizado.codigo} marcado como ${actualizado.estado}.`
    });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Reclamo no encontrado.' });
    }
    console.error('Error al actualizar reclamo:', error);
    return res.status(500).json({ error: 'No se pudo actualizar el reclamo.' });
  }
});

module.exports = {
  publicoReclamosRouter,
  adminReclamosRouter
};
