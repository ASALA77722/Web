// Sauvegarde cohérente SQLite même en mode WAL. Le fichier cible ne sera jamais écrasé.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync, backup } = require('node:sqlite');
(async () => {
  const source = path.resolve(process.env.DB_PATH || path.join(__dirname,'..','data.db'));
  const targetArg = process.argv[2];
  if (!targetArg || process.env.DB_PATH === ':memory:') throw new Error('Usage : DB_PATH=/chemin/base.db npm run backup -- /chemin/nouvelle-sauvegarde.db');
  const target = path.resolve(targetArg);
  if (target === source || !fs.existsSync(source) || !fs.statSync(source).isFile()) throw new Error('Base source invalide ou identique à la destination.');
  // wx évite l'écrasement et les liens symboliques existants ; 0600 protège le fichier créé.
  const fd = fs.openSync(target,'wx',0o600); fs.closeSync(fd);
  let db;
  try {
    db = new DatabaseSync(source,{readOnly:true});
    await backup(db,target);
    db.close(); db = null;
    console.log('Sauvegarde SQLite créée : ' + target);
  } catch (err) { if (db) db.close(); fs.unlinkSync(target); throw err; }
})().catch(err => { console.error('Sauvegarde impossible : ' + err.message); process.exitCode=1; });
