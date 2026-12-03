// Stripe Checkout EXPÉRIMENTAL : clés de test uniquement, aucun paiement réel.
const Stripe = require('stripe');
const crypto = require('crypto');
const {db} = require('./db');
function config(env=process.env) {
  if (env.STRIPE_TEST_ENABLED !== 'true' || !/^sk_test_[a-zA-Z0-9]+$/.test(env.STRIPE_SECRET_KEY || '') || !/^whsec_[a-zA-Z0-9]+$/.test(env.STRIPE_WEBHOOK_SECRET || '')) return null;
  let base; try { base=new URL(env.BASE_URL); } catch { return null; }
  if (!['https:','http:'].includes(base.protocol) || base.username || base.password || base.pathname !== '/' || base.search || base.hash || (env.NODE_ENV !== 'test' && base.protocol !== 'https:')) return null;
  // Un serveur Stripe factice peut être utilisé uniquement dans les tests locaux.
  let mock;
  if (env.NODE_ENV === 'test' && env.STRIPE_MOCK_PORT && /^\d+$/.test(env.STRIPE_MOCK_PORT) && +env.STRIPE_MOCK_PORT > 0 && +env.STRIPE_MOCK_PORT <= 65535) mock={host:'127.0.0.1',port:+env.STRIPE_MOCK_PORT,protocol:'http'};
  return {key:env.STRIPE_SECRET_KEY, secret:env.STRIPE_WEBHOOK_SECRET, base:base.origin, mock};
}
function isConfigured() { return !!config(); }
function stripe(c) { return new Stripe(c.key,{maxNetworkRetries:0,timeout:10000,...c.mock}); }
function parseAmount(value) {
  if (typeof value !== 'string' || !/^\d{1,6}(?:[.,]\d{1,2})?$/.test(value)) return null;
  const [euro,cent=''] = value.replace(',','.').split('.'); const amount = Number(euro)*100 + Number(cent.padEnd(2,'0'));
  return amount > 0 && amount <= 100000000 ? amount : null;
}
function validUrl(url) {
  try { const u=new URL(url); return u.protocol === 'https:' && u.hostname === 'checkout.stripe.com' && !u.port && !u.username && !u.password && u.pathname.startsWith('/c/pay/'); } catch { return false; }
}
async function checkout(offer) {
  const c=config(); if (!c) throw new Error('Paiement test non configuré.');
  let session=db.prepare('SELECT * FROM test_payment_sessions WHERE offer_id = ?').get(offer.id);
  if (session?.status === 'payé') throw new Error('Ce paiement test est déjà terminé.');
  if (session?.status === 'ouvert' && validUrl(session.checkout_url)) return session.checkout_url;
  if (!session) {
    const key='site_test_'+offer.id+'_'+crypto.randomBytes(16).toString('hex');
    db.prepare('INSERT OR IGNORE INTO test_payment_sessions (offer_id, request_key) VALUES (?,?)').run(offer.id,key);
    session=db.prepare('SELECT * FROM test_payment_sessions WHERE offer_id = ?').get(offer.id);
  }
  // Une nouvelle tentative réutilise toujours la même clé : pas de seconde session en cas de timeout.
  const result=await stripe(c).checkout.sessions.create({
    mode:'payment', client_reference_id:String(offer.id),
    line_items:[{quantity:1,price_data:{currency:'eur',unit_amount:offer.amount_cents,product_data:{name:'Prestation de site — TEST UNIQUEMENT'}}}],
    metadata:{offer_id:String(offer.id), user_id:String(offer.user_id)},
    success_url:c.base+'/app/projets/'+offer.project_id+'/offre-test?retour=1',
    cancel_url:c.base+'/app/projets/'+offer.project_id+'/offre-test?annule=1'
  },{idempotencyKey:session.request_key});
  if (!/^cs_test_[a-zA-Z0-9]+$/.test(result.id || '') || result.livemode !== false || result.mode !== 'payment' || result.currency !== 'eur' || result.amount_total !== offer.amount_cents || !validUrl(result.url)) throw new Error('Session de test Stripe invalide.');
  db.prepare("UPDATE test_payment_sessions SET stripe_id=?,checkout_url=?,status='ouvert' WHERE offer_id=? AND status='création'").run(result.id,result.url,offer.id);
  const saved=db.prepare('SELECT * FROM test_payment_sessions WHERE offer_id = ?').get(offer.id);
  if (saved.stripe_id !== result.id || saved.status !== 'ouvert') throw new Error('Session de test non disponible.');
  return saved.checkout_url;
}
function webhook(raw, signature) {
  const c=config(); if (!c) return {status:503, message:'Paiement test non configuré.'};
  let event;
  try { event=stripe(c).webhooks.constructEvent(raw,signature,c.secret); }
  catch { return {status:400,message:'Signature invalide.'}; }
  if (!event || event.livemode !== false || typeof event.id !== 'string') return {status:400,message:'Événement invalide.'};
  if (!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)) return {status:200,message:'Ignoré.'};
  const s=event.data && event.data.object;
  if (!s || s.livemode !== false || s.mode !== 'payment' || s.currency !== 'eur' || !s.metadata || !/^\d+$/.test(s.metadata.offer_id || '') || !/^\d+$/.test(s.metadata.user_id || '')) return {status:400,message:'Session invalide.'};
  // Les moyens de paiement différés peuvent d'abord être non payés : ne rien activer.
  if (s.payment_status === 'unpaid') return {status:200,message:'En attente de paiement test.'};
  if (s.payment_status !== 'paid') return {status:400,message:'Statut de paiement invalide.'};
  db.exec('BEGIN IMMEDIATE');
  try {
    if (db.prepare('SELECT event_id FROM test_payment_events WHERE event_id = ?').get(event.id)) { db.exec('COMMIT'); return {status:200,message:'Déjà traité.'}; }
    const row=db.prepare('SELECT o.*,p.stripe_id,p.status AS session_status FROM test_payment_offers o JOIN test_payment_sessions p ON p.offer_id=o.id WHERE o.id = ?').get(s.metadata.offer_id);
    // Le webhook peut arriver avant l'enregistrement local de la session ; Stripe doit réessayer.
    if (!row || !row.stripe_id) { db.exec('ROLLBACK'); return {status:409,message:'Session pas encore enregistrée.'}; }
    if (row.stripe_id !== s.id || String(row.user_id) !== s.metadata.user_id || String(row.id) !== String(s.client_reference_id) || row.amount_cents !== s.amount_total || !['offerte','payée (test)'].includes(row.status)) { db.exec('ROLLBACK'); return {status:400,message:'Données de paiement incohérentes.'}; }
    db.prepare("UPDATE test_payment_offers SET status='payée (test)' WHERE id=?").run(row.id);
    db.prepare("UPDATE test_payment_sessions SET status='payé' WHERE offer_id=?").run(row.id);
    db.prepare('INSERT INTO test_payment_events (event_id,offer_id) VALUES (?,?)').run(event.id,row.id);
    db.exec('COMMIT'); return {status:200,message:'Paiement test confirmé.'};
  } catch(err) { db.exec('ROLLBACK'); throw err; }
}
module.exports={isConfigured,parseAmount,checkout,webhook};
