// Un serveur local remplace l'API Stripe : aucune requête ou transaction externe.
const http=require('node:http');const net=require('node:net');const {spawn}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');const {join}=require('node:path');const {tmpdir}=require('node:os');
const {DatabaseSync}=require('node:sqlite');const assert=require('node:assert/strict');const Stripe=require('stripe');
async function listen(server){await new Promise(r=>server.listen(0,'127.0.0.1',r));return server.address().port;}
(async()=>{
  const calls=[];
  const api=http.createServer((req,res)=>{let data='';req.on('data',c=>data+=c);req.on('end',()=>{
    calls.push({url:req.url,body:new URLSearchParams(data),key:req.headers['idempotency-key']});
    res.setHeader('Content-Type','application/json');res.setHeader('Request-Id','req_test_local');
    res.end(JSON.stringify({id:'cs_test_local123',object:'checkout.session',url:'https://checkout.stripe.com/c/pay/cs_test_local123',livemode:false,mode:'payment',currency:'eur',amount_total:12345}));
  });});
  const apiPort=await listen(api), probe=net.createServer(), port=await listen(probe);await new Promise(r=>probe.close(r));
  const dir=mkdtempSync(join(tmpdir(),'platform-payment-test-')),dbPath=join(dir,'test.db'),base=`http://127.0.0.1:${port}`;
  const secret='whsec_localtest123';
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',PORT:String(port),DB_PATH:dbPath,BASE_URL:base,SESSION_SECRET:'test-secret',ADMIN_EMAIL:'admin@test.local',ADMIN_PASSWORD:'AdminTest123!',EMAIL_ENABLED:'false',STRIPE_TEST_ENABLED:'true',STRIPE_SECRET_KEY:'sk_test_local123',STRIPE_WEBHOOK_SECRET:secret,STRIPE_MOCK_PORT:String(apiPort)},stdio:['ignore','pipe','pipe']});
  let errors='';server.stderr.on('data',x=>errors+=x);
  try{
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Serveur non démarré')),10000);server.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error('Serveur arrêté : '+errors)));});
    const client=()=>({cookie:'',async request(method,url,data){const headers={};if(this.cookie) headers.cookie=this.cookie;if(method==='POST'){headers.origin=base;headers['content-type']='application/x-www-form-urlencoded';}const r=await fetch(base+url,{method,headers,body:method==='POST'?new URLSearchParams(data):undefined,redirect:'manual'});const c=r.headers.get('set-cookie');if(c)this.cookie=c.split(';')[0];return{status:r.status,location:r.headers.get('location'),text:await r.text()};},get(url){return this.request('GET',url)},post(url,data){return this.request('POST',url,data)}});
    const admin=client(), user=client(), stranger=client();
    assert.equal((await admin.post('/connexion',{email:'admin@test.local',password:'AdminTest123!'})).location,'/app');
    for(const [c,email] of [[user,'client@example.test'],[stranger,'stranger@example.test']]) {await c.post('/inscription',{name:'Test',email,password:'password123'});assert.equal((await c.post('/connexion',{email,password:'password123'})).location,'/app');}
    let r=await user.post('/configurateur?etape=1',{site_type:'Site professionnel'});const id=new URL(r.location,base).searchParams.get('projet');
    for(const [step,data] of [[2,{name:'Site client',sector:'Restaurant',objective:'Présenter mon entreprise',contact_name:'Client Test',contact_email:'client@example.test'}],[3,{template:'moderne'}],[7,{name:'Site client'}]]) assert.equal((await user.post(`/configurateur?etape=${step}&projet=${id}`,data)).status,302);
    const offerUrl=`/admin/projets/${id}/offre-test`;
    assert.equal((await user.post(offerUrl,{description:'Test',amount:'123.45'})).status,403);
    assert.equal((await admin.post(offerUrl,{description:'Test',amount:'-1'})).status,400);
    assert.equal((await admin.post(offerUrl,{description:'Réalisation de test',amount:'123.45'})).status,302);
    assert.equal((await admin.post(offerUrl,{description:'Duplicata',amount:'1'})).status,409);
    assert.equal((await stranger.get(`/app/projets/${id}/offre-test`)).status,404);
    assert.equal((await stranger.post(`/app/projets/${id}/offre-test/payer`,{})).status,404);
    const checkout=await user.post(`/app/projets/${id}/offre-test/payer`,{amount:'0.01'});
    assert.equal(checkout.status,303);assert.equal(checkout.location,'https://checkout.stripe.com/c/pay/cs_test_local123');
    assert.equal(calls.length,1);assert.equal(calls[0].url,'/v1/checkout/sessions');assert.ok(calls[0].key);assert.equal(calls[0].body.get('line_items[0][price_data][unit_amount]'),'12345');
    assert.equal((await user.post(`/app/projets/${id}/offre-test/payer`,{})).status,303);assert.equal(calls.length,1);
    assert.ok((await user.get(`/app/projets/${id}/offre-test?retour=1`)).text.includes('offerte')); // Un retour navigateur n'est pas un paiement.
    const object={id:'cs_test_local123',livemode:false,mode:'payment',payment_status:'paid',currency:'eur',amount_total:12345,client_reference_id:'1',metadata:{offer_id:'1',user_id:'2'}};
    const stripe=new Stripe('sk_test_local123');
    async function webhook(event,signature=true){const payload=JSON.stringify(event),headers={'content-type':'application/json'};if(signature)headers['stripe-signature']=stripe.webhooks.generateTestHeaderString({payload,secret});return fetch(base+'/webhooks/stripe-test',{method:'POST',headers,body:payload});}
    const event={id:'evt_local123',livemode:false,type:'checkout.session.completed',data:{object}};
    assert.equal((await webhook(event,false)).status,400);
    assert.equal((await webhook({...event,data:{object:{...object,amount_total:1}}})).status,400);
    assert.equal((await webhook({...event,livemode:true})).status,400);
    assert.equal((await webhook({...event,data:{object:{...object,payment_status:'unpaid'}}})).status,200);
    assert.ok((await user.get(`/app/projets/${id}/offre-test`)).text.includes('offerte')); 
    assert.equal((await webhook(event)).status,200);assert.equal((await webhook(event)).status,200);
    assert.ok((await user.get(`/app/projets/${id}/offre-test`)).text.includes('payée (test)'));
    assert.equal((await user.post(`/app/projets/${id}/offre-test/payer`,{})).status,404);
    const db=new DatabaseSync(dbPath);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM test_payment_events').get().n,1);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM purchases').get().n,0);db.close();
    const {spawnSync}=require('node:child_process');
    const live=spawnSync(process.execPath,['-e',"console.log(require('./payments').isConfigured())"],{cwd:process.cwd(),env:{...process.env,DB_PATH:join(dir,'live-key-test.db'),NODE_ENV:'test',BASE_URL:base,STRIPE_TEST_ENABLED:'true',STRIPE_SECRET_KEY:'sk_live_forbidden',STRIPE_WEBHOOK_SECRET:secret}});
    assert.equal(live.stdout.toString().trim(),'false'); // Jamais de clés live dans ce parcours.
    assert.ok(!errors.includes('Erreur de traitement'));console.log('OK : Stripe simulé en mode test, montant serveur, signature, rejeu et séparation des revenus réels.');
  }finally{server.kill();await new Promise(r=>server.once('exit',r));await new Promise(r=>api.close(r));rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
