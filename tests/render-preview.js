// Simule les variables et l'origine publique Render, sans contacter Render.
const {spawn} = require('node:child_process');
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
  let stderr='';server.stderr.on('data',x=>stderr+=x);
  try {
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Démarrage démo impossible')),10000);server.stdout.on('data',x=>{if(String(x).includes('en écoute')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error(stderr)));});
    const req=(method,url,data,origin='https://demo.example.test')=>new Promise((resolve,reject)=>{const body=new URLSearchParams(data||{}).toString();const headers={Host:'demo.example.test'};if(method==='POST') Object.assign(headers,{Origin:origin,'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)});const r=http.request({host:'127.0.0.1',port,path:url,method,headers},res=>{let out='';res.on('data',x=>out+=x);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:out}));});r.on('error',reject);r.end(method==='POST'?body:undefined);});
    const home=await req('GET','/');assert.equal(home.status,200);assert.ok(home.body.includes('Démo temporaire'));assert.ok(home.body.includes('Ne saisissez aucune donnée réelle'));
    const form={name:'Fictif',email:'fictif@example.test',password:'password123'};
    assert.equal((await req('POST','/inscription',form,'https://evil.test')).status,403);
    assert.equal((await req('POST','/inscription',form)).status,302);
    const login=await req('POST','/connexion',{email:form.email,password:form.password});assert.equal(login.headers.location,'/app');assert.match(login.headers['set-cookie'].join(';'),/Secure/i);
    assert.ok((await req('GET','/sitemap.xml')).body.includes('https://demo.example.test/'));
    console.log('OK : configuration Render simulée, avertissement de démo, origine HTTPS et connexion.');
  } finally {server.kill();if(server.exitCode===null)await new Promise(r=>server.once('exit',r));rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
