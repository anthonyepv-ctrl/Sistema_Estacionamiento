const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');
const { parsearIdEntero, tieneLetrasReales } = require('../utils/validaciones');
const { firmarToken, revocarSesionesDeUsuario } = require('../config/auth');

const router = express.Router();
const REGEX_USUARIO = /^[a-zA-Z0-9._-]{4,50}$/;
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES_GESTIONABLES = ['RECEPCIONISTA', 'DUENO'];

router.get('/', async (req, res) => {
  try {
    const usuarios = await prisma.usuario.findMany({
      select: {
        id: true,
        usuario: true,
        nombre: true,
        rol: true,
        dni: true,
        celular: true,
        correo: true,
        activo: true
      },
      orderBy: { id: 'asc' }
    });
    return res.json({ usuarios });
  } catch (error) {
    console.error('Error al listar usuarios:', error);
    return res.status(500).json({ error: 'No se pudieron obtener los usuarios.' });
  }
});

router.post('/', async (req, res) => {
  const { usuario, nombre, contrasena, rol = 'RECEPCIONISTA', correo, celular } = req.body || {};

  if (typeof usuario !== 'string' || typeof nombre !== 'string' || typeof contrasena !== 'string') {
    return res.status(400).json({ error: 'Complete usuario, nombre y contraseña.' });
  }

  const usuarioLimpio = usuario.trim();
  const nombreLimpio = nombre.trim();
  const rolFinal = typeof rol === 'string' ? rol.trim().toUpperCase() : '';

  if (!REGEX_USUARIO.test(usuarioLimpio)) {
    return res.status(400).json({ error: 'El usuario debe tener entre 4 y 50 caracteres alfanuméricos.' });
  }
  if (nombreLimpio.length < 3 || nombreLimpio.length > 100 || /[<>]/.test(nombreLimpio) || !tieneLetrasReales(nombreLimpio, 2)) {
    return res.status(400).json({ error: 'Ingrese un nombre válido (3 a 100 caracteres, mínimo 2 letras y sin símbolos < ni >).' });
  }
  if (contrasena.length < 6 || contrasena.length > 72 || contrasena.trim().length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener entre 6 y 72 caracteres válidos.' });
  }
  if (!ROLES_GESTIONABLES.includes(rolFinal)) {
    return res.status(400).json({ error: 'Rol no permitido. Use RECEPCIONISTA o DUENO.' });
  }

  let correoLimpio = null;
  if (correo !== undefined && correo !== null && String(correo).trim() !== '') {
    const cand = String(correo).trim().toLowerCase();
    if (cand.length > 120 || !REGEX_CORREO.test(cand)) {
      return res.status(400).json({ error: 'Ingrese un correo electrónico válido.' });
    }
    correoLimpio = cand;
  }

  let celularLimpio = null;
  if (celular !== undefined && celular !== null && String(celular).trim() !== '') {
    const cel = String(celular).trim();
    if (!/^9\d{8}$/.test(cel)) {
      return res.status(400).json({ error: 'El celular debe tener 9 dígitos e iniciar con 9.' });
    }
    celularLimpio = cel;
  }

  try {
    const existente = await prisma.usuario.findFirst({
      where: { usuario: { equals: usuarioLimpio, mode: 'insensitive' } },
      select: { id: true }
    });
    if (existente) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese identificador.' });
    }

    const hash = await bcrypt.hash(contrasena, 10);
    const creado = await prisma.usuario.create({
      data: {
        usuario: usuarioLimpio,
        nombre: nombreLimpio,
        contrasena: hash,
        rol: rolFinal,
        correo: correoLimpio,
        celular: celularLimpio,
        activo: true
      },
      select: {
        id: true,
        usuario: true,
        nombre: true,
        rol: true,
        correo: true,
        celular: true,
        activo: true
      }
    });
    return res.status(201).json({ usuario: creado, mensaje: `Usuario ${creado.usuario} creado correctamente.` });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Ya existe un usuario con ese identificador.' });
    }
    console.error('Error al crear usuario:', error);
    return res.status(500).json({ error: 'No se pudo crear el usuario.' });
  }
});

