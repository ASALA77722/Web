// Relance la suite complète un nombre borné de fois ; interruption immédiate en cas d'échec.
const {spawnSync} = require('node:child_process');
const raw = process.argv[2] || '3';
if (!/^[1-9]\d*$/.test(raw) || Number(raw) > 100) {
  console.error('Usage : npm run test:repeat -- <nombre de passages, de 1 à 100>');
  process.exit(2);
}
const rounds = Number(raw);
for (let i=1; i<=rounds; i++) {
  console.log(`\n=== Passage ${i}/${rounds} ===`);
  const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['test'], {stdio:'inherit'});
  if (result.error) { console.error(result.error.message); process.exit(1); }
  if (result.status !== 0) { console.error(`Échec au passage ${i}.`); process.exit(result.status || 1); }
}
console.log(`\n${rounds} passages complets réussis.`);
