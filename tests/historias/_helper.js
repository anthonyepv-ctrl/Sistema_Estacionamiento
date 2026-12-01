require('dotenv').config();
const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const prisma = require('../../src/config/prisma');
const { obtenerCapacidad, guardarCapacidad } = require('../../src/config/espacios');

function esperar(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function iniciarMockCulqi() {
  let chargeSeq = 0;
  let refundSeq = 0;
  let forceChargeFail = false;
  let forceRefundFail = false;

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      let body = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch (_) {}
      if (req.method === 'POST' && req.url === '/v2/charges') {
        if (forceChargeFail) {
          res.writeHead(402, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ user_message: 'Operación rechazada por la entidad emisora (simulado).' }));
        }
        chargeSeq += 1;
        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ id: `chr_hist_${Date.now()}_${chargeSeq}`, object: 'charge', amount: body.amount }));
      }
      if (req.method === 'POST' && req.url === '/v2/refunds') {
        if (forceRefundFail) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ user_message: 'Error simulado en pasarela Culqi' }));
        }
        refundSeq += 1;
        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ id: `ref_hist_${Date.now()}_${refundSeq}`, object: 'refund', charge_id: body.charge_id }));
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ user_message: 'Not found' }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        server,
        url: `http://127.0.0.1:${server.address().port}/v2`,
        getCharges: () => chargeSeq,
        getRefunds: () => refundSeq,
        setForceChargeFail: (val) => { forceChargeFail = Boolean(val); },
        setForceRefundFail: (val) => { forceRefundFail = Boolean(val); }
      });
    });
  });
}

async function iniciarEntorno(puerto, opciones = {}) {
  const baseUrl = `http://localhost:${puerto}`;
  const mock = opciones.conCulqi ? await iniciarMockCulqi() : null;
  const envExtra = {
    PORT: String(puerto),
    RATE_LIMIT_MAX_AUTH: String(opciones.rateLimitAuth || 200),
    ...(mock ? {
      PAYMENT_GATEWAY: 'culqi',
      CULQI_API_BASE: mock.url,
      CULQI_PUBLIC_KEY: 'pk_test_histmock123456',
      CULQI_SECRET_KEY: 'sk_test_histmock123456',
      PASARELA_ENCRYPTION_KEY: 'hist-test-aes256-secret-key-32c!'
    } : {}),
    ...(opciones.env || {})
  };

  const srv = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, ...envExtra },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const capOriginal = obtenerCapacidad();
  const configPasarelaOriginal = opciones.conCulqi
    ? await prisma.configuracionPasarela.findUnique({ where: { proveedor: 'culqi' } })
    : null;

  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${baseUrl}/api/publico/disponibilidad`);
      if (r.ok) {
        await esperar(500);
        break;
      }
    } catch (_) {}
    await esperar(250);
  }

  async function req(ruta, opts = {}) {
    const res = await fetch(`${baseUrl}${ruta}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(opts.headers || {})
      }
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : {}; } catch (_) { data = text; }
    return { status: res.status, data, headers: res.headers };
  }

  async function login(usuario, contrasena = '123456') {
    const r = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ usuario, contrasena })
    });
    assert.strictEqual(r.status, 200, `Login ${usuario} falló (${r.status}): ${JSON.stringify(r.data)}`);
    return { Authorization: `Bearer ${r.data.token}`, user: r.data };
  }

  async function abrirBrowser(fn) {
    const browser = await chromium.launch({ headless: true });
    try {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, timezoneId: 'America/Lima' });
      const page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      await fn(page, ctx);
      await ctx.close();
    } finally {
      await browser.close();
    }
  }

  const limpiar = {
    estadiaIds: [],
    pagoIds: [],
    reclamoCodigos: [],
    usuarios: []
  };

  async function cerrar() {
    try {
      const estadiaIdsValid = Array.from(new Set(limpiar.estadiaIds.filter(Number.isInteger)));
      if (estadiaIdsValid.length) {
        const rows = await prisma.estadia.findMany({ where: { id: { in: estadiaIdsValid } }, select: { idPago: true } });
        for (const row of rows) {
          if (row.idPago) limpiar.pagoIds.push(row.idPago);
        }
        await prisma.estadia.deleteMany({ where: { id: { in: estadiaIdsValid } } });
      }
      const pagoIdsValid = Array.from(new Set(limpiar.pagoIds.filter(Number.isInteger)));
      if (pagoIdsValid.length) {
        await prisma.pago.deleteMany({ where: { id: { in: pagoIdsValid } } });
      }
      if (limpiar.reclamoCodigos.length) {
        await prisma.reclamo.deleteMany({ where: { codigo: { in: limpiar.reclamoCodigos } } });
      }
      for (const uNombre of Array.from(new Set(limpiar.usuarios))) {
        const u = await prisma.usuario.findUnique({ where: { usuario: uNombre } });
        if (u) {
          const res = await prisma.reserva.findMany({ where: { idUsuario: u.id }, select: { id: true } });
          const rIds = res.map((x) => x.id);
          if (rIds.length) {
            await prisma.estadia.deleteMany({ where: { idReserva: { in: rIds } } });
            await prisma.reserva.deleteMany({ where: { id: { in: rIds } } });
          }
          await prisma.vehiculoConductor.deleteMany({ where: { idUsuario: u.id } });
          await prisma.usuario.delete({ where: { id: u.id } });
        }
      }
      await prisma.configuracionEspacios.upsert({
        where: { id: 1 },
        update: { capacidadAutos: capOriginal.capacidadAutos, capacidadMotos: capOriginal.capacidadMotos },
        create: { id: 1, capacidadAutos: capOriginal.capacidadAutos, capacidadMotos: capOriginal.capacidadMotos }
      });
      if (configPasarelaOriginal) {
        await prisma.configuracionPasarela.upsert({
          where: { proveedor: 'culqi' },
          update: {
            llavePublica: configPasarelaOriginal.llavePublica,
            llaveSecretaCifrada: configPasarelaOriginal.llaveSecretaCifrada,
            actualizadoPorId: configPasarelaOriginal.actualizadoPorId
          },
          create: {
            proveedor: configPasarelaOriginal.proveedor,
            llavePublica: configPasarelaOriginal.llavePublica,
            llaveSecretaCifrada: configPasarelaOriginal.llaveSecretaCifrada,
            actualizadoPorId: configPasarelaOriginal.actualizadoPorId
          }
        });
      }
      guardarCapacidad(capOriginal);
    } catch (e) {
      console.error('Aviso limpiando historia:', e.message);
    }
    srv.kill();
    if (mock) mock.server.close();
    await prisma.$disconnect();
  }

  return { baseUrl, req, login, abrirBrowser, mock, limpiar, capOriginal, guardarCapacidad, prisma, cerrar, esperar };
}

module.exports = { assert, iniciarEntorno, prisma, esperar };
