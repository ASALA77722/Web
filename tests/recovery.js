// Parcours complet sur disque local : reconnexion, redémarrage et restauration depuis une sauvegarde.
const {spawn, spawnSync} = require('node:child_process');
const {mkdtempSync, rmSync, copyFileSync, statSync} = require('node:fs');
const {DatabaseSync} = require('node:sqlite');
const {tmpdir} = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');

(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'platform-recovery-'));
  let server;
  try {
    const probe = net.createServer(); await new Promise(r => probe.listen(0, '127.0.0.1', r));
    const port = probe.address().port; await new Promise(r => probe.close(r));
    const base = `http://127.0.0.1:${port}`, dbPath = path.join(dir, 'live.db');
    const env = {...process.env, NODE_ENV:'development', DEMO_EPHEMERAL:'false', PORT:String(port), DB_PATH:dbPath, BASE_URL:base, SESSION_SECRET:'secret-for-recovery-tests', ADMIN_EMAIL:'admin@test.local', ADMIN_PASSWORD:'AdminTest123!'};
    async function start() {
      server = spawn(process.execPath, ['server.js'], {env, stdio:['ignore','pipe','pipe']});
      let errors = ''; server.stderr.on('data', d => errors += d);
      await new Promise((resolve,reject) => {
        const timer = setTimeout(() => reject(Error('Démarrage expiré: '+errors)), 10000);
        server.stdout.on('data', d => { if (String(d).includes('en écoute')) { clearTimeout(timer); resolve(); } });
        server.once('exit', () => { clearTimeout(timer); reject(Error('Serveur arrêté: '+errors)); });
      });
    }
    async function stop() { const child=server; server=null; await new Promise(r=>{child.once('exit',r);child.kill('SIGTERM');}); }
    const client = () => ({cookie:'', async request(method,url,data) {
      const headers = {}; if (this.cookie) headers.cookie=this.cookie;
      if (method==='POST') { headers.origin=base; headers['content-type']='application/x-www-form-urlencoded'; }
      const r=await fetch(base+url,{method,headers,body:method==='POST'?new URLSearchParams(data||{}):undefined,redirect:'manual'});
      const c=r.headers.get('set-cookie'); if(c) this.cookie=c.split(';')[0];
      return {status:r.status, location:r.headers.get('location'), text:await r.text()};
    }, get(url){return this.request('GET',url)}, post(url,data){return this.request('POST',url,data)} });
    await start();
    assert.equal(statSync(dbPath).mode & 0o777, 0o600);
    let a=client(), b=client();
    for(const [c,email] of [[a,'owner@example.fr'],[b,'other@example.fr']]) {
      assert.equal((await c.post('/inscription',{name:'Test',email,password:'password123'})).status,302);
      assert.equal((await c.post('/connexion',{email,password:'password123'})).location,'/app');
    }
    let r=await a.post('/configurateur?etape=1',{sector:'Restaurant'});
    let id=new URL(r.location,base).searchParams.get('projet'); assert.ok(id);
    // L’aperçu ne modifie jamais le projet ; il recalcule avec les tarifs du serveur.
    assert.equal((await b.post('/configurateur/estimation',{project:id,step:'3',site_type:'Site vitrine'})).status,404);
    const typePreview=JSON.parse((await a.post('/configurateur/estimation',{project:id,step:'3',site_type:'Site vitrine'})).text);
    assert.equal(typePreview.total,'349,00 €');
    assert.equal((await a.post('/configurateur/estimation',{project:id,step:'3',site_type:'invalid'})).status,400);
    for(const [step,data] of [[2,{objective:'Présenter mon entreprise'}],[3,{site_type:'Site professionnel'}],[4,{pages:'Accueil',custom_page:'Carte spéciale'}],[5,{color_main:'#123456',color_second:'#abcdef',font:'Serif',style:'Classique',btn_shape:'Arrondis'}],[6,{template:'moderne'}],[7,{features:'Galerie'}],[8,{have_logo:'on'}],[9,{seo_title:'Titre durable',seo_desc:'Description',seo_local:'Paris'}],[10,{hosting:'Hébergement à prévoir'}],[11,{}]]) {
      r=await a.post(`/configurateur?etape=${step}&projet=${id}`,data); assert.equal(r.status,302,`étape ${step}`);
    }
    const pagesPreview=JSON.parse((await a.post('/configurateur/estimation',{project:id,step:'4',pages:'Accueil',custom_page:'A\nB\nC\nD\nE'})).text);
    assert.equal(pagesPreview.total,'749,00 €');
    const featurePreview=JSON.parse((await a.post('/configurateur/estimation',{project:id,step:'7',features:'Réservation'})).text);
    assert.equal(featurePreview.total,'810,00 €'); assert.equal(featurePreview.count,1);
    assert.equal((await a.post('/configurateur/estimation',{project:id,step:'7',features:'invalid'})).status,400);
    const savedPreview=(await a.get(`/configurateur?projet=${id}&etape=11`)).text;
    assert.ok(savedPreview.includes('Carte spéciale')); assert.ok(savedPreview.includes('Galerie')); assert.ok(!savedPreview.includes('Option : Réservation'));
    assert.ok((await a.get('/app/projets')).text.includes(`projet=${id}&etape=12`));
    assert.equal((await b.get(`/configurateur?projet=${id}&etape=9`)).status,404);
    assert.equal((await b.post(`/configurateur?projet=${id}&etape=9`,{seo_title:'intrusion'})).status,404);
    assert.equal((await a.get('/configurateur?projet=1x')).status,400);
    assert.equal((await a.post(`/configurateur?projet=${id}&etape=8`,{have_logo:'invalid'})).status,400);
    // Aller en arrière et enregistrer ne doit pas effacer l'étape atteinte.
    assert.equal((await a.post(`/configurateur?projet=${id}&etape=9`,{seo_title:'Titre modifié',seo_local:'Paris'})).status,302);
    assert.ok((await a.get('/app/projets')).text.includes(`projet=${id}&etape=12`));
    await a.post('/deconnexion'); assert.equal((await a.get('/app/projets')).status,302);
    assert.equal((await a.post('/connexion',{email:'owner@example.fr',password:'password123'})).location,'/app');
    const snapshot=path.join(dir,'saved.db');
    const backup=spawnSync(process.execPath,['scripts/backup.js',snapshot],{env,encoding:'utf8'}); assert.equal(backup.status,0,backup.stderr);
    await stop(); await start();
    a=client(); b=client();
    assert.equal((await a.post('/connexion',{email:'owner@example.fr',password:'password123'})).location,'/app');
    assert.equal((await b.post('/connexion',{email:'other@example.fr',password:'password123'})).location,'/app');
    assert.ok((await a.get('/app/projets')).text.includes(`projet=${id}&etape=12`));
    const summary=await a.get(`/configurateur?projet=${id}&etape=11`);
    for(const text of ['Restaurant','Carte spéciale','#123456','Galerie','Titre modifié','Paris','Hébergement à prévoir']) assert.ok(summary.text.includes(text),text);
    assert.equal((await b.get(`/configurateur?projet=${id}`)).status,404);
    assert.equal((await a.post(`/configurateur?projet=${id}&etape=12`,{name:'Site durable'})).status,302);
    assert.equal((await a.post(`/configurateur?projet=${id}&etape=9`,{seo_title:'altération'})).status,409);
    assert.ok((await a.get(`/configurateur?projet=${id}&etape=9`)).text.includes('Demande déjà transmise'));
    await stop();
    // Restaurer dans un nouvel emplacement (aucun écrasement d'une base ouverte).
    const restored=path.join(dir,'restored.db'); copyFileSync(snapshot,restored); env.DB_PATH=restored;
    await start(); a=client();
    assert.equal((await a.post('/connexion',{email:'owner@example.fr',password:'password123'})).location,'/app');
    assert.ok((await a.get('/app/projets')).text.includes(`projet=${id}&etape=12`));
    assert.ok((await a.get(`/configurateur?projet=${id}&etape=9`)).text.includes('Titre modifié'));
    await stop();
    const db=new DatabaseSync(restored,{readOnly:true});
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok'); db.close();
    console.log('OK : reprise des 12 étapes, déconnexion, redémarrage local, isolation et restauration d’une sauvegarde.');
  } finally { if(server) { server.kill('SIGTERM'); await new Promise(r=>server.once('exit',r)); } rmSync(dir,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exitCode=1;});
