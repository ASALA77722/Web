// Serveur SMTP factice local : aucun message ne sort du sandbox.
const net = require('node:net');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');
async function listen(server) { await new Promise(r=>server.listen(0,'127.0.0.1',r)); return server.address().port; }
(async () => {
  const messages=[];
  const smtp = net.createServer(socket => {
    socket.write('220 local test SMTP\r\n');
    let buffer='', dataMode=false, message='';
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8'); let index;
      while ((index = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0,index); buffer = buffer.slice(index+2);
        if (dataMode) {
          if (line === '.') { dataMode=false; messages.push(message); message=''; socket.write('250 queued\r\n'); }
          else message += line + '\r\n';
        } else if (/^(EHLO|HELO)/i.test(line)) socket.write('250-localhost\r\n250 SIZE 1000000\r\n');
        else if (/^(MAIL FROM|RCPT TO)/i.test(line)) socket.write('250 OK\r\n');
        else if (/^DATA/i.test(line)) {dataMode=true; socket.write('354 End with dot\r\n');}
        else if (/^QUIT/i.test(line)) {socket.write('221 Bye\r\n');socket.end();}
        else socket.write('250 OK\r\n');
      }
    });
  });
  const smtpPort=await listen(smtp);
  const probe=net.createServer(); const port=await listen(probe); await new Promise(r=>probe.close(r));
  const dir=mkdtempSync(join(tmpdir(),'platform-mail-test-')); const dbPath=join(dir,'test.db');
  const base=`http://127.0.0.1:${port}`;
  const server=spawn(process.execPath,['server.js'],{env:{...process.env,NODE_ENV:'test',PORT:String(port),DB_PATH:dbPath,BASE_URL:base,SESSION_SECRET:'test-only-secret',EMAIL_ENABLED:'true',SMTP_HOST:'127.0.0.1',SMTP_PORT:String(smtpPort),SMTP_FROM:'no-reply@example.test',SMTP_TEST_INSECURE_LOCAL:'true',SMTP_USER:'',SMTP_PASS:''},stdio:['ignore','pipe','pipe']});
  let errors=''; server.stderr.on('data',x=>errors+=x);
  try {
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('Serveur non démarré')),10000);server.stdout.on('data',d=>{if(String(d).includes('en écoute')){clearTimeout(t);resolve()}});server.once('exit',()=>reject(Error('Serveur arrêté : '+errors)));});
    const client=()=>({cookie:'',async request(method,url,data){const headers={};if(this.cookie) headers.cookie=this.cookie;if(method==='POST'){headers.origin=base;headers['content-type']='application/x-www-form-urlencoded';}const r=await fetch(base+url,{method,headers,body:method==='POST'?new URLSearchParams(data):undefined,redirect:'manual'});const cookie=r.headers.get('set-cookie');if(cookie)this.cookie=cookie.split(';')[0];return {status:r.status, location:r.headers.get('location'), text:await r.text()};},get(url){return this.request('GET',url)},post(url,data){return this.request('POST',url,data)}});
    const user=client(), guest=client();
    assert.equal((await user.post('/inscription',{name:'Test',email:'reset@example.test',password:'oldpassword'})).status,302);
    assert.equal((await user.post('/connexion',{email:'reset@example.test',password:'oldpassword'})).location,'/app');
    assert.equal((await guest.post('/mot-de-passe-oublie',{email:'absent@example.test'})).location,'/mot-de-passe-oublie?ok=1');
    assert.equal(messages.length,0);
    assert.equal((await guest.post('/mot-de-passe-oublie',{email:'reset@example.test'})).location,'/mot-de-passe-oublie?ok=1');
    assert.equal(messages.length,1);
    assert.equal((await guest.post('/mot-de-passe-oublie',{email:'reset@example.test'})).location,'/mot-de-passe-oublie?ok=1');
    assert.equal(messages.length,1); // limitation par compte
    const normalized=messages[0].replace(/=\r\n/g,'');
    const match=normalized.match(/\/reinitialiser#([a-f0-9]{64})/); assert.ok(match,'lien dans le mail');
    const token=match[1];
    const db=new DatabaseSync(dbPath);
    const stored=db.prepare('SELECT reset_token FROM users WHERE email = ?').get('reset@example.test');
    assert.notEqual(stored.reset_token, token); assert.equal(stored.reset_token.length,64); db.close();
    assert.equal((await guest.post('/reinitialiser',{token,password:'newpassword'})).location,'/connexion?reset=1');
    assert.equal((await user.get('/app')).status,302); // toutes les sessions précédentes sont révoquées
    assert.equal((await guest.post('/reinitialiser',{token,password:'anotherpassword'})).location,'/reinitialiser?err=1');
    assert.equal((await guest.post('/connexion',{email:'reset@example.test',password:'oldpassword'})).location,'/connexion?err=1');
    assert.equal((await guest.post('/connexion',{email:'reset@example.test',password:'newpassword'})).location,'/app');
    await guest.post('/mot-de-passe-oublie',{email:'reset@example.test'});
    const token2=messages[1].replace(/=\r\n/g,'').match(/\/reinitialiser#([a-f0-9]{64})/)[1];
    const db2=new DatabaseSync(dbPath); db2.prepare("UPDATE users SET reset_expires = '2000-01-01T00:00:00.000Z' WHERE email = ?").run('reset@example.test'); db2.close();
    assert.equal((await guest.post('/reinitialiser',{token:token2,password:'anotherpassword'})).location,'/reinitialiser?err=1');
    assert.ok(!errors.includes('Échec de l’envoi'));console.log('OK : SMTP local factice, réinitialisation, expiration, usage unique et révocation des sessions.');
  } finally {server.kill();await new Promise(r=>server.once('exit',r));await new Promise(r=>smtp.close(r));rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
