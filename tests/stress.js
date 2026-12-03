// Tests reproductibles sur une base temporaire : isolation, valeurs limites et requêtes simultanées.
const {spawn} = require('node:child_process');
const {mkdtempSync,rmSync} = require('node:fs');
const {DatabaseSync} = require('node:sqlite');
const {tmpdir} = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const {estimate} = require('../project-passport');

// Seed fixe : reproductible et indépendant de tout fournisseur.
let seed = 123456789;
const rnd = n => {seed=(Math.imul(seed,1664525)+1013904223)>>>0; return Math.floor(seed/4294967296*n);};
for (let i=0;i<2000;i++) {
  const pages=Array.from({length:rnd(20)},(_,j)=>`page${j}`);
  const features=['Boutique','Paiement en ligne','Réservation','Espace client','Multilingue','Chat'].filter(()=>rnd(2));
  const p={site_type:['Site vitrine','Site professionnel','Site e-commerce','Site sur mesure'][rnd(4)],pages:JSON.stringify(pages),features:JSON.stringify(features)};
  const e=estimate(p,{site_essentiel:'100',site_pro:'200',site_ecommerce:'400',site_premium:'300',page_supplementaire:'10'});
  assert.ok(Number.isFinite(e.total) && e.total>=0);
  assert.equal(e.total,Math.round(e.items.reduce((sum,x)=>sum+x.total,0)*100)/100);
  const extra=estimate({...p,pages:JSON.stringify([...pages,'encore'])},{site_essentiel:'100',site_pro:'200',site_ecommerce:'400',site_premium:'300',page_supplementaire:'10'});
  assert.ok(extra.total>=e.total);
}
(async()=>{
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
  const dir=mkdtempSync(path.join(tmpdir(),'platform-stress-'));const base=`http://127.0.0.1:${port}`;
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',PORT:String(port),BASE_URL:base,DB_PATH:path.join(dir,'data.db'),SESSION_SECRET:'stress-test-secret',ADMIN_EMAIL:'admin@stress.test',ADMIN_PASSWORD:'AdminTest123!',EMAIL_ENABLED:'false',STRIPE_TEST_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
  let stderr='';server.stderr.on('data',d=>stderr+=d);let sql, server2;
  try {
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Serveur non démarré')),10000);server.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(timer);resolve()}});server.once('exit',()=>reject(Error('Serveur arrêté : '+stderr)));});
    const probe2=net.createServer();await new Promise(r=>probe2.listen(0,'127.0.0.1',r));const port2=probe2.address().port;await new Promise(r=>probe2.close(r));
    const base2=`http://127.0.0.1:${port2}`;
    server2=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',PORT:String(port2),BASE_URL:base2,DB_PATH:path.join(dir,'data.db'),SESSION_SECRET:'stress-test-secret',ADMIN_EMAIL:'',ADMIN_PASSWORD:'',EMAIL_ENABLED:'false',STRIPE_TEST_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
    server2.stderr.on('data',d=>stderr+=d);
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Second serveur non démarré')),10000);server2.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(timer);resolve()}});server2.once('exit',()=>reject(Error('Second serveur arrêté : '+stderr)));});
    const client=()=>({cookie:'',async request(method,url,body,origin=base){const headers={};if(this.cookie) headers.cookie=this.cookie;if(method==='POST'){headers.origin=origin;headers['content-type']='application/x-www-form-urlencoded';}const r=await fetch(base+url,{method,headers,body:method==='POST'?new URLSearchParams(body||{}):undefined,redirect:'manual'});const cookie=r.headers.get('set-cookie');if(cookie)this.cookie=cookie.split(';')[0];return {status:r.status,location:r.headers.get('location'),text:await r.text()};},get(url){return this.request('GET',url)},post(url,body,origin){return this.request('POST',url,body,origin)}});
    const owner=client(), other=client(), admin=client(), anon=client();
    for (const [c,email] of [[owner,'owner@stress.test'],[other,'other@stress.test']]) {
      assert.equal((await c.post('/inscription',{name:'Test',email,password:'password123'})).status,302);
      assert.equal((await c.post('/connexion',{email,password:'password123'})).location,'/app');
    }
    assert.equal((await admin.post('/connexion',{email:'admin@stress.test',password:'AdminTest123!'})).location,'/app');
    sql=new DatabaseSync(path.join(dir,'data.db'));
    for(const body of [{},{name:''},{'name[x]':'x',content:'Texte'},{name:'Test','content[x]':'x'},{name:'X'.repeat(1000),content:'x'}]) assert.equal((await owner.post('/app/documents/ajouter',body)).status,400,'document mal formé');
    for(const body of [{},{name:'',email:'invalid',message:'x'},{name:'Test',email:'test@example.test',message:''},{'name[x]':'x',email:'test@example.test',message:'x'}]) assert.equal((await anon.post('/contact',body)).status,400,'contact mal formé');
    assert.equal((await owner.post('/app/documents/ajouter',{name:'Document privé',content:'Secret privé'})).status,302);
    assert.equal((await other.get('/app/documents/1/telecharger')).status,404);
    assert.equal((await anon.get('/app/documents/1/telecharger')).status,302);
    assert.equal((await owner.post('/app/boutique/produits/ajouter',{name:'Stock limité',price:'9.90',stock:'1'})).status,302);
    // Même base et même session, deux processus indépendants : reproduit la concurrence inter-instances.
    const secondPost=async (url,body)=>{const r=await fetch(base2+url,{method:'POST',headers:{cookie:owner.cookie,origin:base2,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body),redirect:'manual'});return {status:r.status,location:r.headers.get('location')};};
    const attempts=await Promise.all(Array.from({length:20},(_,i)=>i%2 ? secondPost('/app/boutique/produits/1/commander',{}) : owner.post('/app/boutique/produits/1/commander',{})));
    assert.equal(attempts.filter(x=>x.location==='/app/boutique').length,1);
    assert.equal(sql.prepare('SELECT stock FROM products WHERE id=1').get().stock,0);
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM orders WHERE product_id=1').get().n,1);
    // Panne volontaire à l'insertion : la transaction doit restaurer le stock.
    assert.equal((await owner.post('/app/boutique/produits/ajouter',{name:'Test rollback',price:'3',stock:'1'})).status,302);
    sql.exec("CREATE TRIGGER simulated_failure BEFORE INSERT ON orders WHEN NEW.product_id=2 BEGIN SELECT RAISE(ABORT, 'simulated_write_failure'); END");
    assert.equal((await owner.post('/app/boutique/produits/2/commander',{})).status,500);
    assert.equal(sql.prepare('SELECT stock FROM products WHERE id=2').get().stock,1);
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM orders WHERE product_id=2').get().n,0);
    sql.exec('DROP TRIGGER simulated_failure');
    assert.equal((await owner.post('/app/boutique/produits/2/commander',{})).location,'/app/boutique');
    assert.equal(sql.prepare('SELECT stock FROM products WHERE id=2').get().stock,0);
    const attempts2=await Promise.all(Array.from({length:30},(_,i)=>i%2 ? secondPost('/app/outils/generer',{type:'description',sujet:'Test'}) : owner.post('/app/outils/generer',{type:'description',sujet:'Test'})));
    assert.equal(attempts2.filter(x=>x.location?.includes('?result=')).length,20);
    assert.equal(attempts2.filter(x=>x.location?.includes('?err=credits')).length,10);
    const user=sql.prepare("SELECT id,credits FROM users WHERE email='owner@stress.test'").get();assert.equal(user.credits,0);
    assert.equal(sql.prepare("SELECT COUNT(*) n FROM credit_tx WHERE user_id=? AND amount=-1").get(user.id).n,20);
    assert.ok((await owner.get('/app/outils?err=credits')).text.includes('Crédits insuffisants'));
    assert.equal((await other.get('/admin/finances')).status,403);
    assert.equal((await other.post('/admin/finances/depense',{label:'Intrusion',amount:'1',category:'autre'})).status,403);
    assert.equal((await owner.post('/app/clients/ajouter',{name:'Client privé'})).status,302);
    assert.equal((await other.post('/app/clients/1/suivi',{next_action:'Changer',followup_date:'2027-01-01'})).status,404);
    assert.equal((await owner.post('/app/clients/1/suivi',{next_action:'Contacter',followup_date:'2027-02-30'})).status,400);
    assert.equal((await owner.post('/app/clients/1/suivi',{next_action:'Contacter',followup_date:'2028-02-29'},'https://evil.invalid')).status,403);
    assert.equal(sql.prepare('SELECT next_action FROM clients WHERE id=1').get().next_action,'');
    assert.equal((await owner.post('/app/boutique/produits/1/modifier',{name:'Produit',price:'NaN',stock:'1'})).status,400);
    assert.equal((await owner.post('/app/boutique/produits/1/modifier',{name:'Produit',price:'1',stock:'-1'})).status,400);
    const pricing=Object.fromEntries(sql.prepare('SELECT key,value FROM pricing').all().map(x=>[x.key,x.value]));
    assert.equal((await admin.post('/admin/tarifs',{...pricing,site_pro:'1e308'})).status,400);
    assert.equal((await admin.post('/admin/tarifs',{...pricing,commission_marketplace:'101'})).status,400);
    assert.equal(sql.prepare("SELECT value FROM pricing WHERE key='site_pro'").get().value,pricing.site_pro);
    // Requêtes incomplètes et types inattendus sur plusieurs domaines, sans compter les réponses 4xx comme succès fonctionnel.
    const malformed = {'name[x]':'x','title[x]':'x','items[x]':'x','service[x]':'x','status[x]':'x','email[x]':'x','content[x]':'x','amount[x]':'x','next_action[x]':'x','sector[x]':'x','sujet[x]':'x','password[x]':'x'};
    const paths = ['/configurateur?etape=1','/app/gestion-projets/ajouter','/app/clients/ajouter','/app/clients/1/modifier','/app/clients/1/suivi','/app/devis/ajouter','/app/factures/ajouter','/app/reservations/ajouter','/app/reservations/services','/app/reservations/horaires','/app/boutique/produits/ajouter','/app/boutique/produits/1/modifier','/app/outils/generer','/app/documents/ajouter','/app/support/creer','/app/parametres','/app/parametres/mot-de-passe'];
    for (const route of paths) for (const body of [{},malformed]) { const response=await owner.post(route,body);assert.ok(response.status<500,`${route} : ${response.status}`); }
    for (const route of ['/admin/tarifs','/admin/finances/depense','/admin/partenaires/ajouter','/admin/utilisateurs/1/role']) for (const body of [{},malformed]) { const response=await admin.post(route,body);assert.ok(response.status<500,`${route} : ${response.status}`); }
    assert.equal((await anon.post('/contact',{name:'Visiteur',email:'visiteur@example.test',message:'Bonjour'})).location,'/contact?ok=1');
    assert.equal((await anon.get('/sante')).status,200);
    console.log('OK : 2 000 estimations reproductibles, formulaires invalides, isolation, 20 commandes concurrentes, 30 générations concurrentes sur deux processus, panne simulée et limites.');
    if (/TypeError|Error: (?!simulated_write_failure)/.test(stderr)) throw Error(stderr);
  } finally {if(sql)sql.close();for (const child of [server,server2]) if(child && child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
