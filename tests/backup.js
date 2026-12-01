const {DatabaseSync}=require('node:sqlite');const {mkdtempSync,rmSync,readFileSync,statSync}=require('node:fs');
const {join}=require('node:path');const {tmpdir}=require('node:os');const {spawnSync}=require('node:child_process');const assert=require('node:assert/strict');
const dir=mkdtempSync(join(tmpdir(),'platform-backup-'));
try {
  const source=join(dir,'live.db'),target=join(dir,'backup.db');
  const db=new DatabaseSync(source);db.exec("PRAGMA journal_mode=WAL; CREATE TABLE data (value TEXT); INSERT INTO data VALUES ('sauvegardé');");
  const run=()=>spawnSync(process.execPath,['scripts/backup.js',target],{env:{...process.env,DB_PATH:source}});
  let r=run();assert.equal(r.status,0,r.stderr.toString());assert.equal(statSync(target).mode & 0o777,0o600);
  const saved=new DatabaseSync(target,{readOnly:true});assert.equal(saved.prepare('SELECT value FROM data').get().value,'sauvegardé');saved.close();
  const before=readFileSync(target);r=run();assert.notEqual(r.status,0);assert.deepEqual(readFileSync(target),before);
  db.close();console.log('OK : sauvegarde SQLite WAL cohérente, permissions et refus d’écrasement.');
} finally {rmSync(dir,{recursive:true,force:true});}
