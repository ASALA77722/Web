// Réservations structurées : création, édition, statuts, services, public et isolation.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');const {DatabaseSync}=require('node:sqlite');const path=require('node:path'),os=require('node:os'),net=require('node:net');
(async()=>{
 const dir=mkdtempSync(path.join(os.tmpdir(),'reservation-test-'));let server;
 async function port(){const p=net.createServer();await new Promise(r=>p.listen(0,'127.0.0.1',r));const n=p.address().port;await new Promise(r=>p.close(r));return n}
 try{
  const n=await port(),base=`http://127.0.0.1:${n}`,dbPath=path.join(dir,'test.db');
  server=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'development',DEMO_EPHEMERAL:'false',DB_PATH:dbPath,SESSION_SECRET:'reservation-test-secret',PORT:String(n),BASE_URL:base,ADMIN_EMAIL:'',ADMIN_PASSWORD:''},stdio:['ignore','pipe','pipe']});
  let errors='';server.stderr.on('data',d=>errors+=d);
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error(errors||'démarrage expiré')),10000);server.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(t);ok()}});server.once('exit',()=>{clearTimeout(t);fail(Error(errors))})});
  const client=()=>({cookie:'',async request(method,url,data,origin=base){const headers={};if(this.cookie)headers.cookie=this.cookie;let body;if(method==='POST'){headers.origin=origin;headers['content-type']='application/x-www-form-urlencoded';const params=new URLSearchParams();for(const [k,v] of Object.entries(data||{})){if(Array.isArray(v))v.forEach(x=>params.append(k,x));else params.set(k,v)}body=params}const r=await fetch(base+url,{method,headers,body,redirect:'manual'});const c=r.headers.get('set-cookie');if(c)this.cookie=c.split(';')[0];return {status:r.status,location:r.headers.get('location'),text:await r.text(),headers:r.headers}},get(url){return this.request('GET',url)},post(url,data,origin){return this.request('POST',url,data,origin)}});
  const a=client(),b=client(),anon=client();
  assert.equal((await anon.get('/app/reservations')).status,302);
  assert.equal((await anon.post('/app/reservations/ajouter',{service_id:'1',client_name:'X',date:'2027-01-01',time:'09:00'})).status,302);
  for(const [c,email] of [[a,'resa-a@example.fr'],[b,'resa-b@example.fr']]){assert.equal((await c.post('/inscription',{name:'Test',email,password:'password123'})).status,302);assert.equal((await c.post('/connexion',{email,password:'password123'})).location,'/app')}
  // Ancien format libre conservé.
  assert.equal((await a.post('/app/reservations/ajouter',{service:'Coupe libre',client_name:'Marie',date:'2027-01-01',time:'10:00'})).status,302);
  const list0=await a.get('/app/reservations');assert.ok(list0.text.includes('Coupe libre'));assert.ok(list0.text.includes('Ancien formulaire de réservation libre'));
  // Configuration : service, horaires, publication.
  assert.equal((await a.post('/app/reservations/services',{name:'Consultation',duration:'60'})).status,302);
  assert.equal((await a.post('/app/reservations/services',{name:'Coupe',duration:'30'})).status,302);
  assert.equal((await a.post('/app/reservations/services',{name:'Invalide',duration:'20'})).status,400);
  assert.equal((await b.post('/app/reservations/services/1/modifier',{name:'Hack',duration:'30'})).status,404);
  assert.equal((await a.post('/app/reservations/services/1/modifier',{name:'Consultation',duration:'45'})).status,302);
  assert.ok((await a.get('/app/reservations/disponibilites')).text.includes('45 min'));
  const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10),weekday=String(new Date(tomorrow+'T00:00:00Z').getUTCDay());
  assert.equal((await a.post('/app/reservations/horaires',{weekday,start:'09:00',end:'12:00',enabled:'1'})).status,302);
  assert.equal((await a.post('/app/reservations/publication',{enabled:'1'})).status,302);
  const settings=await a.get('/app/reservations/disponibilites');const publicPath=settings.text.match(/href="(\/reserver\/[a-f0-9]+)"/)[1];assert.ok(publicPath);
  // Création structurée privée.
  const structured={service_id:'1',client_name:'Alice <test>',email:'alice@example.fr',phone:'0600000000',date:tomorrow,time:'09:00',notes:'Message fictif'};
  assert.equal((await a.post('/app/reservations/ajouter',structured,'http://evil.invalid')).status,403);
  assert.equal((await a.post('/app/reservations/ajouter',{...structured,date:'2020-01-01'})).status,400);
  assert.equal((await a.post('/app/reservations/ajouter',{...structured,time:'09:07'})).status,400);
  assert.equal((await a.post('/app/reservations/ajouter',{...structured,email:'invalide'})).status,400);
  const created=await a.post('/app/reservations/ajouter',structured);assert.equal(created.status,302);assert.match(created.location,/^\/app\/reservations\/\d+$/);const id=created.location.split('/')[3];
  const detail=await a.get(created.location);assert.equal(detail.status,200);assert.ok(detail.text.includes('Alice &lt;test&gt;'));assert.ok(!detail.text.includes('Alice <test>'));assert.ok(detail.text.includes('45 min'));assert.ok(detail.text.includes('Message fictif'));assert.equal(detail.headers.get('cache-control'),'no-store');
  assert.equal((await b.get(created.location)).status,404);assert.equal((await b.post(`/app/reservations/${id}/modifier`,structured)).status,404);assert.equal((await b.post(`/app/reservations/${id}/statut`,{status:'confirmée'})).status,404);assert.equal((await anon.get(created.location)).status,302);
  // Chevauchement : 09:30 chevauche avec 09:00-09:45.
  assert.equal((await a.post('/app/reservations/ajouter',{...structured,client_name:'Bob',time:'09:30'})).status,409);
  // Édition : déplacement, puis conflit.
  assert.equal((await a.post(`/app/reservations/${id}/modifier`,{...structured,time:'10:00',notes:'Déplacé'})).status,302);assert.ok((await a.get(created.location)).text.includes('Déplacé'));assert.ok((await a.get(created.location)).text.includes('10:00'));
  assert.equal((await a.post(`/app/reservations/${id}/modifier`,{...structured,time:'10:00',service_id:'999'})).status,400);
  // Statuts : transitions autorisées et refusées.
  assert.equal((await a.post(`/app/reservations/${id}/statut`,{status:'confirmée'})).status,302);
  assert.equal((await a.post(`/app/reservations/${id}/statut`,{status:'refusée'})).status,409);
  assert.equal((await a.post(`/app/reservations/${id}/statut`,{status:'annulée'})).status,302);
  assert.equal((await a.post(`/app/reservations/${id}/statut`,{status:'confirmée'})).status,409);
  // Réservation publique avec téléphone et message.
  const publicData={service:'1',date:tomorrow,time:'09:00',name:'Client public',email:'public@example.org',phone:'0612345678',message:'Bonjour, merci'};
  assert.ok((await anon.post(publicPath,publicData)).location.endsWith('?ok=1'));
  assert.ok((await anon.post(publicPath,{...publicData,time:'09:15'})).location.endsWith('?err=1'));
  const list=await a.get('/app/reservations');assert.ok(list.text.includes('Client public'));assert.ok(list.text.includes('0612345678'));assert.ok(list.text.includes('Bonjour, merci'));
  assert.ok(!(await b.get('/app/reservations')).text.includes('Client public'));
  // Filtres : recherche, statut, période.
  assert.ok((await a.get('/app/reservations?q=public')).text.includes('Client public'));
  assert.ok((await a.get('/app/reservations?status=en%20attente')).text.includes('Client public'));
  assert.ok((await a.get('/app/reservations?period=a-venir')).text.includes('Client public'));
  assert.ok(!(await a.get('/app/reservations?q=absent')).text.includes('Client public'));
  assert.equal((await a.get('/app/reservations?status=non')).status,400);
  assert.equal((await a.get('/app/reservations?period=non')).status,400);
  // Suppression de service : impossible si utilisé, possible si libre.
  assert.equal((await a.post('/app/reservations/services/1/supprimer',{})).status,409);
  assert.equal((await a.post('/app/reservations/services',{name:'Temporaire',duration:'15'})).status,302);
  const tempId=(await a.get('/app/reservations/disponibilites')).text.match(/\/app\/reservations\/services\/(\d+)\/supprimer/)?.[1];assert.ok(tempId);
  assert.equal((await a.post(`/app/reservations/services/${tempId}/supprimer`,{})).status,302);
  assert.equal((await a.post('/app/reservations/publication',{enabled:'0'})).status,302);
  assert.equal((await anon.get(publicPath)).status,404);
  // Base : téléphone migré, instantané de service conservé.
  const db=new DatabaseSync(dbPath,{readOnly:true});const row=db.prepare('SELECT * FROM reservations WHERE id=?').get(id);assert.equal(row.phone,'0600000000');assert.equal(row.duration,45);assert.equal(row.status,'annulée');db.close();
  console.log('OK : réservations structurées, édition, statuts, services, public et isolation.');
 }finally{if(server){server.kill('SIGTERM');await new Promise(r=>server.once('exit',r))}rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
