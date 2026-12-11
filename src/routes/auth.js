const express = require('express');
const bcrypt = require('bcryptjs');

const prisma = require('../config/prisma');
const { firmarToken, autenticar, leerTokenDeCabecera, revocarToken, revocarSesionesDeUsuario } = require('../config/auth');
const { esDocumentoIdentidadConductorValido, esCelularValido, esCorreoValido, tieneLetrasReales } = require('../utils/validaciones');

const router = express.Router();

router.post('/registro-conductor', async (req, res) => {
  const { nombre, dni, celular, correo, usuario, contrasena, aceptoTerminos } = req.body || {};

  if (
    typeof nombre !== 'string'
    || typeof usuario !== 'string'
    || typeof contrasena !== 'string'
    || (typeof dni !== 'string' && typeof dni !== 'number')
    || (typeof celular !== 'string' && typeof celular !== 'number')
  ) {
    return res.status(400).json({ error: 'Complete todos los campos requeridos con formato válido.' });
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

  const nombreLimpio = nombre.trim();
  const dniLimpio = String(dni).trim().toUpperCase();
  const celularLimpio = String(celular).trim();
  const usuarioLimpio = usuario.trim();
  const clave = contrasena;

  if (nombreLimpio.length < 3 || nombreLimpio.length > 100 || /[<>]/.test(nombreLimpio) || !tieneLetrasReales(nombreLimpio, 2)) {
    return res.status(400).json({ error: 'Ingrese su nombre completo (3 a 100 caracteres, mínimo 2 letras y sin símbolos < ni >).' });
  }
  if (!esDocumentoIdentidadConductorValido(dniLimpio)) {
    return res.status(400).json({ error: 'Ingrese un documento de identidad válido (DNI de 8 dígitos, CE o Pasaporte).' });
  }
  if (!esCelularValido(celularLimpio)) {
    return res.status(400).json({ error: 'Ingrese un celular peruano válido de 9 dígitos (inicia con 9, sin repeticiones falsas).' });
  }
  if (!/^[a-zA-ZñÑ0-9._-]{4,50}$/.test(usuarioLimpio)) {
    return res.status(400).json({ error: 'El usuario debe tener entre 4 y 50 caracteres alfanuméricos.' });
  }
  if (clave.length < 6 || clave.length > 72 || clave.trim().length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener entre 6 y 72 caracteres válidos.' });
  }
  if (aceptoTerminos !== true) {
    return res.status(400).json({ error: 'Debe aceptar los Términos de Uso y la Política de Privacidad.' });
  }

  try {
    const filtrosUnicos = [
      { usuario: { equals: usuarioLimpio, mode: 'insensitive' } },
      { dni: dniLimpio }
    ];
    if (correoLimpio) {
      filtrosUnicos.push({ correo: { equals: correoLimpio, mode: 'insensitive' } });
    }
    const existente = await prisma.usuario.findFirst({
      where: { OR: filtrosUnicos },
      select: { usuario: true, dni: true, correo: true }
    });

    if (existente) {
      let campo = 'usuario';
      if (existente.dni === dniLimpio) campo = 'DNI';
      else if (correoLimpio && existente.correo && existente.correo.toLowerCase() === correoLimpio) campo = 'correo electrónico';
      return res.status(409).json({ error: `Ya existe una cuenta registrada con ese ${campo}.` });
    }

    const hash = await bcrypt.hash(clave, 10);
    const creado = await prisma.usuario.create({
      data: {
        usuario: usuarioLimpio,
        nombre: nombreLimpio,
        contrasena: hash,
        rol: 'CONDUCTOR',
        dni: dniLimpio,
        celular: celularLimpio,
        correo: correoLimpio,
        aceptoTerminosEn: new Date()
      }
    });

    return res.status(201).json({
      usuario: creado.usuario,
      nombre: creado.nombre,
      rol: creado.rol,
      dni: creado.dni,
      correo: creado.correo,
      token: firmarToken(creado),
      expiraEnHoras: Number(process.env.AUTH_TTL_HORAS) || 8
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'El usuario o DNI ya se encuentra registrado.' });
    }
    console.error('Error al registrar conductor:', error);
    return res.status(500).json({ error: 'No se pudo completar el registro de conductor.' });
  }
});