router.put('/:id', async (req, res) => {
  const id = parsearIdEntero(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Identificador de usuario inválido.' });
  }

  const { nombre, rol, activo, contrasena, correo, celular } = req.body || {};

  try {
    const objetivo = await prisma.usuario.findUnique({ where: { id } });
    if (!objetivo) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    if (id === req.sesion.sub && activo === false) {
      return res.status(409).json({ error: 'No puede desactivar su propia cuenta en sesión.' });
    }

    const data = {};
    if (nombre !== undefined) {
      if (typeof nombre !== 'string' || nombre.trim().length < 3 || nombre.trim().length > 100 || /[<>]/.test(nombre) || !tieneLetrasReales(nombre, 2)) {
        return res.status(400).json({ error: 'Nombre inválido (3 a 100 caracteres, mínimo 2 letras).' });
      }
      data.nombre = nombre.trim();
    }

    if (rol !== undefined) {
      const rolNorm = typeof rol === 'string' ? rol.trim().toUpperCase() : '';
      if (!ROLES_GESTIONABLES.includes(rolNorm)) {
        return res.status(400).json({ error: 'Rol no permitido. Use RECEPCIONISTA o DUENO.' });
      }
      if (id === req.sesion.sub && rolNorm !== 'DUENO') {
        return res.status(409).json({ error: 'No puede degradar el rol de su propia cuenta en sesión.' });
      }
      if (objetivo.rol === 'CONDUCTOR') {
        return res.status(409).json({ error: 'No se puede cambiar el rol de una cuenta de Conductor desde personal.' });
      }
      data.rol = rolNorm;
    }

    if (activo !== undefined) {
      if (typeof activo !== 'boolean') {
        return res.status(400).json({ error: 'El estado activo debe ser verdadero o falso.' });
      }
      data.activo = activo;
    }

    if (correo !== undefined) {
      if (correo === null || String(correo).trim() === '') {
        data.correo = null;
      } else {
        const cand = String(correo).trim().toLowerCase();
        if (cand.length > 120 || !REGEX_CORREO.test(cand)) {
          return res.status(400).json({ error: 'Correo electrónico inválido.' });
        }
        data.correo = cand;
      }
    }

    if (celular !== undefined) {
      if (celular === null || String(celular).trim() === '') {
        data.celular = null;
      } else {
        const cel = String(celular).trim();
        if (!/^9\d{8}$/.test(cel)) {
          return res.status(400).json({ error: 'El celular debe tener 9 dígitos e iniciar con 9.' });
        }
        data.celular = cel;
      }
    }

    if (contrasena !== undefined && contrasena !== null && contrasena !== '') {
      if (typeof contrasena !== 'string' || contrasena.length < 6 || contrasena.length > 72 || contrasena.trim().length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener entre 6 y 72 caracteres válidos.' });
      }
      data.contrasena = await bcrypt.hash(contrasena, 10);
    }

    if (objetivo.rol === 'CONDUCTOR' && data.activo === false) {
      const [reservaVigente, vehiculosConductor] = await Promise.all([
        prisma.reserva.findFirst({
          where: { idUsuario: id, estado: 'VIGENTE', fechaLimite: { gte: new Date() } },
          select: { codigo: true }
        }),
        prisma.vehiculoConductor.findMany({
          where: { idUsuario: id },
          select: { placa: true }
        })
      ]);

      if (reservaVigente) {
        return res.status(409).json({
          error: `No se puede desactivar esta cuenta porque el conductor tiene una reserva vigente (${reservaVigente.codigo}). Espere a que se utilice, anule o venza.`
        });
      }

      const placasCond = vehiculosConductor.map((v) => v.placa);
      if (placasCond.length > 0) {
        const estadiaActiva = await prisma.estadia.findFirst({
          where: { placa: { in: placasCond }, horaSalida: null },
          select: { placa: true }
        });
        if (estadiaActiva) {
          return res.status(409).json({
            error: `No se puede desactivar esta cuenta porque el vehículo ${estadiaActiva.placa} se encuentra actualmente dentro de la cochera.`
          });
        }
      }
    }

    if (objetivo.rol === 'DUENO' && (data.activo === false || (data.rol && data.rol !== 'DUENO'))) {
      const otrosDuenosActivos = await prisma.usuario.count({
        where: { rol: 'DUENO', activo: true, id: { not: id } }
      });
      if (otrosDuenosActivos === 0) {
        return res.status(409).json({ error: 'Debe permanecer al menos un Dueño activo en el sistema.' });
      }
    }

    const actualizado = await prisma.usuario.update({
      where: { id },
      data,
      select: {
        id: true,
        usuario: true,
        nombre: true,
        rol: true,
        dni: true,
        celular: true,
        correo: true,
        activo: true
      }
    });

    const cambioRol = data.rol !== undefined && data.rol !== objetivo.rol;
    const debeRevocar = data.activo === false || cambioRol || data.contrasena !== undefined;
    if (debeRevocar) {
      revocarSesionesDeUsuario(actualizado.id);
    }

    const respuesta = { usuario: actualizado, mensaje: `Usuario ${actualizado.usuario} actualizado.` };
    if (debeRevocar && actualizado.id === req.sesion.sub && actualizado.activo !== false) {
      respuesta.token = firmarToken(actualizado);
    }

    return res.json(respuesta);
  } catch (error) {
    console.error('Error al actualizar usuario:', error);
    return res.status(500).json({ error: 'No se pudo actualizar el usuario.' });
  }
});

module.exports = router;
