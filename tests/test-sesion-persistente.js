const { assert, iniciarEntorno } = require('./historias/_helper');

(async () => {
  const secreto = 'test-sesion-persistente-cochera-2026-32c';
  const envA = await iniciarEntorno(3617, { env: { AUTH_SECRET: secreto } });
  let tokenCerrado = null;

  try {
    console.log('=== Sesión persistente: logout sobrevive al reinicio ===');
    const login = await envA.login('admin', '123456');
    tokenCerrado = login.Authorization;
    const rLogout = await envA.req('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: tokenCerrado }
    });
    assert.strictEqual(rLogout.status, 200);
  } finally {
    await envA.cerrar();
  }

  const envB = await iniciarEntorno(3618, { env: { AUTH_SECRET: secreto } });
  try {
    const rSesion = await envB.req('/api/auth/sesion', {
      headers: { Authorization: tokenCerrado }
    });
    assert.strictEqual(rSesion.status, 401, 'Un token cerrado no debe revivir tras reiniciar el servidor');

    const loginNuevo = await envB.login('admin', '123456');
    assert.ok(loginNuevo.Authorization, 'El login nuevo debe seguir funcionando');
    console.log('✅ [Sesión persistente] El logout se mantiene tras reiniciar el servidor');
  } finally {
    await envB.cerrar();
  }
})();
