// Restaure vers un NOUVEAU chemin seulement, après authentification et contrôle SQLite.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {pipeline}=require('node:stream/promises');
const {DatabaseSync}=require('node:sqlite');
const {HEADER_SIZE,TAG_SIZE,parseHeader,passphrase,keyFor}=require('./encrypted-format');
(async()=>{
  const sourceArg=process.argv[2],targetArg=process.argv[3];
  if(!sourceArg||!targetArg||process.argv.length!==4)throw new Error('Usage : BACKUP_PASSPHRASE=… npm run restore:encrypted -- sauvegarde.enc /chemin/nouvelle-base.db');
  const secret=passphrase(),source=path.resolve(sourceArg),target=path.resolve(targetArg);
  if(source===target)throw new Error('La destination doit être différente de la sauvegarde.');
  try{fs.lstatSync(target);throw new Error('La destination existe déjà : aucun fichier ne sera écrasé.');}catch(e){if(e.code!=='ENOENT')throw e;}
  let fd,tempDir,db;
  try{
    fd=fs.openSync(source,'r');const size=fs.fstatSync(fd).size;
    if(size<HEADER_SIZE+TAG_SIZE+100)throw new Error('Sauvegarde tronquée ou invalide.');
    const header=Buffer.alloc(HEADER_SIZE),tag=Buffer.alloc(TAG_SIZE);
    if(fs.readSync(fd,header,0,HEADER_SIZE,0)!==HEADER_SIZE || fs.readSync(fd,tag,0,TAG_SIZE,size-TAG_SIZE)!==TAG_SIZE)throw new Error('Sauvegarde tronquée.');
    const {salt,nonce}=parseHeader(header),key=keyFor(secret,salt),decipher=crypto.createDecipheriv('aes-256-gcm',key,nonce);key.fill(0);decipher.setAAD(header);decipher.setAuthTag(tag);
    // Temporaire privé sur le même système de fichiers que la destination.
    tempDir=fs.mkdtempSync(path.join(path.dirname(target),'.plateforme-restore-'));const temp=path.join(tempDir,'restore.db');
    await pipeline(fs.createReadStream(source,{fd,autoClose:false,start:HEADER_SIZE,end:size-TAG_SIZE-1}),decipher,fs.createWriteStream(temp,{flags:'wx',mode:0o600}));
    fs.closeSync(fd);fd=undefined;
    db=new DatabaseSync(temp,{readOnly:true});const integrity=db.prepare('PRAGMA integrity_check').all();db.close();db=null;
    if(integrity.length!==1 || integrity[0].integrity_check!=='ok')throw new Error('Contrôle d’intégrité SQLite échoué.');
    // Synchroniser le fichier avant de rendre la copie visible à son chemin final.
    const syncFd=fs.openSync(temp,'r');try{fs.fsyncSync(syncFd)}finally{fs.closeSync(syncFd)}
    // link crée la destination atomiquement, sans jamais remplacer un fichier existant.
    fs.linkSync(temp,target);fs.unlinkSync(temp);
    console.log('Base restaurée et vérifiée : '+target);
  }catch(err){if(db)db.close();if(fd!==undefined)try{fs.closeSync(fd)}catch{};throw err;}
  finally{if(tempDir)fs.rmSync(tempDir,{recursive:true,force:true});}
})().catch(err=>{console.error('Restauration impossible : '+err.message);process.exitCode=1});
