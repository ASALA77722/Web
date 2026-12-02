// Sauvegarde chiffrée SQLite WAL, vers un NOUVEAU fichier. Aucun secret en argument.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {pipeline} = require('node:stream/promises');
const {DatabaseSync, backup} = require('node:sqlite');
const {headerFor, keyFor, passphrase} = require('./encrypted-format');

(async () => {
  const input=process.env.DB_PATH, targetArg=process.argv[2];
  if (!input || input === ':memory:' || !targetArg || process.argv.length !== 3) throw new Error('Usage : DB_PATH=/chemin/base.db BACKUP_PASSPHRASE=… npm run backup:encrypted -- /chemin/nouvelle-sauvegarde.enc');
  const secret=passphrase(), source=path.resolve(input), target=path.resolve(targetArg);
  if (source===target || !fs.existsSync(source) || !fs.statSync(source).isFile()) throw new Error('Base source invalide ou identique à la destination.');
  const tempDir=fs.mkdtempSync(path.join(os.tmpdir(),'plateforme-backup-'));
  const temp=path.join(tempDir,'snapshot.db'); let db, fd, created=false;
  try {
    // Le répertoire temporaire est privé. La copie cohérente est supprimée après chiffrement.
    fs.closeSync(fs.openSync(temp,'wx',0o600));
    db=new DatabaseSync(source,{readOnly:true});await backup(db,temp);db.close();db=null;
    const salt=crypto.randomBytes(16), nonce=crypto.randomBytes(12), header=headerFor(salt,nonce);
    const key=keyFor(secret,salt), cipher=crypto.createCipheriv('aes-256-gcm',key,nonce);key.fill(0);cipher.setAAD(header);
    fd=fs.openSync(target,'wx',0o600);created=true;fs.writeFileSync(fd,header);
    await pipeline(fs.createReadStream(temp),cipher,fs.createWriteStream(target,{fd,autoClose:false}));
    fs.writeFileSync(fd,cipher.getAuthTag());fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
    console.log('Sauvegarde chiffrée créée : '+target);
  } catch(err) {
    if(db)db.close();if(fd!==undefined)try{fs.closeSync(fd)}catch{};if(created)try{fs.unlinkSync(target)}catch{};
    throw err;
  } finally { fs.rmSync(tempDir,{recursive:true,force:true}); }
})().catch(err=>{console.error('Sauvegarde chiffrée impossible : '+err.message);process.exitCode=1});
