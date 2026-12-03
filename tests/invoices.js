// Projets de facture : calculs, isolation, édition, duplication et anciens documents.
const assert=require('node:assert/strict');
const Invoice=require('../invoices');
const base={title:'Projet fictif',issuer_name:'Entreprise EI',issuer_address:'1 rue de Paris',issuer_siren:'123456789',issuer_vat:'FR123',client_name:'Client <fictif>',client_address:'2 rue de Lyon',issue_date:'2026-12-01',due_date:'2026-12-31',service_date:'2026-11-15',quote_reference:'DV-EXEMPLE',payment_terms:'Virement sous 30 jours',notes:'',tax_mode:'normal',line_description:['Conception','Conseil'],line_quantity:['2','1,5'],line_price:['100,00','49,99'],line_vat:['20','10']};
const parsed=Invoice.parse(base);
assert.equal(parsed.total_ht_cents,27499);assert.equal(parsed.total_tax_cents,4750);assert.equal(parsed.total_ttc_cents,32249);
assert.equal(parsed.due_date,'2026-12-31');assert.equal(parsed.service_date,'2026-11-15');assert.equal(parsed.quote_reference,'DV-EXEMPLE');assert.equal(parsed.valid_until,undefined);
assert.throws(()=>Invoice.parse({...base,due_date:'2026-11-30'}),/échéance/i);
assert.throws(()=>Invoice.parse({...base,due_date:'2026-02-30'}),/échéance/i);
assert.throws(()=>Invoice.parse({...base,service_date:'2026-02-30'}),/prestation/i);
assert.throws(()=>Invoice.parse({...base,quote_reference:'x'.repeat(101)}),/référence/i);
const recovered=Invoice.recover({...base,quote_reference:'x'.repeat(150),due_date:'2026-12-31'});
assert.equal(recovered.quote_reference.length,100);assert.equal(recovered.due_date,'2026-12-31');
const quoteDetails=Invoice.parse({...base,valid_until:'2026-12-31'});
const fromQuote=Invoice.fromQuote({number:'DV-123'},quoteDetails);
assert.equal(fromQuote.quote_reference,'DV-123');assert.equal(fromQuote.due_date,'');assert.equal(fromQuote.service_date,'');
console.log('OK : validation et calculs des projets de facture.');

