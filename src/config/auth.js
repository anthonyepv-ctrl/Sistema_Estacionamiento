const crypto = require('crypto');
const prisma = require('./prisma');

// Secreto de firma. En producción se lee de AUTH_SECRET.
// Si falta, se usa un secreto aleatorio por proceso (nunca uno hardcodeado)
// y se emite una advertencia crítica para evitar sesiones forjables desde el repo.
const SECRETO = process.env.AUTH_SECRET || crypto.randomBytes(32).toString('hex');
const HORAS_VIGENCIA = Number(process.env.AUTH_TTL_HORAS) || 8;
const VIGENCIA_MS = HORAS_VIGENCIA * 60 * 60 * 1000;

if (!process.env.AUTH_SECRET) {
  const mensaje = process.env.NODE_ENV === 'production'
    ? '[auth] CRÍTICO: AUTH_SECRET no está definida en producción. Se usará un secreto aleatorio por proceso; las sesiones se invalidarán al reiniciar. Configure AUTH_SECRET en Render.'
    : '[auth] Aviso: AUTH_SECRET no está definida. Se usará un secreto aleatorio por proceso para desarrollo.';
  console.warn(mensaje);
}

const tokensRevocados = new Map();
const revocadoAntesDe = new Map();
let ultimoTickToken = 0;

function siguienteMarcaTemporal() {
  const ahora = Date.now();
  ultimoTickToken = ahora > ultimoTickToken ? ahora : ultimoTickToken + 1;
  return ultimoTickToken;
}

const limpiarRevocadosTimer = setInterval(() => {
  const ahora = Date.now();
  for (const [jti, exp] of tokensRevocados.entries()) {
    if (exp < ahora) tokensRevocados.delete(jti);
  }
}, 10 * 60 * 1000);
if (typeof limpiarRevocadosTimer.unref === 'function') {
  limpiarRevocadosTimer.unref();
}

function firmar(cuerpo) {
  return crypto.createHmac('sha256', SECRETO).update(cuerpo).digest('base64url');
}

/**
 * Emite un token de sesión firmado (HMAC-SHA256) con vigencia limitada.
 * @param {{ id: number, usuario: string, nombre: string, rol: string }} usuario
 */
