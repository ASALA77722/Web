// Format v1 fixe : entête authentifié, sel 16 octets, nonce 12 octets et tag GCM final 16 octets.
const crypto=require('node:crypto');
const MAGIC=Buffer.from('PPBACK1\n','ascii'), HEADER_SIZE=36, TAG_SIZE=16;
function headerFor(salt,nonce){return Buffer.concat([MAGIC,salt,nonce]);}
function parseHeader(buffer){if(buffer.length!==HEADER_SIZE || !buffer.subarray(0,8).equals(MAGIC))throw new Error('Format de sauvegarde inconnu.');return {salt:buffer.subarray(8,24),nonce:buffer.subarray(24,36)};}
function passphrase(){const value=process.env.BACKUP_PASSPHRASE;if(typeof value!=='string'||value.length<16)throw new Error('BACKUP_PASSPHRASE doit contenir au moins 16 caractères et rester secrète.');return value;}
function keyFor(secret,salt){return crypto.scryptSync(secret,salt,32,{N:32768,r:8,p:1,maxmem:64*1024*1024});}
module.exports={HEADER_SIZE,TAG_SIZE,headerFor,parseHeader,passphrase,keyFor};
