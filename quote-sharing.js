// Partage de devis : jeton aléatoire, condensat en base et instantané immuable.
const crypto = require('node:crypto');
const {db} = require('./db');
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const validToken = token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
function failure(status, message) { const err = new Error(message); err.status=status; return err; }
function create(quoteId, userId) {
  const now=new Date(), instant=now.toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    const quote=db.prepare('SELECT * FROM quotes WHERE id=? AND user_id=?').get(quoteId,userId);
    if (!quote || !quote.details_json) throw failure(404,'Devis détaillé introuvable.');
    if (quote.status!=='brouillon') throw failure(409,'Seul un brouillon peut être partagé. Dupliquez le devis si nécessaire.');
    const details=JSON.parse(quote.details_json), limit=new Date(details.valid_until+'T23:59:59.999Z');
    if (!Number.isFinite(limit.getTime()) || limit <= now) throw failure(409,'Ce devis a expiré : modifiez sa date de validité avant partage.');
    db.prepare("UPDATE quote_shares SET revoked_at=? WHERE quote_id=? AND revoked_at='' AND expires_at<=?").run(instant,quote.id,instant);
    if (db.prepare("SELECT id FROM quote_shares WHERE quote_id=? AND revoked_at=''").get(quote.id)) throw failure(409,'Un lien est déjà actif. Révoquez-le avant d’en créer un nouveau.');
    const token=crypto.randomBytes(32).toString('hex');
    const expires=new Date(Math.min(limit.getTime(), now.getTime()+30*24*60*60*1000)).toISOString();
    const snapshot=JSON.stringify({number:quote.number,details});
    db.prepare('INSERT INTO quote_shares (quote_id,user_id,token_hash,snapshot,created_at,expires_at) VALUES (?,?,?,?,?,?)').run(quote.id,userId,hash(token),snapshot,instant,expires);
    db.exec('COMMIT');return {token,expires};
  } catch(e) { db.exec('ROLLBACK');throw e; }
}
function get(token) {
  if (!validToken(token)) return null;
  const row=db.prepare("SELECT * FROM quote_shares WHERE token_hash=? AND revoked_at='' AND expires_at>?").get(hash(token),new Date().toISOString());
  if (!row) return null;
  try { return {...row, document:JSON.parse(row.snapshot)}; } catch { return null; }
}
function respond(token, name, confirmation) {
  if (!validToken(token)) throw failure(404,'Lien indisponible ou expiré.');
  if (typeof name!=='string' || !name.trim() || name.length>160 || confirmation!=='oui') throw failure(400,'Indiquez votre nom et confirmez votre accord.');
  const now=new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=db.prepare("SELECT * FROM quote_shares WHERE token_hash=? AND revoked_at='' AND expires_at>?").get(hash(token),now);
    if (!row) throw failure(404,'Lien indisponible ou expiré.');
    if (row.responded_at) throw failure(409,'Une réponse a déjà été enregistrée pour ce lien.');
    const result=db.prepare("UPDATE quote_shares SET response_name=?,responded_at=? WHERE id=? AND revoked_at='' AND responded_at='' AND expires_at>?").run(name.trim(),now,row.id,now);
    if (!result.changes) throw failure(409,'Ce lien ne permet plus de répondre.');
    const updated=db.prepare("UPDATE quotes SET status='accepté' WHERE id=? AND user_id=? AND status IN ('brouillon','envoyé','accepté')").run(row.quote_id,row.user_id);
    if (!updated.changes) throw failure(409,'Ce devis ne permet plus de répondre.');
    db.exec('COMMIT');
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
function revoke(quoteId, userId, shareId) {
  const result=db.prepare("UPDATE quote_shares SET revoked_at=? WHERE id=? AND quote_id=? AND user_id=? AND revoked_at=''").run(new Date().toISOString(),shareId,quoteId,userId);
  if (!result.changes) throw failure(404,'Lien introuvable ou déjà révoqué.');
}
function list(quoteId,userId) {
  return db.prepare('SELECT id,created_at,expires_at,revoked_at,response_name,responded_at FROM quote_shares WHERE quote_id=? AND user_id=? ORDER BY id DESC').all(quoteId,userId);
}
module.exports={create,get,respond,revoke,list};
