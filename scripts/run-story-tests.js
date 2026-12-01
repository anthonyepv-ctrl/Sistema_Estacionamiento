const { spawnSync } = require('child_process');
const path = require('path');

const HISTORIAS = [
  'UPAO-1', 'UPAO-2', 'UPAO-3', 'UPAO-4', 'UPAO-5',
  'UPAO-16', 'UPAO-6', 'UPAO-7', 'UPAO-11', 'UPAO-17',
  'UPAO-9', 'UPAO-18', 'UPAO-19', 'UPAO-20',
  'UPAO-21', 'UPAO-22', 'UPAO-8', 'UPAO-23'
];

const resultados = [];
const tInicio = Date.now();

console.log('========================================================================');
console.log(' EJECUCIÓN POR HISTORIA DE USUARIO (18/18 — UPAO-1 a UPAO-23)');
console.log('========================================================================\n');

for (const codigo of HISTORIAS) {
  const archivo = path.join(process.cwd(), 'tests', 'historias', `${codigo}.test.js`);
  const t0 = Date.now();
  console.log(`\n▶ [${resultados.length + 1}/${HISTORIAS.length}] ${codigo}`);
  const proc = spawnSync(process.execPath, [archivo], { stdio: 'inherit', env: process.env });
  const ok = proc.status === 0;
  resultados.push({ codigo, ok, duracionMs: Date.now() - t0 });
}

const aprobadas = resultados.filter((r) => r.ok).length;
console.log('\n========================================================================');
console.log(' RESUMEN POR HISTORIA DE USUARIO');
console.log('========================================================================');
for (const r of resultados) {
  console.log(`${r.ok ? '✅ PASS' : '❌ FAIL'} | ${(r.duracionMs / 1000).toFixed(1).padStart(5)}s | ${r.codigo} (npm run test:${r.codigo})`);
}
console.log('------------------------------------------------------------------------');
console.log(`TOTAL: ${aprobadas}/${resultados.length} historias aprobadas en ${((Date.now() - tInicio) / 1000).toFixed(1)}s`);
console.log('========================================================================\n');

process.exit(aprobadas === resultados.length ? 0 : 1);