router.post('/login', async (req, res) => {
  const { usuario, contrasena } = req.body || {};

  if (typeof usuario !== 'string' || typeof contrasena !== 'string' || !usuario.trim() || !contrasena) {
    return res.status(400).json({ error: 'Ingrese usuario y contraseña.' });
  }

  if (contrasena.length > 72) {
    return res.status(400).json({ error: 'La contraseña excede la longitud máxima permitida.' });
  }

  try {
    const encontrado = await prisma.usuario.findUnique({
      where: { usuario: usuario.trim() }
    });

    if (!encontrado) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    }

    const esValida = await bcrypt.compare(contrasena, encontrado.contrasena);

    if (!esValida) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    }

    if (encontrado.activo === false) {
      return res.status(403).json({ error: 'Su cuenta se encuentra desactivada. Contacte al administrador.' });
    }

    return res.json({
      usuario: encontrado.usuario,
      nombre: encontrado.nombre,
      rol: encontrado.rol,
      dni: encontrado.dni || null,
      celular: encontrado.celular || null,
      correo: encontrado.correo || null,
      dni: encontrado.dni,
      token: firmarToken(encontrado),
      expiraEnHoras: Number(process.env.AUTH_TTL_HORAS) || 8
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo iniciar sesión.' });
  }
});

router.post('/logout', autenticar, async (req, res) => {
  const token = leerTokenDeCabecera(req);
  if (token) await revocarToken(token);

  try {
    await prisma.usuario.update({
      where: { id: req.sesion.sub },
      data: { tokenVersion: { increment: 1 } }
    });
  } catch (error) {
    if (error.code !== 'P2025') {
      console.error('Error al persistir el cierre de sesión:', error);
    }
  }
  return res.json({ mensaje: 'Sesión cerrada correctamente.' });
});

router.put('/cambiar-contrasena', autenticar, async (req, res) => {
  const { contrasenaActual, contrasenaNueva } = req.body || {};
  if (typeof contrasenaActual !== 'string' || typeof contrasenaNueva !== 'string') {
    return res.status(400).json({ error: 'Ingrese la contraseña actual y la nueva.' });
  }
  if (contrasenaNueva.length < 6 || contrasenaNueva.length > 72 || /\s/.test(contrasenaNueva)) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener entre 6 y 72 caracteres sin espacios.' });
  }

  try {
    const usuario = await prisma.usuario.findUnique({ where: { id: req.sesion.sub } });
    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const coincide = await bcrypt.compare(contrasenaActual, usuario.contrasena);
    if (!coincide) {
      return res.status(400).json({ error: 'La contraseña actual no es correcta.' });
    }
    if (contrasenaActual === contrasenaNueva) {
      return res.status(400).json({ error: 'La nueva contraseña debe ser distinta a la actual.' });
    }
    const hash = await bcrypt.hash(contrasenaNueva, 10);
    const actualizado = await prisma.usuario.update({
      where: { id: usuario.id },
      data: {
        contrasena: hash,
        tokenVersion: { increment: 1 }
      }
    });
    await revocarSesionesDeUsuario(usuario.id);
    const token = firmarToken(actualizado);
    return res.json({ mensaje: 'Contraseña actualizada correctamente.', token });
  } catch (error) {
    console.error('Error al cambiar contraseña:', error);
    return res.status(500).json({ error: 'No se pudo actualizar la contraseña.' });
  }
});

/**
 * Devuelve la sesión asociada al token enviado. Sirve al frontend para restaurar
 * el estado tras una recarga sin volver a pedir credenciales.
 */
router.get('/sesion', autenticar, (req, res) => {
  return res.json({
    usuario: req.sesion.usuario,
    nombre: req.sesion.nombre,
    rol: req.sesion.rol,
    dni: req.sesion.dni || null,
    celular: req.sesion.celular || null,
    correo: req.sesion.correo || null,
    expiraEn: new Date(req.sesion.exp).toISOString()
  });
});

module.exports = router;