function firmarToken(usuario) {
  const payload = {
    jti: crypto.randomUUID(),
    sub: usuario.id,
    usuario: usuario.usuario,
    nombre: usuario.nombre,
    rol: usuario.rol,
    ver: Number(usuario.tokenVersion) || 1,
    iat: siguienteMarcaTemporal(),
    exp: Date.now() + VIGENCIA_MS
  };

  const cuerpo = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${cuerpo}.${firmar(cuerpo)}`;
}

/**
 * Valida firma y vigencia. Devuelve el payload o null.
 */
function verificarToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;

  const partes = token.split('.');
  if (partes.length !== 2) return null;
  const [cuerpo, firma] = partes;
  if (!cuerpo || !firma) return null;

  const esperada = firmar(cuerpo);
  const recibida = Buffer.from(firma, 'utf8');
  const calculada = Buffer.from(esperada, 'utf8');

  if (recibida.length !== calculada.length) return null;
  if (!crypto.timingSafeEqual(recibida, calculada)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'));
  } catch (error) {
    return null;
  }

  if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
  if (payload.jti && tokensRevocados.has(payload.jti)) return null;
  if (payload.sub !== undefined && revocadoAntesDe.has(Number(payload.sub))) {
    const corte = revocadoAntesDe.get(Number(payload.sub));
    if (typeof payload.iat !== 'number' || payload.iat < corte) return null;
  }

  return payload;
}

function leerTokenDeCabecera(req) {
  const cabecera = req.headers.authorization || '';
  if (cabecera.startsWith('Bearer ')) {
    return cabecera.slice(7).trim() || null;
  }
  return null;
}

async function revocarToken(token) {
  const sesion = verificarToken(token);
  if (!sesion || !sesion.jti) return false;
  tokensRevocados.set(sesion.jti, sesion.exp);
  try {
    await prisma.tokenRevocado.upsert({
      where: { jti: sesion.jti },
      update: { expiraEn: new Date(sesion.exp) },
      create: { jti: sesion.jti, expiraEn: new Date(sesion.exp) }
    });
    prisma.tokenRevocado.deleteMany({ where: { expiraEn: { lt: new Date() } } }).catch(() => {});
  } catch (error) {
    console.error('Error al persistir revocación de token:', error);
  }
  return true;
}

async function revocarSesionesDeUsuario(idUsuario) {
  const id = Number(idUsuario);
  if (!Number.isInteger(id) || id <= 0) return false;
  const corte = siguienteMarcaTemporal();
  revocadoAntesDe.set(id, corte);
  try {
    await prisma.usuario.update({
      where: { id },
      data: { tokenRevocadoAntesDe: new Date(corte) }
    });
  } catch (error) {
    console.error('Error al persistir revocación de sesiones de usuario:', error);
  }
  return true;
}

/**
 * Middleware: exige un token válido y verifica en BD que el usuario siga activo.
 */
async function autenticar(req, res, next) {
  const sesion = verificarToken(leerTokenDeCabecera(req));
  const idUsuario = Number(sesion?.sub);

  if (!sesion || !Number.isInteger(idUsuario) || idUsuario <= 0) {
    return res.status(401).json({ error: 'Sesión no válida o expirada. Inicie sesión nuevamente.' });
  }

  try {
    const [usuarioActual, tokenRevocado] = await Promise.all([
      prisma.usuario.findUnique({
        where: { id: idUsuario },
        select: { id: true, usuario: true, nombre: true, rol: true, activo: true, dni: true, celular: true, correo: true, tokenVersion: true, tokenRevocadoAntesDe: true }
      }),
      sesion.jti
        ? prisma.tokenRevocado.findUnique({ where: { jti: String(sesion.jti) }, select: { jti: true } })
        : Promise.resolve(null)
    ]);

    if (!usuarioActual || usuarioActual.activo === false) {
      return res.status(401).json({ error: 'Sesión no válida o usuario deshabilitado. Inicie sesión nuevamente.' });
    }

    const versionToken = Number.isInteger(Number(sesion.ver)) ? Number(sesion.ver) : 1;
    const versionUsuario = Number(usuarioActual.tokenVersion) || 1;
    if (versionToken !== versionUsuario) {
      return res.status(401).json({ error: 'Sesión cerrada o revocada. Inicie sesión nuevamente.' });
    }

    if (tokenRevocado) {
      tokensRevocados.set(sesion.jti, sesion.exp);
      return res.status(401).json({ error: 'Sesión cerrada o revocada. Inicie sesión nuevamente.' });
    }

    if (usuarioActual.tokenRevocadoAntesDe) {
      const corteBd = usuarioActual.tokenRevocadoAntesDe.getTime();
      if (typeof sesion.iat !== 'number' || sesion.iat < corteBd) {
        revocadoAntesDe.set(idUsuario, corteBd);
        return res.status(401).json({ error: 'Sesión cerrada o revocada. Inicie sesión nuevamente.' });
      }
    }

    req.sesion = {
      ...sesion,
      usuario: usuarioActual.usuario,
      nombre: usuarioActual.nombre,
      rol: usuarioActual.rol,
      dni: usuarioActual.dni || null,
      celular: usuarioActual.celular || null,
      correo: usuarioActual.correo || null
    };
    return next();
  } catch (error) {
    console.error('Error al validar sesión en base de datos:', error);
    return res.status(500).json({ error: 'No se pudo validar la sesión actual.' });
  }
}

/**
 * Middleware: restringe el acceso a los roles indicados. Debe usarse después de `autenticar`.
 */
function autorizar(...roles) {
  return (req, res, next) => {
    if (!req.sesion) {
      return res.status(401).json({ error: 'Sesión no válida o expirada. Inicie sesión nuevamente.' });
    }

    if (roles.length > 0 && !roles.includes(req.sesion.rol)) {
      return res.status(403).json({ error: 'No tiene permisos para realizar esta operación.' });
    }

    return next();
  };
}

module.exports = {
  firmarToken,
  verificarToken,
  leerTokenDeCabecera,
  revocarToken,
  revocarSesionesDeUsuario,
  autenticar,
  autorizar,
  ROLES: { DUENO: 'DUENO', RECEPCIONISTA: 'RECEPCIONISTA', CONDUCTOR: 'CONDUCTOR' }
};
