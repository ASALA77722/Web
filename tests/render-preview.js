// Simule les variables et l'origine publique Render, sans contacter Render.
const {spawn} = require('node:child_process');
const {DatabaseSync} = require('node:sqlite');
const {mkdtempSync,rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const assert = require('node:assert/strict');
(async()=>{
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
  const dir=mkdtempSync(path.join(tmpdir(),'render-demo-test-'));
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),DB_PATH:path.join(dir,'test.db'),NODE_ENV:'production',BASE_URL:'',RENDER:'true',RENDER_EXTERNAL_URL:'https://demo.example.test',DEMO_EPHEMERAL:'true',SESSION_SECRET:'render-demo-test-secret-01234567890123456789',ADMIN_EMAIL:'',ADMIN_PASSWORD:'',EMAIL_ENABLED:'false',STRIPE_TEST_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
  let stderr='', normalServer;server.stderr.on('data',x=>stderr+=x);
  try {
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Démarrage démo impossible')),10000);server.stdout.on('data',x=>{if(String(x).includes('en écoute')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error(stderr)));});
    const req=(method,url,data,origin='https://demo.example.test',cookie='', targetPort=port)=>new Promise((resolve,reject)=>{const body=new URLSearchParams(data||{}).toString();const headers={Host:'demo.example.test'};if(cookie)headers.Cookie=cookie;if(method==='POST') Object.assign(headers,{Origin:origin,'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)});const r=http.request({host:'127.0.0.1',port:targetPort,path:url,method,headers},res=>{let out='';res.on('data',x=>out+=x);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:out}));});r.on('error',reject);r.end(method==='POST'?body:undefined);});
    const home=await req('GET','/');assert.equal(home.status,200);assert.ok(home.body.includes('Démo temporaire'));assert.ok(home.body.includes('Ne saisissez aucune donnée réelle'));
    // Première visite : un compte invité personnel est créé sans formulaire ni mot de passe.
    const set=home.headers['set-cookie'].join(';');assert.match(set,/Secure/i);assert.match(set,/HttpOnly/i);assert.doesNotMatch(set,/Max-Age/i);
    const guestCookie=set.split(';')[0];
    const dashboard=await req('GET','/app',undefined,undefined,guestCookie);assert.equal(dashboard.status,200);assert.ok(dashboard.body.includes('Invité de démonstration'));
    assert.ok(!(dashboard.headers['set-cookie']||[]).length);
    assert.equal((await req('GET','/connexion',undefined,undefined,guestCookie)).headers.location,'/app');
    assert.equal((await req('GET','/inscription',undefined,undefined,guestCookie)).headers.location,'/app');
    assert.equal((await req('GET','/admin',undefined,undefined,guestCookie)).status,403);
    const config=await req('GET','/configurateur',undefined,undefined,guestCookie);assert.ok(config.body.includes('Étape 1'));
    assert.equal((await req('POST','/app/clients/ajouter',{name:'Client fictif'},'https://evil.test',guestCookie)).status,403);
    assert.equal((await req('POST','/app/clients/ajouter',{name:'Client fictif'},undefined,guestCookie)).status,302);
    assert.ok((await req('GET','/app/clients',undefined,undefined,guestCookie)).body.includes('Client fictif'));
    const other=await req('GET','/app');assert.equal(other.status,200);const otherCookie=other.headers['set-cookie'][0].split(';')[0];assert.notEqual(otherCookie,guestCookie);
    assert.ok(!(await req('GET','/app/clients',undefined,undefined,otherCookie)).body.includes('Client fictif'));
    const settings=await req('GET','/app/parametres',undefined,undefined,guestCookie);assert.ok(settings.body.includes('espace invité temporaire sans mot de passe'));assert.ok(!settings.body.includes('Mot de passe actuel'));
    const stat=await req('GET','/sante');assert.equal(stat.status,200);assert.ok(!(stat.headers['set-cookie']||[]).length);
    const form={name:'Fictif',email:'fictif@example.test',password:'password123'};
    assert.equal((await req('POST','/inscription',form,'https://evil.test')).status,403);
    assert.equal((await req('POST','/inscription',form)).status,302);
    const login=await req('POST','/connexion',{email:form.email,password:form.password});assert.equal(login.headers.location,'/app');assert.match(login.headers['set-cookie'].join(';'),/Secure/i);
    assert.ok((await req('GET','/sitemap.xml')).body.includes('https://demo.example.test/'));
    // La même session n'a aucun accès si le mode démo est désactivé.
    const probe2=net.createServer();await new Promise(r=>probe2.listen(0,'127.0.0.1',r));const port2=probe2.address().port;await new Promise(r=>probe2.close(r));
    normalServer=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port2),DB_PATH:path.join(dir,'test.db'),NODE_ENV:'production',BASE_URL:'https://demo.example.test',DEMO_EPHEMERAL:'false',SESSION_SECRET:'render-demo-test-secret-01234567890123456789',ADMIN_EMAIL:'',ADMIN_PASSWORD:'',EMAIL_ENABLED:'false',STRIPE_TEST_ENABLED:'false'},stdio:['ignore','pipe','pipe']});
    normalServer.stderr.on('data',x=>stderr+=x);
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Démarrage hors démo impossible')),10000);normalServer.stdout.on('data',x=>{if(String(x).includes('en écoute')){clearTimeout(t);resolve()}});normalServer.once('exit',()=>reject(Error(stderr)));});
    const disabled=await req('GET','/app',undefined,undefined,guestCookie,port2);assert.equal(disabled.status,302);assert.ok(disabled.headers.location.startsWith('/connexion'));
    const regularHome=await req('GET','/',undefined,undefined,'',port2);assert.ok(!regularHome.body.includes('Démo temporaire'));assert.ok(!(regularHome.headers['set-cookie']||[]).length);
    // Une session disparue (ex. veille Render) est remplacée automatiquement, sans récupérer d'anciennes données.
    const sql=new DatabaseSync(path.join(dir,'test.db'));
    const oldId=decodeURIComponent(guestCookie.slice('sid='.length)).split('.')[0];
    sql.prepare('DELETE FROM sessions WHERE id = ?').run(oldId);sql.close();
    const restarted=await req('GET','/app',undefined,undefined,guestCookie);assert.equal(restarted.status,200);assert.ok(restarted.body.includes('Invité de démonstration'));
    const newCookie=restarted.headers['set-cookie'][0].split(';')[0];assert.notEqual(newCookie,guestCookie);
    assert.ok(!(await req('GET','/app/clients',undefined,undefined,newCookie)).body.includes('Client fictif'));


    console.log('OK : configuration Render simulée, session invitée automatique et isolée, origine HTTPS et connexion standard.');
  } finally {for(const child of [server,normalServer]) if(child && child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