const {spawn}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');const {DatabaseSync}=require('node:sqlite');const path=require('node:path'),os=require('node:os'),net=require('node:net');
(async()=>{
 const dir=mkdtempSync(path.join(os.tmpdir(),'invoice-test-'));let server;
 async function port(){const p=net.createServer();await new Promise(r=>p.listen(0,'127.0.0.1',r));const n=p.address().port;await new Promise(r=>p.close(r));return n}
 try{
  const n=await port(),baseUrl=`http://127.0.0.1:${n}`,dbPath=path.join(dir,'test.db');
  server=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'development',DEMO_EPHEMERAL:'false',DB_PATH:dbPath,SESSION_SECRET:'invoice-test-secret',PORT:String(n),BASE_URL:baseUrl,ADMIN_EMAIL:'',ADMIN_PASSWORD:''},stdio:['ignore','pipe','pipe']});
  let errors='';server.stderr.on('data',d=>errors+=d);
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error(errors||'démarrage expiré')),10000);server.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(t);ok()}});server.once('exit',()=>{clearTimeout(t);fail(Error(errors))})});
  const client=()=>({cookie:'',async request(method,url,data,origin=baseUrl){const headers={};if(this.cookie)headers.cookie=this.cookie;let body;if(method==='POST'){headers.origin=origin;headers['content-type']='application/x-www-form-urlencoded';const params=new URLSearchParams();for(const [k,v] of Object.entries(data||{})){if(Array.isArray(v))v.forEach(x=>params.append(k,x));else params.set(k,v)}body=params}const r=await fetch(baseUrl+url,{method,headers,body,redirect:'manual'});const c=r.headers.get('set-cookie');if(c)this.cookie=c.split(';')[0];return {status:r.status,location:r.headers.get('location'),text:await r.text(),headers:r.headers}},get(url){return this.request('GET',url)},post(url,data,origin){return this.request('POST',url,data,origin)}});
  const a=client(),b=client(),anon=client();
  assert.equal((await anon.get('/app/factures/nouveau')).status,302);
  assert.equal((await anon.post('/app/factures/creer',base)).status,302);
  for(const [c,email] of [[a,'invoice-a@example.fr'],[b,'invoice-b@example.fr']]){assert.equal((await c.post('/inscription',{name:'Test',email,password:'password123'})).status,302);assert.equal((await c.post('/connexion',{email,password:'password123'})).location,'/app')}
  // Ancien brouillon texte conservé tel quel.
  assert.equal((await a.post('/app/factures/ajouter',{title:'Ancienne facture',client_name:'Client historique',items:'Prestation;2;50'})).status,302);
  const list=await a.get('/app/factures');assert.ok(list.text.includes('Ancienne facture'));assert.ok(list.text.includes('Ancien formulaire de brouillon texte'));
  const db=new DatabaseSync(dbPath,{readOnly:true});const old=db.prepare("SELECT * FROM invoices WHERE title='Ancienne facture'").get();assert.equal(old.details_json,'');assert.match(old.number,/^FC-/);db.close();
  const oldDownload=await a.get(`/app/factures/${old.id}/telecharger`);assert.equal(oldDownload.status,200);assert.ok(oldDownload.text.includes('BROUILLON NON CONFORME'));assert.equal((await b.get(`/app/factures/${old.id}/telecharger`)).status,404);
  assert.equal((await a.get(`/app/factures/${old.id}/apercu`)).status,404);assert.equal((await a.get(`/app/factures/${old.id}/modifier`)).status,404);
  // Création détaillée, aperçu et isolation.
  assert.equal((await a.post('/app/factures/creer',base,'http://evil.invalid')).status,403);
  const bad=await a.post('/app/factures/creer',{...base,issuer_siren:'incorrect',notes:'Texte </textarea><script>alert(1)</script>'});assert.equal(bad.status,400);assert.ok(bad.text.includes('Vos saisies sont conservées'));assert.ok(bad.text.includes('value="incorrect"'));assert.ok(bad.text.includes('&lt;/textarea&gt;&lt;script&gt;'));assert.ok(!bad.text.includes('<script>alert(1)</script>'));
  const created=await a.post('/app/factures/creer',base);assert.equal(created.status,302);assert.match(created.location,/^\/app\/factures\/\d+\/apercu$/);const id=created.location.split('/')[3];
  const preview=await a.get(created.location);assert.equal(preview.status,200);assert.ok(preview.text.includes('PROJET DE FACTURE — NON ÉMIS'));assert.ok(preview.text.includes('322,49 €'));assert.ok(preview.text.includes('Client &lt;fictif&gt;'));assert.ok(!preview.text.includes('Client <fictif>'));assert.ok(preview.text.includes('DV-EXEMPLE'));assert.ok(preview.text.includes('15/11/2026'));assert.ok(preview.text.includes('31/12/2026'));assert.equal(preview.headers.get('cache-control'),'no-store');
  assert.equal((await b.get(created.location)).status,404);assert.equal((await b.get(`/app/factures/${id}/modifier`)).status,404);assert.equal((await b.post(`/app/factures/${id}/modifier`,base)).status,404);assert.equal((await b.post(`/app/factures/${id}/dupliquer`,{})).status,404);assert.equal((await anon.get(created.location)).status,302);
  const download=await a.get(`/app/factures/${id}/telecharger`);assert.equal(download.status,302);assert.equal(download.location,created.location);
  const status=await a.post(`/app/factures/${id}/statut`,{status:'payé'});assert.equal(status.status,409);assert.ok(status.text.includes('aucun statut de paiement'));
  // Édition avec version, erreurs conservées et conflit.
  const version=(await a.get(`/app/factures/${id}/modifier`)).text.match(/name="version" value="([a-f0-9]{64})"/)[1];
  const editError=await a.post(`/app/factures/${id}/modifier`,{...base,version,issuer_siren:'invalid',line_price:['125,00','49,99']});assert.equal(editError.status,400);assert.ok(editError.text.includes('value="125,00"'));assert.ok((await a.get(created.location)).text.includes('322,49 €'));
  assert.equal((await a.post(`/app/factures/${id}/modifier`,{...base,version,line_price:['125,00','49,99']})).status,302);assert.ok((await a.get(created.location)).text.includes('382,49 €'));
  const stale=await a.post(`/app/factures/${id}/modifier`,{...base,version,title:'Autre onglet',line_price:['175,00','49,99']});assert.equal(stale.status,409);assert.ok(stale.text.includes('Autre onglet'));assert.ok(stale.text.includes('Aucune modification enregistrée'));assert.ok((await a.get(created.location)).text.includes('382,49 €'));
  // Duplication : nouvelle référence interne, même contenu.
  const copied=await a.post(`/app/factures/${id}/dupliquer`,{});assert.equal(copied.status,302);assert.match(copied.location,/\/modifier$/);const copyId=copied.location.split('/')[3];assert.notEqual(copyId,id);assert.ok((await a.get(copied.location)).text.includes('Projet fictif'));assert.ok((await a.get(`/app/factures/${copyId}/apercu`)).text.includes('382,49 €'));
  // Préremplissage depuis un devis détaillé du même compte uniquement.
  const quoteDraft={title:'Devis source',issuer_name:'Entreprise EI',issuer_address:'Paris',issuer_siren:'123456789',issuer_vat:'',client_name:'Client devis',client_address:'Lyon',issue_date:'2026-01-01',valid_until:'2026-12-31',payment_terms:'Virement',notes:'',tax_mode:'normal',line_description:'Prestation',line_quantity:'1',line_price:'100',line_vat:'20'};
  const quote=await a.post('/app/devis/creer',quoteDraft);const quoteId=quote.location.split('/')[3];
  const prefill=await a.get(`/app/factures/nouveau?devis=${quoteId}`);assert.equal(prefill.status,200);assert.ok(prefill.text.includes('value="DV-'));assert.ok(prefill.text.includes('value="Client devis"'));assert.ok(prefill.text.includes('value="Prestation"'));assert.ok(prefill.text.includes('name="due_date"'));
  assert.equal((await b.get(`/app/factures/nouveau?devis=${quoteId}`)).status,404);assert.equal((await a.get('/app/factures/nouveau?devis=abc')).status,404);assert.equal((await a.get('/app/factures/nouveau?devis=1&devis=2')).status,404);
  const oldQuote=await a.post('/app/devis/ajouter',{title:'Ancien devis',client_name:'Client',items:'Prestation;1;10'});assert.equal(oldQuote.status,302);
  const oldQuoteId=(await a.get('/app/devis')).text.match(/\/app\/devis\/(\d+)\/telecharger/)?.[1];assert.ok(oldQuoteId);assert.equal((await a.get(`/app/factures/nouveau?devis=${oldQuoteId}`)).status,404);
  console.log('OK : projets de facture privés, édition, duplication, préremplissage et anciens documents conservés.');
 }finally{if(server){server.kill('SIGTERM');await new Promise(r=>server.once('exit',r))}rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
