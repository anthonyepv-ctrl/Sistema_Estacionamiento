const express = require('express');
const prisma = require('../config/prisma');
const {
  parsearIdEntero,
  esDniValido,
  esCelularValido,
  esCorreoValido,
  esRucValido,
  esPasaporteValido,
  validarNombrePersona,
  tieneLetrasReales,
  obtenerAnioPeru,
  calcularFechaLimiteHabilPeru,
  contarDiasHabilesRestantesPeru
} = require('../utils/validaciones');

const publicoReclamosRouter = express.Router();
const adminReclamosRouter = express.Router();
const misReclamosRouter = express.Router();

const LLAVE_LOCK_RECLAMO = 790001;
const AVISO_LEGAL_INDECOPI = 'La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI. El proveedor debe dar respuesta al reclamo o queja en un plazo no mayor a quince (15) días hábiles improrrogables (Ley N.° 31435).';

function textoLimpio(valor, min, max) {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  if (limpio.length < min || limpio.length > max || /[<>]/.test(limpio)) return null;
  return limpio;
}

function normalizarCodigo(valor) {
  return typeof valor === 'string' ? valor.trim().toUpperCase() : '';
}

function normalizarDocumento(valor) {
  return typeof valor === 'string' ? valor.trim().toUpperCase().replace(/\s+/g, '') : '';
}

function normalizarTelefono(valor) {
  return typeof valor === 'string' ? valor.trim().replace(/\D/g, '') : '';
}

