const {spawn} = require('node:child_process');
const {mkdtempSync, rmSync} = require('node:fs');
const os = require('node:os'); const path = require('node:path');
const assert = require('node:assert/strict');
const net = require('node:net');
(async () => {
  const probe=net.createServer(); await new Promise(r=>probe.listen(0,'127.0.0.1',r)); const port=probe.address().port; await new Promise(r=>probe.close(r));
  const dir=mkdtempSync(path.join(os.tmpdir(),'platform-test-'));
  const base=`http://127.0.0.1:${port}`;
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),DB_PATH:path.join(dir,'test.db'),BASE_URL:base,SESSION_SECRET:'integration-test-secret',ADMIN_EMAIL:'admin@test.local',ADMIN_PASSWORD:'AdminTest123!'},stdio:['ignore','pipe','pipe']});
  let errors=''; server.stderr.on('data', x=>errors+=x);
  try {
    await new Promise((resolve,reject)=>{let t=setTimeout(()=>reject(Error('Serveur non démarré')),10000); server.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error('Serveur arrêté: '+errors)));});
    const client=()=>({cookie:'',async request(method,url,data,origin=base){const headers={}; if(this.cookie) headers.cookie=this.cookie; if(method==='POST'){headers.origin=origin;headers['content-type']='application/x-www-form-urlencoded';} const r=await fetch(base+url,{method,headers,body:method==='POST'?new URLSearchParams(data||{}):undefined,redirect:'manual'}); const c=r.headers.get('set-cookie');if(c)this.cookie=c.split(';')[0];return {status:r.status,location:r.headers.get('location'),text:await r.text()};},get(url){return this.request('GET',url)},post(url,data,origin){return this.request('POST',url,data,origin)}});
    let a=client(), b=client(), admin=client(), anon=client();
    for(const url of ['/','/fonctionnalites','/tarifs','/solutions','/configurateur','/outils','/partenaires','/faq','/contact','/cgv','/politique-confidentialite','/mentions-legales','/cookies','/inscription','/connexion','/sitemap.xml','/robots.txt','/sante','/style.css','/app.js']) assert.equal((await anon.get(url)).status,200,url);
    assert.equal((await anon.get('/app')).status,302); assert.equal((await anon.post('/inscription',{name:'A',email:'a@example.fr',password:'password123'},'http://evil.invalid')).status,403);
    for(const [c,email] of [[a,'a@example.fr'],[b,'b@example.fr']]){assert.equal((await c.post('/inscription',{name:'Test',email,password:'password123'})).status,302);const r=await c.post('/connexion',{email,password:'password123'}); assert.equal(r.location,'/app');}
    assert.equal((await admin.post('/connexion',{email:'admin@test.local',password:'AdminTest123!'})).location,'/app');
    assert.equal((await a.get('/admin')).status,403);assert.equal((await admin.get('/admin')).status,200);
    for (const url of ['/app','/app/projets','/app/clients','/app/devis','/app/factures','/app/reservations','/app/boutique','/app/outils','/app/studio','/app/documents','/app/abonnement','/app/commandes','/app/support','/app/parametres']) assert.equal((await a.get(url)).status,200,url);
    for (const url of ['/admin/utilisateurs','/admin/commandes','/admin/tarifs','/admin/finances','/admin/partenaires','/admin/support','/admin/parametres']) assert.equal((await admin.get(url)).status,200,url);
    let r=await a.post('/configurateur?etape=1',{sector:'Restaurant'}); assert.equal(r.status,302); let id=new URL(r.location,base).searchParams.get('projet');assert.ok(id);
    for(const [step,data] of [[2,{objective:'Présenter mon entreprise'}],[3,{site_type:'Site professionnel'}],[4,{pages:'Accueil',custom_page:'<script>alert(1)</script>'}],[5,{color_main:'#2563eb'}],[6,{template:'moderne'}],[7,{features:'Galerie'}],[8,{}],[9,{}],[10,{}],[11,{}]]) assert.equal((await a.post(`/configurateur?etape=${step}&projet=${id}`,data)).status,302,`étape ${step}`);
    const summary=await a.get(`/configurateur?etape=11&projet=${id}`);assert.ok(summary.text.includes('&lt;script&gt;'));assert.ok(!summary.text.includes('<script>alert(1)</script>'));
    assert.equal((await b.get(`/app/projets/${id}/editeur`)).status,404);
    assert.equal((await a.post(`/app/projets/${id}/sections/ajouter`,{title:'Bonjour',text:'texte',color:'#123456'})).status,302);
    assert.ok((await a.get(`/app/projets/${id}/editeur`)).text.includes('Bonjour'));
    assert.equal((await b.post(`/app/projets/${id}/sections/1/modifier`,{title:'attaqué',text:'',color:'#123456'})).status,404);
    assert.equal((await b.post(`/app/projets/${id}/supprimer`,{})).status,404);assert.ok((await a.get(`/app/projets/${id}/editeur`)).text.includes('Bonjour'));
    assert.equal((await a.post(`/configurateur?etape=12&projet=${id}`,{name:'Mon site'})).status,302);
    assert.equal((await a.post('/app/clients/ajouter',{name:'Client Test',email:'c@example.fr'})).status,302);assert.ok((await a.get('/app/clients')).text.includes('Client Test'));
    assert.equal((await a.post('/app/boutique/produits/ajouter',{name:'Produit Test',price:'19.90',stock:'5'})).status,302);assert.ok((await a.get('/app/boutique')).text.includes('Produit Test'));
    assert.equal((await a.post('/app/devis/ajouter',{title:'Devis test',items:'Prestation;2;50'})).status,302); r=await a.get('/app/devis/1/telecharger');assert.equal(r.status,200);assert.ok(r.text.includes('100.00')); assert.equal((await b.get('/app/devis/1/telecharger')).status,404);
    assert.equal((await a.post('/app/reservations/ajouter',{service:'Coupe',client_name:'Marie',date:'2027-01-01',time:'10:00'})).status,302);
    assert.equal((await a.post('/app/outils/generer',{sujet:'Restaurant',benefice:'Cuisine maison'})).status,302);
    assert.equal((await a.post('/app/support/creer',{category:'autre',subject:'Question',message:'Bonjour'})).status,302);
    assert.equal((await a.post('/app/abonnement/credits',{pack:'1000',price:'0'})).status,503);
    assert.equal((await anon.post('/mot-de-passe-oublie',{email:'a@example.fr'})).status,503);
    assert.ok(!(await anon.get('/mot-de-passe-oublie?token=abc')).text.includes('jeton de réinitialisation est'));
    console.log('OK : pages, comptes, permissions, origine, configurateur, isolation des projets, CRM, catalogue, devis, réservations, outils, support et blocages.');
    if(errors.includes('TypeError') || errors.includes('Error:')) throw Error(errors);
  } finally {server.kill(); await new Promise(r=>server.once('exit',r)); rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