const REGEX_NOMBRE = /^[\p{L}\s.'’&-]+$/u;
const REGEX_DOMICILIO = /^[\p{L}\p{N}\s.,#°/-]+$/u;
const REGEX_SERVICIO = /^[\p{L}\p{N}\s.,#°()/-]+$/u;
const REGEX_CE = /^[A-Z0-9]{8,12}$/;

function esNombreConsumidorValido(valor, min = 3, max = 120) {
  if (typeof valor !== 'string') return false;
  const limpio = valor.trim();
  if (limpio.length < min || limpio.length > max) return false;
  if (/[<>]/.test(limpio) || /\d/.test(limpio)) return false;
  if (!REGEX_NOMBRE.test(limpio)) return false;
  if (/(.)\1{4,}/i.test(limpio)) return false;
  const letras = limpio.match(/\p{L}/gu) || [];
  return letras.length >= 2;
}

function esDomicilioValido(valor) {
  if (typeof valor !== 'string') return false;
  const limpio = valor.trim();
  if (limpio.length < 5 || limpio.length > 200) return false;
  if (/[<>]/.test(limpio) || !REGEX_DOMICILIO.test(limpio)) return false;
  if (/(.)\1{4,}/i.test(limpio)) return false;
  const letras = limpio.match(/\p{L}/gu) || [];
  return letras.length >= 3;
}

function esServicioValido(valor) {
  if (typeof valor !== 'string') return false;
  const limpio = valor.trim();
  if (limpio.length < 3 || limpio.length > 100) return false;
  if (/[<>]/.test(limpio) || !REGEX_SERVICIO.test(limpio)) return false;
  if (/(.)\1{4,}/i.test(limpio)) return false;
  return tieneLetrasReales(limpio, 2);
}

function esDocumentoValidoPorTipo(tipoDocumento, numeroDocumento) {
  const tipo = String(tipoDocumento || '').trim().toUpperCase();
  const doc = normalizarDocumento(numeroDocumento);
  if (!doc) return false;
  if (tipo === 'DNI') return esDniValido(doc);
  if (tipo === 'RUC') return esRucValido(doc);
  if (tipo === 'CE') return REGEX_CE.test(doc) && !/^([A-Z0-9])\1+$/.test(doc);
  if (tipo === 'PASAPORTE') return esPasaporteValido(doc);
  return false;
}

function esDocumentoApoderadoValido(documento) {
  const doc = normalizarDocumento(documento);
  if (!doc) return false;
  if (esRucValido(doc)) return false;
  return esDniValido(doc)
    || esPasaporteValido(doc)
    || (REGEX_CE.test(doc) && !/^([A-Z0-9])\1+$/.test(doc));
}

function documentoCoincide(reclamo, doc) {
  const docNormalizado = normalizarDocumento(doc);
  if (!docNormalizado) return false;

  const docConsumidor = normalizarDocumento(reclamo.numeroDocumento);
  if (docNormalizado === docConsumidor) {
    return esDocumentoValidoPorTipo(reclamo.tipoDocumento, docNormalizado);
  }

  if (Boolean(reclamo.esMenorEdad)) {
    const docApoderado = normalizarDocumento(reclamo.documentoApoderado);
    return Boolean(docApoderado)
      && docNormalizado === docApoderado
      && esDocumentoApoderadoValido(docNormalizado);
  }

  return false;
}

function reclamoPublico(reclamo) {
  const fechaLimiteRespuesta = calcularFechaLimiteHabilPeru(reclamo.creadoEn, 15);
  return {
    codigo: reclamo.codigo,
    tipo: reclamo.tipo,
    tipoBien: reclamo.tipoBien,
    nombreConsumidor: reclamo.nombreConsumidor,
    servicio: reclamo.servicio,
    montoReclamado: reclamo.montoReclamado !== null ? Number(reclamo.montoReclamado) : null,
    detalle: reclamo.detalle,
    pedido: reclamo.pedido,
    estado: reclamo.estado,
    creadoEn: reclamo.creadoEn,
    fechaLimiteRespuesta,
    diasHabilesRestantes: reclamo.estado === 'ATENDIDO' ? 0 : contarDiasHabilesRestantesPeru(fechaLimiteRespuesta),
    respuestaProveedor: reclamo.respuestaProveedor || null,
    fechaRespuesta: reclamo.fechaRespuesta || null,
    puedeEditar: reclamo.estado === 'PENDIENTE',
    puedeEliminar: reclamo.estado === 'PENDIENTE'
  };
}

publicoReclamosRouter.post('/', async (req, res) => {
  const body = req.body || {};
  const tipo = typeof body.tipo === 'string' ? body.tipo.trim().toUpperCase() : '';
  const tipoBien = body.tipoBien !== undefined && body.tipoBien !== null && String(body.tipoBien).trim() !== ''
    ? String(body.tipoBien).trim().toUpperCase()
    : 'SERVICIO';
  const esMenorEdad = Boolean(body.esMenorEdad);
  const nombreApoderado = esMenorEdad && typeof body.nombreApoderado === 'string'
    ? body.nombreApoderado.trim()
    : null;
  const documentoApoderado = esMenorEdad ? normalizarDocumento(body.documentoApoderado) : null;
  const resNombreCons = validarNombrePersona(body.nombreConsumidor, 120);
  const nombreConsumidor = resNombreCons.ok ? resNombreCons.nombre : null;
  const tipoDocumento = typeof body.tipoDocumento === 'string' ? body.tipoDocumento.trim().toUpperCase() : '';
  const numeroDocumento = normalizarDocumento(body.numeroDocumento);
  const correo = typeof body.correo === 'string' ? body.correo.trim().toLowerCase() : '';
  const telefono = normalizarTelefono(body.telefono);
  const domicilio = typeof body.domicilio === 'string' ? body.domicilio.trim() : null;
  const servicio = typeof body.servicio === 'string' ? body.servicio.trim() : null;
  const detalle = textoLimpio(body.detalle, 10, 1000);
  const pedido = textoLimpio(body.pedido, 5, 500);

  if (!['RECLAMO', 'QUEJA'].includes(tipo)) {
    return res.status(400).json({ error: 'Seleccione tipo válido: RECLAMO o QUEJA.' });
  }
  if (!['PRODUCTO', 'SERVICIO'].includes(tipoBien)) {
    return res.status(400).json({ error: 'Seleccione tipo de bien contratado válido: PRODUCTO o SERVICIO.' });
  }
  if (esMenorEdad) {
    if (!esNombreConsumidorValido(nombreApoderado, 3, 120)) {
      return res.status(400).json({ error: 'Ingrese el nombre completo del padre, madre o apoderado (solo letras, sin números).' });
    }
    if (!esDocumentoApoderadoValido(documentoApoderado)) {
      return res.status(400).json({ error: 'Ingrese un documento válido del apoderado: DNI de 8 dígitos, CE de 8 a 12 caracteres o pasaporte de 6 a 12 caracteres.' });
    }
  }
  if (!resNombreCons.ok) {
    return res.status(400).json({ error: resNombreCons.error });
  }
  if (!['DNI', 'CE', 'RUC', 'PASAPORTE'].includes(tipoDocumento)) {
    return res.status(400).json({ error: 'Tipo de documento inválido (DNI, CE, RUC o PASAPORTE).' });
  }
  if (!esDocumentoValidoPorTipo(tipoDocumento, numeroDocumento)) {
    const formatos = {
      DNI: 'DNI: exactamente 8 dígitos, no secuenciales ni repetidos.',
      RUC: 'RUC: exactamente 11 dígitos, debe empezar con 10, 15, 17 o 20 y tener dígito verificador válido.',
      CE: 'CE: de 8 a 12 caracteres alfanuméricos, sin espacios.',
      PASAPORTE: 'Pasaporte: de 6 a 12 caracteres alfanuméricos, sin espacios.'
    };
    return res.status(400).json({ error: `El número de documento no es válido. ${formatos[tipoDocumento]}` });
  }
  if (!esCorreoValido(correo)) {
    return res.status(400).json({ error: 'Ingrese un correo electrónico real y válido (ej. nombre@gmail.com).' });
  }
  if (!esCelularValido(telefono)) {
    return res.status(400).json({ error: 'Ingrese un celular peruano válido: exactamente 9 dígitos y debe empezar con 9.' });
  }
  if (body.aceptoPrivacidad !== true) {
    return res.status(400).json({ error: 'Debe declarar la veracidad de los datos y aceptar la Política de Privacidad.' });
  }
  if (!esDomicilioValido(domicilio)) {
    return res.status(400).json({ error: 'Ingrese un domicilio válido (5 a 200 caracteres, con letras; puede incluir números, comas, puntos, # y guiones).' });
  }
  if (!esServicioValido(servicio)) {
    return res.status(400).json({ error: 'Indique el servicio relacionado (3 a 100 caracteres, con texto real; ej. Reserva web o Estacionamiento).' });
  }
  if (!detalle || !tieneLetrasReales(detalle, 3)) {
    return res.status(400).json({ error: 'Describa el detalle del reclamo o queja (10 a 1000 caracteres).' });
  }
  if (!pedido || !tieneLetrasReales(pedido, 2)) {
    return res.status(400).json({ error: 'Indique su solicitud o pedido concreto (5 a 500 caracteres).' });
  }

  let montoReclamado = null;
  if (body.montoReclamado !== undefined && body.montoReclamado !== null && String(body.montoReclamado).trim() !== '') {
    const rawMonto = String(body.montoReclamado).trim();
    const num = typeof body.montoReclamado === 'boolean' || typeof body.montoReclamado === 'object' ? NaN : Number(rawMonto);
    if (!/^\d+(?:\.\d{1,2})?$/.test(rawMonto) || !Number.isFinite(num) || num <= 0 || num > 99999.99) {
      return res.status(400).json({ error: 'El monto reclamado debe ser un número positivo de hasta S/ 99,999.99 con máximo dos decimales.' });
    }
    montoReclamado = Number(num.toFixed(2));
  }

  try {
    const creado = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LLAVE_LOCK_RECLAMO})`;
      const anio = obtenerAnioPeru();
      let secuencia = await tx.secuenciaReclamo.findUnique({ where: { anio } });
      if (!secuencia) {
        // Primera hoja del año: arranca desde el correlativo más alto ya existente.
        const codigos = await tx.reclamo.findMany({
          where: { codigo: { startsWith: `LR-${anio}-` } },
          select: { codigo: true }
        });
        const maximoExistente = codigos.reduce((maximo, item) => {
          const partes = /^LR-\d{4}-(\d+)$/.exec(item.codigo);
          const valor = partes ? Number(partes[1]) : 0;
          return valor > maximo ? valor : maximo;
        }, 0);
        secuencia = await tx.secuenciaReclamo.create({
          data: { anio, ultimo: maximoExistente + 1 }
        });
      } else {
        // El contador nunca retrocede: una hoja eliminada no libera su código.
        secuencia = await tx.secuenciaReclamo.update({
          where: { anio },
          data: { ultimo: { increment: 1 } }
        });
      }

      const correlativo = String(secuencia.ultimo).padStart(4, '0');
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

const REGEX_CODIGO_RECLAMO = /^LR-\d{4}-\d{4,}$/;
const REGEX_DOCUMENTO_CONSULTA = /^(?:\d{8}|\d{11}|[A-Z0-9]{6,12})$/;

publicoReclamosRouter.get('/consultar', async (req, res) => {
  const codigo = normalizarCodigo(req.query.codigo);
  const doc = normalizarDocumento(req.query.doc);

  if (!REGEX_CODIGO_RECLAMO.test(codigo)) {
    return res.status(400).json({ error: 'Ingrese un código de reclamo válido (ej. LR-2026-0001). Solo se admiten letras, números y guiones.' });
  }
  if (!REGEX_DOCUMENTO_CONSULTA.test(doc)) {
    return res.status(400).json({ error: 'Ingrese un documento válido: DNI de 8 dígitos, RUC de 11 dígitos, CE de 8 a 12 caracteres o pasaporte de 6 a 12 caracteres. No se aceptan montos, espacios ni símbolos.' });
  }

  try {
    const reclamo = await prisma.reclamo.findUnique({ where: { codigo } });
    if (!reclamo || !documentoCoincide(reclamo, doc)) {
      return res.status(404).json({ error: 'No se encontró ninguna hoja de reclamación con ese código y documento.' });
    }

    return res.json({ reclamo: reclamoPublico(reclamo) });
  } catch (error) {
    console.error('Error al consultar reclamo público:', error);
    return res.status(500).json({ error: 'No se pudo consultar el estado de la hoja de reclamación.' });
  }
});

publicoReclamosRouter.patch('/:codigo', async (req, res) => {
  const codigo = normalizarCodigo(req.params.codigo);
  const body = req.body || {};
  const doc = normalizarDocumento(body.doc);

  if (!REGEX_CODIGO_RECLAMO.test(codigo)) {
    return res.status(400).json({ error: 'Código de reclamo inválido.' });
  }
  if (!REGEX_DOCUMENTO_CONSULTA.test(doc)) {
    return res.status(400).json({ error: 'Ingrese un documento válido para modificar la hoja de reclamación.' });
  }

  const detalle = body.detalle !== undefined ? textoLimpio(body.detalle, 10, 1000) : undefined;
  const pedido = body.pedido !== undefined ? textoLimpio(body.pedido, 5, 500) : undefined;
  if (detalle === undefined && pedido === undefined) {
    return res.status(400).json({ error: 'Indique el detalle o el pedido que desea modificar.' });
  }
  if (detalle === null || (detalle !== undefined && !tieneLetrasReales(detalle, 3))) {
    return res.status(400).json({ error: 'El detalle debe tener entre 10 y 1000 caracteres y texto válido.' });
  }
  if (pedido === null || (pedido !== undefined && !tieneLetrasReales(pedido, 2))) {
    return res.status(400).json({ error: 'El pedido debe tener entre 5 y 500 caracteres y texto válido.' });
  }

  try {
    const reclamo = await prisma.reclamo.findUnique({ where: { codigo } });
    if (!reclamo || !documentoCoincide(reclamo, doc)) {
      return res.status(404).json({ error: 'No se encontró ninguna hoja de reclamación con ese código y documento.' });
    }
    if (reclamo.estado !== 'PENDIENTE') {
      return res.status(409).json({ error: 'Solo se puede modificar una hoja de reclamación mientras está pendiente de respuesta.' });
    }

    const actualizado = await prisma.reclamo.update({
      where: { id: reclamo.id },
      data: {
        ...(detalle !== undefined ? { detalle } : {}),
        ...(pedido !== undefined ? { pedido } : {})
      }
    });
    return res.json({
      reclamo: reclamoPublico(actualizado),
      mensaje: `Hoja de reclamación ${actualizado.codigo} actualizada correctamente.`
    });
  } catch (error) {
    console.error('Error al modificar reclamo público:', error);
    return res.status(500).json({ error: 'No se pudo modificar la hoja de reclamación.' });
  }
});

publicoReclamosRouter.delete('/:codigo', async (req, res) => {
  const codigo = normalizarCodigo(req.params.codigo);
  const doc = normalizarDocumento(req.query.doc || req.body?.doc);

  if (!REGEX_CODIGO_RECLAMO.test(codigo)) {
    return res.status(400).json({ error: 'Código de reclamo inválido.' });
  }
  if (!REGEX_DOCUMENTO_CONSULTA.test(doc)) {
    return res.status(400).json({ error: 'Ingrese un documento válido para eliminar la hoja de reclamación.' });
  }

  try {
    const reclamo = await prisma.reclamo.findUnique({ where: { codigo } });
    if (!reclamo || !documentoCoincide(reclamo, doc)) {
      return res.status(404).json({ error: 'No se encontró ninguna hoja de reclamación con ese código y documento.' });
    }
    if (reclamo.estado !== 'PENDIENTE') {
      return res.status(409).json({ error: 'Solo se puede eliminar una hoja de reclamación mientras está pendiente de respuesta.' });
    }

    await prisma.reclamo.delete({ where: { id: reclamo.id } });
    return res.json({ mensaje: `Hoja de reclamación ${codigo} eliminada correctamente.`, codigo });
  } catch (error) {
    console.error('Error al eliminar reclamo público:', error);
    return res.status(500).json({ error: 'No se pudo eliminar la hoja de reclamación.' });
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

function filtroReclamoDeDni(dni) {
  return {
    OR: [
      { numeroDocumento: dni },
      { documentoApoderado: dni }
    ]
  };
}

async function obtenerDniDeSesion(req) {
  const idUsuario = Number(req.sesion?.sub);
  if (!Number.isInteger(idUsuario) || idUsuario <= 0) return null;
  const usuario = await prisma.usuario.findUnique({
    where: { id: idUsuario },
    select: { dni: true }
  });
  return normalizarDocumento(usuario?.dni) || null;
}

misReclamosRouter.get('/', async (req, res) => {
  try {
    const dni = await obtenerDniDeSesion(req);
    if (!dni) {
      return res.json({ reclamos: [] });
    }

    const reclamos = await prisma.reclamo.findMany({
      where: filtroReclamoDeDni(dni),
      orderBy: { creadoEn: 'desc' },
      take: 20
    });

    return res.json({ reclamos: reclamos.map(reclamoPublico) });
  } catch (error) {
    console.error('Error al listar los reclamos del usuario:', error);
    return res.status(500).json({ error: 'No se pudieron consultar sus reclamos.' });
  }
});

misReclamosRouter.get('/:codigo', async (req, res) => {
  const codigo = normalizarCodigo(req.params.codigo);
  if (!REGEX_CODIGO_RECLAMO.test(codigo)) {
    return res.status(400).json({ error: 'Código de reclamo inválido.' });
  }

  try {
    const dni = await obtenerDniDeSesion(req);
    if (!dni) {
      return res.status(403).json({ error: 'Su cuenta no tiene un documento registrado para consultar reclamos.' });
    }
    const reclamo = await prisma.reclamo.findFirst({
      where: { codigo, ...filtroReclamoDeDni(dni) }
    });
    if (!reclamo) {
      return res.status(404).json({ error: 'No se encontró esa hoja de reclamación en su cuenta.' });
    }
    return res.json({ reclamo: reclamoPublico(reclamo) });
  } catch (error) {
    console.error('Error al consultar un reclamo de la cuenta:', error);
    return res.status(500).json({ error: 'No se pudo consultar la hoja de reclamación.' });
  }
});

misReclamosRouter.patch('/:codigo', async (req, res) => {
  const codigo = normalizarCodigo(req.params.codigo);
  const body = req.body || {};
  if (!REGEX_CODIGO_RECLAMO.test(codigo)) {
    return res.status(400).json({ error: 'Código de reclamo inválido.' });
  }

  const detalle = body.detalle !== undefined ? textoLimpio(body.detalle, 10, 1000) : undefined;
  const pedido = body.pedido !== undefined ? textoLimpio(body.pedido, 5, 500) : undefined;
  if (detalle === undefined && pedido === undefined) {
    return res.status(400).json({ error: 'Indique el detalle o el pedido que desea modificar.' });
  }
  if (detalle === null || (detalle !== undefined && !tieneLetrasReales(detalle, 3))) {
    return res.status(400).json({ error: 'El detalle debe tener entre 10 y 1000 caracteres y texto válido.' });
  }
  if (pedido === null || (pedido !== undefined && !tieneLetrasReales(pedido, 2))) {
    return res.status(400).json({ error: 'El pedido debe tener entre 5 y 500 caracteres y texto válido.' });
  }

  try {
    const dni = await obtenerDniDeSesion(req);
    if (!dni) {
      return res.status(403).json({ error: 'Su cuenta no tiene un documento registrado para modificar reclamos.' });
    }
    const reclamo = await prisma.reclamo.findFirst({
      where: { codigo, ...filtroReclamoDeDni(dni) }
    });
    if (!reclamo) {
      return res.status(404).json({ error: 'No se encontró esa hoja de reclamación en su cuenta.' });
    }
    if (reclamo.estado !== 'PENDIENTE') {
      return res.status(409).json({ error: 'Solo se puede modificar una hoja de reclamación mientras está pendiente de respuesta.' });
    }

    const actualizado = await prisma.reclamo.update({
      where: { id: reclamo.id },
      data: {
        ...(detalle !== undefined ? { detalle } : {}),
        ...(pedido !== undefined ? { pedido } : {})
      }
    });
    return res.json({
      reclamo: reclamoPublico(actualizado),
      mensaje: `Hoja de reclamación ${actualizado.codigo} actualizada correctamente.`
    });
  } catch (error) {
    console.error('Error al modificar un reclamo de la cuenta:', error);
    return res.status(500).json({ error: 'No se pudo modificar la hoja de reclamación.' });
  }
});

misReclamosRouter.delete('/:codigo', async (req, res) => {
  const codigo = normalizarCodigo(req.params.codigo);
  if (!REGEX_CODIGO_RECLAMO.test(codigo)) {
    return res.status(400).json({ error: 'Código de reclamo inválido.' });
  }

  try {
    const dni = await obtenerDniDeSesion(req);
    if (!dni) {
      return res.status(403).json({ error: 'Su cuenta no tiene un documento registrado para eliminar reclamos.' });
    }
    const reclamo = await prisma.reclamo.findFirst({
      where: { codigo, ...filtroReclamoDeDni(dni) }
    });
    if (!reclamo) {
      return res.status(404).json({ error: 'No se encontró esa hoja de reclamación en su cuenta.' });
    }
    if (reclamo.estado !== 'PENDIENTE') {
      return res.status(409).json({ error: 'Solo se puede eliminar una hoja de reclamación mientras está pendiente de respuesta.' });
    }

    await prisma.reclamo.delete({ where: { id: reclamo.id } });
    return res.json({ mensaje: `Hoja de reclamación ${codigo} eliminada correctamente.`, codigo });
  } catch (error) {
    console.error('Error al eliminar un reclamo de la cuenta:', error);
    return res.status(500).json({ error: 'No se pudo eliminar la hoja de reclamación.' });
  }
});

module.exports = {
  publicoReclamosRouter,
  adminReclamosRouter,
  misReclamosRouter
};
